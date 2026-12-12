import { useSyncExternalStore } from "react";
import { invokeCommand } from "../tauri";
import { hasAntigravityDesktop } from "./antigravityDiagrams";

const CHAT_KEY = "plethora-antigravity-chat-enabled";
const CHAT_EVENT = "plethora-antigravity-chat-changed";
const CHAT_PREFERENCES_KEY = "plethora-antigravity-chat-preferences";
export function antigravityChatEnabled(): boolean {
  try { return localStorage.getItem(CHAT_KEY) === "1"; } catch { return false; }
}
export function setAntigravityChatEnabled(enabled: boolean) {
  if (enabled) localStorage.setItem(CHAT_KEY, "1");
  else localStorage.removeItem(CHAT_KEY);
  window.dispatchEvent(new Event(CHAT_EVENT));
}
function subscribe(listener: () => void) {
  window.addEventListener(CHAT_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHAT_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}
export function useAntigravityChatEnabled() {
  return useSyncExternalStore(subscribe, antigravityChatEnabled, () => false);
}
export type AntigravityChatOption = { value: string; label: string };
export type AntigravityChatState = {
  id: string;
  models: AntigravityChatOption[];
  model: string;
  efforts: AntigravityChatOption[];
  effort?: string | null;
};
export function startAntigravityChat() {
  return invokeCommand<AntigravityChatState>("antigravity_chat_start");
}
export function configureAntigravityChat(id: string, option: "model" | "thought_level", value: string) {
  return invokeCommand<AntigravityChatState>("antigravity_chat_configure", { id, option, value });
}
export function sendAntigravityChat(id: string, text: string) {
  return invokeCommand<{ answer: string }>("antigravity_chat_send", { id, text });
}
export function stopAntigravityChat(id: string) {
  return invokeCommand("antigravity_chat_stop", { id });
}
function preferredChatModel(): { model?: string; effort?: string } {
  try {
    const parsed = JSON.parse(localStorage.getItem(CHAT_PREFERENCES_KEY) ?? "{}");
    return {
      model: typeof parsed?.model === "string" ? parsed.model : undefined,
      effort: typeof parsed?.effort === "string" ? parsed.effort : undefined,
    };
  } catch { return {}; }
}
export function rememberAntigravityChatChoices(state: AntigravityChatState) {
  try { localStorage.setItem(CHAT_PREFERENCES_KEY, JSON.stringify({ model: state.model, effort: state.effort })); }
  catch { /* Preference is optional; the live selection still works. */ }
}
export async function restoreAntigravityChatChoices(state: AntigravityChatState, stillOpen: () => boolean) {
  const preferred = preferredChatModel();
  if (stillOpen() && preferred.model && state.model !== preferred.model && state.models.some(m => m.value === preferred.model)) {
    state = await configureAntigravityChat(state.id, "model", preferred.model);
  }
  if (stillOpen() && preferred.effort && state.effort !== preferred.effort && state.efforts.some(m => m.value === preferred.effort)) {
    state = await configureAntigravityChat(state.id, "thought_level", preferred.effort);
  }
  return state;
}

export function supportsAntigravityChat() {
  return import.meta.env.VITE_PLETHORA_ANTIGRAVITY_CHAT_PREVIEW === "1" &&
    typeof navigator !== "undefined" && /Linux/i.test(navigator.userAgent) && hasAntigravityDesktop();
}

export const MAX_ANTIGRAVITY_CHAT_INPUT_BYTES = 16_384;
export function antigravityChatError(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const messages: Record<string, string> = {
    antigravity_chat_unqualified: "Antigravity chat isn’t enabled in this build.",
  unsupported: "Antigravity chat requires the supported Linux desktop sandbox.",
  antigravity_chat_billing: "Turn off extra-credit spending and use your personal Gemini plan in Antigravity, then try again.",
  antigravity_chat_too_large: "The visible reply exceeded Plethora’s display limit. Ask for a shorter answer.",
  antigravity_chat_isolation: "Plethora couldn’t start Antigravity in its protected Linux session.",
  antigravity_chat_protocol: "This Antigravity CLI couldn’t open a supported chat session. Update the official CLI and try again.",
  antigravity_chat_timeout: "Antigravity didn’t finish in time. Start a new session to try again.",
  antigravity_chat_tools_denied: "This session doesn’t use tools or files. Try asking a question that only needs text.",
  antigravity_chat_locked: "Start a new Antigravity chat to change the active model or thinking level.",
  antigravity_chat_text_only: "Antigravity chat takes ordinary text, not CLI commands. Shorten the message if needed.",
  antigravity_chat_no_models: "No supported Gemini model is available for this Antigravity session.",
  antigravity_chat_unconfirmed_option: "Antigravity couldn't confirm that model or thinking level. Choose an available option.",
  antigravity_chat_incomplete: "Antigravity ended the turn without a complete answer.",
  antigravity_chat_closed: "This Antigravity session has ended. Open a new session to continue.",
    missing: "Install the official Antigravity CLI and sign in with your Google account.",
    billing_mode: "Switch Antigravity to your Google plan with extra-credit spending off, then retry.",
    quota: "The Gemini quota available to Antigravity has run out. No paid fallback was used.",
    plan_unverified: "Couldn’t verify your Gemini plan quota. Check the official CLI and try again.",
    sign_in: "Sign in through the official Antigravity CLI, then try again.",
    startup_extensions: "Antigravity couldn’t isolate this session’s startup extensions.",
    invalid_prompt: "Enter a shorter, nonempty message.",
    busy: "An Antigravity session is already working. Wait or end the current session.",
    timed_out: "Antigravity didn’t finish in time. Start a new session to try again.",
    timeout: "Antigravity didn’t finish in time. Start a new session to try again.",
    model_unavailable: "This choice isn’t available in the current Antigravity session.",
    output_limit: "The visible reply exceeded Plethora’s display limit. Ask for a shorter answer.",
    cancelled: "Antigravity was stopped.",
  };
  return Object.entries(messages).find(([key]) => message === key || message.endsWith(": " + key))?.[1] ??
    "Couldn’t continue this Antigravity session. Try a new session. No fallback was used.";
}
