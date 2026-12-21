import type { VisualReason } from "../science/audit";

export const FREE_VISION_ROUTE = "openrouter/free";

type DiagramProvider = {
  provider: string;
  baseUrl?: string;
  model: string;
  modelPricing?: Record<string, unknown>;
};
export function officialOpenRouter(row: Pick<DiagramProvider, "provider" | "baseUrl">) {
  return row.provider === "openrouter" &&
    (!row.baseUrl || /^https:\/\/openrouter\.ai\/api\/v1\/?$/.test(row.baseUrl));
}
export function diagramModelIds(row: DiagramProvider) {
  return [...new Set([
    row.model,
    ...Object.keys(row.modelPricing ?? {}),
    ...(officialOpenRouter(row) ? [FREE_VISION_ROUTE] : []),
  ])].filter(Boolean);
}

// Consume status and allowlisted machine metadata only. Never show provider bodies.
export function openRouterReviewFailure(error: unknown): {
  reason: VisualReason;
  fallback: boolean;
} | undefined {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const match = /^(?:OpenAI|openrouter) API error \((\d{3})(?: [^)]*)?\)(?:[:.]\s*)?(.*)$/is.exec(message);
  if (!match) return;
  const status = Number(match[1]);
  let limitSource: unknown;
  let endpointMissing = false;
  if (match[2].length <= 16384) {
    try {
      const detail = JSON.parse(match[2])?.error;
      limitSource = detail?.metadata?.limit_source;
      endpointMissing = typeof detail?.message === "string" &&
        /no endpoints? found (?:that support|for).{0,100}(?:image|vision|multimodal)/i.test(detail.message);
    } catch { /* no detail */ }
  }
  if (status === 429) return {
    reason: "provider_rate_limited",
    fallback: limitSource === "upstream_provider_shared_pool",
  };
  if ([401, 402, 403].includes(status)) return { reason: "provider_access_denied", fallback: false };
  if ([404, 502, 503].includes(status)) return { reason: "provider_no_route", fallback: true };
  if (status === 400) return { reason: "reviewer_unavailable", fallback: endpointMissing };
}
