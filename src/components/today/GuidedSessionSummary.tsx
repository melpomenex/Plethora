import { useI18n } from "../../lib/i18n";
import type { LearningSessionSummary } from "../../types/learningActivity";

const actionClass = "md-focus-ring min-h-10 rounded-lg px-3 text-sm font-medium hover:bg-accent";

export function formatSessionDuration(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function sessionOutcomeLabel(outcome: string | undefined, t: ReturnType<typeof useI18n>["t"]): string {
  switch (outcome) {
    case "material_completed": return t("guidedSession.outcome.completed", "Material completed");
    case "exhausted": return t("guidedSession.outcome.exhausted", "Eligible items exhausted");
    case "activity_time": return t("guidedSession.outcome.activityTime", "Activity time reached");
    case "session_time": return t("guidedSession.outcome.sessionTime", "Session time reached");
    case "finished": return t("guidedSession.outcome.finished", "Ended by learner");
    case "skipped": return t("guidedSession.outcome.skipped", "Skipped");
    case "postponed": return t("guidedSession.outcome.postponed", "Postponed");
    case "unavailable": return t("guidedSession.outcome.unavailable", "Unavailable");
    case "abandoned": return t("guidedSession.outcome.abandoned", "Exited");
    default: return t("guidedSession.outcome.unstarted", "Unstarted");
  }
}

export function GuidedSessionSummary({ summary, onDone }: { summary: LearningSessionSummary; onDone?: () => void }) {
  const { t } = useI18n();
  return <section aria-label={t("guidedSession.summary", "Session summary")} className="rounded-xl border border-border bg-card p-4">
    <h3 className="text-base font-semibold">{summary.status === "abandoned" ? t("guidedSession.exited", "Session exited") : t("guidedSession.complete", "Session complete")}</h3>
    <p className="mt-1 text-sm text-muted-foreground">
      {t("guidedSession.activeDuration", "{time} active learning", { time: formatSessionDuration(summary.elapsedActiveSeconds) })}
      {summary.breakSeconds ? ` · ${t("guidedSession.breakDuration", "{time} on breaks", { time: formatSessionDuration(summary.breakSeconds) })}` : ""}
    </p>
    <ul className="mt-3 grid gap-1 text-sm">
      {summary.blocks?.map(block => <li key={block.activityId} className="flex flex-wrap justify-between gap-x-3">
        <span>{block.title}</span>
        <span className="text-xs text-muted-foreground">
          {sessionOutcomeLabel(block.outcome, t)} · {formatSessionDuration(block.activeSeconds)}
          {block.kind === "review" && ` · ${t("guidedSession.reviewCount", "Cards reviewed · {count}", { count: block.reviewedCount })}`}
        </span>
      </li>)}
    </ul>
    {onDone && <button type="button" className={actionClass} onClick={onDone}>{t("guidedSession.done", "Done")}</button>}
  </section>;
}

