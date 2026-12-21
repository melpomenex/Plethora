import { afterEach, expect, it, vi } from "vitest";
import { visualizePassage } from "../passageAI";

const mocks = vi.hoisted(() => ({ stream: vi.fn(), finish: vi.fn() }));
vi.mock("../../../api/documents", () => ({ getDocument: vi.fn(async () => ({ id: "book" })) }));
vi.mock("../../../api/llm", () => ({ streamChatWithLLM: mocks.stream }));
vi.mock("../../privacy/cloudAiDisclosure", () => ({ ensureCloudAiDisclosure: async () => true }));
vi.mock("../providers/cloudProvider", () => ({
  getActiveConversationCloudConfig: () => ({ provider: "openrouter", model: "openrouter/free", maxTokens: 2048 }),
}));
vi.mock("../provider", () => ({
  runAiAction: (routes: { cloud: () => Promise<unknown> }) => routes.cloud(),
}));
vi.mock("../../visuals/three/production", () => ({ finishSpatial: mocks.finish }));

afterEach(() => {
  vi.restoreAllMocks();
  mocks.stream.mockReset();
  mocks.finish.mockReset();
});

it("reports a free model deadline as a draft timeout, not user cancellation", async () => {
  const deadline = new AbortController();
  const timer = vi.spyOn(AbortSignal, "timeout").mockReturnValue(deadline.signal);
  mocks.stream.mockImplementation(async (_request, streamOptions) => {
    deadline.abort(new DOMException("Deadline", "TimeoutError"));
    expect(streamOptions.signal.aborted).toBe(true);
    throw new Error("Stream cancelled");
  });
  const stage = vi.fn();
  await expect(visualizePassage("Synthetic excerpt", { documentId: "book", onVisualStage: stage })).rejects.toMatchObject({
    code: "visualization_draft_timeout",
    message: expect.stringContaining("150 seconds"),
  });
  expect(timer).toHaveBeenCalledWith(150000);
  expect(stage).toHaveBeenCalledExactlyOnceWith("draft");
  expect(mocks.finish).not.toHaveBeenCalled();
});
