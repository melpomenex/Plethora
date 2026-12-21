import { daqueHttpProviderFor } from "../../api/ai";
import type { DecisionProviderConfig } from "../../stores/daqeRankingClient";
import type { useSettingsStore } from "../../stores/settingsStore";
import { LAYA_DEFAULT_BASE_URL, LAYA_VEGA_BASE_URL, LAYA_VEGA_PROVIDER_ID, QWEN_RERANK_BASE_URL, QWEN_RERANK_PROVIDER_ID } from "./decisionModelOptions";

type DaqeSettings = ReturnType<typeof useSettingsStore.getState>["settings"]["daqe"];

export function queueDecisionConfig(daqe: DaqeSettings): DecisionProviderConfig | null {
  const providerId = daqe.decisionModelProviderId;
  if (!providerId) return null;
  if (providerId === QWEN_RERANK_PROVIDER_ID) {
    return { provider: "system-one", baseUrl: QWEN_RERANK_BASE_URL, model: "qwen", allowRemote: false };
  }
  if (providerId === LAYA_VEGA_PROVIDER_ID) {
    return { provider: "system-one", baseUrl: LAYA_VEGA_BASE_URL, model: "vega", allowRemote: false };
  }
  const provider = daqueHttpProviderFor(providerId);
  if (!provider) return null;
  const model =
    providerId === "clef" ? daqe.clefDecisionModelId :
    providerId === "openai-decisions" ? daqe.openaiDecisionModelId :
    providerId === "gemini-decisions" ? daqe.geminiDecisionModelId :
    providerId === "openrouter-decisions" ? daqe.openrouterDecisionModelId :
    providerId === "laya" ? "typed-decisions" : undefined;
  const useCustomEndpoint = provider === "system-one" || provider === "jev";
  return {
    provider,
    // A saved local/custom URL must never hijack a different hosted preset.
    baseUrl: (useCustomEndpoint ? daqe.decisionEngine?.baseUrl?.trim() : undefined) ||
      (provider === "system-one" ? LAYA_DEFAULT_BASE_URL : undefined),
    model: model ?? (provider === "system-one" ? daqe.decisionEngine?.model?.trim() || undefined : undefined),
    cloudflareAccountId: daqe.cloudflareAccountId,
    allowRemote: daqe.allowRemoteDecisionModel,
    timeoutMs: daqe.decisionEngine?.timeoutMs,
  };
}

/** Every non-loopback decision route is treated as off-device, including private LANs. */
export function isOnDeviceDecisionRoute(route: DecisionProviderConfig): boolean {
  if (route.provider !== "system-one" || !route.baseUrl) return false;
  try {
    const url = new URL(route.baseUrl);
    return /^(http|https):$/.test(url.protocol) &&
      (/^127(?:\.\d{1,3}){3}$/.test(url.hostname) || url.hostname === "[::1]" || url.hostname === "localhost");
  } catch { return false; }
}

export function canUseContextDecisionRoute(route: DecisionProviderConfig, strictLocalOnly: boolean): boolean {
  if (route.baseUrl) {
    try {
      const url = new URL(route.baseUrl);
      if (url.username || url.password || url.search || url.hash) return false;
      if (isOnDeviceDecisionRoute(route)) return true;
      if (url.protocol !== "https:") return false;
    } catch { return false; }
  }
  return !strictLocalOnly && route.allowRemote;
}

export function contextDecisionRouteKey(daqe: DaqeSettings): string | null {
  const configured = queueDecisionConfig(daqe);
  if (!configured) return null;
  return JSON.stringify([daqe.decisionModelProviderId, configured.provider, configured.baseUrl,
    configured.model, configured.cloudflareAccountId]);
}

// Session-only. Never imported, persisted, or synced as a library setting.
let grant: { key: string } | null = null;
const subscribers = new Set<() => void>();
export function getQueueContextGrant() { return grant; }
export function subscribeQueueContextGrant(listener: () => void) {
  subscribers.add(listener);
  return () => { subscribers.delete(listener); };
}
export function setQueueContextGrant(key: string | null) {
  grant = key === null ? null : { key };
  for (const notify of subscribers) notify();
}
