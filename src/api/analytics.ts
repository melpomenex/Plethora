import { invokeCommand } from "../lib/tauri";

export interface DashboardStats {
  total_cards: number;
  cards_due_today: number;
  cards_learned: number;
  reviews_today: number;
  study_streak: number;
  retention_rate: number;
  average_difficulty: number;
  total_documents: number;
  total_extracts: number;
  due_documents: number;
  cards_reviewed_today: number;
  daily_goal: number;
}

export interface ActivityDay {
  date: string;
  reviews_count: number;
  cards_learned: number;
  time_spent_minutes: number;
  retention_rate: number;
}

export interface MemoryStats {
  average_stability: number;
  average_difficulty: number;
  mature_cards: number;
  young_cards: number;
  new_cards: number;
}

export interface CategoryStats {
  category: string;
  card_count: number;
  reviews_count: number;
  retention_rate: number;
}

export interface LeechItem {
  id: string;
  question: string;
  lapses: number;
  review_count: number;
  suggested_actions: string[];
}

/**
 * Get dashboard statistics
 */
export async function getDashboardStats(collectionId?: string): Promise<DashboardStats> {
  return await invokeCommand<DashboardStats>("get_dashboard_stats", { collectionId });
}

/**
 * Get memory statistics
 */
export async function getMemoryStats(): Promise<MemoryStats> {
  return await invokeCommand<MemoryStats>("get_memory_stats");
}

/**
 * Get activity data for the last N days
 */
export async function getActivityData(days: number = 30): Promise<ActivityDay[]> {
  const result = await invokeCommand<ActivityDay[] | null>("get_activity_data", { days });
  if (!Array.isArray(result)) {
    console.warn("[analytics] get_activity_data returned non-array result", result);
  }
  return Array.isArray(result) ? result : [];
}

/**
 * Get category statistics
 */
export async function getCategoryStats(): Promise<CategoryStats[]> {
  const result = await invokeCommand<CategoryStats[] | null>("get_category_stats");
  if (!Array.isArray(result)) {
    console.warn("[analytics] get_category_stats returned non-array result", result);
  }
  return Array.isArray(result) ? result : [];
}

export async function getLeechDashboard(threshold: number = 8): Promise<LeechItem[]> {
  const result = await invokeCommand<LeechItem[] | null>("get_leech_dashboard", { threshold });
  if (!Array.isArray(result)) {
    console.warn("[analytics] get_leech_dashboard returned non-array result", result);
  }
  return Array.isArray(result) ? result : [];
}

export interface WorkloadDay {
  date: string;
  due_count: number;
  reviewed_count: number;
  new_count: number;
}

export interface WorkloadDayDetail {
  item_id: string;
  question: string;
  answer: string | null;
  document_title: string;
  item_type: string;
  state: string;
  review_rating: number | null;
}

export interface ForecastPoint {
  date: string;
  due_learning_items: number;
  due_documents: number;
  /** Text extracts due this day (part of due_total). */
  due_extracts?: number;
  /** Video extracts due this day (part of due_total). */
  due_video_extracts?: number;
  due_total: number;
  /** True for the leading overdue/backlog bucket. */
  is_backlog?: boolean;
}

export interface ForecastSummary {
  horizon_days: number;
  due_total: number;
}

export interface WorkloadForecast {
  points: ForecastPoint[];
  summaries: ForecastSummary[];
}

/**
 * Get daily workload data for a date range
 */
export async function getWorkloadData(startDate: string, endDate: string): Promise<WorkloadDay[]> {
  const result = await invokeCommand<WorkloadDay[] | null>("get_workload_data", { start_date: startDate, end_date: endDate });
  if (!Array.isArray(result)) {
    console.warn("[analytics] get_workload_data returned non-array result", result);
  }
  return Array.isArray(result) ? result : [];
}

/**
 * Get item-level details for a specific day
 */
export async function getWorkloadDayDetails(date: string): Promise<WorkloadDayDetail[]> {
  const result = await invokeCommand<WorkloadDayDetail[] | null>("get_workload_day_details", { date });
  if (!Array.isArray(result)) {
    console.warn("[analytics] get_workload_day_details returned non-array result", result);
  }
  return Array.isArray(result) ? result : [];
}

/**
 * Get workload forecast for the next N days
 */
export async function getWorkloadForecast(days: number = 90): Promise<WorkloadForecast> {
  const result = await invokeCommand<WorkloadForecast | null>("get_due_workload_forecast", { days });
  if (!result || !Array.isArray(result.points)) {
    console.warn("[analytics] get_due_workload_forecast returned unexpected result", result);
    return { points: [], summaries: [] };
  }
  return result;
}

export interface AnalyticsQueryFilter {
  startDate?: string;
  endDate?: string;
  modeScope?: "all" | "guided" | "independent";
  modality?: string;
  category?: string;
  studyPlanId?: string;
  profileId?: string;
  comparePrevious?: boolean;
}

export interface ModalityTimeBreakdown {
  modality: string;
  activeSeconds: number;
  backgroundSeconds: number;
  contentCoveredSeconds: number;
}

export interface AnalyticsDailyPoint {
  date: string;
  activeSeconds: number;
  guidedSeconds: number;
  independentSeconds: number;
  readingSeconds: number;
  reviewSeconds: number;
  mediaSeconds: number;
  otherSeconds: number;
  reviewsCount: number;
  correctReviewsCount: number;
  observedRecallRate: number | null;
  sessionsCompleted: number;
  knowledgeCreatedCount: number;
}

export interface SessionPresetSummary {
  profileId: string;
  sessionsCount: number;
  completedCount: number;
  completionRate: number | null;
  avgActiveSeconds: number | null;
}

export interface RatingDistribution {
  again: number;
  hard: number;
  good: number;
  easy: number;
}

export interface PeriodComparison {
  activeSecondsDeltaPct: number | null;
  reviewsCountDeltaPct: number | null;
  recallRateDeltaPts: number | null;
  sessionsCompletedDeltaPct: number | null;
}

export interface ComprehensiveAnalyticsReport {
  startDate: string;
  endDate: string;
  modeScope: string;
  totalActiveSeconds: number;
  guidedActiveSeconds: number;
  independentActiveSeconds: number;
  backgroundAudioSeconds: number;
  learningDays: number;
  avgActiveSecondsPerDay: number | null;
  avgSessionDurationSeconds: number | null;
  medianSessionDurationSeconds: number | null;
  longestSessionSeconds: number | null;
  plannedSessionSeconds: number | null;
  byModality: ModalityTimeBreakdown[];
  byHourOfDay: number[];
  byDayOfWeek: number[];
  sessionsStarted: number;
  sessionsCompleted: number;
  sessionsEndedEarly: number;
  sessionsInterrupted: number;
  sessionsAbandoned: number;
  sessionCompletionRate: number | null;
  activitiesCompleted: number;
  activitiesSkipped: number;
  fullScheduleCompletions: number;
  byPreset: SessionPresetSummary[];
  totalReviews: number;
  uniqueCardsReviewed: number;
  newCardsIntroduced: number;
  lapsesCount: number;
  observedRecallSuccessRate: number | null;
  estimatedRetrievability: number | null;
  avgStability: number | null;
  avgDifficulty: number | null;
  ratingDistribution: RatingDistribution;
  dueCardsCount: number;
  overdueCardsCount: number;
  avgReviewSecondsPerCard: number | null;
  reviewsPerActiveMinute: number | null;
  documentsStudied: number;
  documentsCompleted: number;
  extractsCreated: number;
  highlightsCreated: number;
  annotationsCreated: number;
  notesCreated: number;
  cardsCreatedUser: number;
  cardsCreatedAi: number;
  summariesGenerated: number;
  videoSeconds: number;
  videoContentCoveredSeconds: number;
  podcastSeconds: number;
  audiobookSeconds: number;
  studyPlansActive: number;
  studyPlansCompleted: number;
  objectivesCompleted: number;
  examsAttempted: number;
  examCompletionRate: number | null;
  avgExamScore: number | null;
  dailySeries: AnalyticsDailyPoint[];
  currentStreakDays: number;
  longestStreakDays: number;
  comparison: PeriodComparison | null;
}

export interface GoalTargetVersion {
  id: string;
  goalMetric: string;
  cadence: string;
  targetValue: number;
  restDaysMask: number;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface GoalAttainmentDay {
  date: string;
  goalMetric: string;
  targetValue: number;
  actualValue: number;
  adherenceRatio: number | null;
  met: boolean;
  isRestDay: boolean;
}

export interface LearningInsightPreferences {
  disabledCategories: string[];
  sleepCorrelationOptIn: boolean;
  analyticsRetentionDays: number | null;
}

export async function getComprehensiveAnalytics(
  filter: AnalyticsQueryFilter = {},
): Promise<ComprehensiveAnalyticsReport> {
  return invokeCommand<ComprehensiveAnalyticsReport>("get_comprehensive_analytics", { filter });
}

export async function setLearningGoalTarget(params: {
  goalMetric: string;
  cadence: "daily" | "weekly";
  targetValue: number;
  restDaysMask?: number;
  effectiveFrom?: string;
}): Promise<GoalTargetVersion> {
  return invokeCommand<GoalTargetVersion>("set_learning_goal_target", params);
}

export async function getGoalAttainmentHistory(
  goalMetric: string,
  startDate: string,
  endDate: string,
): Promise<GoalAttainmentDay[]> {
  return invokeCommand<GoalAttainmentDay[]>("get_goal_attainment_history", {
    goalMetric,
    startDate,
    endDate,
  });
}

export async function dismissLearningInsight(
  dedupeKey: string,
  category: string,
  reason?: string,
): Promise<void> {
  await invokeCommand("dismiss_learning_insight", { dedupeKey, category, reason });
}

export async function listDismissedLearningInsights(): Promise<string[]> {
  return invokeCommand<string[]>("list_dismissed_learning_insights");
}

export async function getLearningInsightPreferences(): Promise<LearningInsightPreferences> {
  return invokeCommand<LearningInsightPreferences>("get_learning_insight_preferences");
}

export async function updateLearningInsightPreferences(
  preferences: LearningInsightPreferences,
): Promise<void> {
  await invokeCommand("update_learning_insight_preferences", { preferences });
}

export async function rebuildAnalyticsAggregates(): Promise<number> {
  return invokeCommand<number>("rebuild_analytics_aggregates");
}

export async function deleteLearningAnalyticsHistory(
  scope: "sessions" | "intervals" | "aggregates" | "all",
  beforeDate?: string,
): Promise<number> {
  return invokeCommand<number>("delete_learning_analytics_history", { scope, beforeDate });
}

export async function exportLearningAnalytics(
  format: "json" | "csv",
  filter: AnalyticsQueryFilter = {},
): Promise<string> {
  return invokeCommand<string>("export_learning_analytics", { format, filter });
}
