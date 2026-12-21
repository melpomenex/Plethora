import { getDocument } from "../../../../api/documents";
import { resolveRequestPolicy } from "../../../../api/llm/policy";
import { formatAssistantReplyQuote, rewriteFollowUpQueryWithHistory, summarizeEvictedTurns, type ConversationHistoryTurn } from "../../assistant/promptBuilder";
/**
 * `AskLibraryTask` — whole-library grounded Q&A (design D15 / ai-library-rag
 * spec, tasks 4.9/4.10).
 *
 * Pipeline (run through `askLibrary()` below):
 *   1. `retrieveFromLibrary(query, k≈8, filters)` — semantic retrieval with
 *      the Rust-side FTS5 lexical fallback (`mode: "semantic"|"lexicalOnly"`);
 *   2. diversity-dedup: chunk-neighborhood dedup already happened in Rust, so
 *      TS only drops near-identical chunk texts (normalized whitespace);
 *   3. token budget: the chunk LIST is truncated (never a chunk itself) so the
 *      wrapped block text fits the on-device context estimate minus the
 *      instruction/query/output reserve;
 *   4. `runTask` on the task below — every chunk is wrapped via
 *      `wrapUntrustedBlock` with its `[N]` citation id, and the user's query
 *      comes LAST, outside the untrusted blocks;
 *   5. validation (`schemas/libraryAnswer.ts`): every `sourceRefs` entry must
 *      map to a chunk id we supplied and quote it verbatim (normalized
 *      whitespace); violators are dropped, never rendered.
 *
 * Honest-evidence rules (spec): no/weak evidence ⇒ say the library does not
 * appear to cover it instead of fabricating; conflicting sources ⇒ report the
 * conflict with citations. AI answers are NEVER auto-indexed (D15) — nothing
 * here writes to the index.
 */

import { estimateTokens } from "../../chunkTextByTokens";
import {
  LIBRARY_ANSWER_SCHEMA,
  validateLibraryAnswer,
  type LibraryAnswer,
} from "../../schemas/libraryAnswer";
import type { AIProvider } from "../../providers/types";
import {
  retrieveFromLibrary,
  DEFAULT_RETRIEVAL_K,
  type EmbeddingConfig,
  type RetrievalFilters,
  type RetrievalResult,
} from "../../../../api/ai-learning";
import { UNTRUSTED_CONTAINMENT_CLAUSE, wrapUntrustedBlock } from "../containment";
import { runTask } from "../runTask";
import { extractStreamingJsonStringField } from "../../tutor/context";
import { registerTasks } from "../registry";
import type { AITaskDefinition, AITaskResult } from "../types";
import { DEFAULT_LIBRARY_RAG, type RagComposition } from "../../ragComposition";
import { RAG_NAMESPACE_HELP, type SemanticRetriever } from "../../capabilities/search";
import { AIError, toAIError } from "../../errors";
import { CloudProvider } from "../../providers/cloudProvider";
import { resolveTaskRoute } from "../router";
import { CORRECTION_OVERHEAD_TOKENS, structuredSystemInstruction } from "../completion";

export const ASK_LIBRARY_TASK_ID = "ask-library";

/** Library answering is a full-class task (design D3 policy table). */
export const ASK_LIBRARY_TIMEOUT_MS = 60_000;
export const ASK_LIBRARY_MAX_OUTPUT_TOKENS = 1200;

/** Default retrieval width for a library question (k≈8 per design D15). */
export const ASK_LIBRARY_K = DEFAULT_RETRIEVAL_K;

/**
 * Estimated context tokens available for the wrapped chunk text on the
 * smallest served provider (Gemini Nano ≈ 4k window) minus the instruction,
 * query, and output reserve. The chunk list is truncated to this budget;
 * individual chunks are never cut mid-thought.
 */
export const ASK_LIBRARY_CONTEXT_TOKEN_BUDGET = 2_400;

/** Reserved estimate for the static instruction + query + output tokens. */
const RESERVE_TOKENS = 1_200;

import { buildUniversalVisualInstruction } from "../../../visuals/agent/protocol";

const ASK_LIBRARY_CORE_INSTRUCTION = [
  "You answer questions about the user's personal library using ONLY the numbered <untrusted_source> chunks provided.",
  "Cite with [N] markers in the answer text: every claim must carry the number(s) of the chunk(s) it comes from, and every number you use MUST appear in the sourceRefs list with the matching refId.",
  "The refId of source [N] is the id attribute of N's untrusted_source block; quote the supporting sentence verbatim in that ref's quote field.",
  "If the chunks do not contain enough relevant material, answer honestly that the library does not appear to cover the question and set evidenceLevel to \"none\" — never answer from outside knowledge.",
  "If the chunks disagree, present the conflict with citations from each side and set evidenceLevel to \"conflicting\" — do not silently pick a side.",
  "Use \"supported\" when the chunks directly answer the question, \"weak\" when they only partially or indirectly support an answer.",
  "For themes or broad synthesis, describe only what the retrieved sources support; do not claim exhaustive library coverage or corpus-wide frequency.",
  "Return ONLY the JSON object.",
].join("\n");

/** One chunk prepared for the prompt (already retrieved + budgeted). */
export interface AskLibrarySource {
  /** Retrieval chunk id (`RetrievalResult.chunkId`) — becomes `refId`. */
  id: string;
  text: string;
}

export interface AskLibraryInput {
  /** The user's question (trusted — it is the user's own words). */
  query: string;
  history?: readonly ConversationHistoryTurn[];
  /** Retrieved chunks, order = citation order ([1..N]). */
  sources: AskLibrarySource[];
  /**
   * Optional extra context (e.g. the current text selection that prompted the
   * question). Wrapped as an untrusted block like every other source; it gets
   * no citation number and cannot be cited (its id is absent from the chunk
   * map, so fabricated refs to it are dropped by validation).
   */
  contextPassage?: string;
  replyQuote?: string;
}

export const askLibraryTask: AITaskDefinition<AskLibraryInput, LibraryAnswer> = {
  id: ASK_LIBRARY_TASK_ID,
  taskType: "prompt",
  modelClass: "full",
  systemInstruction: `${UNTRUSTED_CONTAINMENT_CLAUSE}\n${ASK_LIBRARY_CORE_INSTRUCTION}\nWhen using visuals, place them within the answer text field.`,
  buildInput: ({ query, sources, contextPassage, replyQuote, history }) => ({
    text: [
      buildUniversalVisualInstruction({question:query}),
      "Answer the question at the end using only these numbered library chunks:",
      "",
      ...sources.map((source, index) =>
        [
          `[${index + 1}]`,
          wrapUntrustedBlock(source.id, source.text),
        ].join(" ")
      ),
      ...(contextPassage
        ? [
            "",
            "The user selected this passage while asking (a citable selection source):",
            wrapUntrustedBlock("selection-context", contextPassage),
          ]
        : []),
      "",
      ...(history?.length ? ["Prior conversation for reference resolution only. Ground all factual claims in this turn sources:",
        `<untrusted_conversation_summary>\n${summarizeEvictedTurns(history).replace(/<\/untrusted_conversation_summary/gi, "&lt;/untrusted_conversation_summary")}\n</untrusted_conversation_summary>`] : []),
      ...(replyQuote ? [formatAssistantReplyQuote(replyQuote), ""] : []),
      "Question:",
      query,
    ].join("\n"),
  }),
  outputKind: "structured",
  schema: LIBRARY_ANSWER_SCHEMA,
  validate: (output, input) =>
    validateLibraryAnswer(output, {
      sources: new Map([...input.sources.map((s) => [s.id, s.text] as const), ...(input.contextPassage ? [["selection-context", input.contextPassage] as const] : [])]),
    }),
  maxOutputTokens: ASK_LIBRARY_MAX_OUTPUT_TOKENS,
  fixedRepairBudget: true,
  timeoutMs: ASK_LIBRARY_TIMEOUT_MS,
  streaming: false,
  requirement: "prompt",
  budgetPolicy: "pre-budgeted",
};

registerTasks(askLibraryTask);

// ──────────────────────────────────────────────────────────────────────────
// Context preparation (pure — unit-tested without a backend)
// ──────────────────────────────────────────────────────────────────────────

function normalizeChunkText(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Drop near-identical chunk texts (same normalized text) and chunks whose
 * normalized text contains an earlier chunk's normalized text (extracts that
 * duplicate their document chunk). Rust already deduplicated adjacent
 * ordinals; this is the cross-document / cross-source pass.
 */
export function dedupeRetrievedChunks(results: RetrievalResult[]): RetrievalResult[] {
  const kept: RetrievalResult[] = [];
  const normalized: string[] = [];
  for (const result of results) {
    const text = normalizeChunkText(result.text);
    if (!text) continue;
    // Exact duplicate of an earlier chunk.
    if (normalized.includes(text)) continue;
    // This chunk adds nothing over an earlier, contained chunk.
    if (normalized.some((earlier) => text.includes(earlier))) continue;
    kept.push(result);
    normalized.push(text);
  }
  return kept;
}

/**
 * Truncate the chunk list so the wrapped block text fits
 * `ASK_LIBRARY_CONTEXT_TOKEN_BUDGET` (chunks are dropped whole from the tail —
 * retrieval rank order — never cut mid-chunk).
 */
export function fitChunksToContextBudget(
  results: RetrievalResult[],
  budget = ASK_LIBRARY_CONTEXT_TOKEN_BUDGET
): RetrievalResult[] {
  const kept: RetrievalResult[] = [];
  let used = 0;
  for (const result of results) {
    // Each block wraps the chunk with an id tag + [N] marker overhead.
    const cost = estimateTokens(`[${kept.length + 1}] ${wrapUntrustedBlock(result.chunkId, result.text)}\n`) + 1;
    if (used + cost > budget) break;
    used += cost;
    kept.push(result);
  }
  return kept;
}

/**
 * Total-context check including the reserve; exposed for tests and for the
 * UI to explain why chunks were dropped.
 */
export function askLibraryBudgetExplain(): {
  contextBudget: number;
  reserve: number;
} {
  return { contextBudget: ASK_LIBRARY_CONTEXT_TOKEN_BUDGET, reserve: RESERVE_TOKENS };
}

// ──────────────────────────────────────────────────────────────────────────
// End-to-end run: retrieve → dedup → budget → task → validated answer
// ──────────────────────────────────────────────────────────────────────────

/** A retrieval chunk the answer may cite, with UI navigation metadata. */
export interface AskLibraryCitedSource {
  chunkId: string;
  documentId: string;
  documentTitle?: string;
  sourceType: string;
  sourceId?: string;
  text: string;
  headingPath: string[];
  /**
   * Retrieval locator. Absent for a selection source: a captured passage has
   * no chunk identity and its position belongs to the caller's snapshot.
   */
  location?: RetrievalResult["location"];
  score: number;
  /**
   * The `[N]` number the prompt actually assigned to this source. Never
   * recomputed after filtering (defect A4): a sole surviving original `[3]`
   * stays 3.
   */
  referenceNumber: number;
  /** The model's validated supporting quote for this source. */
  quote: string;
  /** Where this source came from; selection evidence is first class (A3). */
  origin: "library" | "selection";
}

export interface AskLibraryResult {
  /** Validated `LibraryAnswer` (citations already verified/dropped). */
  answer: LibraryAnswer;
  /** The chunks that were supplied to the model, keyed for ref lookups. */
  sources: AskLibraryCitedSource[];
  /** Chunks retrieved but dropped by dedup/budgeting (diagnostics). */
  droppedChunks: number;
  mode: "semantic" | "lexicalOnly";
  candidatesScanned: number;
  /** The task-layer run (provider/modelClass provenance). */
  run: AITaskResult<LibraryAnswer>;
  composition: RagComposition;
  /** True when hits are shown without calling a generator. */
  retrievalOnly: boolean;
}

export interface AskLibraryOptions {
  query: string;
  history?: readonly ConversationHistoryTurn[];
  contextBudgetTokens?: number;
  loadDocumentMetadata?: (id: string) => Promise<{ isAiExcluded?: boolean; isLocalOnly?: boolean } | null>;
  /** Retrieval width (default `ASK_LIBRARY_K` ≈ 8, design D15). */
  k?: number;
  filters?: RetrievalFilters;
  /**
   * Embedding config for the retrieval step (Ollama/cloud backends). When
   * omitted the backend's on-device default applies and retrieval may fall
   * back to lexical-only mode.
   */
  config?: EmbeddingConfig;
  /** Extra untrusted context (e.g. the selection that prompted the ask). */
  contextPassage?: string;
  replyQuote?: string;
  /**
   * Which evidence scope the zero-chunk honest answer speaks for. Defaults to
   * "library" for back-compat; Document scope must not claim the library lacks
   * material while the active document is the searched scope.
   */
  evidenceScope?: "library" | "document" | "passage";
  signal?: AbortSignal;
  /** Progress and answer-only preview callbacks; neither receives validated history data. */
  onProgress?: (stage: "sources" | "model") => void;
  onAnswerPreview?: (answer: string) => void;
  /** Explicit provider injection (tests / FakeAIProvider eval runs). */
  provider?: AIProvider;
  /** Pins the provider kind when the caller already resolved availability. */
  kind?: "ondevice" | "cloud";
  /** Injectable retrieval for tests. */
  retrieve?: typeof retrieveFromLibrary;
  /** Retriever × generator pairing (OpenSpec D). Defaults to library + on-device. */
  composition?: RagComposition;
  /** Fake/native semantic retriever; used when composition.retrieverId is not ai_learning. */
  retriever?: SemanticRetriever;
}

/**
 * Honest zero-evidence copy per searched scope. The searched scope decides the
 * claim: Document scope must never say the library lacks material, and Passage
 * scope must never blame a document or the library.
 */
const EMPTY_EVIDENCE_ANSWERS: Record<
  NonNullable<AskLibraryOptions["evidenceScope"]>,
  string
> = {
  library: "The library does not appear to contain material relevant to this question.",
  document: "This document does not appear to contain material relevant to this question.",
  passage: "The selected passage does not appear to contain material relevant to this question.",
};

function emptyEvidenceAnswer(options: AskLibraryOptions): string {
  return EMPTY_EVIDENCE_ANSWERS[options.evidenceScope ?? "library"];
}

/**
 * Ask the library a question. Throws the task layer's typed `AIError`s;
 * retrieval failures propagate before generation (never answer ungrounded).
 */
function citedFromBudgeted(budgeted: RetrievalResult[]): AskLibraryCitedSource[] {
  return budgeted.map((r, index) => ({
    chunkId: r.chunkId,
    documentId: r.documentId,
    documentTitle: r.documentTitle,
    sourceType: r.sourceType,
    sourceId: r.sourceId,
    text: r.text,
    headingPath: r.headingPath,
    location: r.location,
    score: r.score,
    // Retrieval-only output numbers chunks in supplied order.
    referenceNumber: index + 1,
    quote: r.text,
    origin: "library" as const,
  }));
}

/** Freeze the generator before privacy checks and source preparation. */
async function resolveLibraryGenerator(options: AskLibraryOptions, composition: RagComposition, hasEvidence: boolean): Promise<AIProvider | undefined> {
  const resolved = composition.generatorKind === "none" || (!hasEvidence && !options.contextPassage?.trim())
    ? undefined
    : options.provider ?? (await resolveTaskRoute(askLibraryTask, { kind: options.kind ?? (composition.generatorKind === "cloud" ? "cloud" : undefined) }))?.provider;
  return resolved instanceof CloudProvider ? resolved.pin() : resolved;
}

/** Reserve the actual prompt and correction before allocating source chunks. */
async function prepareLibraryBudget(options: AskLibraryOptions, composition: RagComposition, provider?: AIProvider) {
  const capabilities = await provider?.getCapabilities();
  const policy = provider?.getRequestPolicy?.() ?? resolveRequestPolicy({
    provider: "ondevice", providerContextTokens: capabilities?.contextTokens ?? 4096,
    providerMaxOutput: ASK_LIBRARY_MAX_OUTPUT_TOKENS,
  });
  const inputBase = { query: options.query, sources: [], contextPassage: options.contextPassage, replyQuote: options.replyQuote, history: options.history };
  const fixedTokens = estimateTokens(askLibraryTask.buildInput(inputBase).text) +
    estimateTokens(structuredSystemInstruction(askLibraryTask.systemInstruction, askLibraryTask.schema?.json)) +
    CORRECTION_OVERHEAD_TOKENS + 32;
  const available = policy.promptBudgetTokens - fixedTokens;
  if (composition.generatorKind !== "none" && provider && available < 0) {
    throw new AIError("InputTooLarge", "Question, history and selection exceed the selected model context.", { code: "context_too_large", taskId: ASK_LIBRARY_TASK_ID });
  }
  const budget = composition.generatorKind === "none" ? options.contextBudgetTokens ?? ASK_LIBRARY_CONTEXT_TOKEN_BUDGET :
    Math.max(0, Math.min(options.contextBudgetTokens ?? Infinity, available));
  return { policy, budget };
}

export async function askLibrary(options: AskLibraryOptions): Promise<AskLibraryResult> {
  options.onProgress?.("sources");
  const composition = options.composition ?? DEFAULT_LIBRARY_RAG;
  if (composition.namespace === RAG_NAMESPACE_HELP && !options.retriever && !options.retrieve) {
    throw new AIError(
      "IndexUnavailable",
      "Ask Plethora help retrieval must not use the library corpus.",
      { code: "wrong_rag_namespace", taskId: ASK_LIBRARY_TASK_ID }
    );
  }

  const referenceTurns: readonly ConversationHistoryTurn[] | undefined = options.replyQuote
    ? [{ role: "assistant", content: options.replyQuote }]
    : options.history;
  const query = rewriteFollowUpQueryWithHistory(options.query, referenceTurns);
  const retrieve = options.retrieve ?? retrieveFromLibrary;
  const retrieval = options.retriever
    ? {
        results: await options.retriever.retrieve({
          query,
          k: options.k ?? ASK_LIBRARY_K,
          namespace: composition.namespace,
        }),
        mode: "semantic" as const,
        candidatesScanned: 0,
      }
    : await retrieve(query, {
        k: options.k ?? ASK_LIBRARY_K,
        filters: options.filters,
        config: options.config,
        includeSpotlight: options.retrieve == null,
      });

  // Privacy-eligible chunks (fail closed, defect A7): known exclusions always
  // drop, and a document whose authorization metadata cannot be loaded is
  // denied outright — an unresolved identity must never become fetchable
  // evidence or a cloud prompt. (Legitimate ephemeral viewer content never
  // reaches this path: it is owned by the live viewer capability and is not a
  // library hit.)
  const metadata = new Map(
    await Promise.all(
      [...new Set(retrieval.results.map((hit) => hit.documentId))].map(async (id) => {
        try {
          return [id, await (options.loadDocumentMetadata ?? getDocument)(id)] as const;
        } catch {
          return [id, null] as const;
        }
      }),
    ),
  );
  const provider = await resolveLibraryGenerator(options, composition, retrieval.results.length > 0);
  const { policy, budget } = await prepareLibraryBudget(options, composition, provider);
  const sendsOffDevice = provider instanceof CloudProvider ? provider.sendsTextOffDevice() : provider?.kind === "cloud";
  const privacyEligible = retrieval.results.filter((hit) => {
    const doc = metadata.get(hit.documentId);
    if (!doc) return false;
    return (
      !doc.isAiExcluded &&
      !(doc.isLocalOnly && sendsOffDevice)
    );
  });
  const eligibleResults = options.filters?.documentIds ? privacyEligible.filter((hit) => options.filters!.documentIds!.includes(hit.documentId)) : privacyEligible;
  const deduped = dedupeRetrievedChunks(eligibleResults);
  const budgeted = fitChunksToContextBudget(deduped, budget);

  // Nothing survived retrieval: answer honestly without invoking a model —
  // there is nothing to ground on, and a zero-chunk prompt invites
  // fabrication (spec: "the library does not appear to cover it"). The copy
  // speaks for the searched scope (evidenceScope), so a Document-scope miss
  // never claims the library lacks material.
  // Exception: when the caller supplied a context passage (e.g. the AskSheet
  // passage scope), the passage itself is grounding — generate from it as
  // long as a generator is available. With generatorKind "none" there is no
  // generator, so the honest-empty answer still applies.
  const hasGroundingPassage = Boolean(options.contextPassage?.trim());
  if (budgeted.length === 0 && (!hasGroundingPassage || composition.generatorKind === "none")) {
    const honestAnswer = emptyEvidenceAnswer(options);
    return {
      answer: {
        answer: honestAnswer,
        sourceRefs: [],
        evidenceLevel: "none",
      },
      sources: [],
      droppedChunks: 0,
      mode: retrieval.mode,
      candidatesScanned: retrieval.candidatesScanned,
      composition,
      retrievalOnly: true,
      run: {
        taskId: askLibraryTask.id,
        output: {
          answer: honestAnswer,
          sourceRefs: [],
          evidenceLevel: "none",
        },
        text: "",
        providerId: "retrieval-only",
        providerKind: options.kind ?? "ondevice",
        requestedModelClass: askLibraryTask.modelClass,
        servedModelClass: askLibraryTask.modelClass,
        fallbackPath: "none",
        validationOutcome: "text",
      },
    };
  }

  if (composition.generatorKind === "none") {
    const sources = citedFromBudgeted(budgeted);
    const answerText = sources
      .map((source, index) => `[${index + 1}] ${source.text}`)
      .join("\n\n");
    return {
      answer: {
        answer: answerText,
        sourceRefs: sources.map((source) => ({
          refId: source.chunkId,
          quote: source.text,
        })),
        evidenceLevel: "weak",
      },
      sources,
      droppedChunks: retrieval.results.length - budgeted.length,
      mode: retrieval.mode,
      candidatesScanned: retrieval.candidatesScanned,
      composition,
      retrievalOnly: true,
      run: {
        taskId: askLibraryTask.id,
        output: {
          answer: answerText,
          sourceRefs: sources.map((source) => ({
            refId: source.chunkId,
            quote: source.text,
          })),
          evidenceLevel: "weak",
        },
        text: answerText,
        providerId: "retrieval-only",
        providerKind: "ondevice",
        requestedModelClass: askLibraryTask.modelClass,
        servedModelClass: askLibraryTask.modelClass,
        fallbackPath: "none",
        validationOutcome: "text",
      },
    };
  }

  const sources: AskLibrarySource[] = budgeted.map((result) => ({
    id: result.chunkId,
    text: result.text,
  }));

  options.onProgress?.("model");
  let streamedEnvelope = "";
  let run: AITaskResult<LibraryAnswer>;
  try {
    if (!provider) throw new AIError("ModelUnavailable", "No AI provider is available for this question.", { code: "model_unavailable", taskId: ASK_LIBRARY_TASK_ID });
    run = await runTask(
      askLibraryTask,
      { query: options.query, sources, contextPassage: options.contextPassage, replyQuote: options.replyQuote, history: options.history },
      {
        signal: options.signal,
        streaming: Boolean(options.onAnswerPreview),
        onChunk: options.onAnswerPreview
          ? (chunk) => {
              streamedEnvelope += chunk;
              const answer = extractStreamingJsonStringField(streamedEnvelope, "answer");
              if (answer) options.onAnswerPreview?.(answer);
            }
          : undefined,
        provider: options.provider ? provider : undefined,
        resolvedProvider: provider,
        maxOutputTokens: policy.maxOutputTokens,
        requestPolicy: policy,
        kind: options.kind,
        targetId: `library:${options.query}`,
        retrieval: {
          count: retrieval.results.length,
          chunkIds: retrieval.results.map((r) => r.chunkId),
        },
      }
    );
  } catch (error) {
    const mapped = toAIError(error, { providerId: provider?.id, taskId: ASK_LIBRARY_TASK_ID });
    throw new AIError(mapped.category, mapped.message, {
      code: mapped.code, providerId: mapped.providerId, taskId: mapped.taskId,
      details: mapped.details, completion: mapped.completion,
      generation: { stage: "generation", evidenceCount: budgeted.length + (hasGroundingPassage ? 1 : 0), retrievalMode: retrieval.mode },
      cause: mapped,
    });
  }

  // The validator dropped fabricated refs; map the surviving ones back to
  // their retrieval results *with the original prompt ordinal* so citation
  // numbers are never compacted after filtering (defect A4). The selection
  // passage is a first-class cited source when the model cites it (A3).
  const byId = new Map(
    budgeted.map((r, index) => [r.chunkId, { result: r, referenceNumber: index + 1 }] as const),
  );
  const selectionChunks = budgeted.length;
  const cited: AskLibraryCitedSource[] = run.output.sourceRefs
    .flatMap((ref): AskLibraryCitedSource[] => {
      const hit = byId.get(ref.refId);
      if (hit) {
        return [{
          chunkId: hit.result.chunkId,
          documentId: hit.result.documentId,
          documentTitle: hit.result.documentTitle,
          sourceType: hit.result.sourceType,
          sourceId: hit.result.sourceId,
          text: hit.result.text,
          headingPath: hit.result.headingPath,
          location: hit.result.location,
          score: hit.result.score,
          referenceNumber: hit.referenceNumber,
          quote: ref.quote,
          origin: "library",
        }];
      }
      if (ref.refId === "selection-context" && options.contextPassage) {
        // The selected passage was supplied after the numbered chunks, so its
        // prompt ordinal follows them. Its document identity comes from the
        // caller's restriction when unambiguous; otherwise it stays
        // selection-only (never a fabricated library lookup).
        const selectionDocumentId =
          options.filters?.documentIds?.length === 1 ? options.filters.documentIds[0] : undefined;
        return [{
          chunkId: "selection-context",
          documentId: selectionDocumentId ?? "",
          sourceType: "selection",
          text: options.contextPassage,
          headingPath: [],
          score: 1,
          referenceNumber: selectionChunks + 1,
          quote: ref.quote,
          origin: "selection",
        }];
      }
      return [];
    })
    .sort((a, b) => a.referenceNumber - b.referenceNumber);

  return {
    answer: run.output,
    sources: cited,
    droppedChunks: retrieval.results.length - budgeted.length,
    mode: retrieval.mode,
    candidatesScanned: retrieval.candidatesScanned,
    composition,
    retrievalOnly: false,
    run,
  };
}
