import { beforeEach, expect, it, vi } from "vitest";
import { useLLMProvidersStore } from "../../../stores/llmProvidersStore";
import { useSettingsStore } from "../../../stores/settingsStore";
import { runAssistantTurn } from "../assistant/orchestrator";
import { finishSpatial } from "../../visuals/three/production";
import {
  chatGptVisualTarget,
  visualPreferences,
  wasChatGptPreset,
  roleId,
  spatialDefaults,
} from "../../visuals/three/preferences";
import { streamChatWithLLM } from "../../../api/llm";
const native = vi.hoisted(() => vi.fn());
vi.mock("../chatgptPlan", () => ({ completeChatGptPlan: native }));
vi.mock("../../tauri", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../tauri")>()),
  isTauri: () => true,
  isNativeMobile: () => false,
  invokeCommand: vi.fn(async () => null),
}));
vi.mock("../../privacy/cloudAiDisclosure", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../privacy/cloudAiDisclosure")>()),
  ensureCloudAiDisclosure: async () => true,
  isCloudAiDisclosed: () => true,
}));
vi.mock("../../visuals/three/capture", () => ({
  captureScene: () => "data:image/png;base64,iVBORw0KGgo=",
}));
vi.mock("../../visuals/svg/runtime", () => ({
  renderSvgToPng: async () => ({ dataUrl: "data:image/png;base64,iVBORw0KGgo=" }),
}));
const row = {
  id: "plan",
  name: "ChatGPT",
  provider: "chatgpt-plan" as const,
  model: "selected",
  diagramReviewModel: "selected",
  apiKey: "",
  temperature: 0.7,
  maxTokens: 4096,
  enabled: true,
};
const turn = {
  provider: row.provider,
  model: row.model,
  scope: "chat" as const,
  userQuestion: "Build a 3D model of a red marker",
};
const scene = { title: "Marker", objects: [{ kind: "sphere", id: "a" }] };
const draft = "Marker\n```plethora-3d\n" + JSON.stringify({ scene }) + "\n```";
const pass = { verdict: "pass", answerAccurate: true, issues: [] };
function replies(...items: unknown[]) {
  for (const item of items)
    native.mockImplementationOnce(async (_model, _messages, options) => {
      const text = typeof item === "string" ? item : JSON.stringify(item);
      options.onDelta?.(text);
      return { text, usage: { promptTokens: 14, completionTokens: 15 } };
    });
}
beforeEach(() => {
  native.mockReset();
  useSettingsStore.getState().updateSettings({
    ai: {
      ...useSettingsStore.getState().settings.ai,
      strictLocalOnly: false,
      spatial: undefined,
    },
  });
  useLLMProvidersStore.setState({
    providers: [row],
    defaultSubscription: row.provider,
    diagramSubscription: row.provider,
    diagramSubscriptionModel: row.model,
  });
});
it("routes planning, construction, image review, revision and fresh review to the same plan", async () => {
  replies(
    {
      objective: "marker",
      representation: "3d",
      accuracy: "illustrative",
      relationships: [],
      quantities: [],
      requiredObjects: ["a"],
      interactions: [],
      annotations: [],
      views: [],
      assumptions: [],
    },
    { scene },
    { verdict: "repair", answerAccurate: false, issues: ["color"] },
    { answer: "Corrected", scene: { ...scene, objects: [{ kind: "sphere", id: "b" }] } },
    pass
  );
  const result = await finishSpatial("Explanation", turn, true);
  expect(native.mock.calls.map(([id, , options]) => [id, !!options.reviewImage])).toEqual(
    [false, false, true, false, true].map((image) => ["selected", image])
  );
  expect(result).toContain("Corrected");
  expect(result).toContain("plethora-3d");
});
it("uses the same plan for the main answer, automatic illustration and image review", async () => {
  const userQuestion = "Draw an SVG circle";
  replies(
    "Here is a circle.\n[plethora-draw-diagram]",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="40" cy="60" r="12" fill="red"/></svg>',
    pass
  );
  const result = await runAssistantTurn({
    ...turn,
    userQuestion,
    subscriptionDiagramQuestion: userQuestion,
  });
  expect(native.mock.calls.map(([id]) => id)).toEqual(["selected", "selected", "selected"]);
  expect(native.mock.calls[2][2].reviewImage).toContain("data:image/png");
  expect(result.answer).toContain("plethora-svg");
  expect(result.turnDiagnostics?.visual).toMatchObject({ review: "accepted", reportedOutput: 15 });
});
it("does not grant a chat-only selection or another model permission to send images", async () => {
  const state = useLLMProvidersStore.getState();
  expect(chatGptVisualTarget(state, "other")).toBeUndefined();
  useLLMProvidersStore.setState({ providers: [{ ...row, diagramReviewModel: undefined }] });
  expect(await finishSpatial(draft, turn, true)).toContain("plethora-3d");
  expect(native).not.toHaveBeenCalled();
});
it("honors role overrides, policy opt-outs and legacy preset migration", () => {
  const target = roleId(row.id, row.model);
  const prefs = visualPreferences(
    { repair: "custom", localOnly: true, hostedReview: false, reviewMode: "deterministic" },
    target
  );
  expect(prefs).toMatchObject({
    generator: target,
    repair: "custom",
    localOnly: true,
    hostedReview: false,
    reviewMode: "deterministic",
  });
  expect(
    wasChatGptPreset(
      {
        ...spatialDefaults,
        planner: target,
        generator: target,
        repair: target,
        escalation: target,
        localOnly: false,
      },
      target
    )
  ).toBe(true);
  expect(wasChatGptPreset(prefs, target)).toBe(false);
});
it("fails closed for a model declaring text-only support", async () => {
  useLLMProvidersStore.setState({
    providers: [
      { ...row, modelPricing: { selected: { id: "selected", name: "Text", imageInput: false } } },
    ],
  });
  expect(await finishSpatial(draft, turn, true)).not.toContain("plethora-3d");
  expect(native).not.toHaveBeenCalled();
});
it("does not forward arbitrary image messages or remote URLs to the plan", async () => {
  for (const diagramReview of [true, false]) {
    await expect(
      streamChatWithLLM(
        {
          ...turn,
          diagramReview,
          messages: [
            { role: "system", content: "review" },
            {
              role: "user",
              content: [
                { type: "text", text: "evidence" },
                { type: "image_url", imageUrl: "https://example.com/remote.png" },
              ],
            },
          ],
        },
        { onChunk: vi.fn() }
      )
    ).rejects.toThrow();
  }
  expect(native).not.toHaveBeenCalled();
});

it("reviews a fresh configured Ask turn despite display metadata and unused capabilities", async () => {
  const { runConfiguredAssistantTurn } = await import("../assistant/configuredTurn");
  const store = useSettingsStore.getState();
  store.updateSettings({
    ai: {
      ...store.settings.ai,
      memoryEnabled: true,
      spatial: { ...visualPreferences(undefined, roleId(row.id, row.model)), reviewMode: "strict" },
    },
  });
  const input = {
    scope: "chat" as const,
    userQuestion: turn.userQuestion,
    sourceTitle: "Whole Library",
    documentIds: [],
    previousSourceTitle: "Private label",
    previousSourceId: "prior",
    tools: [{ name: "available_only" }],
    history: [{ role: "user" as const, content: "", id: "metadata" }],
  };
  replies(draft, pass);
  const result = await runConfiguredAssistantTurn(input);
  expect(result.turnDiagnostics?.visual).toMatchObject({
    review: "accepted",
    images: 1,
    delivery: "first",
  });
  expect(native.mock.calls[1][2].reviewImage).toMatch(/^data:image\/png;base64,iVBOR/);
  expect(JSON.stringify(native.mock.calls[1][1])).not.toMatch(
    /Whole Library|Private label|available_only/
  );
  for (const context of [
    { webSearchContext: "secret" },
    { documentsForPrivacyCheck: [{ id: "private" }] },
    { memoryContent: "secret" },
    { rollingSummary: "secret" },
    { selectionExcerpt: "secret" },
    { history: [{ role: "assistant" as const, content: "secret" }] },
    { hasAttachments: true },
  ]) {
    native.mockReset();
    replies(draft);
    const blocked = await runConfiguredAssistantTurn({ ...input, ...context });
    expect(blocked.turnDiagnostics?.visual).toMatchObject({
      reason: "ineligible_context",
      images: 0,
      delivery: "withheld",
    });
    expect(native).toHaveBeenCalledTimes(1);
  }
  native.mockReset();
  replies(draft + '\n```tool_calls\n[{"name":"available_only","arguments":{}}]\n```');
  expect((await runConfiguredAssistantTurn(input)).turnDiagnostics?.visual).toMatchObject({
    reason: "ineligible_context",
    images: 0,
  });
  expect(native).toHaveBeenCalledTimes(1);
});

it("protects implicit native memory even when no explicit memory text is supplied", async () => {
  const { standalone } = await import("../../visuals/three/production");
  expect(standalone({ ...turn, provider: "openai", memoryEnabled: true })).toBe(false);
  expect(standalone({ ...turn, memoryEnabled: true })).toBe(true);
});

it("runs the explicit JSON scene plan through the selected ChatGPT account without a normal answer call", async () => {
  replies({ plan: [["sphere", [1, 2, 3], 0.5], ["label", "P"]] }, pass);
  const result = await runAssistantTurn({
    ...turn, userQuestion: "[scene-plan] Build a 3D model of a small labeled bead.",
    memoryEnabled: true,
  });
  expect(result.answer).toMatch(/Experimental JSON plan.*selected/);
  expect(result.answer).toContain("plethora-3d");
  expect(native.mock.calls.map(([model, , options]) => [model, !!options.reviewImage])).toEqual([
    ["selected", false], ["selected", true],
  ]);
  const payload = JSON.stringify(native.mock.calls[0][1]);
  expect(payload).toContain("Adjustable segment");
  expect(payload).not.toContain("MEMORY.md");
});

it("does not invoke the experimental generator for a contextual Ask turn", async () => {
  const result = await runAssistantTurn({
    ...turn, userQuestion: "[scene-plan] Build a 3D preview.", selectionExcerpt: "private passage",
  });
  expect(result.answer).toContain("Start a new Ask chat");
  expect(native).not.toHaveBeenCalled();
});
