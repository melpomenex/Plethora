export type SubscriptionProvider = "chatgpt-plan" | "copilot-plan" | "minimax-plan";

export function isSubscriptionProvider(provider: string): provider is SubscriptionProvider {
  return provider === "chatgpt-plan" || provider === "copilot-plan" || provider === "minimax-plan";
}

export type ApiKeyLLMProvider =
  | "openai"
  | "anthropic"
  | "gemini"
  | "deepseek"
  | "ollama"
  | "openrouter"
  | "custom";

export type ConfiguredLLMProvider = ApiKeyLLMProvider | SubscriptionProvider;

const LOCAL_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "[::1]",
  "host.docker.internal",
]);

export function isLocalBaseUrl(baseUrl?: string | null): boolean {
  if (!baseUrl) return false;

  try {
    const url = new URL(baseUrl);
    const hostname = url.hostname.trim().toLowerCase();
    return LOCAL_HOSTS.has(hostname) || hostname.endsWith(".local");
  } catch {
    return false;
  }
}

export function isValidHttpBaseUrl(baseUrl?: string | null): boolean {
  if (!baseUrl?.trim()) return false;
  try {
    const url = new URL(baseUrl.trim());
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname.trim());
  } catch {
    return false;
  }
}

/**
 * Normalize an OpenAI-compatible base URL: trims whitespace/trailing slashes
 * and strips accidentally pasted endpoint paths like `/chat/completions` or `/models`.
 */
export function normalizeOpenAICompatibleBaseUrl(baseUrl?: string | null): string {
  let normalized = (baseUrl ?? "").trim().replace(/\/+$/, "");
  for (const suffix of ["/chat/completions", "/models"]) {
    if (normalized.toLowerCase().endsWith(suffix)) {
      normalized = normalized.slice(0, -suffix.length).replace(/\/+$/, "");
    }
  }
  return normalized;
}

export function providerAllowsKeylessAccess(
  provider: ConfiguredLLMProvider,
  baseUrl?: string | null
): boolean {
  return (
    provider === "ollama" ||
    provider === "custom" ||
    (provider === "openai" && isLocalBaseUrl(baseUrl))
  );
}

export function providerRequiresApiKey(
  provider: ConfiguredLLMProvider,
  baseUrl?: string | null
): boolean {
  return !isSubscriptionProvider(provider) && !providerAllowsKeylessAccess(provider, baseUrl);
}
