import { useLLMProvidersStore } from "../../../stores/llmProvidersStore";
import { useSettingsStore } from "../../../stores/settingsStore";
import { isSubscriptionProvider } from "../../../utils/llmProviderUtils";
import { resolveAiPath } from "../provider";
import { runTask } from "../tasks/runTask";
import { runAssistantTurn, type AssistantTurnRequest } from "./orchestrator";
import { getDocument } from "../../../api/documents";
import { loadDocumentQaText } from "../../../features/documentQa/sectionContextRequest";
import { isVideoDocumentFileType } from "../../../features/documentQa/legacyContextWindow";
import { extractDocumentText } from "../../../api/documents";
import { trimToTokenWindow } from "../../../utils/tokenizer";
import { PinnedCloudProvider, cloudModelSupportsReasoning, getActiveConversationCloudConfig } from "../providers/cloudProvider";

/** Shared configured adapter for surfaces that do not expose their own provider picker. */
export async function runConfiguredAssistantTurn(options: Omit<AssistantTurnRequest, "provider"> & {
  documentIds?: string[]; signal?: AbortSignal;
}) {
  const settings = useSettingsStore.getState().settings;
  const strictLocalOnly = settings.ai.strictLocalOnly || options.strictLocalOnly;
  const ids = options.documentIds ?? (options.sourceId ? [options.sourceId] : []);
  const documents = await Promise.all(ids.map((id) => getDocument(id)));
  const configured = getActiveConversationCloudConfig();
  const { defaultProviderId, defaultSubscription } = useLLMProvidersStore.getState();
  if (!configured && !strictLocalOnly && (defaultProviderId || defaultSubscription)) {
    throw new Error("Your default AI model is unavailable. Check the connection in Settings → AI or choose another model.");
  }
  const path = configured && isSubscriptionProvider(configured.provider) && !strictLocalOnly ? "cloud" : await resolveAiPath("prompt");
  const provider = path === "ondevice" ? "ondevice" : configured?.provider ?? "ondevice";
  const configuredContextTokens = path === "ondevice" ? 4096 : configured?.contextWindowTokens;
  let sourceContent = options.sourceContent;
  let sourceCoverage = options.sourceCoverage;
  let completeTranscriptSource = options.completeTranscriptSource;
  if (!sourceContent && options.scope !== "library" && ids.length === 1) {
    try {
      // Canonical full text for the selected document. Document scope answers
      // from this live evidence; retrieval remains the fallback when the text
      // cannot be resolved (orchestrator decides with the frozen ids).
      const loaded = (await loadDocumentQaText(ids[0], { getDocument, extractDocumentText })).trim()
        || "";
      if (loaded) {
        if (isVideoDocumentFileType(documents[0]?.fileType)) {
          // Complete-transcript turn: never head-slice a video transcript; the
          // video planner composes full or hierarchical coverage.
          sourceContent = loaded;
          completeTranscriptSource = true;
        } else {
          const sourceBudget = Math.max(512, Math.floor((configuredContextTokens ?? 16384) * 0.6));
          const trimmed = await trimToTokenWindow(loaded, sourceBudget);
          sourceContent = trimmed;
          sourceCoverage = trimmed === loaded ? "full" : "window";
        }
      }
    }
    catch { sourceContent = ""; }
  }
  const isCloudReasoning =
    path === "cloud" &&
    Boolean(configured) &&
    configured?.provider !== "ollama" &&
    (configured?.modelPricing?.[configured.model]?.reasoning ?? cloudModelSupportsReasoning(configured?.model));
  const maxOutputTokens = isCloudReasoning
    ? Math.max(configured?.maxTokens ?? 0, 32768)
    : configured?.maxTokens;
  return runAssistantTurn({
    ...options, sourceContent, sourceCoverage, completeTranscriptSource, provider, model: configured?.model, apiKey: configured?.apiKey,
    baseUrl: configured?.baseUrl, maxOutputTokens,
    configuredContextTokens,
    memoryEnabled: settings.ai.memoryEnabled, strictLocalOnly,
    hasAttachments: options.hasAttachments || ids.length > 0,
    documentsForPrivacyCheck: [...documents, ...(options.documentsForPrivacyCheck ?? [])],
    sourceType: documents[0]?.fileType === "youtube" || documents[0]?.fileType === "video" ? "video" : options.sourceType,
    chatExecutor: path === "ondevice" || path === "none" ? async ({ messages, context, maxTokens, signal, onChunk }) => {
      const systemInstruction = messages.filter((message) => message.role === "system").map((message) => String(message.content)).join("\n\n");
      const text = [context.content, ...messages.filter((message) => message.role !== "system").map((message) => `${message.role}: ${String(message.content)}`)].filter(Boolean).join("\n\n");
      const task = {
        id: "assistant-conversation", taskType: "prompt" as const, modelClass: "full" as const,
        systemInstruction, buildInput: (input: string) => ({ text: input }), outputKind: "text" as const,
        maxOutputTokens: maxTokens ?? 1200, timeoutMs: 60000, streaming: Boolean(onChunk), requirement: "prompt" as const,
      };
      const run = await runTask(task, text, { signal: signal ?? options.signal, onChunk, kind: "ondevice" });
      return { content: String(run.output ?? run.text) };
    } : undefined,
    libraryExecutor: options.scope === "library" || (options.scope === "document" && ids.length > 0) ? async ({ rewrittenQuery, history, contextPassage, contextBudgetTokens, k, signal, onProgress, onAnswerPreview }) => {
      const [{ askLibrary }, { resolveLibraryRagComposition }, { resolveEmbeddingConfigForRag }] = await Promise.all([
        import("../tasks/definitions/libraryTask"), import("../resolveLibraryRag"), import("../../../components/assistant/ragConfig"),
      ]);
      const [composition, config] = await Promise.all([resolveLibraryRagComposition(), resolveEmbeddingConfigForRag().catch(() => undefined)]);
      return askLibrary({ query: rewrittenQuery, history, contextPassage, contextBudgetTokens, k, composition, config,
        provider: path === "cloud" && configured ? new PinnedCloudProvider(configured) : undefined,
        kind: path === "ondevice" ? "ondevice" : undefined,
        filters: ids.length ? { documentIds: ids } : undefined, signal: signal ?? options.signal, onProgress, onAnswerPreview,
        evidenceScope: options.scope === "document" ? "document" : "library" });
    } : undefined,
  });
}
