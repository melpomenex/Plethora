/**
 * Modality-aware Active Learning Time Tracker.
 *
 * Uses monotonic `performance.now()` deltas + UTC timestamps to measure:
 * - Active learning time (reading, reviewing, watching video, studying)
 * - Paused time
 * - Inactive / idle time (conservative threshold, default 300s for reading/review)
 * - Legitimate background audio listening (podcasts/audiobooks when unfocused)
 * - Content covered duration (accounting for playback rate, e.g. 2x video)
 *
 * Rejects system sleep/suspend/clock-jump discontinuities (>60s monotonic jump or
 * >5s wall-clock drift on non-background spans).
 */

import { recordActivityInterval, type RecordActivityIntervalInput } from "../../api/learning-sessions";

export type TrackedModality = RecordActivityIntervalInput["modality"];

export interface ActiveTimeSpanConfig {
  modality: TrackedModality;
  surface: string;
  sessionId?: string | null;
  entityKind?: string | null;
  entityId?: string | null;
  documentId?: string | null;
  studyPlanId?: string | null;
  subjectTag?: string | null;
  allowBackground?: boolean;
  inactivityThresholdSeconds?: number;
  isLocalOnly?: boolean;
}

export interface ActiveSpanSnapshot {
  spanId: string;
  activeSeconds: number;
  pausedSeconds: number;
  inactiveSeconds: number;
  backgroundSeconds: number;
  contentCoveredSeconds: number;
  wallClockSeconds: number;
}

const DEFAULT_INACTIVITY_SECONDS = 300;
const SLEEP_MONOTONIC_GAP_MS = 60_000;
const CLOCK_DRIFT_MS = 5_000;

export class ActiveTimeTracker {
  private spanId: string | null = null;
  private config: ActiveTimeSpanConfig | null = null;
  private startedAtIso = "";
  private startedWallMs = 0;
  private lastMonotonicMs = 0;
  private lastWallMs = 0;
  private lastInteractionMonotonicMs = 0;
  private activeMs = 0;
  private pausedMs = 0;
  private inactiveMs = 0;
  private backgroundMs = 0;
  private contentCoveredMs = 0;
  private isPaused = false;
  private playbackRate = 1.0;
  private flushSeq = 0;
  private flushedActiveSeconds = 0;
  private flushedPausedSeconds = 0;
  private flushedInactiveSeconds = 0;
  private flushedBackgroundSeconds = 0;
  private flushedContentCoveredSeconds = 0;

  constructor(
    private readonly nowFn: () => { monotonicMs: number; wallMs: number } = () => ({
      monotonicMs: typeof performance !== "undefined" ? performance.now() : Date.now(),
      wallMs: Date.now(),
    }),
    private readonly isVisibleFn: () => boolean = () =>
      typeof document === "undefined" || document.visibilityState !== "hidden",
    private readonly persistFn: (input: RecordActivityIntervalInput) => Promise<boolean> = recordActivityInterval,
  ) {}

  start(config: ActiveTimeSpanConfig): string {
    if (this.spanId) {
      void this.stop();
    }
    const now = this.nowFn();
    const id = `span-${now.wallMs}-${Math.random().toString(36).slice(2, 8)}`;
    this.spanId = id;
    this.config = config;
    this.startedWallMs = now.wallMs;
    this.startedAtIso = new Date(now.wallMs).toISOString();
    this.lastMonotonicMs = now.monotonicMs;
    this.lastWallMs = now.wallMs;
    this.lastInteractionMonotonicMs = now.monotonicMs;
    this.activeMs = 0;
    this.pausedMs = 0;
    this.inactiveMs = 0;
    this.backgroundMs = 0;
    this.contentCoveredMs = 0;
    this.isPaused = false;
    this.playbackRate = 1.0;
    this.flushSeq = 0;
    this.flushedActiveSeconds = 0;
    this.flushedPausedSeconds = 0;
    this.flushedInactiveSeconds = 0;
    this.flushedBackgroundSeconds = 0;
    this.flushedContentCoveredSeconds = 0;
    return id;
  }

  interact(): void {
    const now = this.nowFn();
    this.tickInternal(now);
    this.lastInteractionMonotonicMs = now.monotonicMs;
  }

  setPaused(paused: boolean): void {
    const now = this.nowFn();
    this.tickInternal(now);
    this.isPaused = paused;
  }

  setPlaybackRate(rate: number): void {
    const now = this.nowFn();
    this.tickInternal(now);
    this.playbackRate = Number.isFinite(rate) && rate > 0 ? rate : 1.0;
  }

  tick(): ActiveSpanSnapshot | null {
    if (!this.spanId) return null;
    this.tickInternal(this.nowFn());
    return this.snapshot();
  }

  private tickInternal(now: { monotonicMs: number; wallMs: number }): void {
    if (!this.spanId || !this.config) return;
    const monoDelta = Math.max(0, now.monotonicMs - this.lastMonotonicMs);
    const wallDelta = now.wallMs - this.lastWallMs;
    this.lastMonotonicMs = now.monotonicMs;
    this.lastWallMs = now.wallMs;

    if (monoDelta === 0) return;

    const allowBackground = Boolean(this.config.allowBackground);
    const isSuspendJump =
      monoDelta > SLEEP_MONOTONIC_GAP_MS ||
      (!allowBackground && monoDelta > 30_000 && Math.abs(wallDelta - monoDelta) > CLOCK_DRIFT_MS);

    if (isSuspendJump) {
      // Do not credit system sleep/suspend jumps to active time
      return;
    }

    if (this.isPaused) {
      this.pausedMs += monoDelta;
      return;
    }

    const visible = this.isVisibleFn();
    if (!visible) {
      if (allowBackground) {
        this.backgroundMs += monoDelta;
        this.contentCoveredMs += monoDelta * this.playbackRate;
      } else {
        this.inactiveMs += monoDelta;
      }
      return;
    }

    const thresholdMs =
      (this.config.inactivityThresholdSeconds ?? DEFAULT_INACTIVITY_SECONDS) * 1000;
    const idleFor = now.monotonicMs - this.lastInteractionMonotonicMs;
    if (!allowBackground && idleFor > thresholdMs) {
      this.inactiveMs += monoDelta;
      return;
    }

    this.activeMs += monoDelta;
    if (
      this.config.modality === "video" ||
      this.config.modality === "podcast" ||
      this.config.modality === "audiobook"
    ) {
      this.contentCoveredMs += monoDelta * this.playbackRate;
    }
  }

  snapshot(): ActiveSpanSnapshot | null {
    if (!this.spanId) return null;
    const now = this.nowFn();
    return {
      spanId: this.spanId,
      activeSeconds: Math.round(this.activeMs / 1000),
      pausedSeconds: Math.round(this.pausedMs / 1000),
      inactiveSeconds: Math.round(this.inactiveMs / 1000),
      backgroundSeconds: Math.round(this.backgroundMs / 1000),
      contentCoveredSeconds: Math.round(this.contentCoveredMs / 1000),
      wallClockSeconds: Math.max(0, Math.round((now.wallMs - this.startedWallMs) / 1000)),
    };
  }

  async flush(): Promise<boolean> {
    if (!this.spanId || !this.config) return false;
    const now = this.nowFn();
    this.tickInternal(now);
    const snap = this.snapshot();
    if (!snap) return false;

    const deltaActive = Math.max(0, snap.activeSeconds - this.flushedActiveSeconds);
    const deltaPaused = Math.max(0, snap.pausedSeconds - this.flushedPausedSeconds);
    const deltaInactive = Math.max(0, snap.inactiveSeconds - this.flushedInactiveSeconds);
    const deltaBackground = Math.max(0, snap.backgroundSeconds - this.flushedBackgroundSeconds);
    const deltaContent = Math.max(0, snap.contentCoveredSeconds - this.flushedContentCoveredSeconds);

    if (deltaActive === 0 && deltaBackground === 0) return false;

    this.flushSeq += 1;
    const endedAtIso = new Date(now.wallMs).toISOString();
    const input: RecordActivityIntervalInput = {
      idempotencyKey: `${this.spanId}:${this.flushSeq}`,
      modality: this.config.modality,
      surface: this.config.surface,
      sessionId: this.config.sessionId ?? null,
      entityKind: this.config.entityKind ?? null,
      entityId: this.config.entityId ?? null,
      documentId: this.config.documentId ?? null,
      studyPlanId: this.config.studyPlanId ?? null,
      subjectTag: this.config.subjectTag ?? null,
      startedAt: this.startedAtIso,
      endedAt: endedAtIso,
      activeSeconds: deltaActive,
      pausedSeconds: deltaPaused,
      inactiveSeconds: deltaInactive,
      backgroundSeconds: deltaBackground,
      wallClockSeconds: Math.max(deltaActive + deltaBackground, snap.wallClockSeconds),
      contentCoveredSeconds: deltaContent,
      playbackRate: this.playbackRate,
      isBackground: deltaBackground > 0 && deltaActive === 0,
      isLocalOnly: this.config.isLocalOnly ?? false,
    };

    this.flushedActiveSeconds = snap.activeSeconds;
    this.flushedPausedSeconds = snap.pausedSeconds;
    this.flushedInactiveSeconds = snap.inactiveSeconds;
    this.flushedBackgroundSeconds = snap.backgroundSeconds;
    this.flushedContentCoveredSeconds = snap.contentCoveredSeconds;
    this.startedAtIso = endedAtIso;

    return this.persistFn(input).catch(() => false);
  }

  async stop(): Promise<ActiveSpanSnapshot | null> {
    if (!this.spanId) return null;
    await this.flush();
    const finalSnap = this.snapshot();
    this.spanId = null;
    this.config = null;
    return finalSnap;
  }
}

export const globalActiveTimeTracker = new ActiveTimeTracker();
