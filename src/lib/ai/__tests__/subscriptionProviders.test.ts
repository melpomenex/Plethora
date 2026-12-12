import { beforeEach, describe, expect, it, vi } from "vitest";
import { chatWithLLM, streamChatWithLLM } from "../../../api/llm";
import { useLLMProvidersStore } from "../../../stores/llmProvidersStore";
import { useSettingsStore } from "../../../stores/settingsStore";
import { getActiveCloudConfig, getActiveConversationCloudConfig } from "../providers/cloudProvider";
import { resolveDestination } from "../assistant/turnPolicy";
import { drawWithSubscription } from "../subscriptionProviders";

const native = vi.hoisted(() => ({ invokeCommand: vi.fn(), chatgpt: vi.fn() }));
vi.mock("../../tauri", () => ({ invokeCommand: native.invokeCommand, isTauri: () => true, isNativeMobile: () => false }));
vi.mock("../chatgptPlan", () => ({ completeChatGptPlan: native.chatgpt }));
const messages = [{ role: "user" as const, content: "Why do mirrors reverse left and right?" }];

beforeEach(() => {
  vi.clearAllMocks();
  useSettingsStore.getState().updateSettings({ ai: { ...useSettingsStore.getState().settings.ai, strictLocalOnly: false } });
  useLLMProvidersStore.setState({ providers: [], defaultSubscription: undefined, diagramSubscription: undefined, diagramSubscriptionModel: undefined });
});
describe("subscription inference", () => {
  it("routes a ChatGPT response through the authorized native transport", async () => {
    native.chatgpt.mockResolvedValue({ text: "They reverse depth." });
    await expect(chatWithLLM({ provider: "chatgpt-plan", model: "chosen", apiKey: "never-forward", messages })).resolves.toMatchObject({ content: "They reverse depth." });
    expect(native.chatgpt).toHaveBeenCalledWith("chosen", messages, expect.anything());
    expect(native.invokeCommand).not.toHaveBeenCalled();
  });
  it("uses one official CLI call and emits final text without a key or endpoint", async () => {
    native.invokeCommand.mockResolvedValue({ text: "Text from Copilot." });
    const onChunk = vi.fn();
    await streamChatWithLLM({ provider: "copilot-plan", model: "chosen", apiKey: "never-forward", baseUrl: "http://localhost", messages, requestId: "test" }, { onChunk });
    expect(native.invokeCommand).toHaveBeenCalledExactlyOnceWith("copilot_plan_complete", { model: "chosen", messages, requestId: "test", maxOutputTokens: 2000 });
    expect(onChunk).toHaveBeenCalledExactlyOnceWith("Text from Copilot.");
    expect(resolveDestination({ providerId: "copilot-plan", baseUrl: "http://localhost" }).locality).toBe("remote");
  });
  it("does not retry an exhausted or disconnected plan with another provider", async () => {
    native.invokeCommand.mockRejectedValueOnce(new Error("quota exhausted"));
    await expect(chatWithLLM({ provider: "minimax-plan", model: "MiniMax-M4", messages, requestId: "test" })).rejects.toThrow("quota exhausted");
    expect(native.invokeCommand).toHaveBeenCalledTimes(1);
    expect(native.invokeCommand.mock.calls[0][0]).toBe("minimax_plan_complete");
  });
  it("fails closed for local-only and unsupported image input", async () => {
    useSettingsStore.getState().updateSettings({ ai: { ...useSettingsStore.getState().settings.ai, strictLocalOnly: true } });
    await expect(chatWithLLM({ provider: "chatgpt-plan", model: "chosen", messages })).rejects.toThrow("Strict Local-Only");
    useSettingsStore.getState().updateSettings({ ai: { ...useSettingsStore.getState().settings.ai, strictLocalOnly: false } });
    await expect(chatWithLLM({ provider: "minimax-plan", model: "chosen", messages: [{ role: "user", content: [{ type: "text", text: "cannot silently strip" }] }] })).rejects.toThrow("supports text only");
    expect(native.chatgpt).not.toHaveBeenCalled();
    expect(native.invokeCommand).not.toHaveBeenCalled();
  });
  it("selects the plan only when explicitly marked default", () => {
    useLLMProvidersStore.setState({ providers: [
      { id: "a", provider: "openrouter", apiKey: "example", model: "one", name: "OpenRouter", enabled: true, temperature: 0, maxTokens: 2048 },
      { id: "b", provider: "chatgpt-plan", apiKey: "", model: "two", name: "ChatGPT", enabled: true, temperature: 0, maxTokens: 2048 },
    ] });
    expect(getActiveCloudConfig()?.id).toBe("a");
    useLLMProvidersStore.setState({ defaultSubscription: "chatgpt-plan" });
    expect(getActiveConversationCloudConfig()?.id).toBe("b");
    expect(getActiveCloudConfig()?.id).toBe("a");
  });
  it("labels and sanitizes subscription illustrations", async () => {
    native.invokeCommand.mockResolvedValueOnce({ text: '<svg viewBox="0 0 100 100"><rect x="1" y="1" width="60" height="60"/></svg>' });
    await expect(drawWithSubscription("copilot-plan", "chosen", "A square", "test", new AbortController().signal)).resolves.toContain("Generated with your GitHub Copilot.");
    native.invokeCommand.mockResolvedValueOnce({ text: '<svg viewBox="0 0 100 100"><script>alert(1)</script></svg>' });
    await expect(drawWithSubscription("copilot-plan", "chosen", "A square", "test", new AbortController().signal)).rejects.toThrow("No usable SVG");
  });
});
