import { beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import {
  completeChatGptPlan,
  disconnectChatGptPlan,
  getChatGptPlanStatus,
  listChatGptPlanModels,
  signInChatGptPlan,
} from "../chatgptPlan";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
  Channel: class Channel<T> {
    constructor(public onmessage: (delta: T) => void) {}
  },
}));

const mockInvoke = vi.mocked(invoke);
const messages = [{ role: "user", content: "How does a prism work?" }] as const;

beforeEach(() => {
  mockInvoke.mockReset();
});

describe("ChatGPT plan native bridge", () => {
  it("uses only native account commands for setup and model discovery", async () => {
    mockInvoke.mockResolvedValueOnce({ available: true, connected: false });
    mockInvoke.mockResolvedValueOnce({ available: true, connected: true, planUsageEnabled: true });
    mockInvoke.mockResolvedValueOnce([{ id: "gpt-example", name: "Example" }]);
    mockInvoke.mockResolvedValueOnce({ remoteRevoked: true });
    await expect(getChatGptPlanStatus()).resolves.toMatchObject({ connected: false });
    await expect(signInChatGptPlan()).resolves.toMatchObject({ planUsageEnabled: true });
    await expect(listChatGptPlanModels()).resolves.toEqual([{ id: "gpt-example", name: "Example" }]);
    await expect(disconnectChatGptPlan()).resolves.toEqual({ remoteRevoked: true });
    expect(mockInvoke.mock.calls.map(([name]) => name)).toEqual([
      "chatgpt_plan_status", "chatgpt_plan_sign_in", "chatgpt_plan_models", "chatgpt_plan_disconnect",
    ]);
  });

  it("passes a visible delta and never includes credentials or another provider", async () => {
    const onDelta = vi.fn();
    mockInvoke.mockImplementation(async (_name, args) => {
      (args as { events: { onmessage: (delta: string) => void } }).events.onmessage("A prism refracts light.");
      return { text: "A prism refracts light." };
    });
    await expect(completeChatGptPlan("gpt-example", [...messages], { onDelta }))
      .resolves.toEqual({ text: "A prism refracts light." });
    expect(onDelta).toHaveBeenCalledWith("A prism refracts light.");
    expect(mockInvoke).toHaveBeenCalledWith("chatgpt_plan_complete", {
      model: "gpt-example", messages, operationId: expect.any(String), events: expect.anything(), streamDeltas: true,
    });
    expect(mockInvoke).toHaveBeenCalledOnce();
  });

  it("propagates provider quota without an API-key fallback", async () => {
    const error = { code: "plan_limit", status: 429 };
    mockInvoke.mockRejectedValueOnce(error);
    await expect(completeChatGptPlan("gpt-example", [...messages])).rejects.toBe(error);
    expect(mockInvoke).toHaveBeenCalledOnce();
  });

  it("doesn't invoke when already cancelled, and cancels its own in-flight operation", async () => {
    const controller = new AbortController();
    mockInvoke.mockImplementation(async (command, args) => {
      if (command === "chatgpt_plan_complete") {
        controller.abort();
        expect(mockInvoke).toHaveBeenCalledWith("chatgpt_plan_cancel", {
          operationId: (args as { operationId: string }).operationId,
        });
        return { text: "Late response" };
      }
      return undefined;
    });
    await expect(completeChatGptPlan("gpt-example", [...messages], { signal: controller.signal }))
      .rejects.toMatchObject({ name: "AbortError" });
    await expect(completeChatGptPlan("gpt-example", [...messages], { signal: controller.signal }))
      .rejects.toMatchObject({ name: "AbortError" });
    expect(mockInvoke).toHaveBeenCalledTimes(2);
  });
});
