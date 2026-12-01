import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { formatMetricValue, getMetricDefinition } from "../metricRegistry";
import { deriveLearningInsights } from "../insightsEngine";
import { toUpsertLearningSessionInput } from "../../learning-runtime/sessionPersistence";
import { SessionHistoryPanel } from "../../../components/analytics/SessionHistoryPanel";
import { GuidedSessionSummary } from "../../../components/today/GuidedSessionSummary";
import type { ComprehensiveAnalyticsReport } from "../../../api/analytics";
import type { PersistedLearningSession } from "../../../api/learning-sessions";
import type { LearningSession, LearningSessionSummary } from "../../../types/learningActivity";

function makeBaseReport(
  overrides: Partial<ComprehensiveAnalyticsReport> = {},
): ComprehensiveAnalyticsReport {
  return {
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    modeScope: "all",
    totalActiveSeconds: 3600,
    guidedActiveSeconds: 1800,
    independentActiveSeconds: 1800,
    backgroundAudioSeconds: 0,
    learningDays: 10,
    avgActiveSecondsPerDay: 360,
    avgSessionDurationSeconds: 1800,
    medianSessionDurationSeconds: 1800,
    longestSessionSeconds: 1800,
    plannedSessionSeconds: 1800,
    byModality: [],
    byHourOfDay: new Array(24).fill(0),
    byDayOfWeek: new Array(7).fill(0),
    sessionsStarted: 6,
    sessionsCompleted: 5,
    sessionsEndedEarly: 1,
    sessionsInterrupted: 0,
    sessionsAbandoned: 0,
    sessionCompletionRate: 83.3,
    activitiesCompleted: 15,
    activitiesSkipped: 1,
    fullScheduleCompletions: 4,
    byPreset: [],
    totalReviews: 30,
    uniqueCardsReviewed: 20,
    newCardsIntroduced: 5,
    lapsesCount: 2,
    observedRecallSuccessRate: 93.3,
    estimatedRetrievability: null,
    avgStability: null,
    avgDifficulty: null,
    ratingDistribution: { again: 2, hard: 3, good: 20, easy: 5 },
    dueCardsCount: 10,
    overdueCardsCount: 2,
    avgReviewSecondsPerCard: 12,
    reviewsPerActiveMinute: 5,
    documentsStudied: 3,
    documentsCompleted: 1,
    extractsCreated: 4,
    highlightsCreated: 2,
    annotationsCreated: 1,
    notesCreated: 1,
    cardsCreatedUser: 5,
    cardsCreatedAi: 0,
    summariesGenerated: 0,
    videoSeconds: 0,
    videoContentCoveredSeconds: 0,
    podcastSeconds: 0,
    audiobookSeconds: 0,
    studyPlansActive: 1,
    studyPlansCompleted: 0,
    objectivesCompleted: 2,
    examsAttempted: 0,
    examCompletionRate: null,
    avgExamScore: null,
    dailySeries: [],
    currentStreakDays: 4,
    longestStreakDays: 4,
    comparison: null,
    ...overrides,
  };
}

function makeSession(
  id: string,
  plannedSec: number,
  state: "completed" | "ended_early" = "completed",
): PersistedLearningSession {
  return {
    id,
    title: "Guided Session",
    mode: "learning",
    profileId: "balanced",
    timingPolicy: "guided",
    goalId: null,
    studyPlanId: null,
    timeBudgetMinutes: Math.round(plannedSec / 60),
    plannedDurationSeconds: plannedSec,
    elapsedActiveSeconds: plannedSec,
    elapsedWallClockSeconds: plannedSec,
    pausedSeconds: 0,
    idleSeconds: 0,
    breakSeconds: 0,
    status: "completed",
    lifecycleState: state,
    completionReason: state === "completed" ? "session_time" : "finished",
    currentItemIndex: 2,
    activitiesCompletedCount: 3,
    activitiesSkippedCount: 0,
    isLocalOnly: false,
    configSnapshotJson: "{}",
    userFeedback: null,
    startedAt: "2026-11-15T09:00:00Z",
    pausedAt: null,
    completedAt: "2026-11-15T09:30:00Z",
    endedAt: "2026-11-15T09:30:00Z",
    createdAt: "2026-11-15T09:00:00Z",
    updatedAt: "2026-11-15T09:30:00Z",
    reviewsCount: 6,
    successfulRecallsCount: 6,
    totalActivitiesCount: 3,
  };
}

describe("Metric Registry & Insights Engine", () => {
  it("formats unavailable metrics honestly instead of fabricating zero", () => {
    expect(formatMetricValue(null, "percentage")).toBe("Unavailable");
    expect(formatMetricValue(undefined, "seconds")).toBe("Unavailable");
    expect(getMetricDefinition("estimated_retrievability")?.epistemicKind).toBe("estimated");
  });

  it("suppresses habit insights when fewer than 5 sessions exist", () => {
    const insights = deriveLearningInsights({
      report: makeBaseReport({ sessionsStarted: 2, sessionsCompleted: 2, learningDays: 2, currentStreakDays: 1 }),
      sessions: [makeSession("s1", 1800), makeSession("s2", 3600, "ended_early")],
    });
    expect(insights.some((i) => i.category === "habit")).toBe(false);
    expect(insights.some((i) => i.category === "progress")).toBe(false);
  });

  it("derives non-causal session-length habit insight when sufficient evidence exists", () => {
    const sessions = [
      makeSession("s1", 1500, "completed"),
      makeSession("s2", 1800, "completed"),
      makeSession("s3", 1800, "completed"),
      makeSession("l1", 2700, "ended_early"),
      makeSession("l2", 3600, "ended_early"),
      makeSession("l3", 3600, "completed"),
    ];
    const insights = deriveLearningInsights({
      report: makeBaseReport(),
      sessions,
    });
    const habit = insights.find((i) => i.dedupeKey === "habit:shorter_sessions_higher_completion");
    expect(habit).toBeDefined();
    expect(habit?.suggestedAction?.actionType).toBe("apply_session_duration");
  });

  it("converts the 30-minute observed session fixture accurately", () => {
    const session: LearningSession = {
      id: "obs-30m",
      title: "Morning Session",
      mode: "learning",
      status: "completed",
      profileId: "balanced",
      goalReferences: [],
      timeBudgetMinutes: 30,
      elapsedActiveSeconds: 1800,
      currentActivityIndex: 2,
      isLocalOnly: false,
      isAiExcluded: false,
      createdAt: "2026-12-01T09:00:00Z",
      updatedAt: "2026-12-01T09:30:00Z",
      pausedAt: null,
      completedAt: "2026-12-01T09:30:00Z",
      crossSurfaceNotices: [],
      timingPolicy: "guided",
      activities: [
        {
          id: "a1",
          activityType: "source_reading",
          title: "First learning activity",
          status: "completed",
          dedupeKey: "doc:1",
          sourceReferences: [{ entityKind: "document", entityId: "doc-1", documentId: "doc-1" }],
          conceptReferences: [],
          goalReferences: [],
          estimatedMinutes: 9,
          priorityMetadata: { score: 1 },
          prerequisiteRequirements: [],
          recommendationReason: "Due",
          capabilityRequirements: { required: [], optional: [] },
          resumeState: null,
          completionPolicy: { mode: "explicit" },
          isLocalOnly: false,
          isAiExcluded: false,
          examIsolated: false,
          activeSeconds: 514,
          block: { kind: "reading", allocatedSeconds: 514, outcome: "activity_time" },
        },
        {
          id: "a2",
          activityType: "flashcard_review",
          title: "Flashcard review",
          status: "completed",
          dedupeKey: "review:queue",
          sourceReferences: [{ entityKind: "learning_item", entityId: "queue" }],
          conceptReferences: [],
          goalReferences: [],
          estimatedMinutes: 13,
          priorityMetadata: { score: 1 },
          prerequisiteRequirements: [],
          recommendationReason: "Due",
          capabilityRequirements: { required: [], optional: [] },
          resumeState: null,
          completionPolicy: { mode: "explicit" },
          isLocalOnly: false,
          isAiExcluded: false,
          examIsolated: false,
          activeSeconds: 771,
          block: {
            kind: "review",
            allocatedSeconds: 771,
            outcome: "activity_time",
            reviewedCardIds: ["c1", "c2", "c3", "c4", "c5", "c6"],
          },
        },
        {
          id: "a3",
          activityType: "source_reading",
          title: "Final learning activity",
          status: "completed",
          dedupeKey: "doc:2",
          sourceReferences: [{ entityKind: "document", entityId: "doc-2", documentId: "doc-2" }],
          conceptReferences: [],
          goalReferences: [],
          estimatedMinutes: 8,
          priorityMetadata: { score: 1 },
          prerequisiteRequirements: [],
          recommendationReason: "Due",
          capabilityRequirements: { required: [], optional: [] },
          resumeState: null,
          completionPolicy: { mode: "explicit" },
          isLocalOnly: false,
          isAiExcluded: false,
          examIsolated: false,
          activeSeconds: 515,
          block: { kind: "reading", allocatedSeconds: 515, outcome: "session_time" },
        },
      ],
    };

    const input = toUpsertLearningSessionInput(session, "session_time");
    expect(input.elapsedActiveSeconds).toBe(1800);
    expect(input.items[0].activeSeconds).toBe(514);
    expect(input.items[1].activeSeconds).toBe(771);
    expect(JSON.parse(input.items[1].outcomesJson).reviewedCount).toBe(6);
    expect(input.items[2].activeSeconds).toBe(515);
  });

  it("renders deleted source gracefully in SessionHistoryPanel detail", () => {
    const session = makeSession("s-del", 1800);
    render(
      <SessionHistoryPanel
        page={{ sessions: [session], totalCount: 1 }}
        selectedDetail={{
          session,
          items: [
            {
              id: "i1",
              sessionId: "s-del",
              position: 0,
              activityId: "a1",
              dedupeKey: "doc:deleted",
              kind: "source_reading",
              title: "Deleted Paper",
              targetEntityType: "document",
              targetEntityId: "doc-deleted",
              activityJson: "{}",
              state: "completed",
              startedAt: null,
              completedAt: null,
              endedAt: null,
              activeSeconds: 514,
              plannedSeconds: 514,
              pausedSeconds: 0,
              idleSeconds: 0,
              completionReason: "activity_time",
              completionEventId: null,
              outcomesJson: "{}",
              progressBeforeJson: null,
              progressAfterJson: null,
              resumeCheckpointJson: null,
              sourceExists: false,
            },
          ],
          comparison: {
            comparableSessionsCount: 0,
            avgActiveSeconds: null,
            avgCompletionRate: null,
            avgReviewsCount: null,
          },
        }}
        filter={{}}
        onUpdateFilter={vi.fn()}
        onSelectSession={vi.fn()}
        onCloseDetail={vi.fn()}
      />,
    );

    expect(screen.getByText("Deleted Paper")).toBeTruthy();
    expect(screen.getByText("Source deleted")).toBeTruthy();
  });

  it("renders GuidedSessionSummary with Done, View session details, and View analytics", () => {
    const onDone = vi.fn();
    const summary: LearningSessionSummary = {
      sessionId: "obs-30m",
      title: "Morning Session",
      status: "completed",
      mode: "learning",
      totalActivities: 3,
      completedCount: 3,
      skippedCount: 0,
      postponedCount: 0,
      pendingCount: 0,
      inProgressCount: 0,
      degradedCount: 0,
      completedViaExternalSurfaceCount: 0,
      totalEstimatedMinutes: 30,
      remainingEstimatedMinutes: 0,
      elapsedActiveSeconds: 1800,
      timeBudgetMinutes: 30,
      completionRate: 1,
      goalReferences: [],
      conceptReferences: [],
      completedByType: { source_reading: 2, flashcard_review: 1 },
      blocks: [
        {
          activityId: "a2",
          title: "Flashcard review",
          kind: "review",
          allocatedSeconds: 771,
          activeSeconds: 771,
          reviewedCount: 6,
          outcome: "activity_time",
        },
      ],
    };

    render(<GuidedSessionSummary summary={summary} onDone={onDone} />);
    fireEvent.click(screen.getByText("Done"));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(screen.getByText("View session details")).toBeTruthy();
    expect(screen.getByText("View analytics")).toBeTruthy();
  });
});
