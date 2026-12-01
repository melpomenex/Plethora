/**
 * Centralized Formal Metric Registry for Plethora Learning Analytics.
 *
 * Every displayed metric has a stable ID, unit, explicit formula, data sources,
 * epistemic classification (`measured` | `estimated` | `inferred`), and
 * empty-state / zero-denominator behavior.
 */

export type EpistemicKind = "measured" | "estimated" | "inferred";
export type MetricUnit = "seconds" | "minutes" | "count" | "percentage" | "ratio" | "score" | "days";
export type MetricCategory =
  | "general"
  | "sessions"
  | "memory"
  | "reading_media"
  | "knowledge_creation"
  | "study_plans"
  | "consistency";

export interface MetricDefinition {
  id: string;
  name: string;
  description: string;
  category: MetricCategory;
  unit: MetricUnit;
  formula: string;
  dataSources: string[];
  supportedFilters: string[];
  applicableModes: Array<"all" | "guided" | "independent">;
  minDataRequirement: string;
  emptyStateBehavior: "unavailable" | "zero";
  epistemicKind: EpistemicKind;
}

export const METRIC_REGISTRY: Record<string, MetricDefinition> = {
  total_active_learning_time: {
    id: "total_active_learning_time",
    name: "Total Active Learning Time",
    description:
      "Total eligible active and background-audio learning time across all modalities, computed as the union of overlapping time intervals so concurrent activities are never double-counted.",
    category: "general",
    unit: "seconds",
    formula: "duration(union([started_at, ended_at] for eligible active + background intervals))",
    dataSources: ["learning_activity_intervals"],
    supportedFilters: ["dateRange", "modeScope", "modality"],
    applicableModes: ["all", "guided", "independent"],
    minDataRequirement: "At least 1 recorded activity interval",
    emptyStateBehavior: "zero",
    epistemicKind: "measured",
  },
  guided_learning_time: {
    id: "guided_learning_time",
    name: "Guided Learning Time",
    description: "Active learning time recorded inside dashboard-configured guided learning sessions.",
    category: "general",
    unit: "seconds",
    formula: "duration(union(intervals where session_id IS NOT NULL))",
    dataSources: ["learning_activity_intervals", "learning_sessions"],
    supportedFilters: ["dateRange", "modality", "profileId"],
    applicableModes: ["all", "guided"],
    minDataRequirement: "At least 1 guided session interval",
    emptyStateBehavior: "zero",
    epistemicKind: "measured",
  },
  independent_learning_time: {
    id: "independent_learning_time",
    name: "Independent Learning Time",
    description: "Active learning time recorded outside guided learning sessions.",
    category: "general",
    unit: "seconds",
    formula: "duration(union(intervals where session_id IS NULL))",
    dataSources: ["learning_activity_intervals"],
    supportedFilters: ["dateRange", "modality"],
    applicableModes: ["all", "independent"],
    minDataRequirement: "At least 1 independent activity interval",
    emptyStateBehavior: "zero",
    epistemicKind: "measured",
  },
  session_completion_rate: {
    id: "session_completion_rate",
    name: "Session Completion Rate",
    description: "Percentage of finalized guided sessions that reached completion without early exit or abandonment.",
    category: "sessions",
    unit: "percentage",
    formula: "(completed_sessions / (completed + ended_early + abandoned sessions)) * 100",
    dataSources: ["learning_sessions"],
    supportedFilters: ["dateRange", "profileId"],
    applicableModes: ["all", "guided"],
    minDataRequirement: "At least 1 finalized guided session",
    emptyStateBehavior: "unavailable",
    epistemicKind: "measured",
  },
  observed_recall_success_rate: {
    id: "observed_recall_success_rate",
    name: "Observed Recall Success Rate",
    description: "Share of graded flashcard review events rated Hard, Good, or Easy (not Again).",
    category: "memory",
    unit: "percentage",
    formula: "(COUNT(rating >= 2 or >= 3? Hard/Good/Easy / total graded reviews) * 100",
    dataSources: ["learning_events", "review_results"],
    supportedFilters: ["dateRange", "modeScope"],
    applicableModes: ["all", "guided", "independent"],
    minDataRequirement: "At least 1 graded review event",
    emptyStateBehavior: "unavailable",
    epistemicKind: "measured",
  },
  estimated_retrievability: {
    id: "estimated_retrievability",
    name: "Estimated Retrievability (FSRS)",
    description: "Scheduler-estimated probability of recall for FSRS-scheduled cards. Unavailable for SM-20-only cards.",
    category: "memory",
    unit: "percentage",
    formula: "AVG((1 + elapsed_days / (9 * stability))^-1) * 100 across FSRS cards",
    dataSources: ["learning_items"],
    supportedFilters: ["collection"],
    applicableModes: ["all"],
    minDataRequirement: "At least 1 active card with FSRS stability",
    emptyStateBehavior: "unavailable",
    epistemicKind: "estimated",
  },
  avg_review_seconds_per_card: {
    id: "avg_review_seconds_per_card",
    name: "Average Review Duration",
    description: "Attributable active flashcard review time divided by eligible review events.",
    category: "memory",
    unit: "seconds",
    formula: "active_review_seconds / total_reviews",
    dataSources: ["learning_activity_intervals", "learning_events"],
    supportedFilters: ["dateRange", "modeScope"],
    applicableModes: ["all", "guided", "independent"],
    minDataRequirement: "At least 1 review event and recorded review interval",
    emptyStateBehavior: "unavailable",
    epistemicKind: "measured",
  },
  goal_adherence_ratio: {
    id: "goal_adherence_ratio",
    name: "Goal Adherence",
    description: "Ratio of actual learning output to the goal target that was active during that historical period.",
    category: "consistency",
    unit: "ratio",
    formula: "actual_value / period_active_target_value",
    dataSources: ["learning_goal_target_versions", "learning_activity_intervals"],
    supportedFilters: ["dateRange"],
    applicableModes: ["all"],
    minDataRequirement: "Active goal target for the evaluated date",
    emptyStateBehavior: "unavailable",
    epistemicKind: "measured",
  },
  exam_completion_rate: {
    id: "exam_completion_rate",
    name: "Examination Completion Rate",
    description: "Percentage of started examination attempts that were completed or graded.",
    category: "study_plans",
    unit: "percentage",
    formula: "(completed_or_graded_attempts / total_attempts) * 100",
    dataSources: ["exam_attempts"],
    supportedFilters: ["dateRange"],
    applicableModes: ["all"],
    minDataRequirement: "At least 1 examination attempt",
    emptyStateBehavior: "unavailable",
    epistemicKind: "measured",
  },
};

export function getMetricDefinition(id: string): MetricDefinition | undefined {
  return METRIC_REGISTRY[id];
}

export function formatMetricValue(
  value: number | null | undefined,
  unit: MetricUnit,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Unavailable";
  }
  switch (unit) {
    case "seconds": {
      const whole = Math.max(0, Math.round(value));
      const h = Math.floor(whole / 3600);
      const m = Math.floor((whole % 3600) / 60);
      const s = whole % 60;
      if (h > 0) return `${h}h ${m}m`;
      if (m > 0) return `${m}m ${s}s`;
      return `${s}s`;
    }
    case "minutes":
      return `${Math.round(value)}m`;
    case "percentage":
      return `${value.toFixed(1)}%`;
    case "ratio":
      return `${(value * 100).toFixed(0)}%`;
    case "days":
      return `${Math.round(value)}d`;
    case "score":
      return value.toFixed(1);
    case "count":
    default:
      return Math.round(value).toLocaleString();
  }
}
