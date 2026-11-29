import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LearningActivity, SessionStageKind, SessionTimingPolicy } from "../../../types/learningActivity";
import { LEARNING_SESSION_STORAGE_KEY, useLearningSessionStore } from "../../../stores/learningSessionStore";
import { useTabsStore } from "../../../stores/tabsStore";
import { learningEventBus } from "../../learning-events/learningEventBus";
import { GuidedSessionController, useGuidedSessionClock } from "../guidedSessionController";
import { filterSessionQueue, type SessionSurfaceContext } from "../sessionSurfaces";
import { activeInterval, redistributeSessionTime } from "../sessionTiming";
import type { QueueItem } from "../../../types/queue";

function stage(id: string, kind: SessionStageKind, seconds: number | null): LearningActivity {
  return {
    id, title: id, activityType: kind === "review" ? "flashcard_review" : "source_reading",
    status: "pending", dedupeKey: id, sourceReferences: [],
    conceptReferences: [], goalReferences: [], estimatedMinutes: 10,
    priorityMetadata: { score: 0.5 }, prerequisiteRequirements: [],
    recommendationReason: "Scheduled by local DAQE", capabilityRequirements: { required: [], optional: [] },
    resumeState: null, completionPolicy: { mode: "explicit" },
    isLocalOnly: false, isAiExcluded: false, examIsolated: false,
    block: { kind, allocatedSeconds: seconds },
  };
}

function harness(policy: SessionTimingPolicy, activities: LearningActivity[], budget: number | null = 60) {
  let time = 0;
  let wallTime = 20_000;
  const stop = vi.fn(async (_close: boolean) => {});
  const contexts = new Map<string, SessionSurfaceContext>();
  const launch = vi.fn(async (activity: LearningActivity, context: SessionSurfaceContext) => {
    contexts.set(activity.id, context);
    useTabsStore.setState({ activeTabHistory: [activity.id] });
    return { status: "opened" as const, surface: { tabId: activity.id, stop } };
  });
  const controller = new GuidedSessionController(() => ({ monotonicMs: time, wallMs: wallTime }), launch);
  useLearningSessionStore.getState().startNewSession({ timingPolicy: policy, activities, timeBudgetMinutes: budget });
  return {
    controller, launch, stop, contexts,
    session: () => useLearningSessionStore.getState().activeSession!,
    advance(seconds: number, interaction = false) {
      for (let offset = 0; offset < seconds; offset += 1) {
        time += 1000;
        wallTime += 1000;
        if (interaction) controller.interact();
        else controller.tick();
      }
    },
    jump(ms: number, wallDelta = ms) { time += ms; wallTime += wallDelta; controller.tick(); },
  };
}

describe("guided session execution", () => {
  beforeEach(() => {
    useLearningSessionStore.setState({ activeSession: null, sessionHistory: [] });
    useGuidedSessionClock.setState({ sessionId: null, phase: "ready", examOpen: false, notice: null });
    localStorage.removeItem(LEARNING_SESSION_STORAGE_KEY);
  });

  it("serializes Strict review expiry, preserves a concurrent rating and hands off to incremental reading", async () => {
    const h = harness("strict", [stage("review", "review", 1800), stage("reading", "reading", 1800)]);
    const events: string[] = [];
    const detach = learningEventBus.subscribe(null, event => { events.push(event.eventType); });
    await h.controller.open();
    let finishCommit!: () => void;
    h.stop.mockImplementationOnce(() => new Promise(resolve => { finishCommit = resolve; }));
    h.advance(1800, true);
    const review = h.contexts.get("review")!;
    expect(review.canInteract()).toBe(false);
    expect(review.canPresentNext()).toBe(false);
    review.onRating("committed-at-boundary", true);
    await vi.waitFor(() => expect(h.stop).toHaveBeenCalledTimes(1));
    await Promise.all([h.controller.open(), h.controller.end("finished")]);
    expect(h.launch).toHaveBeenCalledTimes(1);
    finishCommit();
    await vi.waitFor(() => expect(h.session().activities[1].status).toBe("in_progress"));
    expect(h.session().activities[0]).toMatchObject({
      activeSeconds: 1800, block: { outcome: "activity_time", reviewedCardIds: ["committed-at-boundary"] },
    });
    expect(useGuidedSessionClock.getState()).toMatchObject({ sessionRemaining: 1800, activityRemaining: 1800 });
    review.onRating("late-stale-callback", true);
    expect(h.session().activities[0].block?.reviewedCardIds).toEqual(["committed-at-boundary"]);
    expect(events).not.toContain("review_committed");
    detach();
  });

  it("redistributes early review completion without changing rough estimates or final outcomes", async () => {
    const h = harness("guided", [stage("review", "review", 1800), stage("reading", "reading", 1200), stage("media", "media", 600)]);
    await h.controller.open();
    h.advance(1080, true);
    await h.controller.end("exhausted");
    const [review, reading, media] = h.session().activities;
    expect(review.activeSeconds).toBe(1080);
    expect(review.block?.outcome).toBe("exhausted");
    expect(reading.estimatedMinutes).toBe(10);
    expect((reading.block?.allocatedSeconds ?? 0) + (media.block?.allocatedSeconds ?? 0)).toBe(2520);
    expect(h.launch).toHaveBeenCalledTimes(1);
    await h.controller.open();
    expect(h.launch.mock.calls.map(([activity]) => activity.id)).toEqual(["review", "reading"]);
  });

  it("finishes the entire session at the boundary and keeps the next stage unstarted", async () => {
    const h = harness("strict", [stage("review", "review", 300), stage("reading", "reading", 300)], 5);
    await h.controller.open();
    h.advance(300, true);
    await vi.waitFor(() => expect(h.session()).toBeNull());
    const summary = useLearningSessionStore.getState().sessionHistory[0];
    expect(summary.elapsedActiveSeconds).toBe(300);
    expect(summary.blocks?.map(item => [item.outcome, item.activeSeconds])).toEqual([["session_time", 300], [undefined, 0]]);
    expect(h.launch).toHaveBeenCalledTimes(1);
  });

  it("keeps Guided expiration advisory, supports continuing and extending, and excludes pauses and breaks", async () => {
    const h = harness("guided", [stage("reading", "reading", 5)]);
    await h.controller.open();
    h.controller.reportSurface("reading", "reading");
    h.advance(5);
    expect(useGuidedSessionClock.getState().notice).toBe("activity_time");
    h.controller.continueOvertime();
    h.advance(3);
    expect(useGuidedSessionClock.getState().notice).toBeNull();
    h.controller.extend(30, true);
    expect(useGuidedSessionClock.getState().activityRemaining).toBe(22);
    await h.controller.pause("break");
    h.advance(20);
    expect(h.session().elapsedActiveSeconds).toBe(8);
    await h.controller.open();
    h.controller.reportSurface("reading", "reading");
    h.advance(2);
    await h.controller.end("finished", true);
    const summary = useLearningSessionStore.getState().sessionHistory[0];
    expect(summary).toMatchObject({ elapsedActiveSeconds: 10, breakSeconds: 20 });
  });

  it("honors Flexible overtime, navigation, the inactivity grace and delayed callbacks", async () => {
    const h = harness("flexible", [stage("review", "review", 5)], null);
    useLearningSessionStore.setState({ activeSession: { ...h.session(), inactivitySeconds: 10 } });
    await h.controller.open();
    h.jump(5000, -60_000);
    h.jump(9000);
    expect(useGuidedSessionClock.getState()).toMatchObject({ phase: "running", activityRemaining: 0, sessionRemaining: null, notice: "idle" });
    useTabsStore.setState({ activeTabHistory: ["dashboard"] });
    h.controller.tick();
    h.advance(15);
    await h.controller.end("finished", true);
    expect(useLearningSessionStore.getState().sessionHistory[0]).toMatchObject({ elapsedActiveSeconds: 10, idleSeconds: 4 });
    expect(activeInterval({ monotonicMs: 0, wallMs: 0 }, { monotonicMs: 250_000, wallMs: 250_000 })).toBe(0);
  });

  it("credits owned playback while away, excludes buffering, and checkpoints it once", async () => {
    const h = harness("strict", [stage("media", "media", 10), stage("reading", "reading", 100)]);
    await h.controller.open();
    const checkpoint = vi.fn(async () => {});
    let playing = true;
    expect(h.controller.capturePlaybackScope("unrelated-tab")).toBeNull();
    h.controller.bindPlayback("media", { playing: () => playing, background: true, checkpoint });
    h.advance(4);
    playing = false;
    h.controller.tick();
    h.advance(30);
    expect(useGuidedSessionClock.getState().activityRemaining).toBe(6);
    useTabsStore.setState({ activeTabHistory: ["documents"] });
    playing = true;
    h.controller.tick();
    h.advance(6);
    await vi.waitFor(() => expect(h.session().activities[0].block?.outcome).toBe("activity_time"));
    expect(checkpoint).toHaveBeenCalledTimes(1);
    expect(h.launch).toHaveBeenCalledTimes(1);
  });

  it("resolves a direct media activity only when its owned player finishes the source", async () => {
    const media = {
      ...stage("video", "media", 60),
      sourceReferences: [{ entityKind: "document" as const, entityId: "video-source", documentId: "video-source" }],
    };
    const h = harness("guided", [media, stage("reading", "reading", 240)], 5);
    await h.controller.open();
    let playing = true;
    let ended = false;
    const checkpoint = vi.fn(async () => {});
    h.controller.bindPlayback("video", {
      background: false, playing: () => playing, finished: () => ended, checkpoint,
    });
    h.advance(8);
    playing = false;
    h.controller.tick();
    h.advance(2);
    expect(h.session().activities[0].status).toBe("in_progress");
    ended = true;
    h.controller.tick();
    await vi.waitFor(() => expect(h.session().activities[0].block?.outcome).toBe("material_completed"));
    expect(checkpoint).toHaveBeenCalledTimes(1);
    expect(h.session().activities[1].block?.allocatedSeconds).toBeCloseTo(292);
  });

  it("checkpoints readers and resumes persisted blocks without crediting offline time", async () => {
    const h = harness("guided", [stage("reading", "reading", 120)]);
    await h.controller.open();
    h.controller.reportSurface("reading", "reading");
    const checkpoint = vi.fn(async () => {});
    h.controller.bindCheckpoint("reading", checkpoint);
    h.advance(25);
    h.controller.suspend();
    await useLearningSessionStore.persist.rehydrate();
    expect(h.session()).toMatchObject({ status: "paused", pauseReason: "recovery", elapsedActiveSeconds: 25 });
    expect(h.session().activities[0].status).toBe("in_progress");
    const invalidReplacement = useLearningSessionStore.getState().startNewSession({ activities: [stage("new", "review", 90)] });
    expect(invalidReplacement.id).toBe(h.session().id);
    const restarted = new GuidedSessionController(undefined, h.launch);
    await restarted.open();
    expect(h.session()).toMatchObject({ status: "active", elapsedActiveSeconds: 25 });
    await restarted.end("finished", true);
    expect(checkpoint).not.toHaveBeenCalled();
    expect(useLearningSessionStore.getState().sessionHistory[0].blocks?.[0].outcome).toBe("finished");
  });

  it("leaves assessment timing autonomous and prevents a timed transition while an exam is open", async () => {
    const h = harness("strict", [stage("review", "review", 10), stage("reading", "reading", 15)]);
    await h.controller.open();
    h.controller.setExamOpen(true);
    h.advance(60);
    await h.controller.end("finished", true);
    expect(h.session().activities[0].status).toBe("in_progress");
    expect(h.stop).not.toHaveBeenCalled();
    expect(useGuidedSessionClock.getState().activityRemaining).toBe(10);
    h.controller.setExamOpen(false);
    h.advance(10);
    await vi.waitFor(() => expect(h.launch).toHaveBeenCalledTimes(2));
  });

  it("keeps explicitly timed blocks in unlimited sessions and clamps explicit allocations", () => {
    const h = harness("strict", [stage("review", "review", null), stage("reading", "reading", null)], null);
    const session = h.session();
    session.activities[1].block!.requestedSeconds = 420;
    expect(redistributeSessionTime(session).activities.map(item => item.block?.allocatedSeconds)).toEqual([null, 420]);
    expect(redistributeSessionTime({ ...session, timeBudgetMinutes: 5 }).activities.map(item => item.block?.allocatedSeconds)).toEqual([0, 300]);
  });

  it("migrates a legacy activity without changing its previous elapsed time", async () => {
    const old = useLearningSessionStore.getState().startNewSession({
      activities: [{ ...stage("old-review", "review", null), block: undefined }],
      timeBudgetMinutes: 30,
    });
    useLearningSessionStore.setState({ activeSession: { ...old, elapsedActiveSeconds: 45 } });
    await useLearningSessionStore.persist.rehydrate();
    const recovered = useLearningSessionStore.getState().activeSession!;
    expect(recovered).toMatchObject({ id: old.id, status: "paused", timingPolicy: "flexible", elapsedActiveSeconds: 45 });
    expect(recovered.activities[0].block).toEqual({ kind: "review", allocatedSeconds: null });
  });

  it("rejects an old launch callback after session replacement", async () => {
    let open!: (tabId: string) => void;
    const stop = vi.fn(async () => {});
    const launch = vi.fn(() => new Promise<Awaited<ReturnType<typeof import("../sessionSurfaces")["openSessionSurface"]>>>(resolve => {
      open = tabId => resolve({ status: "opened", surface: { tabId, stop } });
    }));
    const controller = new GuidedSessionController(undefined, launch);
    const store = useLearningSessionStore.getState();
    const old = store.startNewSession({ activities: [stage("old", "review", 90)], timingPolicy: "strict" });
    const pending = controller.open();
    await vi.waitFor(() => expect(launch).toHaveBeenCalledTimes(1));
    store.clearSession();
    const next = store.startNewSession({ activities: [stage("new", "review", 90)], timingPolicy: "strict" });
    expect(next.id).not.toBe(old.id);
    open("late");
    await pending;
    expect(stop).toHaveBeenCalledExactlyOnceWith(true);
    expect(useLearningSessionStore.getState().activeSession).toEqual(next);
  });

  it("skips a missing Strict source and ends once when the successor is exhausted", async () => {
    const launch = vi.fn()
      .mockResolvedValueOnce({ status: "unavailable" })
      .mockResolvedValueOnce({ status: "exhausted" });
    const controller = new GuidedSessionController(undefined, launch);
    useLearningSessionStore.getState().startNewSession({
      timingPolicy: "strict", timeBudgetMinutes: 5,
      activities: [stage("deleted", "reading", 150), stage("empty", "reading", 150)],
    });
    await controller.open();
    const state = useLearningSessionStore.getState();
    expect(state.activeSession).toBeNull();
    expect(state.sessionHistory).toHaveLength(1);
    expect(state.sessionHistory[0].blocks?.map(block => block.outcome)).toEqual(["unavailable", "exhausted"]);
    expect(launch).toHaveBeenCalledTimes(2);
  });

  it("keeps stage eligibility separate from queue preferences and preserves the supplied order", () => {
    const queue = [
      { id: "card", itemType: "learning-item" },
      { id: "video", itemType: "document", documentFileType: "youtube" },
      { id: "epub", itemType: "document", documentFileType: "epub" },
      { id: "extract", itemType: "extract" },
      { id: "blocked", itemType: "document", prerequisiteBlocked: true },
    ] as QueueItem[];
    expect(filterSessionQueue(queue, "reading").map(item => item.id)).toEqual(["epub", "extract"]);
    expect(filterSessionQueue(queue, "media").map(item => item.id)).toEqual(["video"]);
    expect(filterSessionQueue(queue, "mixed").map(item => item.id)).toEqual(["card", "video", "epub", "extract"]);
    expect(queue).toHaveLength(5);
  });
});
