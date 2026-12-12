import { isSubscriptionProvider } from "../../utils/llmProviderUtils";
import { PinnedCloudProvider, getActiveConversationCloudConfig } from "../../lib/ai/providers/cloudProvider";
import { runAssistantTurn, type AssistantTurnRequest } from "../../lib/ai/assistant/orchestrator";
import { trimToTokenWindow } from "../../utils/tokenizer";
import type { Document } from "../../types/document";
import type { Message, RagHit } from "../../stores/documentQAStore";
import type { AskLibraryResult } from "../../lib/ai/tasks/definitions/libraryTask";
import { citedSourcesToCitations, citationsToRagHits } from "../../lib/ai/assistant/citations";

/** Resolve against current metadata at send time, never widen an empty filter. */
export function eligibleQaSources(documents: Document[], requestedIds: string[], collectionId: string, cloud: boolean): Document[] {
  const requested = new Set(requestedIds);
  return documents.filter((doc) => !doc.isAiExcluded && !(cloud && doc.isLocalOnly)
    && (!doc.collectionId || doc.collectionId === collectionId)
    && (requested.size === 0 || requested.has(doc.id)));
}

export function groundedQaMessage(result: AskLibraryResult, scope: NonNullable<Message["submittedScope"]>): Message {
  // Shared citation adapter (task 3.2). The cited set is exactly the model's
  // validated refs; `referenceNumber` carries the original prompt ordinal so
  // filtering never renumbers survivors (defect A4). A legacy result without
  // those fields still renders, numbered by position.
  const citedRefs = new Set(result.answer.sourceRefs.map((ref) => ref.refId));
  // Numbering: the source's stored `referenceNumber` when present; otherwise
  // its position in the supplied array, which for legacy results is the
  // original prompt ordinal (uncited hits included).
  const numbered = result.sources
    .map((source, originalIndex) => ({ source, originalIndex }))
    .filter(({ source }) => citedRefs.has(source.chunkId));
  const citations: RagHit[] = citedSourcesToCitations(
    numbered.map(({ source, originalIndex }) => ({
      ...source,
      referenceNumber: source.referenceNumber ?? originalIndex + 1,
      quote: source.quote ?? source.text,
      origin: source.origin ?? "library",
    })),
  ).map((citation, index) => ({
    documentId: citation.documentId ?? numbered[index]?.source.documentId ?? "",
    documentTitle: citation.title ?? numbered[index]?.source.documentTitle ?? "",
    chunkIndex: numbered[index]?.source.location?.ordinal ?? 0,
    chunkText: citation.quote ?? "",
    score: numbered[index]?.source.score ?? 1,
    citationNumber: citation.displayNumber,
  }));
  const documentIds = [...new Set(citations.map((source) => source.documentId))];
  return {
    id: `assistant-${crypto.randomUUID()}`, role: "assistant", timestamp: Date.now(),
    content: result.answer.answer, citations: citations.length ? citations : undefined,
    sourceDocuments: documentIds.length ? documentIds : undefined,
    submittedScope: scope,
    evidence: { level: result.answer.evidenceLevel, retrievalOnly: result.retrievalOnly, mode: result.mode, documentCount: documentIds.length, coverage: result.sources.length ? "chunks" : "none" },
  };
}

export async function askQaKnowledge(options: {
  history?: import("../../lib/ai/assistant/promptBuilder").ConversationHistoryTurn[];
  question: string; scope: NonNullable<Message["submittedScope"]>; collectionId: string; contextPassage?: string;
  /** Test/alternate seam for the canonical document text loader. */
  loadDocumentText?: (documentId: string) => Promise<string>;
  /** Test seam for provider execution (matches the orchestrator contract). */
  chatExecutor?: AssistantTurnRequest["chatExecutor"];
  signal?: AbortSignal;
  onProgress?: AssistantTurnRequest["onProgress"];
  onPreview?: AssistantTurnRequest["onPreview"];
}): Promise<Message> {
  const [{ askLibrary }, { resolveLibraryRagComposition }, { resolveEmbeddingConfigForRag }, { useDocumentStore }, { useCollectionStore }, { useSettingsStore }] = await Promise.all([
    import("../../lib/ai/tasks/definitions/libraryTask"), import("../../lib/ai/resolveLibraryRag"),
    import("../../components/assistant/ragConfig"), import("../../stores/documentStore"), import("../../stores/collectionStore"),
    import("../../stores/settingsStore"),
  ]);
  const configured = getActiveConversationCloudConfig();
  const settings = useSettingsStore.getState().settings;
  const [resolvedComposition, config] = await Promise.all([resolveLibraryRagComposition(), resolveEmbeddingConfigForRag().catch(() => undefined)]);
  const composition = configured && isSubscriptionProvider(configured.provider) && !settings.ai.strictLocalOnly
    ? { ...resolvedComposition, generatorKind: "cloud" as const } : resolvedComposition;
  if (useCollectionStore.getState().activeCollectionId !== options.collectionId) throw new Error("qaWorkspace.collectionChanged");
  const documents = eligibleQaSources(useDocumentStore.getState().documents, options.scope.documentIds,
    options.collectionId, composition.generatorKind === "cloud");
  if (!documents.length || options.scope.documentIds.some((id) => !documents.some((doc) => doc.id === id))) {
    throw new Error("qaWorkspace.sourceUnavailable");
  }
  const documentIds = documents.map((doc) => doc.id);
  let libraryResult: AskLibraryResult | undefined;
  const turnScope =
    options.scope.conversationScope ??
    (documentIds.length === 1 ? "document" : "library");
  // A non-chat turn whose eligible sources resolve to exactly one video
  // document is a complete-transcript turn: its whole stored transcript is the
  // evidence, and the assistant planner decides full vs. hierarchical coverage.
  // The scope label the user chose stays untouched.
  const singleVideoSource =
    turnScope !== "chat" &&
    documents.length === 1 &&
    (documents[0].fileType === "youtube" || documents[0].fileType === "video");

  // Document scope answers from the selected document's own text — evidence
  // the user can see — and falls back to document-restricted retrieval only
  // when that text cannot be resolved. This keeps the workspace honest when
  // the document is not (yet) in the semantic index. A single-video turn never
  // trims: the video planner evaluates the complete transcript and composes
  // hierarchical coverage when it exceeds the model budget.
  let sourceContent = "";
  let sourceCoverage: "full" | "window" | undefined;
  if ((turnScope === "document" && documentIds.length === 1) || singleVideoSource) {
    try {
      const load = options.loadDocumentText ?? (async (documentId: string) => {
        const [{ getDocument, extractDocumentText }, { loadDocumentQaText }] = await Promise.all([
          import("../../api/documents"), import("./sectionContextRequest"),
        ]);
        return loadDocumentQaText(documentId, { getDocument, extractDocumentText });
      });
      const loaded = (await load(documentIds[0])).trim();
      if (loaded) {
        if (singleVideoSource) {
          sourceContent = loaded;
        } else {
          const contextTokens =
            configured?.contextWindowTokens && configured.contextWindowTokens > 0
              ? configured.contextWindowTokens
              : 16384;
          const sourceBudget = Math.max(512, Math.floor(contextTokens * 0.6));
          const trimmed = await trimToTokenWindow(loaded, sourceBudget);
          sourceContent = trimmed;
          sourceCoverage = trimmed === loaded ? "full" : "window";
        }
      }
    } catch {
      sourceContent = "";
    }
  }

  const turn = await runAssistantTurn({
    signal: options.signal,
    onProgress: options.onProgress,
    onPreview: options.onPreview,
    scope: turnScope,
    userQuestion: options.question,
    history: options.history,
    selectionExcerpt: options.contextPassage,
    sourceContent,
    sourceCoverage,
    sourceId: documentIds[0],
    sourceTitle: documents[0]?.title,
    sourceType:
      documents[0]?.fileType === "youtube" || documents[0]?.fileType === "video"
        ? "video"
        : "document",
    completeTranscriptSource: singleVideoSource,
    transcriptStatus: singleVideoSource
      ? sourceContent
        ? ("ready-full" as const)
        : ("unavailable" as const)
      : undefined,
    provider: composition.generatorKind === "cloud" ? configured?.provider ?? "openai" : "ondevice",
    model: configured?.model,
    apiKey: configured?.apiKey,
    baseUrl: configured?.baseUrl,
    maxOutputTokens: configured?.maxTokens,
    temperature: configured?.temperature,
    configuredContextTokens: configured?.contextWindowTokens,
    memoryEnabled: settings.ai.memoryEnabled,
    strictLocalOnly: settings.ai.strictLocalOnly,
    documentsForPrivacyCheck: documents,
    chatExecutor: options.chatExecutor,
    libraryExecutor: async ({ rewrittenQuery, history, contextBudgetTokens, k, signal, onProgress, onAnswerPreview }) => {
      libraryResult = await askLibrary({ query: rewrittenQuery, history, contextBudgetTokens, k, config, composition,
        provider: composition.generatorKind === "cloud" && configured ? new PinnedCloudProvider(configured) : undefined,
        filters: { documentIds }, contextPassage: options.contextPassage,
        signal, onProgress, onAnswerPreview,
        evidenceScope: turnScope === "document" ? "document" : "library" });
      return libraryResult;
    },
  });
  if (libraryResult) {
    const grounded = groundedQaMessage(libraryResult, { ...options.scope, documentIds });
    return {
      ...grounded,
      content: turn.answer,
      evidence: {
        ...(grounded.evidence ?? { level: "weak" as const, retrievalOnly: true, mode: "semantic" as const, documentCount: 0 }),
        ...(turn.sourceCoverage ? { coverage: turn.sourceCoverage } : {}),
        ...(turn.transcriptStatus ? { transcriptStatus: turn.transcriptStatus } : {}),
      },
    };
  }
  if (!turn.answer.trim()) throw new Error("qaWorkspace.sourceUnavailable");
  // Answered from the document's own text (no retrieval ran). No fabricated
  // citations: the source is the selected document itself.
  return {
    id: `assistant-${crypto.randomUUID()}`, role: "assistant", timestamp: Date.now(),
    content: turn.answer,
    sourceDocuments: [documentIds[0]],
    submittedScope: { ...options.scope, documentIds },
    evidence: {
      level: turn.evidenceLevel ?? "supported",
      retrievalOnly: false,
      mode: "semantic",
      documentCount: 1,
      coverage: turn.sourceCoverage,
      transcriptStatus: turn.transcriptStatus,
    },
  };
}
