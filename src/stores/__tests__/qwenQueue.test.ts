import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useQueueStore } from "../queueStore";
import { useSettingsStore } from "../settingsStore";
import { getLayaServerStatus, type LayaServerStatus } from "../../api/layaRuntime";
import { contextDecisionRouteKey, setQueueContextGrant } from "../../lib/daqe/queueDecisionContext";
import { decisionModelAvailability, rankQueueWithDecision, DECISION_RERANK_DEBOUNCE_MS } from "../daqeRankingClient";
import { getQueueOrderingMode } from "../queueOrderingSettings";

vi.mock("../documentStore", () => ({ useDocumentStore: { getState: () => ({ documents: [] }) } }));
vi.mock("../collectionStore", () => ({ useCollectionStore: { getState: () => ({ activeCollectionId: null, documentAssignments: {} }) } }));
vi.mock("../../api/layaRuntime", async (importOriginal) => ({
  ...await importOriginal<typeof import("../../api/layaRuntime")>(),
  getLayaServerStatus: vi.fn(),
}));
vi.mock("../daqeRankingClient", async (importOriginal) => ({
  ...await importOriginal<typeof import("../daqeRankingClient")>(),
  decisionModelAvailability: vi.fn(),
  rankQueueWithDecision: vi.fn(),
}));
vi.mock("../queueOrderingSettings", async (importOriginal) => ({
  ...await importOriginal<typeof import("../queueOrderingSettings")>(),
  getQueueOrderingMode: vi.fn(),
}));

const initial = useSettingsStore.getState().settings.daqe;
const running: LayaServerStatus = { variant: "qwen", phase: "running", managed: true, running: true,
  device: "gpu", endpoint: "http://127.0.0.1:8002", detail: null };
const tick = () => vi.advanceTimersByTimeAsync(DECISION_RERANK_DEBOUNCE_MS + 1);
const schedule = () => useQueueStore.getState().scheduleDecisionRerank(initial.knobs);

describe("managed Qwen in the Queue", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(getQueueOrderingMode).mockReturnValue("adaptive");
    vi.mocked(getLayaServerStatus).mockResolvedValue(running);
    vi.mocked(decisionModelAvailability).mockResolvedValue(true);
    vi.mocked(rankQueueWithDecision).mockResolvedValue(null);
    useSettingsStore.getState().updateSettingsCategory("daqe", {
      rankingEnabled: true, decisionModelProviderId: "qwen-rerank", sessionGoal: "Learn optics",
    });
    setQueueContextGrant(contextDecisionRouteKey(useSettingsStore.getState().settings.daqe));
  });

  afterEach(() => {
    const timer = useQueueStore.getState().decisionRerankTimer;
    if (timer) clearTimeout(timer);
    useQueueStore.setState({ decisionRerankTimer: null });
    setQueueContextGrant(null);
    useSettingsStore.getState().updateSettingsCategory("daqe", initial);
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it.each(["gpu", "cpu"] as const)("reranks in the background on %s", async device => {
    vi.mocked(getLayaServerStatus).mockResolvedValue({ ...running, device });
    schedule();
    expect(rankQueueWithDecision).not.toHaveBeenCalled();
    await tick();
    expect(getLayaServerStatus).toHaveBeenCalledWith("qwen");
    expect(rankQueueWithDecision).toHaveBeenCalledWith(initial.knobs,
      { provider: "system-one", baseUrl: "http://127.0.0.1:8002", model: "qwen", allowRemote: false },
      { goal: "Learn optics", focusTags: [] }, null, undefined, "adaptive", true);
  });

  it("does not contact the model before the user grants document context", async () => {
    setQueueContextGrant(null);
    schedule();
    await tick();
    expect(getLayaServerStatus).not.toHaveBeenCalled();
    expect(rankQueueWithDecision).not.toHaveBeenCalled();
  });

  it("does not dispatch to an unmanaged listener or in Strict Manual", async () => {
    vi.mocked(getLayaServerStatus).mockResolvedValue({ ...running, managed: false });
    schedule();
    await tick();
    expect(decisionModelAvailability).not.toHaveBeenCalled();
    vi.mocked(getQueueOrderingMode).mockReturnValue("strict_manual");
    vi.mocked(getLayaServerStatus).mockClear();
    schedule();
    await tick();
    expect(getLayaServerStatus).not.toHaveBeenCalled();
    expect(rankQueueWithDecision).not.toHaveBeenCalled();
  });
});
