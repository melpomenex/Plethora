/**
 * Local-first Deterministic Learning Insights Engine.
 *
 * Operates completely offline without any LLM or cloud API.
 * Enforces strict statistical validity thresholds (minimum sample sizes,
 * minimum observation periods, non-causal language, and suppression on sparse data).
 */

import type { ComprehensiveAnalyticsReport } from "../../api/analytics";
import type { PersistedLearningSession } from "../../api/learning-sessions";

export type InsightCategory =
  | "progress"
  | "memory"
  | "habit"
  | "balance"
  | "study_plan"
  | "goal";

export type EvidenceSufficiency = "high" | "moderate" | "preliminary";

export interface InsightAction {
  label: string;
  actionType:
    | "open_review"
    | "open_documents"
    | "apply_session_duration"
    | "open_study_plans"
    | "open_habits";
  payload?: Record<string, unknown>;
}

export interface LearningInsight {
  id: string;
  dedupeKey: string;
  category: InsightCategory;
  title: string;
  explanation: string;
  supportingMetrics: Array<{ label: string; value: string }>;
  analysisPeriod: string;
  comparisonPeriod?: string;
  sampleSize: number;
  confidence: EvidenceSufficiency;
  suggestedAction?: InsightAction;
  createdAt: string;
}

export const INSIGHT_THRESHOLDS = {
  MIN_SESSIONS_FOR_HABIT: 5,
  MIN_REVIEWS_FOR_RETENTION: 20,
  MIN_DAYS_FOR_TREND: 7,
  MIN_SHORT_VS_LONG_PER_BUCKET: 3,
  MIN_STREAK_FOR_RECOGNITION: 3,
} as const;

export interface InsightsEngineInput {
  report: ComprehensiveAnalyticsReport;
  sessions: PersistedLearningSession[];
  dismissedKeys?: ReadonlySet<string>;
  disabledCategories?: ReadonlySet<string>;
  dailyGoalMinutes?: number | null;
}

export function deriveLearningInsights(input: InsightsEngineInput): LearningInsight[] {
  const { report, sessions } = input;
  const dismissed = input.dismissedKeys ?? new Set<string>();
  const disabled = input.disabledCategories ?? new Set<string>();
  const nowIso = new Date().toISOString();
  const periodLabel = `${report.startDate} to ${report.endDate}`;
  const candidates: LearningInsight[] = [];

  // 1. Progress: Active learning time trend (requires comparison period & sufficient days)
  if (
    !disabled.has("progress") &&
    report.learningDays >= INSIGHT_THRESHOLDS.MIN_DAYS_FOR_TREND &&
    report.comparison?.activeSecondsDeltaPct != null
  ) {
    const delta = report.comparison.activeSecondsDeltaPct;
    if (Math.abs(delta) >= 15) {
      const direction = delta > 0 ? "increased" : "decreased";
      candidates.push({
        id: `progress-time-${report.endDate}`,
        dedupeKey: `progress:active_time:${direction}:${report.startDate}:${report.endDate}`,
        category: "progress",
        title: `Active learning time ${direction} by ${Math.abs(delta).toFixed(0)}%`,
        explanation: `Your active learning time ${direction} compared with the previous comparable period across ${report.learningDays} active days.`,
        supportingMetrics: [
          { label: "Current active time", value: `${Math.round(report.totalActiveSeconds / 60)}m` },
          { label: "Period change", value: `${delta > 0 ? "+" : ""}${delta.toFixed(0)}%` },
        ],
        analysisPeriod: periodLabel,
        comparisonPeriod: "Previous comparable period",
        sampleSize: report.learningDays,
        confidence: report.learningDays >= 14 ? "high" : "moderate",
        createdAt: nowIso,
      });
    }
  }

  // 2. Progress: Consistency streak
  if (
    !disabled.has("progress") &&
    report.currentStreakDays >= INSIGHT_THRESHOLDS.MIN_STREAK_FOR_RECOGNITION
  ) {
    candidates.push({
      id: `progress-streak-${report.currentStreakDays}`,
      dedupeKey: `progress:streak:${report.endDate}`,
      category: "progress",
      title: `${report.currentStreakDays}-day learning streak`,
      explanation: `You have recorded learning activity across ${report.currentStreakDays} consecutive days.`,
      supportingMetrics: [
        { label: "Current streak", value: `${report.currentStreakDays} days` },
        { label: "Longest in period", value: `${report.longestStreakDays} days` },
      ],
      analysisPeriod: periodLabel,
      sampleSize: report.currentStreakDays,
      confidence: "high",
      createdAt: nowIso,
    });
  }

  // 3. Memory: Review backlog & recall rate
  if (!disabled.has("memory")) {
    if (report.overdueCardsCount >= 25) {
      candidates.push({
        id: "memory-overdue-backlog",
        dedupeKey: `memory:overdue_backlog:${Math.floor(report.overdueCardsCount / 25)}`,
        category: "memory",
        title: `${report.overdueCardsCount} cards are currently overdue`,
        explanation: `Your review backlog has ${report.overdueCardsCount} overdue cards out of ${report.dueCardsCount} due cards. Focused review sessions can help stabilize recall.`,
        supportingMetrics: [
          { label: "Overdue cards", value: String(report.overdueCardsCount) },
          { label: "Total due", value: String(report.dueCardsCount) },
        ],
        analysisPeriod: periodLabel,
        sampleSize: report.dueCardsCount,
        confidence: "high",
        suggestedAction: {
          label: "Start review",
          actionType: "open_review",
        },
        createdAt: nowIso,
      });
    }

    if (
      report.totalReviews >= INSIGHT_THRESHOLDS.MIN_REVIEWS_FOR_RETENTION &&
      report.observedRecallSuccessRate != null &&
      report.comparison?.recallRateDeltaPts != null &&
      report.comparison.recallRateDeltaPts >= 3.0
    ) {
      candidates.push({
        id: `memory-recall-improving-${report.endDate}`,
        dedupeKey: `memory:recall_improving:${report.endDate}`,
        category: "memory",
        title: "Observed recall success rate is improving",
        explanation: `Across ${report.totalReviews} graded reviews, observed recall improved by ${report.comparison.recallRateDeltaPts.toFixed(1)} percentage points compared with the previous period.`,
        supportingMetrics: [
          { label: "Observed recall", value: `${report.observedRecallSuccessRate.toFixed(1)}%` },
          { label: "Reviews", value: String(report.totalReviews) },
        ],
        analysisPeriod: periodLabel,
        comparisonPeriod: "Previous comparable period",
        sampleSize: report.totalReviews,
        confidence: report.totalReviews >= 50 ? "high" : "moderate",
        createdAt: nowIso,
      });
    }
  }

  // 4. Habits: Shorter vs longer session completion rate (strictly gated by MIN_SESSIONS_FOR_HABIT)
  if (!disabled.has("habit") && sessions.length >= INSIGHT_THRESHOLDS.MIN_SESSIONS_FOR_HABIT) {
    const finalized = sessions.filter((s) =>
      ["completed", "ended_early", "abandoned"].includes(s.lifecycleState),
    );
    const shortSessions = finalized.filter(
      (s) => (s.plannedDurationSeconds ?? s.elapsedActiveSeconds) <= 1800,
    );
    const longSessions = finalized.filter(
      (s) => (s.plannedDurationSeconds ?? s.elapsedActiveSeconds) > 1800,
    );
    if (
      shortSessions.length >= INSIGHT_THRESHOLDS.MIN_SHORT_VS_LONG_PER_BUCKET &&
      longSessions.length >= INSIGHT_THRESHOLDS.MIN_SHORT_VS_LONG_PER_BUCKET
    ) {
      const shortRate =
        shortSessions.filter((s) => s.lifecycleState === "completed").length /
        shortSessions.length;
      const longRate =
        longSessions.filter((s) => s.lifecycleState === "completed").length /
        longSessions.length;
      if (shortRate - longRate >= 0.15) {
        candidates.push({
          id: "habit-shorter-sessions-completion",
          dedupeKey: "habit:shorter_sessions_higher_completion",
          category: "habit",
          title: "20–30 minute sessions have had higher completion rates",
          explanation: `Sessions planned for 30 minutes or less were associated with a ${(shortRate * 100).toFixed(0)}% completion rate compared with ${(longRate * 100).toFixed(0)}% for longer sessions. Consider trying a 30-minute session configuration.`,
          supportingMetrics: [
            { label: "≤30m completion", value: `${(shortRate * 100).toFixed(0)}% (n=${shortSessions.length})` },
            { label: ">30m completion", value: `${(longRate * 100).toFixed(0)}% (n=${longSessions.length})` },
          ],
          analysisPeriod: periodLabel,
          sampleSize: finalized.length,
          confidence: finalized.length >= 10 ? "high" : "moderate",
          suggestedAction: {
            label: "Use 30m session",
            actionType: "apply_session_duration",
            payload: { minutes: 30 },
          },
          createdAt: nowIso,
        });
      }
    }
  }

  // 5. Balance: Created cards vs reviews, or heavy review-to-reading skew
  if (!disabled.has("balance")) {
    const totalCreatedCards = report.cardsCreatedUser + report.cardsCreatedAi;
    if (totalCreatedCards >= 15 && report.totalReviews === 0) {
      candidates.push({
        id: "balance-unreviewed-created-cards",
        dedupeKey: `balance:unreviewed_cards:${report.endDate}`,
        category: "balance",
        title: `${totalCreatedCards} cards created without recent reviews`,
        explanation: `You created ${totalCreatedCards} flashcards in this period without recording review events. Scheduling a short review block can help consolidate new material.`,
        supportingMetrics: [
          { label: "Cards created", value: String(totalCreatedCards) },
          { label: "Reviews", value: "0" },
        ],
        analysisPeriod: periodLabel,
        sampleSize: totalCreatedCards,
        confidence: "moderate",
        suggestedAction: {
          label: "Open review queue",
          actionType: "open_review",
        },
        createdAt: nowIso,
      });
    }
  }

  // 6. Study Plans: Progress without assessments
  if (
    !disabled.has("study_plan") &&
    report.studyPlansActive > 0 &&
    report.objectivesCompleted >= 3 &&
    report.examsAttempted === 0
  ) {
    candidates.push({
      id: "study-plan-unassessed-progress",
      dedupeKey: `study_plan:unassessed:${report.endDate}`,
      category: "study_plan",
      title: "Study Plan progress has not been assessed recently",
      explanation: `You completed ${report.objectivesCompleted} learning objectives across ${report.studyPlansActive} active Study Plan(s) without an examination or assessment attempt in this period.`,
      supportingMetrics: [
        { label: "Objectives completed", value: String(report.objectivesCompleted) },
        { label: "Exams attempted", value: "0" },
      ],
      analysisPeriod: periodLabel,
      sampleSize: report.objectivesCompleted,
      confidence: "moderate",
      suggestedAction: {
        label: "View Study Plans",
        actionType: "open_study_plans",
      },
      createdAt: nowIso,
    });
  }

  // 7. Goals: Gentle calibration when daily target regularly exceeds actual study time
  if (
    !disabled.has("goal") &&
    input.dailyGoalMinutes &&
    input.dailyGoalMinutes > 0 &&
    report.learningDays >= INSIGHT_THRESHOLDS.MIN_DAYS_FOR_TREND &&
    report.avgActiveSecondsPerDay != null
  ) {
    const avgMin = report.avgActiveSecondsPerDay / 60;
    if (avgMin < input.dailyGoalMinutes * 0.55 && avgMin >= 5) {
      const suggested = Math.max(10, Math.round(avgMin / 5) * 5);
      candidates.push({
        id: "goal-calibration",
        dedupeKey: `goal:calibration:${input.dailyGoalMinutes}:${suggested}`,
        category: "goal",
        title: `Your daily goal (${input.dailyGoalMinutes}m) is well above your recent average (${Math.round(avgMin)}m)`,
        explanation: `Over ${report.learningDays} active days, your average was ${Math.round(avgMin)} minutes per active day. Adjusting your daily target closer to ${suggested} minutes can keep your schedule realistic.`,
        supportingMetrics: [
          { label: "Current target", value: `${input.dailyGoalMinutes}m/day` },
          { label: "Recent average", value: `${Math.round(avgMin)}m/day` },
        ],
        analysisPeriod: periodLabel,
        sampleSize: report.learningDays,
        confidence: "moderate",
        suggestedAction: {
          label: "Review goals",
          actionType: "open_habits",
        },
        createdAt: nowIso,
      });
    }
  }

  // Filter dismissed & deduplicate
  const seen = new Set<string>();
  return candidates.filter((insight) => {
    if (dismissed.has(insight.dedupeKey)) return false;
    if (seen.has(insight.dedupeKey)) return false;
    seen.add(insight.dedupeKey);
    return true;
  });
}
