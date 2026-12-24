/**
 * `AIProvider` over the explicitly configured cloud/local-host LLM
 * (OpenAI / Anthropic / Gemini / DeepSeek / Ollama / OpenRouter) via
 * `src/api/llm`, plus the legacy `src/api/ai` commands used by existing
 * adapters (those flow through task `cloudExecutor`s, not this class).
 *
 * Cloud is never implicit: this provider only exists when the user configured
 * an enabled provider (see `provider.ts` `hasCloudProvider`).
 */

import { invokeCommand } from "../../tauri";
import {
  chatWithLLM,
  streamChatWithLLM,
  type LLMMessage,
  type LLMMessageContentPart,
  type LLMProvider as CloudLLMProviderName,
  type LLMRequest,
  type LLMResponse,
} from "../../../api/llm";
import { useLLMProvidersStore, type LLMProviderConfig } from "../../../stores/llmProvidersStore";
import { resolveRequestPolicy } from "../../../api/llm/policy";
import { isLocalBaseUrl, isSubscriptionProvider, providerAllowsKeylessAccess } from "../../../utils/llmProviderUtils";
import { AIError, aiErrorFromCloud } from "../errors";
import type {
  AIModelCapabilities,
  AIProvider,
  AIRequest,
  AIResponse,
  AIStreamOptions,
} from "./types";

export const CLOUD_PROVIDER_ID = "cloud-llm";

/** Providers whose chat models accept image input at the registry level. */
const VISION_CAPABLE_PROVIDERS = new Set<CloudLLMProviderName>([
  "openai",
  "anthropic",
  "gemini",
  "openrouter",
  "custom",
]);

/** Heuristic: does the configured model name advertise reasoning output? */
export function cloudModelSupportsReasoning(model: string | undefined): boolean {
  if (!model) return false;
  return /(?:^|[^a-z0-9])(?:o1|o3|o4|r1|hy4)(?:[^a-z0-9]|$)|reasoner|thinking|hydrogen|gemini-(?:2\.5|3|4)/i.test(model);
}

function buildCloudRequestPolicy(
  config: LLMProviderConfig | null,
  maxOutputOverride?: number
) {
  const isOllama = config?.provider === "ollama";
  const isCloudReasoning =
    !!config &&
    !isOllama &&
    (config.modelPricing?.[config.model]?.reasoning ?? cloudModelSupportsReasoning(config.model));
  const providerMaxOutput =
    config && isCloudReasoning
      ? Math.max(config.maxTokens ?? 0, 32768)
      : config?.maxTokens;
  return resolveRequestPolicy({
    provider: config?.provider,
    providerMaxOutput,
    maxOutputOverride,
    // Match capabilitiesFromCloudConfig: non-Ollama cloud endpoints default to
    // 128k context unless the user explicitly configured a smaller window.
    providerContextTokens:
      config?.contextWindowTokens ?? (config && !isOllama ? 128000 : undefined),
    perModelOverride: config?.modelContextWindows?.[config.model],
    autoPreset: isOllama ? config?.contextWindowPreset === "auto" : false,
    applyOllamaDefaultGuard: isOllama,
  });
}

/**
 * First enabled, usable provider config (key present or keyless access such
 * as Ollama / local OpenAI-compatible endpoints). Null when cloud is not
 * configured at all.
 */
export function getActiveCloudConfig(): LLMProviderConfig | null {
  const { providers, defaultProviderId } = useLLMProvidersStore.getState();
  const isUsableApiConfig = (p: LLMProviderConfig) =>
    p.enabled &&
    !isSubscriptionProvider(p.provider) &&
    ((p.apiKey ?? "").trim().length > 0 || providerAllowsKeylessAccess(p.provider, p.baseUrl));
  if (defaultProviderId) {
    const explicit = providers.find((p) => p.id === defaultProviderId);
    if (explicit && isUsableApiConfig(explicit)) return explicit;
  }
  const found = providers.find(isUsableApiConfig);
  return found ?? null;
}

export function isUsableConversationConfig(row: LLMProviderConfig): boolean {
  return row.enabled && !!row.model?.trim() && (isSubscriptionProvider(row.provider) ||
    !!row.apiKey?.trim() || providerAllowsKeylessAccess(row.provider, row.baseUrl));
}

/** Plans are available only for explicitly initiated chat, not background AI tasks. */
export function getActiveConversationCloudConfig(
  state: Pick<ReturnType<typeof useLLMProvidersStore.getState>, "providers" | "defaultProviderId" | "defaultSubscription"> = useLLMProvidersStore.getState()
): LLMProviderConfig | null {
  const { providers, defaultProviderId, defaultSubscription } = state;
  const explicit = defaultProviderId
    ? providers.find(p => p.id === defaultProviderId)
    : defaultSubscription
      ? providers.find(p => p.provider === defaultSubscription)
      : undefined;
  if (defaultProviderId || defaultSubscription) {
    return explicit && isUsableConversationConfig(explicit) ? explicit : null;
  }
  return providers.find(p => isSubscriptionProvider(p.provider) && isUsableConversationConfig(p)) ??
    providers.find(isUsableConversationConfig) ?? null;
}

/** Map a provider-registry row onto the neutral capability contract. */
export function capabilitiesFromCloudConfig(
  config: LLMProviderConfig | null
): AIModelCapabilities {
  if (!config) {
    return {
      textGeneration: false,
      structuredGeneration: false,
      vision: false,
      multiImage: false,
      systemInstructions: false,
      toolCalling: false,
      reasoning: false,
      embeddings: false,
      contextTokens: 0,
      streaming: false,
      prefixCaching: false,
      offlineAvailable: false,
      downloadState: "not-applicable",
    };
  }
  const vision = VISION_CAPABLE_PROVIDERS.has(config.provider);
  const isLocal = config.provider === "custom"
    ? isLocalBaseUrl(config.baseUrl)
    : providerAllowsKeylessAccess(config.provider, config.baseUrl);
  return {
    textGeneration: true,
    // Design D5: cloud providers use the strict-JSON prompt fallback, not a
    // schema-compiled native mode.
    structuredGeneration: false,
    vision,
    multiImage: vision,
    systemInstructions: true,
    toolCalling: false,
    reasoning: config.modelPricing?.[config.model]?.reasoning ?? cloudModelSupportsReasoning(config.model),
    embeddings: false,
    // Configured runtime ceiling for local models — not the model's theoretical max.
    contextTokens:
      config.provider === "ollama"
        ? (config.contextWindowTokens ?? 8192)
        : isLocal
          ? (config.contextWindowTokens ?? 128000)
          : 128000,
    streaming: !isSubscriptionProvider(config.provider) || config.provider === "chatgpt-plan",
    prefixCaching: config.provider === "anthropic" || config.provider === "deepseek",
    offlineAvailable: isLocal,
    downloadState: "not-applicable",
  };
}

export interface CloudProviderTransport {
  chat?: (request: LLMRequest) => Promise<LLMResponse>;
  streamChat?: typeof streamChatWithLLM;
  cancelStream?: (requestId: string) => Promise<void>;
}

export class CloudProvider implements AIProvider {
  readonly id: string = CLOUD_PROVIDER_ID;
  readonly kind = "cloud" as const;
  protected readonly transport: CloudProviderTransport;
  /** Frozen config when constructed pinned (PinnedCloudProvider). */
  protected readonly pinnedConfig?: LLMProviderConfig;
  protected readonly pinnedLocalJsonStream: boolean;

  constructor(transport: CloudProviderTransport = {}, pinnedConfig?: LLMProviderConfig, pinnedLocalJsonStream = false) {
    this.pinnedConfig = pinnedConfig;
    this.pinnedLocalJsonStream = pinnedLocalJsonStream;
    this.transport = {
      chat: transport.chat ?? ((request) => chatWithLLM(request)),
      streamChat: transport.streamChat ?? streamChatWithLLM,
      cancelStream: transport.cancelStream ?? defaultCancelStream,
    };
  }

  /**
   * For the shared singleton, resolve lazily so capability changes (provider
   * added/removed) are live. Pinned instances return the frozen snapshot and
   * never re-read the store.
   */
  protected activeConfig(): LLMProviderConfig | null {
    return this.pinnedConfig ?? getActiveCloudConfig();
  }

  async getCapabilities(): Promise<AIModelCapabilities> {
    return capabilitiesFromCloudConfig(this.activeConfig());
  }

  /** Capture the actual generator before preparing sources. */
  pin(): CloudProvider {
    const config = this.activeConfig();
    return config ? new PinnedCloudProvider(config, this.transport) : this;
  }

  getRequestPolicy() {
    return buildCloudRequestPolicy(this.activeConfig());
  }

  sendsTextOffDevice(): boolean {
    const config = this.activeConfig();
    if (!config) return true;
    const isLocal = config.provider === "custom"
      ? isLocalBaseUrl(config.baseUrl)
      : providerAllowsKeylessAccess(config.provider, config.baseUrl);
    return !isLocal;
  }

  async generateStream(req: AIRequest, opts: AIStreamOptions = {}): Promise<AIResponse> {
    const config = this.activeConfig();
    if (!config) {
      throw new AIError("ModelUnavailable", "No cloud provider is configured.", {
        code: "model_unavailable",
        providerId: this.id,
      });
    }
    if (opts.signal?.aborted) {
      throw new AIError("Cancelled", "Cloud generation was cancelled before it started.", {
        code: "cancelled",
        providerId: this.id,
      });
    }

    const messages = this.buildMessages(req);
    const request: LLMRequest = {
      provider: config.provider,
      model: config.model,
      messages,
      temperature: req.temperature ?? config.temperature,
      maxTokens: req.maxOutputTokens ?? config.maxTokens,
      apiKey: config.apiKey || undefined,
      baseUrl: config.baseUrl,
      taskManagedRecovery: req.taskManagedRecovery,
      policy: buildCloudRequestPolicy(config, req.maxOutputTokens ?? config.maxTokens),
    };

    if (!this.pinnedLocalJsonStream && (opts.stream === false || (opts.stream !== true && !opts.onChunk))) {
      // Non-streaming path (chat command) — still emitted whole to onChunk so
      // UI consumers see a uniform stream.
      try {
        const res = await this.raceWithAbort(
          this.transport.chat!(request),
          opts.signal
        );
        opts.onChunk?.(res.content);
        return {
          requestId: req.requestId,
          text: res.content,
          finishReason: res.finishReason,
          responseKind: res.responseKind,
          baseModelName: config.model,
          usage: res.usage
            ? {
                inputTokens: res.usage.promptTokens,
                outputTokens: res.usage.completionTokens,
                tokenLimit: undefined,
              }
            : undefined,
        };
      } catch (error) {
        throw this.wrapError(error);
      }
    }

    // Streaming path.
    let text = "";
    let finishReason: string | undefined;
    let responseKind: LLMResponse["responseKind"];
    let usage: LLMResponse["usage"];
    let aborted = false;
    let streamError: string | null = null;
    const signal = opts.signal;
    const cancel = () => {
      if (aborted) return;
      aborted = true;
      try {
        void this.transport.cancelStream?.(req.requestId);
      } catch {
        // Cancellation is best-effort; the Rust registry arrives with D7/task 1.12.
      }
    };
    signal?.addEventListener("abort", cancel, { once: true });

    try {
      await this.transport.streamChat!({
        ...request,
        requestId: req.requestId,
        ...(this.pinnedLocalJsonStream ? { pinEndpoint: true, ollamaFigureJson: true } : {}),
      }, {
        signal,
        onChunk: (chunk) => {
          if (aborted || signal?.aborted) return;
          text += chunk;
          opts.onChunk?.(chunk);
        },
        onDone: (info) => {
          if (info?.finishReason) finishReason = info.finishReason;
          responseKind = info?.responseKind;
          usage = info?.usage;
        },
        onError: (error) => {
          streamError = error;
        },
      });
    } catch (error) {
      cancel();
      throw this.wrapError(error);
    } finally {
      signal?.removeEventListener("abort", cancel);
    }

    if (signal?.aborted) {
      throw new AIError("Cancelled", "Cloud stream was cancelled.", {
        code: "cancelled",
        providerId: this.id,
      });
    }
    if (streamError) {
      throw this.wrapError(new Error(streamError));
    }
    return {
      requestId: req.requestId,
      text,
      finishReason,
      responseKind,
      baseModelName: config.model,
      usage: usage
        ? {
            inputTokens: usage.promptTokens,
            outputTokens: usage.completionTokens,
          }
        : undefined,
    };
  }

  private buildMessages(req: AIRequest): LLMMessage[] {
    const messages: LLMMessage[] = [];
    if (req.systemInstruction) {
      messages.push({ role: "system", content: req.systemInstruction });
    }
    if (req.image) {
      const parts: LLMMessageContentPart[] = [
        { type: "text", text: req.text },
        {
          type: "image_url",
          imageUrl: `data:${req.image.mimeType};base64,${req.image.data}`,
        },
      ];
      messages.push({ role: "user", content: parts });
    } else {
      messages.push({ role: "user", content: req.text });
    }
    return messages;
  }

  private raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
    if (!signal) return promise;
    return new Promise<T>((resolve, reject) => {
      const onAbort = () =>
        reject(
          new AIError("Cancelled", "Cloud generation was cancelled.", {
            code: "cancelled",
            providerId: this.id,
          })
        );
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener("abort", onAbort, { once: true });
      promise.then(
        (value) => {
          signal.removeEventListener("abort", onAbort);
          resolve(value);
        },
        (error) => {
          signal.removeEventListener("abort", onAbort);
          reject(error);
        }
      );
    });
  }

  private wrapError(error: unknown): AIError {
    if (error instanceof AIError) return error;
    const message = error instanceof Error ? error.message : String(error);
    if (/cancel|abort/i.test(message)) {
      return new AIError("Cancelled", message, {
        code: "cancelled",
        providerId: this.id,
        cause: error,
      });
    }
    return aiErrorFromCloud(error, { providerId: this.id });
  }
}

/** Forward-compatible cancellation: `llm_cancel_stream` lands with task 1.12. */
async function defaultCancelStream(requestId: string): Promise<void> {
  try {
    await invokeCommand<void>("llm_cancel_stream", { requestId });
  } catch {
    // Command may not exist yet — cancellation then relies on the signal.
  }
}

/**
 * A cloud provider pinned to an explicit, frozen `LLMProviderConfig` snapshot
 * (change fix-learning-agent-model-routing-and-tool-orchestration §3.2).
 *
 * Wire behavior is byte-identical to `CloudProvider`; the only difference is
 * the config source: the snapshot captured at submit, never the live store.
 * Mid-run store edits cannot alter served requests — drift immunity. The id
 * exposes the pinned config (`cloud-llm:<configId>`) for diagnostics.
 */
export class PinnedCloudProvider extends CloudProvider {
  override readonly id: string = `${CLOUD_PROVIDER_ID}:unset`;

  constructor(config: LLMProviderConfig, transport: CloudProviderTransport = {}, pinnedLocalJsonStream = false) {
    // Snapshot the config at construction: later store edits (or mutations of
    // the caller's object) never alter what this instance serves.
    super(transport, { ...config, modelContextWindows: { ...config.modelContextWindows }, apiKey: config.apiKey }, pinnedLocalJsonStream);
    this.id = `${CLOUD_PROVIDER_ID}:${config.id}`;
  }
}

let instance: CloudProvider | null = null;

/** Shared singleton. Tests construct their own with injected transports. */
export function getCloudProvider(): CloudProvider {
  if (!instance) instance = new CloudProvider();
  return instance;
}
