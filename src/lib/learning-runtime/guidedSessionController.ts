import { create } from "zustand";
import { LEARNING_SESSION_STORAGE_KEY, useLearningSessionStore } from "../../stores/learningSessionStore";
import { useAudioPlaybackStore } from "../../stores/audioPlaybackStore";
import { useReviewStore } from "../../stores/reviewStore";
import { useTabsStore } from "../../stores/tabsStore";
import type { LearningActivity, LearningSession, SessionBlockOutcome, SessionTimingPolicy } from "../../types/learningActivity";
import { isNavigationRootReserved } from "../navigationRootReservation";
import { learningEventBus } from "../learning-events/learningEventBus";
import { openSessionSurface, type OpenedSessionSurface } from "./sessionSurfaces";
import { startActivity, type CreateLearningSessionOptions } from "./sessionRuntime";
import {
  activeInterval,
  currentSessionBlock,
  DEFAULT_SESSION_INACTIVITY_SECONDS,
  redistributeSessionTime,
  remainingBlockSeconds,
  remainingSessionSeconds,
  sampleClock,
  SESSION_CHECKPOINT_SECONDS,
  type ClockSample,
} from "./sessionTiming";

interface SessionClockView {
  examOpen: boolean;
  sessionId: string | null;
  activityRemaining: number | null;
  sessionRemaining: number | null;
  phase: "ready" | "opening" | "running" | "stopping";
  notice: "warning" | "activity_time" | "session_time" | "idle" | "away" | "unavailable" | null;
}

const initialView: SessionClockView = {
  examOpen: false,
  sessionId: null,
  activityRemaining: null,
  sessionRemaining: null,
  phase: "ready",
  notice: null,
};
export const useGuidedSessionClock = create<SessionClockView>(() => initialView);

export interface SessionPlayback {
  playing: () => boolean;
  finished?: () => boolean;
  background: boolean;
  checkpoint: () => Promise<void>;
  position?: () => { seconds: number; rate: number } | null;
}

function guidedSession(): LearningSession | undefined {
  const session = useLearningSessionStore.getState().activeSession;
  return session?.timingPolicy && session.mode === "learning" ? session : undefined;
}

function updateSession(session: LearningSession): void {
  useLearningSessionStore.setState({ activeSession: session });
}

const foregroundTab = () => useTabsStore.getState().activeTabHistory.at(-1);
const isVisible = () => typeof document === "undefined" || document.visibilityState !== "hidden";
const stageKey = (session: LearningSession, activity: LearningActivity) => `${session.id}/${activity.id}`;

export class GuidedSessionController {
  private surface: OpenedSessionSurface | null = null;
  private ownerKey: string | null = null;
  private starting = false;
  private action: "opening" | "stopping" | null = null;
  private previous: {
    time: ClockSample;
    mode: "playing" | "reading" | "pause" | "break" | "none";
    cutoff: number;
    ownerKey: string | null;
    playback: SessionPlayback | null;
    playbackSeconds: number | null;
  } | null = null;
  private lastInteraction = 0;
  private active = 0;
  private idle = 0;
  private paused = 0;
  private breaks = 0;
  private inFocusBreak = false;
  private examOpen = false;
  private engagement: "reading" | "media" | "waiting" = "reading";
  private playback: SessionPlayback | null = null;
  private checkpoints = new Set<() => Promise<void>>();
  private acknowledged = new Set<string>();
  private unavailable = false;
  private eligibleMediaId: string | null = null;
  private releaseWindow: (() => void) | null = null;
  private owningSessionId: string | null = null;

  constructor(
    private readonly now = sampleClock,
    private readonly launch = openSessionSurface,
  ) {}

  begin(options: CreateLearningSessionOptions, onCreated?: (session: LearningSession) => void): void {
    const store = useLearningSessionStore.getState();
    if (store.activeSession || this.starting || this.examOpen || isNavigationRootReserved()) return;
    const createSession = () => {
      const session = redistributeSessionTime(store.startNewSession(options));
      if (this.releaseWindow) this.owningSessionId = session.id;
      updateSession(session);
      onCreated?.(session);
      void this.open();
    };
    if (typeof navigator === "undefined" || !navigator.locks) {
      createSession();
      return;
    }
    this.starting = true;
    void this.claimWindow("new-session").then(async ownsWindow => {
      try {
        if (!ownsWindow) {
          await useLearningSessionStore.persist.rehydrate();
          return;
        }
        let existing: unknown;
        try {
          existing = JSON.parse(localStorage.getItem(LEARNING_SESSION_STORAGE_KEY) ?? "null")?.state?.activeSession;
        } catch { /* Storage may be unavailable to this renderer. */ }
        if (existing) {
          await useLearningSessionStore.persist.rehydrate();
          this.unlockWindow();
        } else {
          createSession();
        }
      } finally {
        this.starting = false;
      }
    });
  }

  private canWrite(retry: () => void): boolean {
    const session = guidedSession();
    if (!session) return false;
    if (typeof navigator === "undefined" || !navigator.locks || this.owningSessionId === session.id) return true;
    void this.acquireForSession(session.id).then(acquired => {
      if (acquired) retry();
      else {
        this.unavailable = true;
        this.tick();
      }
    });
    return false;
  }

  private async acquireForSession(sessionId: string): Promise<boolean> {
    if (typeof navigator === "undefined" || !navigator.locks || this.owningSessionId === sessionId) return true;
    if (!await this.claimWindow(sessionId)) return false;
    await useLearningSessionStore.persist.rehydrate();
    if (guidedSession()?.id === sessionId) return true;
    this.unlockWindow();
    return false;
  }

  private async claimWindow(sessionId: string): Promise<boolean> {
    if (this.owningSessionId === sessionId) return true;
    if (typeof navigator === "undefined" || !navigator.locks) return true;
    return new Promise(resolve => {
      void navigator.locks.request("plethora-guided-learning", { ifAvailable: true }, async lock => {
        if (!lock) {
          resolve(false);
          return;
        }
        this.owningSessionId = sessionId;
        await new Promise<void>(release => {
          this.releaseWindow = release;
          resolve(true);
        });
      }).catch(() => resolve(false));
    });
  }

  private unlockWindow(): void {
    this.releaseWindow?.();
    this.releaseWindow = null;
    this.owningSessionId = null;
  }

  ownsTab(tabId: string): boolean {
    return this.surface?.tabId === tabId;
  }

  capturePlaybackScope(tabId: string, sourceId?: string | readonly string[]): string | null {
    if (this.surface?.tabId !== tabId || foregroundTab() !== tabId || !this.canInteract()) return null;
    const sourceIds = typeof sourceId === "string" ? [sourceId] : sourceId;
    if (sourceIds && this.eligibleMediaId && !sourceIds.includes(this.eligibleMediaId)) return null;
    return this.ownerKey;
  }

  matchesPlaybackScope(tabId: string, key: string): boolean {
    return this.surface?.tabId === tabId && this.ownerKey === key;
  }

  recordQueuePosition(tabId: string, index: number): void {
    const session = guidedSession();
    const activity = session && currentSessionBlock(session);
    if (!session || !activity || !this.ownsTab(tabId) || this.action || activity.resumeState?.queueIndex === index) return;
    updateSession({
      ...session,
      activities: session.activities.map(item =>
        item === activity ? { ...item, resumeState: { ...item.resumeState, queueIndex: index } } : item),
    });
  }

  bindCheckpoint(tabId: string, save: () => Promise<void>): (() => void) | undefined {
    if (!this.ownsTab(tabId)) return;
    this.checkpoints.add(save);
    return () => { this.checkpoints.delete(save); };
  }

  private async checkpoint(): Promise<void> {
    await Promise.all([this.playback?.checkpoint(), ...Array.from(this.checkpoints, save => save())]);
  }

  canInteract(): boolean {
    this.tick();
    const session = guidedSession();
    return Boolean(session?.status === "active" && !this.action && !this.inFocusBreak &&
      !this.examOpen && this.surface?.tabId === foregroundTab());
  }

  reportSurface(tabId: string, engagement: "reading" | "media" | "waiting", mediaId: string | null = null): void {
    if (!this.ownsTab(tabId)) return;
    this.tick();
    if (this.eligibleMediaId !== mediaId || this.engagement !== engagement) {
      this.lastInteraction = this.now().monotonicMs;
    }
    this.engagement = engagement;
    this.eligibleMediaId = mediaId;
    this.tick();
  }

  bindPlayback(tabId: string, playback: SessionPlayback): (() => void) | undefined {
    if (!this.ownsTab(tabId) || this.action) return;
    this.tick();
    if (this.action) return;
    this.playback = playback;
    this.tick();
    return () => {
      if (this.playback !== playback) return;
      this.tick();
      this.playback = null;
      this.tick();
    };
  }

  setFocusBreak(active: boolean): void {
    if (this.inFocusBreak === active) return;
    this.tick();
    this.inFocusBreak = active;
    if (active) void this.playback?.checkpoint().catch(() => {});
    this.lastInteraction = this.now().monotonicMs;
    this.tick();
  }

  setExamOpen(active: boolean): void {
    this.tick();
    this.examOpen = active;
    useGuidedSessionClock.setState({ examOpen: active });
    if (active) void this.playback?.checkpoint().catch(() => {});
    this.tick();
  }

  interact(): void {
    this.tick();
    if (this.surface?.tabId === foregroundTab()) {
      this.lastInteraction = this.now().monotonicMs;
      this.tick();
    }
  }

  suspend(): void {
    this.tick();
    this.flush();
    if (!this.playback?.background) this.previous = null;
  }

  private resetSurface(): void {
    this.surface = null;
    this.ownerKey = null;
    this.playback = null;
    this.checkpoints.clear();
    this.eligibleMediaId = null;
    this.engagement = "reading";
    this.previous = null;
  }

  private flush(): LearningSession | undefined {
    const session = guidedSession();
    const activity = session && currentSessionBlock(session);
    if (!session || !(this.active || this.paused || this.breaks || this.idle)) return session;
    const next = {
      ...session,
      elapsedActiveSeconds: session.elapsedActiveSeconds + this.active,
      pausedSeconds: (session.pausedSeconds ?? 0) + this.paused,
      breakSeconds: (session.breakSeconds ?? 0) + this.breaks,
      idleSeconds: (session.idleSeconds ?? 0) + this.idle,
      activities: this.active && activity && this.ownerKey === stageKey(session, activity)
        ? session.activities.map(item => item === activity ? { ...item, activeSeconds: (item.activeSeconds ?? 0) + this.active } : item)
        : session.activities,
    };
    this.active = this.paused = this.breaks = this.idle = 0;
    updateSession(next);
    return next;
  }

  tick(): void {
    const session = guidedSession();
    if (!session) {
      if (useGuidedSessionClock.getState().sessionId) useGuidedSessionClock.setState({ ...initialView, examOpen: this.examOpen });
      this.previous = null;
      return;
    }
    const activity = currentSessionBlock(session);
    const now = this.now();
    const previous = this.previous;
    const remaining = remainingSessionSeconds(session, this.active);
    const block = activity ? remainingBlockSeconds(activity, this.active) : null;
    const owned = !!activity && !!this.surface && this.ownerKey === stageKey(session, activity);
    const selected = owned && this.surface?.tabId === foregroundTab();
    const visible = isVisible();
    const cutoff = this.lastInteraction + (session.inactivitySeconds ?? DEFAULT_SESSION_INACTIVITY_SECONDS) * 1000;
    const playing = owned && !!this.playback?.playing() && (this.playback.background || (visible && selected));
    const eligible = owned && !this.action && !this.examOpen &&
      !isNavigationRootReserved() && session.status === "active" && !this.inFocusBreak;

    const mode = !owned || this.action || this.examOpen || isNavigationRootReserved() ? "none"
      : this.inFocusBreak || session.pauseReason === "break" ? "break"
      : session.status === "paused" ? "pause"
      : playing ? "playing"
      : selected && visible && this.engagement === "reading" ? "reading"
      : "none";
    const position = playing ? this.playback?.position?.() : null;
    this.previous = { time: now, mode, cutoff, ownerKey: this.ownerKey, playback: this.playback, playbackSeconds: position?.seconds ?? null };

    if (previous && owned && previous.ownerKey === this.ownerKey) {
      const duration = activeInterval(previous.time, now);
      if (previous.mode === "break") this.breaks += duration;
      else if (previous.mode === "pause") this.paused += duration;
      else if (previous.mode === "reading" || previous.mode === "playing") {
        const observedBackground = previous.mode === "playing" && previous.playback === this.playback &&
          this.playback?.background && position && previous.playbackSeconds !== null
          ? Math.min(
              Math.max(0, (now.monotonicMs - previous.time.monotonicMs) / 1000),
              Math.max(0, (position.seconds - previous.playbackSeconds) / Math.max(0.1, position.rate)),
            )
          : 0;
        const credit = previous.mode === "playing"
          ? duration || observedBackground
          : activeInterval(previous.time, now, previous.cutoff);
        const allowed = session.timingPolicy === "strict"
          ? Math.min(credit, remaining ?? Infinity, block ?? Infinity)
          : credit;
        this.active += allowed;
        if (previous.mode === "reading") this.idle += duration - credit;
      }
    }

    const sessionRemaining = remainingSessionSeconds(session, this.active);
    const activityRemaining = activity ? remainingBlockSeconds(activity, this.active) : null;
    const sessionEnded = sessionRemaining === 0;
    const activityEnded = activityRemaining === 0;
    const phase: SessionClockView["phase"] = this.action ?? (owned ? "running" : "ready");
    let notice: SessionClockView["notice"] = this.unavailable ? "unavailable" : null;
    if (eligible && session.timingPolicy === "guided") {
      const sessionNoticeKey = `${session.id}/total`;
      if (sessionEnded && !this.acknowledged.has(sessionNoticeKey)) notice = "session_time";
      else if (!sessionEnded && activityEnded && this.ownerKey && !this.acknowledged.has(this.ownerKey)) notice = "activity_time";
      else if (activityRemaining && activityRemaining <= 60 && activityRemaining > 0) notice = "warning";
    }
    if (!notice && eligible && !playing) {
      if (!selected || !visible) notice = "away";
      else if (this.engagement === "reading" && now.monotonicMs >= cutoff) notice = "idle";
    }
    const view = { sessionId: session.id, phase, notice, sessionRemaining, activityRemaining };
    const old = useGuidedSessionClock.getState();
    if (old.sessionId !== view.sessionId || old.phase !== phase || old.notice !== notice ||
        Math.ceil(old.sessionRemaining ?? -1) !== Math.ceil(sessionRemaining ?? -1) ||
        Math.ceil(old.activityRemaining ?? -1) !== Math.ceil(activityRemaining ?? -1)) {
      useGuidedSessionClock.setState(view);
    }
    if (this.active + this.paused + this.breaks + this.idle >= SESSION_CHECKPOINT_SECONDS) this.flush();

    if (eligible && session.timingPolicy === "strict") {
      if (sessionEnded) { void this.end("session_time", true); return; }
      if (activityEnded) { void this.end("activity_time"); return; }
    }
    if (eligible && activity?.block?.kind === "media" &&
        activity.sourceReferences.some(ref => ref.documentId) && this.playback?.finished?.()) {
      void this.end("material_completed");
    }
  }

  private recordRating(key: string, id: string, committed: boolean): void {
    const session = guidedSession();
    const activity = session && currentSessionBlock(session);
    if (!session || !activity?.block || stageKey(session, activity) !== key) return;
    const ids = new Set(activity.block.reviewedCardIds);
    if (committed) ids.add(id);
    else ids.delete(id);
    updateSession({
      ...session,
      activities: session.activities.map(item => item === activity && item.block
        ? { ...item, block: { ...item.block, reviewedCardIds: [...ids] } }
        : item),
    });
  }

  async open(): Promise<void> {
    const session = guidedSession();
    const activity = session && currentSessionBlock(session);
    if (!session || !activity?.block || this.action || this.examOpen || isNavigationRootReserved()) return;
    if (session.timingPolicy === "strict" && remainingSessionSeconds(session, this.active) === 0) {
      await this.end("session_time", true);
      return;
    }
    if (session.timingPolicy === "strict" && remainingBlockSeconds(activity, this.active) === 0) {
      await this.end("activity_time");
      return;
    }
    const key = stageKey(session, activity);
    this.action = "opening";
    this.unavailable = false;
    this.tick();
    const isCurrent = () => {
      const latest = guidedSession();
      const current = latest && currentSessionBlock(latest);
      return !!latest && !!current && stageKey(latest, current) === key && !this.examOpen && !isNavigationRootReserved();
    };
    let result: Awaited<ReturnType<typeof openSessionSurface>> = { status: "blocked" };
    try {
      if (await this.acquireForSession(session.id) && isCurrent()) {
        const latest = guidedSession()!;
        const latestActivity = currentSessionBlock(latest)!;
        result = await this.launch(latestActivity, {
          key,
          isCurrent,
          reviewedCardIds: latestActivity.block?.reviewedCardIds ?? [],
          canInteract: () => this.canInteract() && isCurrent(),
          canPresentNext: () => { this.tick(); return this.action !== "stopping" && isCurrent(); },
          onRating: (id, committed) => this.recordRating(key, id, committed),
        });
      }
    } catch (error) {
      console.warn("[Guided session] Surface failed to open", error);
    } finally {
      this.action = null;
    }
    if (!isCurrent()) {
      if (result.status === "opened") await result.surface.stop(true);
      this.unlockWindow();
      this.tick();
      return;
    }
    if (result.status === "unavailable" && session.timingPolicy === "strict") {
      await this.end("unavailable");
      return;
    }
    if (result.status === "unavailable" || result.status === "blocked") {
      this.unavailable = true;
      this.unlockWindow();
      this.tick();
      return;
    }
    if (result.status === "exhausted") {
      await this.end("exhausted");
      return;
    }
    if (result.status !== "opened") return;
    const latest = this.flush();
    if (!latest) return;
    if (!this.surface || this.ownerKey !== key || this.surface.tabId !== result.surface.tabId) {
      this.resetSurface();
      this.surface = result.surface;
    }
    this.ownerKey = key;
    if (activity.block.kind === "media") this.engagement = "media";
    else if (activity.block.kind !== "review" && activity.block.kind !== "workspace") this.engagement = "waiting";
    this.eligibleMediaId ??= activity.block.kind === "media" ? activity.sourceReferences[0]?.documentId ?? null : null;
    this.lastInteraction = this.now().monotonicMs;
    if (latest.status === "paused") useLearningSessionStore.getState().resumeSession();
    const resumed = guidedSession();
    if (resumed) updateSession({ ...startActivity(resumed, activity.id), pauseReason: undefined });
    this.tick();
  }

  async pause(reason: LearningSession["pauseReason"] = "user"): Promise<void> {
    if (this.action || this.examOpen) return;
    this.tick();
    const session = this.flush();
    if (!session || session.status !== "active" || this.action) return;
    useLearningSessionStore.getState().pauseSession();
    const paused = guidedSession();
    if (paused) updateSession({ ...paused, pauseReason: reason });
    this.tick();
    await this.checkpoint().catch(() => { this.unavailable = true; });
    this.tick();
  }

  adjustBudget(minutes: number | null): void {
    if (this.action || this.examOpen || !this.canWrite(() => this.adjustBudget(minutes))) return;
    this.tick();
    if (this.action) return;
    const session = this.flush();
    if (!session) return;
    this.acknowledged.delete(`${session.id}/total`);
    const adjusted = useLearningSessionStore.getState().adjustBudget(minutes);
    if (adjusted) updateSession(redistributeSessionTime(adjusted));
    this.tick();
  }

  extend(seconds: number, replace = false): void {
    if (this.action || this.examOpen || !Number.isFinite(seconds) || seconds <= 0 || !this.canWrite(() => this.extend(seconds, replace))) return;
    const session = this.flush();
    const activity = session && currentSessionBlock(session);
    if (!session || !activity?.block) return;
    const elapsed = activity.activeSeconds ?? 0;
    const requestedSeconds = replace ? seconds : Math.max(elapsed, activity.block.allocatedSeconds ?? 0) + seconds;
    const allocation = Math.min(requestedSeconds, elapsed + (remainingSessionSeconds(session) ?? Infinity));
    updateSession(redistributeSessionTime({
      ...session,
      activities: session.activities.map(item => item === activity && item.block
        ? { ...item, block: { ...item.block, requestedSeconds, allocatedSeconds: allocation } }
        : item),
    }, true));
    this.acknowledged.delete(stageKey(session, activity));
    this.tick();
  }

  replan(): void {
    if (this.action || this.examOpen || !this.canWrite(() => this.replan())) return;
    const session = this.flush();
    if (session) updateSession(redistributeSessionTime(session, true));
    this.tick();
  }

  setPolicy(timingPolicy: SessionTimingPolicy): void {
    if (this.action || this.examOpen || !this.canWrite(() => this.setPolicy(timingPolicy))) return;
    const session = this.flush();
    if (session) updateSession({ ...session, timingPolicy });
    this.tick();
  }

  continueOvertime(): void {
    const session = guidedSession();
    if (!session) return;
    const activity = currentSessionBlock(session);
    if (remainingSessionSeconds(session, this.active) === 0) this.acknowledged.add(`${session.id}/total`);
    if (activity) this.acknowledged.add(stageKey(session, activity));
    this.tick();
  }

  revisit(activityId: string): void {
    if (this.action || this.examOpen || !this.canWrite(() => this.revisit(activityId))) return;
    const session = this.flush();
    if (!session || currentSessionBlock(session)) return;
    const index = session.activities.findIndex(item => item.id === activityId && item.block?.outcome === "postponed");
    if (index < 0) return;
    updateSession(redistributeSessionTime({
      ...session,
      currentActivityIndex: index,
      activities: session.activities.map((item, position) => position === index && item.block
        ? { ...item, status: "pending", completedAt: null, block: { ...item.block, outcome: undefined } }
        : item),
    }));
    this.tick();
  }

  async end(outcome: SessionBlockOutcome, finish = false): Promise<void> {
    const session = guidedSession();
    if (!session || this.action || this.examOpen || isNavigationRootReserved()) return;
    const current = currentSessionBlock(session);
    const activity = finish && !current?.startedAt ? undefined : current;
    const key = activity && stageKey(session, activity);
    const advanceFromOwnedTab = !this.surface || this.surface.tabId === foregroundTab();
    this.action = "stopping";
    if (typeof navigator !== "undefined" && navigator.locks && this.owningSessionId !== session.id) {
      if (!await this.acquireForSession(session.id)) {
        this.action = null;
        this.unavailable = true;
        this.tick();
        return;
      }
    }
    this.flush();
    this.tick();
    try {
      await this.checkpoint();
      await this.surface?.stop(true);
    } catch (error) {
      this.action = null;
      this.unavailable = true;
      const latest = guidedSession();
      if (latest?.id === session.id && latest.status === "active") useLearningSessionStore.getState().pauseSession();
      this.tick();
      console.warn("[Guided session] Checkpoint failed", error);
      return;
    }
    this.resetSurface();
    const latest = guidedSession();
    const latestActivity = latest && currentSessionBlock(latest);
    if (!latest || latest.id !== session.id || (activity && latestActivity?.id !== activity.id)) {
      this.action = null;
      this.unlockWindow();
      return;
    }
    const activities = latest.activities.map(item => item.id === activity?.id && item.block && stageKey(latest, item) === key
      ? {
          ...item,
          status: outcome === "skipped" || outcome === "postponed" ? outcome : "completed" as const,
          completedAt: new Date().toISOString(),
          block: { ...item.block, outcome },
        }
      : item);
    const nextIndex = activities.findIndex(item => item.block && !item.block.outcome &&
      (item.status === "pending" || item.status === "degraded"));
    updateSession(redistributeSessionTime({ ...latest, activities, currentActivityIndex: nextIndex < 0 ? activities.length : nextIndex }));
    const canRevisit = latest.timingPolicy !== "strict" && activities.some(item => item.block?.outcome === "postponed");
    const shouldFinish = finish || (nextIndex < 0 && !canRevisit) || (latest.timingPolicy === "strict" && remainingSessionSeconds(latest) === 0);
    if (shouldFinish) {
      if (outcome === "abandoned") useLearningSessionStore.getState().abandonSession();
      else useLearningSessionStore.getState().completeSession();
      this.acknowledged.clear();
      this.unlockWindow();
    }
    this.action = null;
    this.tick();
    if (shouldFinish && outcome !== "abandoned" && advanceFromOwnedTab && isVisible()) {
      const { createCanonicalTab } = await import("../../components/tabs/TabRegistry");
      if (!guidedSession() && !this.examOpen && !isNavigationRootReserved()) {
        useTabsStore.getState().addTab(createCanonicalTab("dashboard"));
      }
    }
    if (!shouldFinish && nextIndex >= 0 && latest.timingPolicy === "strict" && latest.status === "active" && advanceFromOwnedTab && isVisible()) await this.open();
  }

  reviewChanged(): void {
    const review = useReviewStore.getState();
    if (this.action || !this.surface || review.isSubmitting || review.isLoading || review.queue.length || review.error ||
        !review.guidedBatch || review.guidedBatch.key !== this.ownerKey) return;
    this.tick();
    void this.end("exhausted");
  }

  startMonitoring(): () => void {
    let timer: ReturnType<typeof setInterval> | undefined;
    const syncTimer = (session: LearningSession | null) => {
      if (session?.timingPolicy && session.mode === "learning") {
        timer ??= setInterval(() => this.tick(), 1000);
      } else {
        clearInterval(timer);
        timer = undefined;
      }
    };
    syncTimer(useLearningSessionStore.getState().activeSession);
    const unsubscribeSession = useLearningSessionStore.subscribe((state, previous) => {
      if (state.activeSession?.id !== previous.activeSession?.id) syncTimer(state.activeSession);
    });
    const unsubscribeReview = useReviewStore.subscribe((state, previous) => {
      if (state.queue !== previous.queue || state.isSubmitting !== previous.isSubmitting) {
        queueMicrotask(() => this.reviewChanged());
      }
    });
    const unsubscribeTabs = useTabsStore.subscribe((state, previous) => {
      if (state.activeTabHistory === previous.activeTabHistory) return;
      this.tick();
    });
    const unsubscribeAudio = useAudioPlaybackStore.subscribe((state, previous) => {
      if (this.playback && (state.snapshot?.state !== previous.snapshot?.state ||
          state.snapshot?.generation !== previous.snapshot?.generation)) this.tick();
    });
    const unsubscribeEvidence = learningEventBus.subscribe(null, event => {
      if (event.eventType !== "reading_completed" && event.eventType !== "guided_check_completed" &&
          event.eventType !== "practice_attempted") return;
      const session = guidedSession();
      const activity = session && currentSessionBlock(session);
      if (!this.surface || this.surface.tabId !== foregroundTab() || !activity?.sourceReferences.some(ref =>
        ref.entityKind === event.entityKind && ref.entityId === event.entityId)) return;
      this.tick();
      void this.end("material_completed");
    });
    return () => {
      clearInterval(timer);
      unsubscribeSession();
      unsubscribeReview();
      unsubscribeTabs();
      unsubscribeEvidence();
      unsubscribeAudio();
      this.suspend();
    };
  }
}

export const guidedSessionController = new GuidedSessionController();
