import { beforeEach, it, expect, vi } from "vitest";
import { roleId, spatialDefaults } from "./preferences";
import { finishSpatial } from "./production";
import type { AssistantTurnRequest } from "../../ai/assistant/orchestrator";

vi.mock("../../privacy/cloudAiDisclosure", () => ({
  isCloudAiDisclosed: () => true,
  ensureCloudAiDisclosure: async () => true,
}));
const mocks = vi.hoisted(() => ({
  call: vi.fn(),
  preferences: {} as Record<string, unknown>,
  vision: true,
  reviewer: "review",
}));
vi.mock("../../../stores/settingsStore", () => ({
  useSettingsStore: {
    getState: () => ({
      settings: { general: { language: "en" }, ai: { spatial: mocks.preferences } },
    }),
  },
}));
vi.mock("../../../stores/llmProvidersStore", () => ({
  useLLMProvidersStore: {
    getState: () => ({
      providers: [
        {
          provider: "openrouter",
          id: "p",
          model: "cheap",
          enabled: true,
          modelPricing: { [mocks.reviewer]: { imageInput: mocks.vision } },
        },
      ],
    }),
  },
}));
vi.mock("../../../api/llm", () => ({ streamChatWithLLM: mocks.call }));
vi.mock("./capture", () => ({ captureScene: vi.fn(() => "data:image/png;base64,iVBORw0KGgo=") }));
vi.mock("../../privacy/aiEgress", () => ({
  isLocalChat: (c: { provider: string }) => c.provider === "ollama",
}));

const request: AssistantTurnRequest = {
  scope: "chat",
  provider: "openrouter",
  userQuestion: "Build a 3D model of a red marker",
};
beforeEach(() => {
  mocks.vision = true;
  mocks.reviewer = "review";
  mocks.preferences = {
    ...spatialDefaults,
    reviewMode: "automatic",
    hostedReview: true,
    localOnly: false,
    generator: roleId("p", "cheap"),
    critic: roleId("p", "review"),
  };
  mocks.call.mockReset().mockImplementation(async (r, o) => {
    o.onChunk(
      r.model === "cheap"
        ? JSON.stringify({ scene: { title: "Marker", objects: [{ kind: "sphere", id: "a" }] } })
        : JSON.stringify({ verdict: "pass", answerAccurate: true, issues: [] })
    );
    o.onDone({ finishReason: "stop" });
  });
});
it("submits an image only to the configured reviewer and reports missing usage honestly", async () => {
  mocks.preferences.diagnostics = true;
  const answer = await finishSpatial("Explanation", request, true);
  expect(answer).toContain("plethora-3d");
  expect(answer).toContain("? tokens");
  expect(mocks.call.mock.calls.map(([r]) => r.model)).toEqual(["cheap", "review"]);
  expect(typeof mocks.call.mock.calls[0][0].messages[1].content).toBe("string");
  expect(mocks.call.mock.calls[1][0].messages[1].content[1].type).toBe("image_url");
});
it("obeys the call ceiling and explicit negative modality metadata", async () => {
  mocks.preferences.calls = 1;
  await finishSpatial("Explanation", request, true);
  expect(mocks.call).toHaveBeenCalledTimes(1);
  mocks.preferences.calls = 5;
  mocks.vision = false;
  await finishSpatial("Explanation", request, true);
  expect(mocks.call).toHaveBeenCalledTimes(2);
});
it("excludes private, contextual, local-only and text-only turns", async () => {
  for (const change of [
    { sourceContent: "private" },
    { sourceId: "doc" },
    { memoryContent: "hidden" },
    { strictLocalOnly: true },
    { scope: "document" as const },
    { userQuestion: "text only" },
  ]) {
    expect(await finishSpatial("Text", { ...request, ...change }, true)).not.toContain("plethora-");
  }
  expect(mocks.call).not.toHaveBeenCalled();
});
it("retains missing usage reservations and never accepts incomplete output", async () => {
  mocks.preferences.reviewTokens = 1200;
  expect(await finishSpatial("Explanation", request, true)).not.toContain("plethora-3d");
  expect(mocks.call).toHaveBeenCalledTimes(1);
  mocks.preferences.reviewTokens = 6000;
  mocks.call.mockImplementationOnce(async (_, o) => {
    o.onChunk('{"scene":{"title":"Marker","objects":[{"kind":"sphere","id":"a"}]}}');
    o.onDone({ finishReason: "length" });
  });
  expect(await finishSpatial("Explanation", request, true)).not.toContain("plethora-3d");
});
it("never sends a hosted image using generator permission alone", async () => {
  mocks.preferences.hostedReview = false;
  const draft =
    'Marker\n```plethora-3d\n{"scene":{"title":"Marker","objects":[{"kind":"sphere","id":"a"}]}}\n```';
  expect(await finishSpatial(draft, request, true)).not.toContain("plethora-3d");
  expect(mocks.call).not.toHaveBeenCalled();
});
it("checks a second construction from the generator after a rejected first review", async () => {
  mocks.preferences.compete = true;
  mocks.preferences.repair = roleId("p", "repair");
  const draft =
    'Marker\n```plethora-3d\n{"scene":{"title":"Marker","objects":[{"kind":"sphere","id":"a"}]}}\n```';
  for (const reply of [
    { verdict: "repair", answerAccurate: false, issues: ["Marker is missing"] },
    { answer: "New marker", scene: { title: "Marker", objects: [{ kind: "sphere", id: "b" }] } },
  ]) {
    mocks.call.mockImplementationOnce(async (_, o) => {
      o.onChunk(JSON.stringify(reply));
      o.onDone({ finishReason: "stop" });
    });
  }
  const result = await finishSpatial(draft, request, true);
  expect(mocks.call.mock.calls.map(([r]) => r.model)).toEqual(["review", "cheap", "review"]);
  expect(result).toContain("New marker");
  expect(result).toContain("plethora-3d");
});

it("keeps Strict failures distinct and free of provider or question data", async () => {
  const { newAudit } = await import("../science/audit");
  const draft =
    'Marker\n```plethora-3d\n{"scene":{"title":"Marker","objects":[{"kind":"sphere","id":"a"}]}}\n```';
  mocks.preferences.reviewMode = "strict";
  const denied = async (reason: string) => {
    const audit = newAudit();
    const result = await finishSpatial(draft, request, true, audit);
    expect(audit).toMatchObject({ reason, delivery: "withheld" });
    expect(result + JSON.stringify(audit)).not.toMatch(/SECRET|plethora-3d|Marker/);
  };
  mocks.call.mockRejectedValueOnce(Error("SECRET"));
  await denied("provider_failure");
  mocks.call.mockRejectedValueOnce(new DOMException("SECRET", "TimeoutError"));
  await denied("timeout");
  mocks.call.mockImplementationOnce(async (_, o) => {
    o.onChunk("SECRET");
    o.onDone({ finishReason: "stop" });
  });
  await denied("invalid_reviewer_response");
  mocks.vision = false;
  await denied("reviewer_unavailable");
  mocks.vision = true;
  mocks.reviewer = "review";
  mocks.preferences.calls = 1;
  mocks.call.mockImplementationOnce(async (_, o) => {
    o.onChunk(JSON.stringify({ verdict: "repair", issues: ["SECRET"], answerAccurate: false }));
    o.onDone({ finishReason: "stop" });
  });
  await denied("budget_exhausted");
  vi.mocked((await import("./capture")).captureScene).mockImplementationOnce(() => {
    throw Error("SECRET");
  });
  await denied("image_capture_failure");
});

it("reports failed construction even when the scene builder returns prose", async () => {
  const { newAudit } = await import("../science/audit");
  const audit = newAudit();
  mocks.preferences.reviewMode = "strict";
  mocks.call.mockRejectedValueOnce(Error("SECRET"));
  const answer = await finishSpatial("Explanation", request, true, audit);
  expect(audit).toMatchObject({ delivery: "withheld", reason: "provider_failure", images: 0 });
  expect(answer).toContain("The model request failed.");
  expect(answer).not.toContain("SECRET");
});

it("discards approval when hosted permission is revoked during review", async () => {
  const { newAudit } = await import("../science/audit");
  const audit = newAudit();
  mocks.preferences.reviewMode = "strict";
  mocks.call.mockImplementationOnce(async (_, o) => {
    mocks.preferences.hostedReview = false;
    o.onChunk(JSON.stringify({ verdict: "pass", answerAccurate: true, issues: [] }));
    o.onDone({ finishReason: "stop" });
  });
  const draft =
    'Marker\n```plethora-3d\n{"scene":{"title":"Marker","objects":[{"kind":"sphere","id":"a"}]}}\n```';
  expect(await finishSpatial(draft, request, true, audit)).not.toContain("plethora-3d");
  expect(audit).toMatchObject({
    delivery: "withheld",
    reason: "ineligible_context",
    review: "attempted",
    coverage: "unavailable",
  });
});

const marker = 'Marker\n```plethora-3d\n{"scene":{"title":"Marker","objects":[{"kind":"sphere","id":"a"}]}}\n```';

it("re-reviews a diagram on the free image router when the selected free endpoint is down", async () => {
  mocks.reviewer = "example/vision:free";
  mocks.preferences.critic = roleId("p", mocks.reviewer);
  mocks.preferences.reviewMode = "strict";
  mocks.call.mockRejectedValueOnce("OpenAI API error (503 Service Unavailable): {\"secret\":\"private\"}");
  const result = await finishSpatial(marker, request, true);
  expect(result).toContain("plethora-3d");
  expect(mocks.call.mock.calls.map(([r]) => r.model)).toEqual([mocks.reviewer, "openrouter/free"]);
  expect(mocks.call.mock.calls.every(([r]) => r.messages[1].content[1].type === "image_url")).toBe(true);
  expect(result).not.toMatch(/secret|private/);
});

it("does not retry account-wide limits, or downgrade Strict when a free review fails", async () => {
  mocks.reviewer = "example/vision:free";
  mocks.preferences.critic = roleId("p", mocks.reviewer);
  mocks.preferences.reviewMode = "strict";
  mocks.call.mockRejectedValueOnce(Error('OpenAI API error (429 Too Many Requests): {"error":{"metadata":{"limit_source":"openrouter_free_tier_per_minute"}}}'));
  const result = await finishSpatial(marker, request, true);
  expect(result).toMatch(/rate-limited/);
  expect(result).not.toContain("plethora-3d");
  expect(mocks.call).toHaveBeenCalledTimes(1);
});

it("keeps failed calls charged to the budget and never jumps from a paid selection", async () => {
  mocks.reviewer = "example/vision:free";
  mocks.preferences.critic = roleId("p", mocks.reviewer);
  mocks.preferences.reviewTokens = 640;
  mocks.call.mockRejectedValueOnce(Error("openrouter API error (503)."));
  expect(await finishSpatial(marker, request, true)).not.toContain("plethora-3d");
  expect(mocks.call).toHaveBeenCalledTimes(1);
  mocks.reviewer = "example/paid-vision";
  mocks.preferences.critic = roleId("p", mocks.reviewer);
  mocks.preferences.reviewTokens = 4096;
  mocks.call.mockRejectedValueOnce(Error("openrouter API error (503)."));
  expect(await finishSpatial(marker, request, true)).not.toContain("plethora-3d");
  expect(mocks.call).toHaveBeenCalledTimes(2);
});

it("uses the audited mirror pair locally in Automatic even in an existing Ask conversation", async () => {
  const { builtinMirrorAnswer } = await import("./production");
  const req: AssistantTurnRequest = { ...request,
    userQuestion: "Create two mirror-image tetrahedral molecules side by side. Each has a central carbon bonded to hydrogen, fluorine, chlorine and bromine. Maintain approximately 109.47-degree bond angles and correct opposing stereochemistry. The molecules must be non-superimposable through rotation alone.",
    history: [{ role: "assistant", content: "private prior text" }],
  };
  const answer = await builtinMirrorAnswer(req);
  expect(answer).toContain("109.47");
  expect(answer).toContain("plethora-3d");
  expect(answer).not.toContain("private prior text");
  expect(mocks.call).not.toHaveBeenCalled();
  expect(await builtinMirrorAnswer({ ...req, selectionExcerpt: "private" })).toBeUndefined();
  mocks.preferences.reviewMode = "strict";
  expect(await builtinMirrorAnswer(req)).toBeUndefined();
});

it("reviews a selected document passage without turning ordinary document chats into hosted review", async () => {
  const focused = "The diagram should show a red spherical marker.";
  const documentTurn: AssistantTurnRequest = {
    ...request, scope: "document", sourceId: "book-fixture",
    userQuestion: "Visualize the highlighted passage as a clear study diagram.",
  };
  const draft = 'A schematic marker.\n\n```plethora-3d\n{"scene":{"title":"Marker","objects":[{"id":"ball","kind":"sphere"}]}}\n```';
  const checkSource = vi.fn(async () => {});
  expect(await finishSpatial(draft, documentTurn, false, undefined, {
    excerpt: focused, documentId: "book-fixture", hostedAllowed: true, checkSource,
  })).toContain("plethora-3d");
  expect(mocks.call).toHaveBeenCalledTimes(1);
  const reviewRequest = mocks.call.mock.calls[0][0];
  expect(reviewRequest.model).toBe("review");
  expect(JSON.stringify(reviewRequest.messages)).toContain(focused);
  expect(JSON.stringify(reviewRequest.messages)).not.toContain("book-fixture");
  expect(checkSource).toHaveBeenCalledWith(false);

  mocks.call.mockClear();
  await finishSpatial(draft, documentTurn, false);
  expect(mocks.call).not.toHaveBeenCalled();
});

it("keeps private selections off hosted review and never admits them without review in Strict mode", async () => {
  mocks.preferences.reviewMode = "strict";
  const checkSource = vi.fn(async () => {});
  const audit = (await import("../science/audit")).newAudit();
  const result = await finishSpatial(
    'A schematic marker.\n\n```plethora-3d\n{"scene":{"title":"Marker","objects":[{"id":"ball","kind":"sphere"}]}}\n```',
    { ...request, scope: "document", sourceId: "book-fixture", userQuestion: "Visualize the highlighted passage." },
    false, audit, { excerpt: "A red spherical marker.", documentId: "book-fixture", hostedAllowed: false, checkSource }
  );
  expect(result).not.toContain("plethora-3d");
  expect(audit.reason).toBe("passage_review_unavailable");
  expect(mocks.call).not.toHaveBeenCalled();
});

it("routes an explicit JSON plan to the selected OpenRouter model, with at most one repair", async () => {
  mocks.preferences.reviewMode = "deterministic";
  mocks.preferences.generator = roleId("p", "review");
  mocks.call.mockImplementationOnce(async (_, o) => {
    o.onChunk('{"scene":{"not":"a plan"}}');
    o.onDone({ finishReason: "stop" });
  }).mockImplementationOnce(async (_, o) => {
    o.onChunk(JSON.stringify({ plan: [["washer", 1, 2, 0.1]] }));
    o.onDone({ finishReason: "stop" });
  });
  const answer = await finishSpatial("", {
    ...request, model: "cheap", userQuestion: "[scene-plan] Build a 3D washer.",
  }, true);
  expect(answer).toContain("plethora-3d");
  expect(answer).toContain("Experimental JSON plan");
  expect(mocks.call.mock.calls.map(([r]) => r.model)).toEqual(["cheap", "cheap"]);
  expect(mocks.call.mock.calls[1][0].messages[1].content).toContain("Expected a single plan field");
});

it("does not send an explicit JSON plan to a hosted model in local-only mode", async () => {
  mocks.preferences.localOnly = true;
  const answer = await finishSpatial("", {
    ...request, model: "cheap", userQuestion: "[scene-plan] Build a 3D washer.",
  }, true);
  expect(answer).toContain("Experimental JSON plan");
  expect(answer).not.toContain("plethora-3d");
  expect(mocks.call).not.toHaveBeenCalled();
});
