/**
 * Durable SQLite persistence bridge for guided learning sessions.
 */

import {
  recordActivityInterval,
  upsertLearningSession,
  type LearningSessionItemInput,
  type UpsertLearningSessionInput,
} from "../../api/learning-sessions";
import type { LearningActivity, LearningSession } from "../../types/learningActivity";

function mapItemState(activity: LearningActivity): string {
  switch (activity.status) {
    case "in_progress":
      return "active";
    case "completed":
      return "completed";
    case "skipped":
      return "skipped";
    case "postponed":
      return "deferred";
    case "degraded":
      return "skipped_unavailable";
    default:
      return "queued";
  }
}

function mapLifecycleState(session: LearningSession): string {
  if (session.status === "completed") {
    const anyIncomplete = session.activities.some(
      (a) => a.status !== "completed" && a.status !== "skipped",
    );
    return anyIncomplete ? "ended_early" : "completed";
  }
  if (session.status === "abandoned") return "abandoned";
  if (session.status === "paused") {
    return session.pauseReason === "recovery" ? "interrupted" : "paused";
  }
  return "in_progress";
}

export function toUpsertLearningSessionInput(
  session: LearningSession,
  completionReason?: string | null,
): UpsertLearningSessionInput {
  const createdMs = Date.parse(session.createdAt);
  const endMs = session.completedAt ? Date.parse(session.completedAt) : Date.now();
  const wallClockSeconds = Number.isFinite(createdMs) && Number.isFinite(endMs)
    ? Math.max(session.elapsedActiveSeconds, Math.round((endMs - createdMs) / 1000))
    : session.elapsedActiveSeconds;

  const items: LearningSessionItemInput[] = session.activities.map((activity, idx) => {
    const primaryRef = activity.sourceReferences[0];
    return {
      id: `${session.id}:${activity.id}`,
      position: idx,
      activityId: activity.id,
      dedupeKey: activity.dedupeKey,
      kind: activity.activityType,
      title: activity.title,
      targetEntityType: primaryRef?.entityKind ?? "document",
      targetEntityId: primaryRef?.entityId ?? activity.id,
      activityJson: JSON.stringify(activity),
      state: mapItemState(activity),
      startedAt: activity.startedAt ?? null,
      completedAt: activity.completedAt ?? null,
      endedAt: activity.completedAt ?? null,
      activeSeconds: Math.round(activity.activeSeconds ?? 0),
      plannedSeconds: activity.block?.allocatedSeconds ?? null,
      pausedSeconds: 0,
      idleSeconds: 0,
      completionReason: activity.block?.outcome ?? activity.skipOrPostponeReason ?? null,
      completionEventId: activity.completionEventId ?? null,
      outcomesJson: JSON.stringify({
        outcome: activity.block?.outcome ?? null,
        reviewedCount: activity.block?.reviewedCardIds?.length ?? 0,
        reviewedCardIds: activity.block?.reviewedCardIds ?? [],
      }),
      progressBeforeJson: null,
      progressAfterJson: null,
      resumeCheckpointJson: activity.resumeState ? JSON.stringify(activity.resumeState) : null,
    };
  });

  const completedCount = session.activities.filter((a) => a.status === "completed").length;
  const skippedCount = session.activities.filter(
    (a) => a.status === "skipped" || a.status === "postponed",
  ).length;

  return {
    id: session.id,
    title: session.title,
    mode: session.mode,
    profileId: session.profileId,
    timingPolicy: session.timingPolicy ?? "guided",
    goalId: session.goalReferences[0] ?? null,
    studyPlanId: null,
    timeBudgetMinutes: session.timeBudgetMinutes,
    plannedDurationSeconds:
      session.timeBudgetMinutes != null ? session.timeBudgetMinutes * 60 : null,
    elapsedActiveSeconds: Math.round(session.elapsedActiveSeconds),
    elapsedWallClockSeconds: wallClockSeconds,
    pausedSeconds: Math.round(session.pausedSeconds ?? 0),
    idleSeconds: Math.round(session.idleSeconds ?? 0),
    breakSeconds: Math.round(session.breakSeconds ?? 0),
    status: session.status,
    lifecycleState: mapLifecycleState(session),
    completionReason: completionReason ?? null,
    currentItemIndex: session.currentActivityIndex,
    activitiesCompletedCount: completedCount,
    activitiesSkippedCount: skippedCount,
    isLocalOnly: session.isLocalOnly,
    configSnapshotJson: JSON.stringify({
      profileId: session.profileId,
      timingPolicy: session.timingPolicy ?? "guided",
      timeBudgetMinutes: session.timeBudgetMinutes,
      goalReferences: session.goalReferences,
      plannedActivities: session.activities.map((a) => ({
        id: a.id,
        activityType: a.activityType,
        title: a.title,
        allocatedSeconds: a.block?.allocatedSeconds ?? null,
      })),
    }),
    userFeedback: null,
    startedAt: session.createdAt,
    pausedAt: session.pausedAt,
    completedAt: session.completedAt,
    endedAt:
      session.status === "completed" || session.status === "abandoned"
        ? session.completedAt ?? session.updatedAt
        : null,
    items,
  };
}

export function persistSessionCheckpoint(
  session: LearningSession,
  completionReason?: string | null,
): void {
  const input = toUpsertLearningSessionInput(session, completionReason);
  void upsertLearningSession(input).catch(() => {});

  // Also ensure finalized guided sessions emit overlap-safe activity intervals per block
  if (session.status === "completed" || session.status === "abandoned") {
    for (const activity of session.activities) {
      const secs = Math.round(activity.activeSeconds ?? 0);
      if (secs <= 0) continue;
      const modality =
        activity.activityType === "flashcard_review"
          ? "flashcard_review"
          : activity.activityType === "media_consumption"
            ? "video"
            : "reading";
      const startedAt = activity.startedAt ?? session.createdAt;
      const endedAt = activity.completedAt ?? session.completedAt ?? session.updatedAt;
      void recordActivityInterval({
        idempotencyKey: `guided:${session.id}:${activity.id}`,
        modality,
        surface: "unified_session",
        sessionId: session.id,
        entityKind: activity.sourceReferences[0]?.entityKind ?? null,
        entityId: activity.sourceReferences[0]?.entityId ?? null,
        documentId: activity.sourceReferences[0]?.documentId ?? null,
        startedAt,
        endedAt,
        activeSeconds: secs,
        wallClockSeconds: secs,
      }).catch(() => {});
    }
  }
}
