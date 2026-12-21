/**
 * Task adapters for passage-level AI actions (explain, summarize, simplify,
 * key terms, Q&A).
 *
 * Every adapter routes through `runAiAction`, so the on-device/cloud
 * decision, the fallback toast and the cancellation semantics live in one
 * place; each branch executes the corresponding `AITaskDefinition` through
 * `runTask` (design D4/D30) with static system instructions and untrusted
 * passage blocks. The passage is truncated to the on-device token budget
 * before sending and the result carries a `truncated` flag so the UI can say
 * the input was shortened.
 */

import { OnDeviceAiError } from "./onDeviceAI";
import {
  chunkTextByTokens,
  resolveTokenBudget,
  DEFAULT_TOKEN_BUDGET,
} from "./chunkTextByTokens";
import { checkAnswerGrounding } from "./cardValidator";
import { runAiAction, hasCloudProvider } from "./provider";
import { fnv1aHash } from "./providers/types";
import { runTask } from "./tasks/runTask";
import type { AITaskDefinition } from "./tasks/types";
import { ensureCloudAiDisclosure } from "../privacy/cloudAiDisclosure";
import { streamChatWithLLM } from "../../api/llm";
import { isLocalChat } from "../privacy/aiEgress";
import { useLLMProvidersStore, type LLMProviderConfig } from "../../stores/llmProvidersStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { getDocument } from "../../api/documents";
import { getActiveCloudConfig, getActiveConversationCloudConfig, PinnedCloudProvider } from "./providers/cloudProvider";
import { providerAllowsKeylessAccess, isSubscriptionProvider } from "../../utils/llmProviderUtils";
import { AIError } from "./errors";
import {
  DEFAULT_PASSAGE_MAX_OUTPUT_TOKENS,
  DETAILED_PASSAGE_MAX_OUTPUT_TOKENS,
  VISUALIZE_PASSAGE_MAX_OUTPUT_TOKENS,
  explainPassageTask,
  passageKeyTermsTask,
  passageQATask,
  passageSimplifyTask,
  passageSummarizeTask,
  passageVisualizeTask,
  type ExplanationPreset,
} from "./tasks/definitions/passageTasks";
import type { SimplificationLevel } from "../../api/ai";

export {
  DEFAULT_PASSAGE_MAX_OUTPUT_TOKENS,
  DETAILED_PASSAGE_MAX_OUTPUT_TOKENS,
  VISUALIZE_PASSAGE_MAX_OUTPUT_TOKENS,
};
export type { ExplanationPreset };

/** Headroom left for the prompt instructions wrapped around the passage. */
const PROMPT_RESERVE_TOKENS = 200;

export interface PassageActionOptions {
  signal?: AbortSignal;
  onChunk?: (text: string) => void;
  onRetry?: (attempt: number, delayMs: number) => void;
  /** Token budget for the passage itself. Defaults to the chunker's default. */
  maxTokens?: number;
  /** Maximum generated output tokens. Defaults to DEFAULT_PASSAGE_MAX_OUTPUT_TOKENS. */
  maxOutputTokens?: number;
  /** Skip on-device routing and run through the configured cloud provider. */
  cloudOnly?: boolean;
  /** User-invoked reader action, not a background action using a subscription. */
  interactive?: boolean;
  documentId?: string;
  onVisualStage?: (stage: "draft" | "check") => void;
}

export interface PassageExplainOptions extends PassageActionOptions {
  preset?: ExplanationPreset;
}

export interface PassageSummarizeOptions extends PassageActionOptions {
  maxWords?: number;
}

export interface PassageSimplifyOptions extends PassageActionOptions {
  level?: SimplificationLevel;
}

export interface PassageKeyTermsOptions extends PassageActionOptions {
  count?: number;
}

export interface PassageResult {
  text: string;
  /** True when the passage was shortened to fit the input budget. */
  truncated: boolean;
  baseModelName?: string;
  /** Set by `answerPassage` only: whether the answer is supported by the passage. */
  grounded?: boolean;
  confidenceScore?: number;
  reasons?: string[];
}

/** What an adapter's on-device/cloud branch produces before flags are attached. */
interface Draft {
  text: string;
  baseModelName?: string;
}

/**
 * Trim a passage to the input budget. Returns the (possibly shortened) passage
 * and whether anything was dropped.
 */
export function fitPassage(passage: string, maxTokens?: number): { passage: string; truncated: boolean } {
  const trimmed = passage.trim();
  if (!trimmed) {
    throw new OnDeviceAiError("invalid_argument", "Passage text cannot be empty.");
  }
  const budget = resolveTokenBudget((maxTokens ?? DEFAULT_TOKEN_BUDGET) - PROMPT_RESERVE_TOKENS);
  const chunks = chunkTextByTokens(trimmed, budget);
  return { passage: chunks[0], truncated: chunks.length > 1 };
}

function toDraft(result: { text: string; baseModelName?: string }): Draft {
  return { text: result.text, baseModelName: result.baseModelName };
}

function isLocalPassageModel(cfg: LLMProviderConfig) {
  return !/cloud/i.test(cfg.model) &&
    isLocalChat({ featureClass: "ai_actions", provider: cfg.provider, baseUrl: cfg.baseUrl });
}

async function checkPassageSource(options: PassageActionOptions, local: boolean) {
  options.signal?.throwIfAborted();
  const document = options.documentId ? await getDocument(options.documentId) : null;
  options.signal?.throwIfAborted();
  if ((options.documentId && (!document || document.isAiExcluded || document.metadata?.isAiExcluded === true)) ||
      (!local && (!document || document.isLocalOnly || document.metadata?.isLocalOnly === true ||
        useSettingsStore.getState().settings.ai.strictLocalOnly))) {
    throw new AIError("FeatureDisabled", "Document privacy prevents sending this passage to a cloud model.", { code: "permission_denied" });
  }
  return document;
}

function hasExplicitConversationModel() {
  const s = useLLMProvidersStore.getState();
  return !!(s.defaultProviderId || s.defaultSubscription);
}

function assertCurrentPassageModel(cfg: LLMProviderConfig) {
  const current = getActiveConversationCloudConfig();
  if (!current || current.id !== cfg.id || current.provider !== cfg.provider ||
      current.baseUrl !== cfg.baseUrl || current.model !== cfg.model || current.apiKey !== cfg.apiKey) {
    throw new AIError("ModelUnavailable", "Your AI model changed. Retry with the current model.", { code: "model_unavailable" });
  }
}

/** Run a passage task on both branches of `runAiAction`, mapping to a Draft. */
async function runPassageTask<I>(
  task: AITaskDefinition<I, string>,
  input: I,
  options: PassageActionOptions,
  targetId: string,
  label: string,
  truncated: boolean
): Promise<PassageResult> {
  if (options.interactive) {
    const cfg = getActiveConversationCloudConfig();
    if (!cfg && hasExplicitConversationModel()) {
      throw new AIError("ModelUnavailable", "Your default AI model is unavailable. Check its connection in Settings → AI.", { code: "model_unavailable" });
    }
    // Preserve the older task path for implicit API configurations, but use the
    // selected connection for plans and explicit user choices. Never run a native
    // legacy executor that consults a different, global API-key provider.
    if (cfg && (hasExplicitConversationModel() || isSubscriptionProvider(cfg.provider))) {
      const source = await checkPassageSource(options, true);
      const local = isLocalPassageModel(cfg);
      const useOnDevice = !local && (!source || source.isLocalOnly || source.metadata?.isLocalOnly === true ||
        useSettingsStore.getState().settings.ai.strictLocalOnly);
      if (useOnDevice && options.cloudOnly) await checkPassageSource(options, false);
      if (!useOnDevice) {
        if (!local && !await ensureCloudAiDisclosure({
          featureClass: "ai_actions", provider: cfg.provider, model: cfg.model, baseUrl: cfg.baseUrl,
          signal: options.signal, purpose: label, categories: ["selected passage"],
        })) {
          throw new AIError("FeatureDisabled", "Cloud AI disclosure was not accepted.", { code: "permission_denied" });
        }
        await checkPassageSource(options, local);
        assertCurrentPassageModel(cfg);
      }
      const { cloudExecutor: _legacy, ...portableTask } = task;
      const result = await runTask(portableTask, input, {
        targetId, kind: useOnDevice ? "ondevice" : "cloud",
        provider: useOnDevice ? undefined : new PinnedCloudProvider(cfg),
        signal: options.signal, onChunk: options.onChunk, onRetry: options.onRetry,
        maxOutputTokens: options.maxOutputTokens,
      });
      return { ...toDraft(result), truncated };
    }
  }
  if (options.cloudOnly) {
    if (!hasCloudProvider()) {
      throw new OnDeviceAiError("model_unavailable", "No cloud AI provider is configured.");
    }
    const config = getActiveCloudConfig();
    const isLocal = config
      ? providerAllowsKeylessAccess(config.provider, config.baseUrl)
      : false;
    const disclosed = await ensureCloudAiDisclosure({
      featureClass: "ai_actions",
      provider: config?.provider ?? "cloud",
      baseUrl: config?.baseUrl, model: config?.model,
      isLocal,
    });
    if (!disclosed) {
      throw new AIError("FeatureDisabled", "Cloud AI disclosure was not accepted.", {
        code: "permission_denied",
      });
    }
    const draft = await runTask(task, input, {
      targetId,
      kind: "cloud",
      signal: options.signal,
      onChunk: options.onChunk,
      onRetry: options.onRetry,
      maxOutputTokens: options.maxOutputTokens,
    }).then(toDraft);
    return { ...draft, truncated };
  }

  const res = await runAiAction(
    {
      onDevice: () =>
        runTask(task, input, {
          targetId,
          kind: "ondevice",
          signal: options.signal,
          onChunk: options.onChunk,
          onRetry: options.onRetry,
          maxOutputTokens: options.maxOutputTokens,
        }).then(toDraft),
      cloud: () =>
        runTask(task, input, {
          targetId,
          kind: "cloud",
          signal: options.signal,
          onChunk: options.onChunk,
          onRetry: options.onRetry,
          maxOutputTokens: options.maxOutputTokens,
        }).then(toDraft),
    },
    label
  );
  if (!res) {
    throw new OnDeviceAiError("model_unavailable", "No AI path is available.");
  }
  return { ...res, truncated };
}

/**
 * Answer a question grounded in a specific passage in 1-2 direct sentences.
 */
export async function answerPassage(
  question: string,
  passage: string,
  options: PassageActionOptions = {}
): Promise<PassageResult> {
  const trimmedQ = question.trim();
  if (!trimmedQ) {
    throw new OnDeviceAiError("invalid_argument", "Question and passage text cannot be empty.");
  }
  const { passage: text, truncated } = fitPassage(passage, options.maxTokens);
  const targetId = fnv1aHash(`passage-qa\u0000${trimmedQ}\u0000${text}`);

  const result = await runPassageTask(
    passageQATask,
    { question: trimmedQ, passage: text },
    options,
    targetId,
    "Passage Q&A",
    truncated
  );

  if(/plethora-(?:3d|svg|diagram|visual)/i.test(result.text)){
    const {finishSpatial}=await import("../visuals/three/production");
    result.text=await finishSpatial(result.text,{scope:"document",provider:"local",sourceContent:text,userQuestion:trimmedQ,signal:options.signal},false);
    options.signal?.throwIfAborted();
  }
  const grounding = checkAnswerGrounding(result.text, text);
  return {
    ...result,
    grounded: grounding.grounded,
    confidenceScore: grounding.score,
    reasons: grounding.grounded ? [] : ["unsupported_assertion"],
  };
}

/**
 * Explain a passage according to a preset.
 */
export async function explainPassage(
  passage: string,
  options: PassageExplainOptions = {}
): Promise<PassageResult> {
  const { passage: text, truncated } = fitPassage(passage, options.maxTokens);
  const preset = options.preset ?? "simple";
  const task = explainPassageTask(preset);
  const targetId = fnv1aHash(`${task.id}\u0000${text}`);

  return runPassageTask(task, { passage: text }, options, targetId, "Explanation", truncated);
}

/**
 * Summarize a passage using streaming Prompt API for fast incremental feedback.
 */
export async function summarizePassage(
  passage: string,
  options: PassageSummarizeOptions = {}
): Promise<PassageResult> {
  const { passage: text, truncated } = fitPassage(passage, options.maxTokens);
  const maxWords = options.maxWords ?? 100;
  const targetId = fnv1aHash(`passage-summarize\u0000${maxWords}\u0000${text}`);

  return runPassageTask(
    passageSummarizeTask,
    { passage: text, maxWords },
    options,
    targetId,
    "Summary",
    truncated
  );
}

/**
 * Rewrite a passage in plainer language.
 */
export async function simplifyPassage(
  passage: string,
  options: PassageSimplifyOptions = {}
): Promise<PassageResult> {
  const { passage: text, truncated } = fitPassage(passage, options.maxTokens);
  const level = options.level ?? "highschool";
  const targetId = fnv1aHash(`passage-simplify\u0000${level}\u0000${text}`);

  return runPassageTask(
    passageSimplifyTask,
    { passage: text, level },
    options,
    targetId,
    "Simplification",
    truncated
  );
}

/**
 * Pull the key terms/points out of a passage as a bulleted list.
 */
export async function keyTermsPassage(
  passage: string,
  options: PassageKeyTermsOptions = {}
): Promise<PassageResult> {
  const { passage: text, truncated } = fitPassage(passage, options.maxTokens);
  const count = Math.max(1, options.count ?? 5);
  const targetId = fnv1aHash(`passage-key-terms\u0000${count}\u0000${text}`);

  return runPassageTask(
    passageKeyTermsTask,
    { passage: text, count },
    options,
    targetId,
    "Key terms",
    truncated
  );
}

export interface PassageVisualizeOptions extends PassageActionOptions {
  documentId?: string;
}

/** Generate from the selected excerpt, never from the adjacent page or chat history. */
export async function visualizePassage(
  selectedText: string,
  options: PassageVisualizeOptions = {}
): Promise<PassageResult> {
  const { passage, truncated } = fitPassage(selectedText, options.maxTokens);
  const focus = passage.slice(0, 4000);
  const input = { passage: focus, selectedText: focus };
  const shortened = truncated || focus.length !== passage.length;
  const signal = options.signal ?? new AbortController().signal;
  const checkSource = (local: boolean) => checkPassageSource({ ...options, signal }, local);
  type VisualDraft = Draft & Pick<import("./assistant/orchestrator").AssistantTurnRequest, "provider" | "model" | "baseUrl">;
  const onDevice = async (): Promise<VisualDraft> => {
    await checkSource(true);
    options.onVisualStage?.("draft");
    const result = await runTask(passageVisualizeTask, input, {
      kind: "ondevice", signal, maxOutputTokens: options.maxOutputTokens,
      targetId: fnv1aHash(`visualize\0${options.documentId ?? ""}\0${focus}`),
    });
    return { text: result.text, baseModelName: result.baseModelName, provider: "ondevice" as const, model: undefined, baseUrl: undefined };
  };
  const cloud = async (): Promise<VisualDraft> => {
    const cfg = configured;
    if (!cfg) throw new OnDeviceAiError("model_unavailable", "No selected AI model is available. Check Settings → AI.");
    const local = isLocalPassageModel(cfg);
    await checkSource(local);
    const scope = {
      featureClass: "ai_actions", provider: cfg.provider, baseUrl: cfg.baseUrl, model: cfg.model,
      signal, purpose: "Visualize the highlighted passage", categories: ["highlighted passage"],
    } as const;
    if (!local && !await ensureCloudAiDisclosure(scope)) {
      throw new AIError("FeatureDisabled", "Cloud AI disclosure was not accepted.", { code: "permission_denied" });
    }
    await checkSource(local);
    assertCurrentPassageModel(cfg);
    let text = "";
    let finishReason: string | undefined;
    let finalText = false;
    const isFreeRouter = cfg.provider === "openrouter" && (cfg.model === "openrouter/free" || cfg.model.endsWith(":free"));
    const deadlineMs = isFreeRouter ? 150_000 : passageVisualizeTask.timeoutMs;
    const timeLimit = AbortSignal.timeout(deadlineMs);
    const request = {
      provider: cfg.provider, baseUrl: cfg.baseUrl, model: cfg.model, apiKey: cfg.apiKey,
      maxTokens: Math.min(cfg.maxTokens || 4096, options.maxOutputTokens ?? VISUALIZE_PASSAGE_MAX_OUTPUT_TOKENS),
      pinEndpoint: true, taskManagedRecovery: true,
      messages: [
        { role: "system" as const, content: passageVisualizeTask.systemInstruction },
        { role: "user" as const, content: passageVisualizeTask.buildInput(input).text },
      ],
    };
    options.onVisualStage?.("draft");
    try {
      await streamChatWithLLM(request, {
        signal: AbortSignal.any([signal, timeLimit]),
        onChunk: chunk => { text += chunk; },
        onDone: info => { finishReason = info?.finishReason; finalText = info?.responseKind === "final-text"; },
      });
    } catch (error) {
      signal.throwIfAborted();
      if (!timeLimit.aborted) throw error;
      throw new AIError("ProviderOffline", `The model did not finish the draft within ${deadlineMs / 1000} seconds. Try a shorter highlight or a faster model.`, {
        code: "visualization_draft_timeout",
      });
    }
    signal.throwIfAborted();
    if (!(["stop", "end_turn", "stop_sequence", "completed"].includes(finishReason ?? "") ||
      (isSubscriptionProvider(cfg.provider) && !finishReason && finalText)) || !text.trim()) {
      throw new AIError("GenerationFailed", finishReason === "length"
        ? "The model reached its output limit before finishing the diagram. Try a shorter highlight or raise the model’s output limit."
        : "The model did not return a complete visualization. Try a shorter highlight or a different model.", { code: "incomplete_visualization" });
    }
    return { text, provider: cfg.provider, model: cfg.model, baseUrl: cfg.baseUrl, baseModelName: undefined };
  };
  const source = await checkSource(true);
  const hostedAllowed = !!source && !source.isLocalOnly && source.metadata?.isLocalOnly !== true &&
    !useSettingsStore.getState().settings.ai.strictLocalOnly;
  const configured = getActiveConversationCloudConfig();
  const configuredLocal = !!configured && isLocalPassageModel(configured);
  const explicit = hasExplicitConversationModel();
  const draft = !hostedAllowed
    ? (configuredLocal ? await cloud() : await onDevice())
    : options.cloudOnly || explicit || (configured && isSubscriptionProvider(configured.provider))
      ? await cloud() : await runAiAction({ onDevice, cloud }, "Visualization", "prompt", signal);
  if (!draft) throw new OnDeviceAiError("model_unavailable", "No AI path is available.");
  options.onVisualStage?.("check");
  const { finishSpatial } = await import("../visuals/three/production");
  const text = await finishSpatial(draft.text, {
    scope: "document", provider: draft.provider, model: draft.model, baseUrl: draft.baseUrl,
    sourceId: options.documentId, userQuestion: "Visualize the highlighted passage as a clear study diagram.", signal,
  }, false, undefined, { excerpt: focus, documentId: options.documentId, hostedAllowed, checkSource });
  signal.throwIfAborted();
  options.onChunk?.(text);
  return { text, truncated: shortened, baseModelName: draft.baseModelName };
}
