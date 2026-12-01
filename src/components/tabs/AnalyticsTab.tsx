import { useEffect, useMemo } from "react";
import { useTabsStore } from "../../stores";
import { useAnalyticsStore } from "../../stores/analyticsStore";
import { ReviewTab, DocumentsTab, createCanonicalTab } from "./TabRegistry";
import { StatCard } from "../../components/analytics/StatCard";
import { StudyStreak } from "../../components/analytics/StudyStreak";
import { ActivityChart } from "../../components/analytics/ActivityChart";
import { CategoryBreakdown } from "../../components/analytics/CategoryBreakdown";
import { DashboardProgressRings } from "../../components/analytics/ProgressRings";
import { ReviewHeatmap } from "../../components/analytics/ReviewHeatmap";
import { ScheduleVisualization } from "../../components/analytics/ScheduleVisualization";
import { ForgettingCurvePanel } from "../../components/analytics/ForgettingCurvePanel";
import { WorkloadCalendar } from "../../components/analytics/WorkloadCalendar";
import { AnalyticsFilterBar } from "../../components/analytics/AnalyticsFilterBar";
import { MetricInfoTooltip } from "../../components/analytics/MetricInfoTooltip";
import { SessionHistoryPanel } from "../../components/analytics/SessionHistoryPanel";
import { LearningInsightsPanel } from "../../components/analytics/LearningInsightsPanel";
import { AnalyticsPrivacyExportPanel } from "../../components/analytics/AnalyticsPrivacyExportPanel";
import { formatMetricValue } from "../../lib/analytics/metricRegistry";
import { deriveLearningInsights, type LearningInsight } from "../../lib/analytics/insightsEngine";
import {
  BookOpen,
  Books,
  Brain,
  CheckCircle,
  CircleNotch,
  Clock,
  MoonStars,
  Sparkle,
  TextT,
  TrendUp,
} from "@phosphor-icons/react";
import { useDocumentStore } from "../../stores/documentStore";
import { useKnowledgeHealthStore } from "../../stores/knowledgeHealthStore";
import { useMotivationStore } from "../../stores/motivationStore";
import { formatHealthConfidenceLabel } from "../../types/knowledgeHealth";
import { useI18n } from "../../lib/i18n";
import { AdaptiveContentHeader, SafeScrollContainer } from "../adaptive";
import { useIsActiveTab } from "../common/Tabs";
import { observeStartupSurface } from "../../lib/startupDiagnostics";

export function AnalyticsTab() {
  const { addTab } = useTabsStore();
  const _documents = useDocumentStore((state) => state.documents);
  const { t } = useI18n();
  const isActiveTab = useIsActiveTab();
  const motivationPrefs = useMotivationStore((s) => s.preferences);

  const {
    dashboardStats,
    memoryStats,
    activityData,
    categoryStats,
    leechItems,
    comprehensiveReport,
    sessionsPage,
    selectedSessionDetail,
    dismissedInsights,
    insightPreferences,
    activeSection,
    datePreset,
    filter,
    sessionFilter,
    isLoading,
    error,
    setActiveSection,
    setDatePreset,
    setFilter,
    setSessionFilter,
    openSessionDetail,
    closeSessionDetail,
    dismissInsight,
    updateInsightPreferences,
    loadAll,
  } = useAnalyticsStore();

  const formatPercent = (value?: number | null, digits = 1) => {
    if (typeof value !== "number" || !Number.isFinite(value)) return "Unavailable";
    return `${value.toFixed(digits)}%`;
  };
  const formatNumber = (value?: number | null, digits = 2) => {
    if (typeof value !== "number" || !Number.isFinite(value)) return "Unavailable";
    return value.toFixed(digits);
  };

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (isActiveTab && dashboardStats && !isLoading && !error) {
      return observeStartupSurface({ surface: "analytics" });
    }
  }, [dashboardStats, error, isActiveTab, isLoading]);

  const reviewHeatmapData = useMemo(() => {
    const map: Record<string, { count: number; retentionRate: number }> = {};
    if (comprehensiveReport?.dailySeries?.length) {
      for (const day of comprehensiveReport.dailySeries) {
        map[day.date] = {
          count: day.reviewsCount + (day.activeSeconds > 0 ? 1 : 0),
          retentionRate: day.observedRecallRate ?? 0,
        };
      }
      return map;
    }
    for (const day of activityData || []) {
      if (day?.date) {
        map[day.date] = {
          count: day.reviews_count || 0,
          retentionRate: day.retention_rate || 0,
        };
      }
    }
    return map;
  }, [activityData, comprehensiveReport]);

  const weeklyProgress = useMemo(() => {
    return (activityData || []).slice(-7).reduce((sum, day) => sum + (day.reviews_count || 0), 0);
  }, [activityData]);

  const insights = useMemo(() => {
    if (!comprehensiveReport) return [];
    return deriveLearningInsights({
      report: comprehensiveReport,
      sessions: sessionsPage.sessions,
      dismissedKeys: new Set(dismissedInsights),
      disabledCategories: new Set(insightPreferences.disabledCategories),
      dailyGoalMinutes: motivationPrefs.targetsEnabled ? motivationPrefs.dailyMinutesTarget : null,
    });
  }, [
    comprehensiveReport,
    sessionsPage.sessions,
    dismissedInsights,
    insightPreferences.disabledCategories,
    motivationPrefs.targetsEnabled,
    motivationPrefs.dailyMinutesTarget,
  ]);

  const handleInsightAction = (insight: LearningInsight) => {
    switch (insight.suggestedAction?.actionType) {
      case "open_review":
        addTab(createCanonicalTab("review"));
        break;
      case "open_documents":
        addTab(createCanonicalTab("documents"));
        break;
      case "open_study_plans":
        addTab(createCanonicalTab("study-plans"));
        break;
      case "open_habits":
        setActiveSection("habits_goals");
        break;
      default:
        break;
    }
  };

  const handleToggleInsightCategory = (cat: string) => {
    const current = new Set(insightPreferences.disabledCategories);
    if (current.has(cat)) current.delete(cat);
    else current.add(cat);
    void updateInsightPreferences({
      ...insightPreferences,
      disabledCategories: Array.from(current),
    });
  };

  if (isLoading && !dashboardStats) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="flex items-center gap-3 text-muted-foreground">
          <CircleNotch className="w-5 h-5 animate-spin" />
          <span>{t("dashboard.loadingAnalytics")}</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-destructive/10 border border-destructive text-destructive rounded-lg">
        {t("dashboard.failedLoadAnalytics")}: {error}
      </div>
    );
  }

  return (
    <SafeScrollContainer className="bg-background" data-responsive-surface="analytics">
      <div className="mx-auto max-w-7xl space-y-6 px-4 pb-24 md:px-6 md:pb-8">
        <AdaptiveContentHeader
          className="px-0 pt-5 pb-0 md:pt-6"
          title={t("nav.analytics")}
          description={t("analytics.subtitle")}
        />

        <AnalyticsFilterBar
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          datePreset={datePreset}
          onSelectDatePreset={setDatePreset}
          filter={filter}
          onUpdateFilter={setFilter}
        />

        {/* SECTION: OVERVIEW */}
        {activeSection === "overview" && (
          <div className="space-y-6">
            {/* Quick Actions */}
            <div className="p-4 bg-card border border-border rounded-lg">
              <h3 className="text-lg font-semibold text-foreground mb-4">Quick Actions</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  onClick={() =>
                    addTab({
                      title: "Review",
                      icon: <Brain className="w-4 h-4" />,
                      type: "review",
                      content: ReviewTab,
                      closable: true,
                    })
                  }
                  className="flex items-center gap-3 p-3 bg-primary/10 hover:bg-primary/20 border border-primary/20 rounded-lg transition-colors text-left"
                >
                  <Sparkle className="w-5 h-5 text-primary" />
                  <div>
                    <p className="font-medium text-foreground">{t("dashboard.startReview")}</p>
                    <p className="text-sm text-muted-foreground">
                      {dashboardStats?.cards_due_today || 0} {t("dashboard.cardsDue")}
                    </p>
                  </div>
                </button>
                <button
                  onClick={() =>
                    addTab({
                      title: "Documents",
                      icon: <Books className="w-4 h-4" />,
                      type: "documents",
                      content: DocumentsTab,
                      closable: true,
                    })
                  }
                  className="flex items-center gap-3 p-3 bg-muted hover:bg-muted/80 border border-border rounded-lg transition-colors text-left"
                >
                  <BookOpen className="w-5 h-5 text-foreground" />
                  <div>
                    <p className="font-medium text-foreground">
                      {t("dashboard.browseDocumentsLabel")}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {dashboardStats?.total_documents || 0} {t("dashboard.documentsLabel")}
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Unified Overview KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Active Learning Time</span>
                  <MetricInfoTooltip metricId="total_active_learning_time" />
                </div>
                <p className="mt-2 text-2xl font-bold tabular-nums">
                  {formatMetricValue(comprehensiveReport?.totalActiveSeconds ?? 0, "seconds")}
                </p>
                {comprehensiveReport?.comparison?.activeSecondsDeltaPct != null && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {comprehensiveReport.comparison.activeSecondsDeltaPct >= 0 ? "+" : ""}
                    {comprehensiveReport.comparison.activeSecondsDeltaPct.toFixed(0)}% vs previous
                    period
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Guided Sessions Completed</span>
                  <MetricInfoTooltip metricId="session_completion_rate" />
                </div>
                <p className="mt-2 text-2xl font-bold tabular-nums">
                  {comprehensiveReport?.sessionsCompleted ?? 0}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Completion rate:{" "}
                  {formatPercent(comprehensiveReport?.sessionCompletionRate, 0)}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Observed Recall Success</span>
                  <MetricInfoTooltip metricId="observed_recall_success_rate" />
                </div>
                <p className="mt-2 text-2xl font-bold tabular-nums">
                  {formatPercent(comprehensiveReport?.observedRecallSuccessRate, 1)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {comprehensiveReport?.totalReviews ?? dashboardStats?.reviews_today ?? 0} reviews
                  in range
                </p>
              </div>
            </div>

            {motivationPrefs.streaksEnabled && dashboardStats && (
              <StudyStreak
                streak={comprehensiveReport?.currentStreakDays ?? dashboardStats.study_streak}
              />
            )}

            {/* Modality Breakdown */}
            {comprehensiveReport && (comprehensiveReport.byModality?.length ?? 0) > 0 && (
              <section className="rounded-xl border border-border bg-card p-4 space-y-3">
                <h3 className="text-sm font-semibold text-foreground">
                  Learning Time by Modality
                </h3>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {comprehensiveReport.byModality.map((m) => (
                    <div key={m.modality} className="rounded-lg bg-muted/40 p-3">
                      <div className="text-xs capitalize text-muted-foreground">
                        {m.modality.replace("_", " ")}
                      </div>
                      <div className="mt-1 text-base font-semibold tabular-nums">
                        {formatMetricValue(m.activeSeconds + m.backgroundSeconds, "seconds")}
                      </div>
                      {m.contentCoveredSeconds > 0 && (
                        <div className="text-[11px] text-muted-foreground">
                          Content covered: {formatMetricValue(m.contentCoveredSeconds, "seconds")}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Top Insights Preview */}
            {insights.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-foreground">Top Learning Insights</h3>
                  <button
                    type="button"
                    onClick={() => setActiveSection("insights")}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    View all ({insights.length})
                  </button>
                </div>
                <LearningInsightsPanel
                  insights={insights.slice(0, 2)}
                  disabledCategories={insightPreferences.disabledCategories}
                  onDismiss={(key, cat) => void dismissInsight(key, cat)}
                  onToggleCategory={handleToggleInsightCategory}
                  onAction={handleInsightAction}
                />
              </section>
            )}

            {/* Activity Chart & Heatmap */}
            <div className="p-4 bg-card border border-border rounded-lg">
              <ActivityChart data={activityData} />
            </div>

            <div className="p-4 bg-card border border-border rounded-lg">
              <ReviewHeatmap data={reviewHeatmapData} months={12} />
            </div>

            <AnalyticsPrivacyExportPanel
              filter={filter}
              onDeleted={() => void loadAll()}
            />
          </div>
        )}

        {/* SECTION: LEARNING SESSIONS */}
        {activeSection === "sessions" && (
          <SessionHistoryPanel
            page={sessionsPage}
            selectedDetail={selectedSessionDetail}
            filter={sessionFilter}
            onUpdateFilter={setSessionFilter}
            onSelectSession={(id) => void openSessionDetail(id)}
            onCloseDetail={closeSessionDetail}
            onOpenSource={(entityType) => {
              if (entityType === "document") addTab(createCanonicalTab("documents"));
              else if (entityType === "study_plan") addTab(createCanonicalTab("study-plans"));
              else addTab(createCanonicalTab("review"));
            }}
          />
        )}

        {/* SECTION: MEMORY & REVIEWS */}
        {activeSection === "memory" && (
          <div className="space-y-6">
            {dashboardStats && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  title={t("dashboard.cardsDueToday")}
                  value={dashboardStats.cards_due_today}
                  icon={Clock}
                  color="orange"
                  description={t("dashboard.readyToReview")}
                />
                <StatCard
                  title={t("dashboard.totalCards")}
                  value={dashboardStats.total_cards}
                  icon={Brain}
                  color="blue"
                  description={
                    memoryStats
                      ? `${memoryStats.new_cards} ${t("analytics.new")}, ${memoryStats.young_cards} ${t("analytics.learning")}`
                      : undefined
                  }
                />
                <StatCard
                  title={t("dashboard.cardsLearned")}
                  value={dashboardStats.cards_learned}
                  icon={CheckCircle}
                  color="green"
                  description={t("dashboard.reviewedAtLeastOnce")}
                />
                <StatCard
                  title="Observed Recall Rate"
                  value={formatPercent(comprehensiveReport?.observedRecallSuccessRate, 1)}
                  icon={TrendUp}
                  color="purple"
                  description="Graded reviews rated Hard/Good/Easy"
                />
              </div>
            )}

            {/* Rating Distribution & Scheduler-Aware Memory */}
            {comprehensiveReport && (
              <div className="grid gap-4 md:grid-cols-2">
                <section className="rounded-xl border border-border bg-card p-4 space-y-3">
                  <h3 className="text-sm font-semibold">Rating Distribution</h3>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="rounded bg-rose-500/10 p-2">
                      <div className="text-xs text-muted-foreground">Again</div>
                      <div className="text-lg font-bold">
                        {comprehensiveReport.ratingDistribution?.again ?? 0}
                      </div>
                    </div>
                    <div className="rounded bg-amber-500/10 p-2">
                      <div className="text-xs text-muted-foreground">Hard</div>
                      <div className="text-lg font-bold">
                        {comprehensiveReport.ratingDistribution?.hard ?? 0}
                      </div>
                    </div>
                    <div className="rounded bg-emerald-500/10 p-2">
                      <div className="text-xs text-muted-foreground">Good</div>
                      <div className="text-lg font-bold">
                        {comprehensiveReport.ratingDistribution?.good ?? 0}
                      </div>
                    </div>
                    <div className="rounded bg-blue-500/10 p-2">
                      <div className="text-xs text-muted-foreground">Easy</div>
                      <div className="text-lg font-bold">
                        {comprehensiveReport.ratingDistribution?.easy ?? 0}
                      </div>
                    </div>
                  </div>
                </section>

                <section className="rounded-xl border border-border bg-card p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">Memory Estimates (FSRS)</h3>
                    <MetricInfoTooltip metricId="estimated_retrievability" />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center pt-1">
                    <div className="rounded bg-muted/40 p-2">
                      <div className="text-[11px] text-muted-foreground">Retrievability</div>
                      <div className="text-base font-semibold">
                        {formatPercent(comprehensiveReport.estimatedRetrievability, 1)}
                      </div>
                    </div>
                    <div className="rounded bg-muted/40 p-2">
                      <div className="text-[11px] text-muted-foreground">Avg Stability</div>
                      <div className="text-base font-semibold">
                        {formatNumber(comprehensiveReport.avgStability, 1)}
                      </div>
                    </div>
                    <div className="rounded bg-muted/40 p-2">
                      <div className="text-[11px] text-muted-foreground">Avg Difficulty</div>
                      <div className="text-base font-semibold">
                        {formatNumber(comprehensiveReport.avgDifficulty, 2)}
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            )}

            <ScheduleVisualization />
            <WorkloadCalendar />
            <ForgettingCurvePanel averageStabilityDays={memoryStats?.average_stability} />
            <KnowledgeHealthSection />

            {/* Leech Dashboard */}
            <div className="p-4 bg-card border border-border rounded-lg">
              <h3 className="text-lg font-semibold text-foreground mb-3">Leech Dashboard</h3>
              {leechItems.length === 0 ? (
                <p className="text-sm text-muted-foreground">No leeches at current threshold.</p>
              ) : (
                <div className="space-y-3">
                  {leechItems.slice(0, 10).map((item) => (
                    <div key={item.id} className="rounded border border-border p-3">
                      <p className="text-sm text-foreground font-medium line-clamp-2">
                        {item.question}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Lapses: {item.lapses} • Reviews: {item.review_count}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SECTION: READING & MEDIA */}
        {activeSection === "reading_media" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                title="Documents Studied"
                value={comprehensiveReport?.documentsStudied ?? 0}
                icon={BookOpen}
                color="blue"
                description={`${comprehensiveReport?.documentsCompleted ?? 0} completed`}
              />
              <StatCard
                title="Extracts Created"
                value={comprehensiveReport?.extractsCreated ?? dashboardStats?.total_extracts ?? 0}
                icon={TextT}
                color="green"
              />
              <StatCard
                title="Cards Created (User / AI)"
                value={`${comprehensiveReport?.cardsCreatedUser ?? 0} / ${comprehensiveReport?.cardsCreatedAi ?? 0}`}
                icon={Sparkle}
                color="purple"
              />
              <StatCard
                title="Video / Audio Time"
                value={formatMetricValue(
                  (comprehensiveReport?.videoSeconds ?? 0) +
                    (comprehensiveReport?.podcastSeconds ?? 0) +
                    (comprehensiveReport?.audiobookSeconds ?? 0),
                  "seconds",
                )}
                icon={Clock}
                color="orange"
                description={`Video coverage: ${formatMetricValue(comprehensiveReport?.videoContentCoveredSeconds ?? 0, "seconds")}`}
              />
            </div>

            <div className="p-4 bg-card border border-border rounded-lg">
              <CategoryBreakdown categories={categoryStats} />
            </div>
          </div>
        )}

        {/* SECTION: STUDY PLANS */}
        {activeSection === "study_plans" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Active Study Plans"
              value={comprehensiveReport?.studyPlansActive ?? 0}
              icon={Books}
              color="blue"
              description={`${comprehensiveReport?.studyPlansCompleted ?? 0} completed`}
            />
            <StatCard
              title="Objectives Completed"
              value={comprehensiveReport?.objectivesCompleted ?? 0}
              icon={CheckCircle}
              color="green"
            />
            <StatCard
              title="Exams Attempted"
              value={comprehensiveReport?.examsAttempted ?? 0}
              icon={Brain}
              color="purple"
              description={`Completion: ${formatPercent(comprehensiveReport?.examCompletionRate, 0)}`}
            />
            <StatCard
              title="Average Exam Score"
              value={formatPercent(comprehensiveReport?.avgExamScore, 1)}
              icon={TrendUp}
              color="orange"
            />
          </div>
        )}

        {/* SECTION: HABITS & GOALS */}
        {activeSection === "habits_goals" && (
          <div className="space-y-6">
            {dashboardStats && (
              <DashboardProgressRings
                dailyGoal={Math.max(1, motivationPrefs.dailyMinutesTarget || dashboardStats.daily_goal || 20)}
                dailyProgress={
                  comprehensiveReport
                    ? Math.round(comprehensiveReport.totalActiveSeconds / 60)
                    : dashboardStats.reviews_today || 0
                }
                weeklyGoal={Math.max(
                  7,
                  motivationPrefs.weeklyMinutesTarget || (dashboardStats.daily_goal || 20) * 7,
                )}
                weeklyProgress={weeklyProgress}
                streakDays={
                  motivationPrefs.streaksEnabled
                    ? comprehensiveReport?.currentStreakDays ?? dashboardStats.study_streak ?? 0
                    : 0
                }
                longestStreak={
                  motivationPrefs.streaksEnabled
                    ? comprehensiveReport?.longestStreakDays ?? dashboardStats.study_streak ?? 0
                    : 0
                }
              />
            )}

            {/* Opt-in Sleep Correlation Card */}
            <section className="rounded-xl border border-border bg-card p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <MoonStars className="h-5 w-5 text-primary mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Optional Sleep & Recovery Insights
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Sleep records remain isolated in Health Vault and are never written to learning
                    events or sent to cloud AI without separate permission.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={insightPreferences.sleepCorrelationOptIn}
                    onChange={(e) =>
                      void updateInsightPreferences({
                        ...insightPreferences,
                        sleepCorrelationOptIn: e.target.checked,
                      })
                    }
                  />
                  <span>Enable sleep comparison</span>
                </label>
                {insightPreferences.sleepCorrelationOptIn && (
                  <button
                    type="button"
                    onClick={() => addTab(createCanonicalTab("learning-insights"))}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                  >
                    Open Learning Insights
                  </button>
                )}
              </div>
            </section>
          </div>
        )}

        {/* SECTION: LEARNING INSIGHTS */}
        {activeSection === "insights" && (
          <LearningInsightsPanel
            insights={insights}
            disabledCategories={insightPreferences.disabledCategories}
            onDismiss={(key, cat) => void dismissInsight(key, cat)}
            onToggleCategory={handleToggleInsightCategory}
            onAction={handleInsightAction}
          />
        )}
      </div>
    </SafeScrollContainer>
  );
}

function KnowledgeHealthSection() {
  const summary = useKnowledgeHealthStore((s) => s.summary);

  const funnel = summary?.funnel ?? {
    readCount: 0,
    extractCount: 0,
    cardCount: 0,
    retainedCount: 0,
  };
  const readToExtractRate = funnel.readCount > 0 ? funnel.extractCount / funnel.readCount : 0;
  const extractToCardRate = funnel.extractCount > 0 ? funnel.cardCount / funnel.extractCount : 0;
  const cardToRetainedRate = funnel.cardCount > 0 ? funnel.retainedCount / funnel.cardCount : 0;
  const bucketCount = (range: string) =>
    summary?.retentionBuckets.find((b) => b.range === range)?.itemCount ?? 0;

  return (
    <div className="p-6 bg-card border border-border rounded-lg space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-indigo-500/10 flex items-center justify-center">
            <Brain className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-foreground">
              Knowledge Health & Conversion Pipeline
            </h3>
            <p className="text-sm text-muted-foreground">
              End-to-end knowledge retention lifecycle from raw reading to long-term memory
            </p>
          </div>
        </div>
        <span className="text-xs text-muted-foreground whitespace-nowrap">
          {summary ? formatHealthConfidenceLabel(summary) : "Awaiting review signals"}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 bg-emerald-500/5 border border-emerald-500/20 rounded-lg">
          <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            Strong (&gt;90% recall)
          </p>
          <p className="text-2xl font-bold text-foreground mt-1">{bucketCount("90-100%")}</p>
        </div>
        <div className="p-4 bg-blue-500/5 border border-blue-500/20 rounded-lg">
          <p className="text-xs text-blue-600 dark:text-blue-400 font-medium">Medium (70–90%)</p>
          <p className="text-2xl font-bold text-foreground mt-1">{bucketCount("70-89%")}</p>
        </div>
        <div className="p-4 bg-amber-500/5 border border-amber-500/20 rounded-lg">
          <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">Fragile (50–70%)</p>
          <p className="text-2xl font-bold text-foreground mt-1">{bucketCount("50-69%")}</p>
        </div>
        <div className="p-4 bg-rose-500/5 border border-rose-500/20 rounded-lg">
          <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">Lapsing (&lt;50%)</p>
          <p className="text-2xl font-bold text-foreground mt-1">{bucketCount("<50%")}</p>
        </div>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-foreground mb-3">
          Incremental Learning Conversion Funnel
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-center">
          <div className="p-3 bg-secondary/30 rounded-lg">
            <p className="text-xs text-muted-foreground">1. Documents Read</p>
            <p className="text-lg font-bold text-foreground mt-0.5">{funnel.readCount}</p>
          </div>
          <div className="p-3 bg-secondary/30 rounded-lg">
            <p className="text-xs text-muted-foreground">
              2. Extracts ({Math.round(readToExtractRate * 100)}%)
            </p>
            <p className="text-lg font-bold text-foreground mt-0.5">{funnel.extractCount}</p>
          </div>
          <div className="p-3 bg-secondary/30 rounded-lg">
            <p className="text-xs text-muted-foreground">
              3. Cards ({Math.round(extractToCardRate * 100)}%)
            </p>
            <p className="text-lg font-bold text-foreground mt-0.5">{funnel.cardCount}</p>
          </div>
          <div className="p-3 bg-secondary/30 rounded-lg">
            <p className="text-xs text-muted-foreground">
              4. Retained ({Math.round(cardToRetainedRate * 100)}%)
            </p>
            <p className="text-lg font-bold text-foreground mt-0.5">{funnel.retainedCount}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
