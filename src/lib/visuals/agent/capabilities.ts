import type { AIModelCapabilities } from "../../ai/providers/types";
import { cloudModelSupportsReasoning } from "../../ai/providers/cloudProvider";
import type { LLMProviderConfig } from "../../../stores/llmProvidersStore";
import { supportsVision } from "../../../utils/visionCapability";
import type { ModelVisualCapabilities } from "../types";

export interface ResolveModelVisualCapabilitiesInput {
  provider?: string;
  modelId?: string;
  config?: Partial<LLMProviderConfig>;
  aiCapabilities?: Partial<AIModelCapabilities>;
}

const DEFAULT_CONTEXT_BY_PROVIDER: Record<string, number> = {
  openai: 128_000,
  anthropic: 200_000,
  gemini: 1_000_000,
  deepseek: 65_536,
  openrouter: 128_000,
  minimax: 128_000,
  qwen: 128_000,
  inception: 128_000,
  mercury: 128_000,
  ollama: 8_192,
  custom: 128_000,
  "local-model": 8_192,
  ondevice: 4_096,
};

function normalizeProvider(
  provider: string | undefined,
  modelId: string,
  baseUrl?: string
): string {
  const raw = (provider ?? "").trim().toLowerCase();
  const lowerModel = modelId.toLowerCase();
  const lowerUrl = (baseUrl ?? "").toLowerCase();

  if (lowerUrl.includes("inceptionlabs") || lowerModel.includes("mercury")) {
    return raw || "inception";
  }
  if (raw) return raw;
  if (lowerModel.startsWith("deepseek")) return "deepseek";
  if (lowerModel.startsWith("minimax")) return "minimax";
  if (lowerModel.startsWith("qwen") || lowerModel.startsWith("qwq")) return "qwen";
  if (lowerModel.startsWith("claude")) return "anthropic";
  if (lowerModel.startsWith("gemini")) return "gemini";
  if (lowerModel.startsWith("gpt-") || /^o[134](?:-|$)/.test(lowerModel)) return "openai";
  return "unknown";
}

function detectReasoning(
  provider: string,
  modelId: string,
  input: ResolveModelVisualCapabilitiesInput
): boolean {
  const pricingReasoning = modelId
    ? input.config?.modelPricing?.[modelId]?.reasoning
    : undefined;
  if (typeof pricingReasoning === "boolean") return pricingReasoning;
  if (typeof input.aiCapabilities?.reasoning === "boolean") {
    return input.aiCapabilities.reasoning;
  }
  if (!modelId) return false;
  if (cloudModelSupportsReasoning(modelId)) return true;

  const lower = modelId.toLowerCase();
  if (
    provider === "deepseek" &&
    (lower.includes("reasoner") || lower.includes("r1"))
  ) {
    return true;
  }
  if (
    (provider === "minimax" || lower.includes("minimax")) &&
    (lower.includes("m1") || lower.includes("reasoning") || lower.includes("thinking"))
  ) {
    return true;
  }
  if (
    (provider === "qwen" || lower.includes("qwen") || lower.includes("qwq")) &&
    (lower.includes("qwq") ||
      lower.includes("qwen3") ||
      lower.includes("thinking") ||
      lower.includes("reasoning"))
  ) {
    return true;
  }
  if (
    (provider === "anthropic" || lower.includes("claude")) &&
    (lower.includes("3-7") ||
      lower.includes("3.7") ||
      lower.includes("sonnet-4") ||
      lower.includes("opus-4") ||
      lower.includes("haiku-4"))
  ) {
    return true;
  }
  if (provider === "openai" && /^gpt-5/i.test(lower)) {
    return true;
  }
  return false;
}

function detectVision(
  provider: string,
  modelId: string,
  input: ResolveModelVisualCapabilitiesInput
): boolean {
  if (typeof input.aiCapabilities?.vision === "boolean") {
    if (provider === "ondevice" || provider === "local-model") {
      return input.aiCapabilities.vision;
    }
    if (input.aiCapabilities.vision) return true;
  }
  if (!modelId) return false;

  if (supportsVision(provider, modelId)) return true;

  const lower = modelId.toLowerCase();
  if (provider === "gemini" && !lower.includes("embedding")) {
    return true;
  }
  if (provider === "openai" && (lower.includes("gpt-4.1") || lower.includes("gpt-5"))) {
    return true;
  }
  if (
    lower.includes("-vl") ||
    lower.includes("vl-") ||
    lower.includes("vision") ||
    lower.includes("qwen2-vl") ||
    lower.includes("qwen2.5-vl") ||
    lower.includes("qwen3-vl") ||
    lower.includes("deepseek-vl")
  ) {
    return true;
  }
  return false;
}

function detectNativeToolCalling(
  provider: string,
  modelId: string,
  input: ResolveModelVisualCapabilitiesInput
): boolean {
  if (provider === "ondevice") {
    return input.aiCapabilities?.toolCalling ?? false;
  }

  const lower = modelId.toLowerCase();
  if (provider === "ollama" || provider === "local-model") {
    if (typeof input.aiCapabilities?.toolCalling === "boolean" && input.aiCapabilities.toolCalling) {
      return true;
    }
    return /\b(qwen2\.5|qwen3|llama3\.[123]|mistral|mixtral|command-r|hermes|firefunction)\b/i.test(
      lower
    );
  }

  if (lower.includes("o1-mini") || lower.includes("o1-preview")) {
    return false;
  }

  if (
    provider === "openai" ||
    provider === "anthropic" ||
    provider === "gemini" ||
    provider === "deepseek" ||
    provider === "openrouter" ||
    provider === "minimax" ||
    provider === "qwen" ||
    provider === "inception" ||
    provider === "mercury" ||
    provider === "custom"
  ) {
    return true;
  }

  return input.aiCapabilities?.toolCalling ?? false;
}

function detectStructuredOutput(
  provider: string,
  input: ResolveModelVisualCapabilitiesInput
): boolean {
  if (typeof input.aiCapabilities?.structuredGeneration === "boolean" && input.aiCapabilities.structuredGeneration) {
    return true;
  }
  if (provider === "ondevice") {
    return input.aiCapabilities?.structuredGeneration ?? false;
  }
  return (
    provider === "openai" ||
    provider === "anthropic" ||
    provider === "gemini" ||
    provider === "deepseek" ||
    provider === "openrouter" ||
    provider === "minimax" ||
    provider === "qwen" ||
    provider === "inception" ||
    provider === "mercury" ||
    provider === "ollama" ||
    provider === "custom" ||
    provider === "local-model"
  );
}

function resolveMaxContextTokens(
  provider: string,
  modelId: string,
  input: ResolveModelVisualCapabilitiesInput
): number {
  const perModel = modelId ? input.config?.modelContextWindows?.[modelId] : undefined;
  if (typeof perModel === "number" && perModel > 0) return perModel;

  const pricingCtx = modelId ? input.config?.modelPricing?.[modelId]?.context_length : undefined;
  if (typeof pricingCtx === "number" && pricingCtx > 0) return pricingCtx;

  if (typeof input.config?.contextWindowTokens === "number" && input.config.contextWindowTokens > 0) {
    return input.config.contextWindowTokens;
  }

  if (typeof input.aiCapabilities?.contextTokens === "number" && input.aiCapabilities.contextTokens > 0) {
    return input.aiCapabilities.contextTokens;
  }

  return DEFAULT_CONTEXT_BY_PROVIDER[provider] ?? 8_192;
}

function resolvePreferredTier(params: {
  provider: string;
  reasoning: boolean;
  nativeToolCalling: boolean;
  vision: boolean;
  maxContextTokens: number;
}): 1 | 2 | 3 | 4 {
  const { provider, reasoning, nativeToolCalling, vision, maxContextTokens } = params;

  if (provider === "ondevice" || maxContextTokens < 8_192) {
    return 1;
  }
  if (reasoning && nativeToolCalling && maxContextTokens >= 65_536) {
    return 4;
  }
  if ((reasoning || vision) && maxContextTokens >= 32_768) {
    return 3;
  }
  return 2;
}

/**
 * Dynamically resolves visual agent capabilities from live Plethora provider/model
 * metadata without ever substituting a different or paid provider.
 */
export function resolveModelVisualCapabilities(
  input: ResolveModelVisualCapabilitiesInput
): ModelVisualCapabilities {
  const modelId = (input.modelId ?? input.config?.model ?? "").trim();
  const provider = normalizeProvider(
    input.provider ?? input.config?.provider,
    modelId,
    input.config?.baseUrl
  );

  const reasoning = detectReasoning(provider, modelId, input);
  const vision = detectVision(provider, modelId, input);
  const nativeToolCalling = detectNativeToolCalling(provider, modelId, input);
  const structuredOutput = detectStructuredOutput(provider, input);
  const maxContextTokens = resolveMaxContextTokens(provider, modelId, input);
  const preferredTier = resolvePreferredTier({
    provider,
    reasoning,
    nativeToolCalling,
    vision,
    maxContextTokens,
  });

  return {
    provider,
    modelId,
    reasoning,
    nativeToolCalling,
    structuredOutput,
    vision,
    maxContextTokens,
    preferredTier,
  };
}
