import { beforeEach as beforeProviderTest } from "vitest";
import { setCloudAiDisclosurePresenter } from "../../../privacy/cloudAiDisclosure";

// Exercise the mocked provider after an explicit consent decision.
beforeProviderTest(() => setCloudAiDisclosurePresenter(async () => true));

import { useLLMProvidersStore } from "../../../../stores/llmProvidersStore";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runAssistantTurn, type AssistantTurnRequest } from "../orchestrator";
import { DRAW_MARKER, readIllustrationIntent, trySubscriptionIllustration } from "../subscriptionIllustrations";

const { draw, drawOther, preferences } = vi.hoisted(() => ({
  draw: vi.fn(),
  drawOther: vi.fn(),
  preferences: { automatic: true, local: false },
}));
vi.mock("../../subscriptionProviders", () => ({
  drawWithSubscription: drawOther,
  supportsSubscriptionConnection: () => true,
}));
vi.mock("../../antigravityDiagrams", () => ({
  drawWithAntigravity: draw,
  hasAntigravityDesktop: () => true,
}));
vi.mock("../../../../stores/settingsStore", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../../../stores/settingsStore")>();
  const actual = original.useSettingsStore.getState;
  return {
    ...original,
    useSettingsStore: Object.assign(original.useSettingsStore, {
      getState: () => {
        const state = actual();
        return {
          ...state,
          settings: { ...state.settings, ai: { ...state.settings.ai,
            antigravityDiagramsEnabled: true, antigravityAutomaticDiagramsEnabled: preferences.automatic,
            strictLocalOnly: preferences.local,
          } },
        };
      },
    }),
  };
});

const question = "Why does a straw look bent in water?";
const answer = "Light changes direction as it crosses the air–water boundary.";
const illustration = "Generated with your Google Antigravity plan.\n\n```plethora-svg\n<svg viewBox='0 0 120 120'><path d='M10 10 L60 60 L80 110' fill='none' stroke='black'/></svg>\n```";
type Execute = NonNullable<AssistantTurnRequest["chatExecutor"]>;
function makeTurn(response: string, extra: Partial<AssistantTurnRequest> = {}) {
  const preview = vi.fn();
  const executor = vi.fn<Execute>(async ({ onChunk }) => {
    for (const chunk of [response.slice(0, -8), response.slice(-8)]) onChunk?.(chunk);
    return { content: response };
  });
  const result = runAssistantTurn({
    scope: "chat", provider: "openai", model: "the-configured-model",
    userQuestion: question, subscriptionDiagramQuestion: question,
    onPreview: preview, chatExecutor: executor, ...extra,
  });
  return { result, preview, executor };
}

describe("optional subscription illustration", () => {
  beforeEach(() => {
    preferences.automatic = true;
    preferences.local = false;
    draw.mockReset().mockResolvedValue(illustration);
    drawOther.mockReset().mockResolvedValue("Illustration from the chosen subscription.");
    useLLMProvidersStore.setState({ diagramSubscription: undefined, diagramSubscriptionModel: undefined });
  });

  it("keeps the user's default model and makes no Google draw for a text answer", async () => {
    const turn = makeTurn("Paris.");
    expect((await turn.result).answer).toBe("Paris.");
    expect(turn.executor).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ model: "the-configured-model" }));
    expect(draw).not.toHaveBeenCalled();
  });

  it("appends exactly one illustration and sends only the current raw question", async () => {
    const turn = makeTurn(answer + "\n\n" + DRAW_MARKER, {
      history: [{ role: "user", content: "Private prior message" }],
    });
    expect((await turn.result).answer).toBe(answer + "\n\n" + illustration);
    expect(draw).toHaveBeenCalledExactlyOnceWith(question, expect.any(String), expect.any(AbortSignal));
    expect(turn.preview.mock.calls.flat().join(" ")).not.toContain("plethora-draw");
    expect(turn.executor.mock.calls[0][0].messages[0].content).toContain(DRAW_MARKER);
  });

  it("uses the independently saved diagram provider and never forwards chat history", async () => {
    useLLMProvidersStore.setState({ diagramSubscription: "minimax-plan", diagramSubscriptionModel: "MiniMax-M4" });
    const turn = makeTurn(answer + "\n\n" + DRAW_MARKER, {
      history: [{ role: "user", content: "Private prior message" }],
    });
    expect((await turn.result).answer).toBe(answer + "\n\nIllustration from the chosen subscription.");
    expect(turn.executor).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ model: "the-configured-model" }));
    expect(drawOther).toHaveBeenCalledExactlyOnceWith("minimax-plan", "MiniMax-M4", question, expect.any(String), expect.any(AbortSignal));
    expect(draw).not.toHaveBeenCalled();
  });

  it("does not turn earlier manual permission into automatic consent", async () => {
    preferences.automatic = false;
    const turn = makeTurn(answer);
    await turn.result;
    expect(turn.executor.mock.calls[0][0].messages[0].content).not.toContain(DRAW_MARKER);
    expect(draw).not.toHaveBeenCalled();
  });

  it.each([
    { sourceId: "private-book", sourceContent: "Private excerpt" },
    { selectionExcerpt: "Private excerpt" },
    { userImages: ["data:image/png;base64,AAAA"] },
    { replyQuote: "Private reply" },
    { webSearchContext: "Search results" },
    { subscriptionDiagramQuestion: "Some other transformed question" },
  ])("does not offer Google routing on ineligible turns (%j)", async (extra) => {
    const turn = makeTurn(answer, extra);
    await turn.result;
    expect(turn.executor.mock.calls[0][0].messages[0].content).not.toContain(DRAW_MARKER);
    expect(draw).not.toHaveBeenCalled();
  });

  it("blocks automatic routing under the local-only setting", async () => {
    preferences.local = true;
    const turn = makeTurn(answer);
    await turn.result;
    expect(turn.executor.mock.calls[0][0].messages[0].content).not.toContain(DRAW_MARKER);
    expect(draw).not.toHaveBeenCalled();
  });

  it("preserves an existing inline figure and avoids duplicate illustrations", async () => {
    const native = answer + "\n\n```plethora-svg\n<svg viewBox='0 0 120 120'><path d='M10 10 L60 60 L80 110' fill='none' stroke='black'/></svg>\n```";
    expect((await makeTurn(native + "\n" + DRAW_MARKER).result).answer).toBe(native);
    expect(draw).not.toHaveBeenCalled();
  });

  it("keeps the configured model's answer when the illustrator fails", async () => {
    draw.mockRejectedValueOnce("quota");
    expect((await makeTurn(answer + "\n" + DRAW_MARKER).result).answer).toBe(answer);
    expect(draw).toHaveBeenCalledOnce();
  });

  it("cancels a stalled illustration, returning the text", async () => {
    const request = vi.fn<(question: string, id: string, signal: AbortSignal) => Promise<string>>(async () => new Promise<string>(() => {}));
    await expect(trySubscriptionIllustration(answer, true, question, undefined, () => true, request, 5)).resolves.toBe(answer);
    expect(request.mock.calls[0][2].aborted).toBe(true);
    expect(readIllustrationIntent(answer + "\n[plethora-dra", true).answer).toBe(answer);
  });
});
