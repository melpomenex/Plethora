import type { LLMResponse } from "../../api/llm";
import { Channel, invoke } from "@tauri-apps/api/core";

export interface ChatGptPlanStatus {
  available: boolean;
  connected: boolean;
  planUsageEnabled: boolean;
  needsReconnect: boolean;
  keychainRequired?: boolean;
  accountLabel?: string | null;
}

export interface ChatGptPlanModel {
  id: string;
  name: string;
}

export interface ChatGptPlanMessage {
  role: "system" | "developer" | "user" | "assistant";
  content: string;
}

export const getChatGptPlanStatus = () =>
  invoke<ChatGptPlanStatus>("chatgpt_plan_status");
export const signInChatGptPlan = () =>
  invoke<ChatGptPlanStatus>("chatgpt_plan_sign_in");
export const disconnectChatGptPlan = () =>
  invoke<{ remoteRevoked: boolean }>("chatgpt_plan_disconnect");
export const listChatGptPlanModels = () =>
  invoke<ChatGptPlanModel[]>("chatgpt_plan_models");

export async function completeChatGptPlan(
  model: string,
  messages: ChatGptPlanMessage[],
  options: { reviewImage?: string; figureImage?: string; signal?: AbortSignal; onDelta?: (delta: string) => void } = {},
): Promise<{ text: string; usage?: LLMResponse["usage"] }> {
  const signal = options.signal;
  signal?.throwIfAborted();
  const operationId = globalThis.crypto.randomUUID();
  const events = new Channel<string>(options.onDelta);
  const cancel = () => {
    void invoke("chatgpt_plan_cancel", { operationId }).catch(() => {});
  };
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    const result = await invoke<{ text: string; usage?: LLMResponse["usage"] }>("chatgpt_plan_complete", {
      model, messages, operationId, events, reviewImage: options.reviewImage,
      ...(options.figureImage ? { figureImage: options.figureImage } : {}), streamDeltas: Boolean(options.onDelta),
    });
    signal?.throwIfAborted();
    return result;
  } catch (error) {
    signal?.throwIfAborted();
    throw error;
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
}
