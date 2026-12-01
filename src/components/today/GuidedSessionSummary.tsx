import { useI18n } from "../../lib/i18n";
import { useTabsStore } from "../../stores/tabsStore";
import { useAnalyticsStore } from "../../stores/analyticsStore";
import { createCanonicalTab } from "../tabs/TabRegistry";
import type { LearningSessionSummary } from "../../types/learningActivity";

const actionClass = "md-focus-ring min-h-9 rounded-lg px-3 text-sm font-medium hover:bg-accent";
const secondaryClass =
  "md-focus-ring min-h-9 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted";

export function formatSessionDuration(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function sessionOutcomeLabel(
  outcome: string | undefined,
  t: ReturnType<typeof useI18n>["t"],
): string {
  switch (outcome) {
    case "material_completed":
      return t("guidedSession.outcome.completed", "Material completed");
    case "exhausted":
      return t("guidedSession.outcome.exhausted", "Eligible items exhausted");
    case "activity_time":
      return t("guidedSession.outcome.activityTime", "Activity time reached");
    case "session_time":
      return t("guidedSession.outcome.sessionTime", "Session time reached");
    case "finished":
      return t("guidedSession.outcome.finished", "Ended by learner");
    case "skipped":
      return t("guidedSession.outcome.skipped", "Skipped");
    case "postponed":
      return t("guidedSession.outcome.postponed", "Postponed");
    case "unavailable":
      return t("guidedSession.outcome.unavailable", "Unavailable");
    case "abandoned":
      return t("guidedSession.outcome.abandoned", "Exited");
    default:
      return t("guidedSession.outcome.unstarted", "Unstarted");
  }
}

export function GuidedSessionSummary({
  summary,
  onDone,
  onStartAnother,
}: {
  summary: LearningSessionSummary;
  onDone?: () => void;
  onStartAnother?: () => void;
}) {
  const { t } = useI18n();
  const totalReviewed =
    summary.blocks?.reduce((sum, b) => sum + (b.reviewedCount || 0), 0) ?? 0;

  const openAnalytics = (sessionId?: string) => {
    const store = useAnalyticsStore.getState();
    if (sessionId) {
      void store.openSessionDetail(sessionId);
    } else {
      store.setActiveSection("overview");
    }
    useTabsStore.getState().addTab(createCanonicalTab("analytics"));
  };

  return (
    <section
      aria-label={t("guidedSession.summary", "Session summary")}
      className="rounded-xl border border-border bg-card p-4 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold">
            {summary.status === "abandoned"
              ? t("guidedSession.exited", "Session exited")
              : t("guidedSession.complete", "Session complete")}
          </h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {t("guidedSession.activeDuration", "{time} active learning", {
              time: formatSessionDuration(summary.elapsedActiveSeconds),
            })}
            {summary.timeBudgetMinutes != null && ` / ${summary.timeBudgetMinutes}:00 planned`}
            {summary.breakSeconds
              ? ` · ${t("guidedSession.breakDuration", "{time} on breaks", {
                  time: formatSessionDuration(summary.breakSeconds),
                })}`
              : ""}
          </p>
        </div>
        <div className="text-right text-xs text-muted-foreground">
          <div>
            {summary.completedCount}/{summary.totalActivities} activities completed
          </div>
          {totalReviewed > 0 && <div>{totalReviewed} cards reviewed</div>}
        </div>
      </div>

      <ul className="grid gap-1 text-sm">
        {summary.blocks?.map((block) => (
          <li key={block.activityId} className="flex flex-wrap justify-between gap-x-3">
            <span>{block.title}</span>
            <span className="text-xs text-muted-foreground">
              {sessionOutcomeLabel(block.outcome, t)} · {formatSessionDuration(block.activeSeconds)}
              {block.kind === "review" &&
                ` · ${t("guidedSession.reviewCount", "Cards reviewed · {count}", {
                  count: block.reviewedCount,
                })}`}
            </span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {onDone && (
          <button type="button" className={actionClass} onClick={onDone}>
            {t("guidedSession.done", "Done")}
          </button>
        )}
        <button
          type="button"
          className={secondaryClass}
          onClick={() => openAnalytics(summary.sessionId)}
        >
          {t("guidedSession.viewDetails", "View session details")}
        </button>
        <button type="button" className={secondaryClass} onClick={() => openAnalytics()}>
          {t("guidedSession.viewAnalytics", "View analytics")}
        </button>
        {onStartAnother && (
          <button type="button" className={secondaryClass} onClick={onStartAnother}>
            {t("guidedSession.startAnother", "Start another session")}
          </button>
        )}
      </div>
    </section>
  );
}
