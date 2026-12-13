import { ensureCloudAiDisclosure } from "../privacy/cloudAiDisclosure";
import { invokeCommand, isTauri, isNativeMobile } from "../tauri";
import { useSettingsStore } from "../../stores/settingsStore";
import type { LLMRequest, LLMResponse } from "../../api/llm";
import type { SubscriptionProvider } from "../../utils/llmProviderUtils";
import { completeChatGptPlan } from "./chatgptPlan";
import { sanitizeSvg } from "../visuals/svg/sanitizer";

export type SubscriptionModel = { id: string; name: string };
export type SubscriptionStatus = {
  available: boolean;
  connected: boolean;
  planUsageEnabled?: boolean;
  needsReconnect?: boolean;
  keychainRequired?: boolean;
  previewEnabled?: boolean;
  accountLabel?: string;
};
export const SUBSCRIPTION_NAMES: Record<SubscriptionProvider, string> = {
  "chatgpt-plan": "ChatGPT plan",
  "copilot-plan": "GitHub Copilot",
  "minimax-plan": "MiniMax Token Plan",
};

const COMMAND: Record<SubscriptionProvider, string> = {
  "chatgpt-plan": "chatgpt_plan",
  "copilot-plan": "copilot_plan",
  "minimax-plan": "minimax_plan",
};

export function supportsSubscriptionConnection() {
  return isTauri() && !isNativeMobile();
}

export function subscriptionStatus(provider: SubscriptionProvider) {
  return invokeCommand<SubscriptionStatus>(`${COMMAND[provider]}_status`);
}

export function subscriptionSignIn(provider: SubscriptionProvider, key?: string) {
  return provider === "minimax-plan"
    ? invokeCommand<SubscriptionStatus>("minimax_plan_connect", { apiKey: key })
    : invokeCommand<SubscriptionStatus>(`${COMMAND[provider]}_sign_in`);
}

export function subscriptionModels(provider: SubscriptionProvider) {
  return invokeCommand<SubscriptionModel[]>(`${COMMAND[provider]}_models`);
}

export function disconnectSubscription(provider: SubscriptionProvider) {
  return invokeCommand<{ remoteRevoked: boolean }>(`${COMMAND[provider]}_disconnect`);
}

const COPILOT_ERRORS: Record<string, string> = {
  cli_unavailable: "Install a compatible GitHub Copilot CLI, then reconnect in AI Settings.",
  sign_in_required: "Reconnect GitHub Copilot in AI Settings.",
  sign_in_failed: "GitHub Copilot sign-in did not finish. Try again in AI Settings.",
  model_unavailable: "This model is no longer available on your GitHub Copilot plan.",
  unsafe_runtime: "Plethora couldn’t verify that Copilot tools were disabled, so no prompt was sent.",
  timed_out: "GitHub Copilot did not finish in time. No fallback was used.",
  cancelled: "Stopped.",
  busy: "Another GitHub Copilot request is running. Try again when it finishes.",
};

export function subscriptionFailure(provider: SubscriptionProvider, error: unknown): Error {
  if (error instanceof DOMException && error.name === "AbortError") return error;
  if (provider === "chatgpt-plan" && error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return Object.assign(new Error(error.message), { ...error });
  }
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (provider === "copilot-plan" && COPILOT_ERRORS[message]) return new Error(COPILOT_ERRORS[message]);
  if (message && message.length <= 240 && (provider !== "copilot-plan" || error instanceof Error)) {
    return error instanceof Error ? error : new Error(message);
  }
  return new Error(`Couldn’t complete the request with ${SUBSCRIPTION_NAMES[provider]}. Check plan access in AI Settings. No fallback was used.`);
}

/** Never send a subscription payload to the API-key or browser transport. */
export async function completeWithSubscription(provider: SubscriptionProvider, request: LLMRequest, signal?: AbortSignal, onDelta?: (text: string) => void, purpose?: string): Promise<LLMResponse> {
  if (!supportsSubscriptionConnection()) throw new Error("Subscription connections require the desktop app.");
  if (useSettingsStore.getState().settings.ai.strictLocalOnly) throw new Error("Strict Local-Only AI blocks this subscription.");
  if (signal?.aborted) throw new DOMException("Stopped.", "AbortError");
  const messages = request.messages.map(({ role, content }) => {
    if (typeof content !== "string" || !["system", "user", "assistant"].includes(role)) {
      throw new Error("This subscription connection supports text only.");
    }
    return { role: role as "system" | "user" | "assistant", content };
  });
  const model = request.model;
  if (!model) throw new Error("Choose a subscription model in AI Settings.");
  if (!await ensureCloudAiDisclosure({ featureClass: "ai_actions", provider, model, signal, purpose })) {
    throw new Error("Subscription AI permission required.");
  }
  if (provider === "chatgpt-plan") {
    const { text } = await completeChatGptPlan(model, messages, { signal, onDelta }).catch(error => { throw subscriptionFailure(provider, error); });
    if (!text?.trim()) throw new Error("The subscription provider returned no text.");
    return { content: text, responseKind: "final-text" };
  }
  const requestId = request.requestId || crypto.randomUUID();
  const requested = request.maxTokens ?? request.policy?.maxOutputTokens ?? 2000;
  const maxOutputTokens = Number.isFinite(requested) ? Math.max(1, Math.min(16_384, Math.floor(requested))) : 2000;
  const abort = () => { void invokeCommand(`${COMMAND[provider]}_cancel`, { requestId }).catch(() => {}); };
  signal?.addEventListener("abort", abort, { once: true });
  try {
    const { text } = await invokeCommand<{ text: string }>(`${COMMAND[provider]}_complete`, {
      model, messages, requestId,
      maxOutputTokens,
    });
    if (signal?.aborted) throw new DOMException("Stopped.", "AbortError");
    if (!text?.trim()) throw new Error("The subscription provider returned no text.");
    onDelta?.(text);
    return { content: text, responseKind: "final-text" };
  } catch (error) {
    throw subscriptionFailure(provider, error);
  } finally {
    signal?.removeEventListener("abort", abort);
  }
}

export async function drawWithSubscription(provider: SubscriptionProvider, model: string, question: string, requestId: string, signal: AbortSignal) {
  const response = await completeWithSubscription(provider, {
    provider, model, requestId, maxTokens: 4500,
    messages: [
      { role: "system", content: "Draw a single accurate educational diagram. Return only a fenced svg block with a viewBox, readable labels, and no external resources, scripts, or tools. Use contrasting labels and strokes; if drawing light marks, include an explicit solid dark background." },
      { role: "user", content: question },
    ],
  }, signal, undefined, "automatic diagram");
  const raw = response.content.trim();
  const svg = raw.match(/^\x60\x60\x60(?:plethora-svg|svg)\s*\n([\s\S]+)\n\s*\x60\x60\x60$/i)?.[1] ?? raw;
  const checked = sanitizeSvg(svg);
  if (!checked.valid || !checked.sanitizedSvg) throw new Error("No usable SVG.");
  return `Generated with your ${SUBSCRIPTION_NAMES[provider]}.\n\n\x60\x60\x60plethora-svg\n${checked.sanitizedSvg}\n\x60\x60\x60`;
}
