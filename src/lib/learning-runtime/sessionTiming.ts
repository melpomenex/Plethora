import { allocateDaqeStageSeconds } from "../daqe/orchestrator";
import type { LearningActivity, LearningSession, SessionTimingPolicy } from "../../types/learningActivity";

export const DEFAULT_SESSION_INACTIVITY_SECONDS = 300;
export const SESSION_CHECKPOINT_SECONDS = 15;

export function defaultTimingPolicy(profileId: string): SessionTimingPolicy {
  if (profileId === "free_exploration") return "flexible";
  if (profileId === "exam_prep") return "strict";
  return "guided";
}

export function isPendingBlock(activity: LearningActivity): boolean {
  return !activity.block?.outcome && ["pending", "in_progress", "degraded"].includes(activity.status);
}

export function currentSessionBlock(session: LearningSession): LearningActivity | undefined {
  const activity = session.activities[session.currentActivityIndex];
  return activity && isPendingBlock(activity) ? activity : undefined;
}

export function remainingSeconds(budget: number | null, elapsed: number): number | null {
  if (budget === null) return null;
  const difference = budget - elapsed;
  return difference > 1e-6 ? difference : 0;
}

export function remainingSessionSeconds(session: LearningSession, extra = 0): number | null {
  return remainingSeconds(session.timeBudgetMinutes === null ? null : session.timeBudgetMinutes * 60, session.elapsedActiveSeconds + extra);
}

export function remainingBlockSeconds(activity: LearningActivity, extra = 0): number | null {
  return remainingSeconds(activity.block?.allocatedSeconds ?? null, (activity.activeSeconds ?? 0) + extra);
}

/** Allocate only future work, in DAQE order, reserving the unfinished current block. */
export function redistributeSessionTime(session: LearningSession, preserveCurrent = false): LearningSession {
  let remaining = remainingSessionSeconds(session);
  const current = preserveCurrent ? currentSessionBlock(session) : undefined;
  if (current && remaining !== null) {
    remaining = Math.max(0, remaining - (remainingBlockSeconds(current) ?? 0));
  }
  const eligible = session.activities.filter(activity => activity !== current && activity.block && isPendingBlock(activity));
  const allocations = new Map<string, number | null>();
  const pinned = eligible.filter(activity => activity.block?.requestedSeconds !== undefined);
  const automatic = eligible.filter(activity => activity.block?.requestedSeconds === undefined);
  for (const activity of pinned) {
    const elapsed = activity.activeSeconds ?? 0;
    const requested = Math.max(0, activity.block!.requestedSeconds! - elapsed);
    const allocated = remaining === null ? requested : Math.min(remaining, requested);
    allocations.set(activity.id, elapsed + allocated);
    if (remaining !== null) remaining -= allocated;
  }
  const shares = remaining === null ? null : allocateDaqeStageSeconds(
    remaining,
    automatic.map(activity => Math.max(1, activity.block?.allocationWeight ?? activity.estimatedMinutes)),
  );
  automatic.forEach((activity, index) => {
    allocations.set(activity.id, shares === null ? null : (activity.activeSeconds ?? 0) + shares[index]);
  });
  const activities = session.activities.map(activity => {
    if (!activity.block || !allocations.has(activity.id)) return activity;
    return { ...activity, block: { ...activity.block, allocatedSeconds: allocations.get(activity.id) ?? null } };
  });
  return { ...session, activities };
}

export interface ClockSample {
  monotonicMs: number;
  wallMs: number;
}

export function sampleClock(): ClockSample {
  return { monotonicMs: performance.now(), wallMs: Date.now() };
}

export function activeInterval(previous: ClockSample, now: ClockSample, expiresAt = Infinity): number {
  const elapsed = Math.max(0, now.monotonicMs - previous.monotonicMs);
  const wallElapsed = now.wallMs - previous.wallMs;
  // Ignore long discontinuities that can include a sleeping renderer. A wall
  // clock correction during a normal callback leaves monotonic timing intact.
  if (elapsed > 60_000 || (elapsed > 30_000 && Math.abs(wallElapsed - elapsed) > 5_000)) return 0;
  return Math.max(0, Math.min(elapsed, expiresAt - previous.monotonicMs)) / 1000;
}
