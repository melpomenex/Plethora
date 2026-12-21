import { beforeEach, describe, expect, it, vi } from "vitest";
import { chatWithContext, chatWithLLM, streamChatWithContext, streamChatWithLLM } from "../../../api/llm";
import { useLLMProvidersStore } from "../../../stores/llmProvidersStore";
import { useSettingsStore } from "../../../stores/settingsStore";
import { getActiveCloudConfig, getActiveConversationCloudConfig } from "../providers/cloudProvider";
import { resolveDestination } from "../assistant/turnPolicy";
import { drawWithSubscription } from "../subscriptionProviders";

const native = vi.hoisted(() => ({ invokeCommand: vi.fn(), chatgpt: vi.fn() }));
vi.mock("../../tauri", () => ({ invokeCommand: native.invokeCommand, isTauri: () => true, isNativeMobile: () => false }));
vi.mock("../../secureVault", () => ({ vaultGetSecret: async () => null, vaultSetSecret: async () => true }));
vi.mock("../chatgptPlan", () => ({ completeChatGptPlan: native.chatgpt }));
vi.mock("../../privacy/cloudAiDisclosure", () => ({ ensureCloudAiDisclosure: vi.fn().mockResolvedValue(true) }));
const messages = [{ role: "user" as const, content: "Why do mirrors reverse left and right?" }];

beforeEach(() => {
  vi.clearAllMocks();
  useSettingsStore.getState().updateSettings({ ai: { ...useSettingsStore.getState().settings.ai, strictLocalOnly: false } });
  useLLMProvidersStore.setState({ providers: [], defaultProviderId: undefined, defaultSubscription: undefined, diagramSubscription: undefined, diagramSubscriptionModel: undefined });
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
  it("prefers a connected plan for interactive chat without changing background AI routing", () => {
    useLLMProvidersStore.setState({ providers: [
      { id: "a", provider: "openrouter", apiKey: "example", model: "one", name: "OpenRouter", enabled: true, temperature: 0, maxTokens: 2048 },
      { id: "b", provider: "chatgpt-plan", apiKey: "", model: "two", name: "ChatGPT", enabled: true, temperature: 0, maxTokens: 2048 },
    ] });
    expect(getActiveCloudConfig()?.id).toBe("a");
    expect(getActiveConversationCloudConfig()?.id).toBe("b");
    useLLMProvidersStore.setState({ defaultProviderId: "a" });
    expect(getActiveConversationCloudConfig()?.id).toBe("a");
    useLLMProvidersStore.setState({ defaultProviderId: undefined, defaultSubscription: "chatgpt-plan" });
    expect(getActiveConversationCloudConfig()?.id).toBe("b");
    expect(getActiveCloudConfig()?.id).toBe("a");
  });
  it.each(["chatgpt-plan", "copilot-plan", "minimax-plan"] as const)(
    "uses %s with no enabled API provider", (provider) => {
      useLLMProvidersStore.setState({ providers: [
        { id: "disabled", provider: "openrouter", apiKey: "fixture", model: "one", name: "Disabled API", enabled: false, temperature: 0, maxTokens: 2048 },
        { id: "plan-only", provider, apiKey: "", model: "chosen", name: "Connected plan", enabled: true, temperature: 0, maxTokens: 2048 },
      ] });
      expect(getActiveConversationCloudConfig()).toMatchObject({ provider, model: "chosen" });
      expect(getActiveCloudConfig()).toBeNull();
    }
  );
  it("keeps other providers available when OpenRouter is disabled or lacks credentials", () => {
    const row = { id: "router", provider: "openrouter" as const, apiKey: "", model: "one", name: "Router", enabled: true, temperature: 0, maxTokens: 2048 };
    const local = { ...row, id: "local", provider: "ollama" as const, baseUrl: "http://localhost:11434" };
    for (const enabled of [false, true]) {
      useLLMProvidersStore.setState({ providers: [{ ...row, enabled }, local] });
      expect(getActiveConversationCloudConfig()?.id).toBe("local");
    }
  });
  it("persists the explicit choice after rehydration and never swaps an unavailable selection", async () => {
    const plan = { id: "plan", provider: "chatgpt-plan", apiKey: "", model: "luna", name: "ChatGPT", enabled: true, temperature: 0, maxTokens: 2048 } as const;
    const router = { ...plan, id: "router", provider: "openrouter", apiKey: "fixture", model: "example/chat", name: "OpenRouter" } as const;
    useLLMProvidersStore.setState({ providers: [router, plan], defaultProviderId: plan.id, defaultSubscription: plan.provider,
      diagramSubscription: plan.provider, diagramSubscriptionModel: plan.model });
    const snapshot = localStorage.getItem("llm-providers-storage")!;
    useLLMProvidersStore.setState({ providers: [], defaultProviderId: undefined, defaultSubscription: undefined,
      diagramSubscription: undefined, diagramSubscriptionModel: undefined });
    localStorage.setItem("llm-providers-storage", snapshot);
    await useLLMProvidersStore.persist.rehydrate();
    expect(getActiveConversationCloudConfig()?.id).toBe("plan");
    expect(useLLMProvidersStore.getState().diagramSubscriptionModel).toBe("luna");
    useLLMProvidersStore.setState({ providers: [{ ...router, apiKey: "" }, plan], defaultProviderId: "router" });
    expect(getActiveConversationCloudConfig()).toBeNull();
  });
  it("includes document context when streaming through a ChatGPT plan", async () => {
    native.chatgpt.mockResolvedValue({ text: "useradd creates a new user account." });
    const onChunk = vi.fn();
    await streamChatWithContext(
      "chatgpt-plan",
      "chosen",
      messages,
      {
        type: "document",
        scope: "document",
        documentId: "doc-linux",
        content: '<untrusted_source id="doc-linux">\nuseradd on Linux draws defaults from /etc/login.defs\n</untrusted_source>',
      },
      { onChunk },
    );
    expect(native.invokeCommand).not.toHaveBeenCalled();
    expect(native.chatgpt).toHaveBeenCalledTimes(1);
    const forwarded = native.chatgpt.mock.calls[0][1];
    expect(forwarded[0].role).toBe("system");
    expect(forwarded[0].content).toContain("useradd on Linux draws defaults from /etc/login.defs");
    expect(forwarded[0].content).toContain("Document: doc-linux");
    expect(forwarded[0].content).toContain("Answer strictly from the supplied source evidence.");
    expect(forwarded[1]).toEqual(messages[0]);
  });
  it("routes chatWithContext through the subscription provider with selection and content", async () => {
    native.chatgpt.mockResolvedValue({ text: "It reads /etc/login.defs." });
    await expect(
      chatWithContext(
        "chatgpt-plan",
        "chosen",
        messages,
        {
          type: "document",
          scope: "chat",
          documentId: "doc-linux",
          selection: "sudo useradd -D -s /bin/bash",
          content: "Parameters stored in /etc/default/useradd.",
        },
      ),
    ).resolves.toMatchObject({ content: "It reads /etc/login.defs." });
    expect(native.invokeCommand).not.toHaveBeenCalled();
    const forwarded = native.chatgpt.mock.calls[0][1];
    expect(forwarded[0].role).toBe("system");
    expect(forwarded[0].content).toContain("sudo useradd -D -s /bin/bash");
    expect(forwarded[0].content).toContain("Parameters stored in /etc/default/useradd.");
    expect(forwarded[0].content).toContain('<untrusted_source id="selection-context">');
    expect(forwarded[0].content).toContain('<untrusted_source id="active-source">');
  });
  it("does not duplicate selection when already wrapped in context content", async () => {
    native.chatgpt.mockResolvedValue({ text: "Ok." });
    const wrapped = '<untrusted_source id="selection-context">\nselected passage\n</untrusted_source>';
    await chatWithContext(
      "chatgpt-plan",
      "chosen",
      messages,
      {
        type: "document",
        scope: "chat",
        documentId: "doc-linux",
        selection: "selected passage",
        content: wrapped,
      },
    );
    const systemPrompt = native.chatgpt.mock.calls[0][1][0].content;
    expect(systemPrompt.match(/<untrusted_source id="selection-context">/g)).toHaveLength(1);
  });
  it("omits extra context system message when context has no content or selection", async () => {
    native.chatgpt.mockResolvedValue({ text: "General answer." });
    await streamChatWithContext(
      "chatgpt-plan",
      "chosen",
      messages,
      { type: "general", scope: "chat" },
      { onChunk: vi.fn() },
    );
    expect(native.chatgpt.mock.calls[0][1]).toEqual(messages);
  });
  it("labels and sanitizes subscription illustrations", async () => {
    native.invokeCommand.mockResolvedValueOnce({ text: '<svg viewBox="0 0 100 100"><rect x="1" y="1" width="60" height="60"/></svg>' });
    await expect(drawWithSubscription("copilot-plan", "chosen", "A square", "test", new AbortController().signal)).resolves.toContain("Generated with your GitHub Copilot.");
    native.invokeCommand.mockResolvedValueOnce({ text: '<svg viewBox="0 0 100 100"><script>alert(1)</script></svg>' });
    await expect(drawWithSubscription("copilot-plan", "chosen", "A square", "test", new AbortController().signal)).rejects.toThrow("No usable SVG");
  });
});
