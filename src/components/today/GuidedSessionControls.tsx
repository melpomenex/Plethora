import { createCanonicalTab } from "../tabs/TabRegistry";
import { useTabsStore } from "../../stores/tabsStore";
import { formatSessionDuration, sessionOutcomeLabel } from "./GuidedSessionSummary";
import { useState } from "react";
import { Clock, Pause, Play } from "@phosphor-icons/react";
import { useI18n } from "../../lib/i18n";
import { guidedSessionController as controller, useGuidedSessionClock } from "../../lib/learning-runtime/guidedSessionController";
import { currentSessionBlock, remainingBlockSeconds, remainingSessionSeconds } from "../../lib/learning-runtime/sessionTiming";
import { useLearningSessionStore } from "../../stores/learningSessionStore";
import { SESSION_TIMING_POLICIES, type LearningSession, type SessionTimingPolicy } from "../../types/learningActivity";
import { cn } from "../../utils/cn";

const actionClass = "md-focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium hover:bg-accent";
const primaryClass = "md-focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground";

export function GuidedSessionControls({ session, compact = false, className }: {
  session: LearningSession;
  compact?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const clock = useGuidedSessionClock();
  const [showOptions, setShowOptions] = useState(false);
  const [showReason, setShowReason] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const current = currentSessionBlock(session);
  const completed = session.activities.filter(item => item.block?.outcome);
  const last = completed.at(-1);
  const upcoming = session.activities.slice(session.currentActivityIndex + 1).find(item => !item.block?.outcome);
  const postponed = session.activities.find(item => item.block?.outcome === "postponed");
  const paused = session.status === "paused";
  const running = clock.sessionId === session.id && clock.phase === "running";
  const busy = clock.sessionId === session.id && (clock.phase === "opening" || clock.phase === "stopping");
  const notice = clock.sessionId === session.id ? clock.notice : null;
  const activityRemaining = running ? clock.activityRemaining : current && remainingBlockSeconds(current);
  const sessionRemaining = running ? clock.sessionRemaining : remainingSessionSeconds(session);
  const timed = session.timingPolicy !== "flexible" || showOptions;
  const openLabel = paused ? t("guidedSession.resume", "Resume")
    : current?.block?.kind === "review" ? t("guidedSession.startReview", "Start review")
    : current?.block?.kind === "media" ? t("guidedSession.openMedia", "Open media")
    : current ? t("guidedSession.openReading", "Open reading")
    : t("guidedSession.finish", "Finish session");
  const notices = {
    warning: t("guidedSession.warning", "Less than one minute remains in this activity."),
    activity_time: t("guidedSession.activityTime", "Activity time reached. Continue or move on when ready."),
    session_time: t("guidedSession.sessionTime", "Session time reached. Finish or adjust your budget."),
    idle: t("guidedSession.idle", "Clock paused while idle."),
    away: t("guidedSession.away", "Clock paused while away."),
    unavailable: t("guidedSession.unavailable", "This activity could not open or save its position. Try again or skip it."),
  };

  if (compact && collapsed && session.timingPolicy === "flexible") {
    return <button type="button" className={actionClass} onClick={() => setCollapsed(false)}>
      <Clock size={16} aria-hidden="true" />{t("guidedSession.show", "Show learning session")}
    </button>;
  }

  return <section aria-label={t("guidedSession.activeRegion", "Active learning session")}
    className={cn(compact ? "border-b border-border bg-card px-3 py-1" : "rounded-xl border border-border bg-card p-4", className)}>
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1">
        {!compact && <p className="text-sm text-muted-foreground">
          {session.title} · {t(`guidedSession.policy.${session.timingPolicy}`, session.timingPolicy ?? "")}
        </p>}
        <h3 className="truncate text-sm font-semibold text-foreground">
          {current?.title ?? t("guidedSession.noRemaining", "No eligible activities remain")}
        </h3>
        {timed && <div className="flex flex-wrap gap-x-3 text-xs tabular-nums text-muted-foreground">
          {activityRemaining != null && <span>{t("guidedSession.activityRemaining", "Activity {time} left", { time: formatSessionDuration(activityRemaining) })}</span>}
          <span>{sessionRemaining == null
            ? t("guidedSession.unlimited", "Unlimited session")
            : t("guidedSession.sessionRemaining", "Session {time} left", { time: formatSessionDuration(sessionRemaining) })}</span>
        </div>}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {busy ? <span role="status" className="text-sm text-muted-foreground">
          {clock.phase === "stopping" ? t("guidedSession.saving", "Saving progress…") : t("guidedSession.opening", "Opening activity…")}
        </span> : <>
          {current && (!running || paused || notice === "away" || notice === "unavailable") &&
            <button type="button" className={primaryClass} onClick={() => void controller.open()}>
              <Play size={16} aria-hidden="true" />{openLabel}
            </button>}
          {current && running && !paused &&
            <button type="button" className={actionClass} onClick={() => void controller.pause()}>
              <Pause size={16} aria-hidden="true" />{t("guidedSession.pause", "Pause")}
            </button>}
          {(notice === "activity_time" || notice === "session_time") &&
            <button type="button" className={primaryClass} onClick={() => void controller.end(notice, notice === "session_time")}>
              {notice === "session_time" ? t("guidedSession.finish", "Finish session") : t("guidedSession.next", "Next activity")}
            </button>}
          {!current && !postponed && <button type="button" className={primaryClass} onClick={() => void controller.end("finished", true)}>{openLabel}</button>}
          <button type="button" className={actionClass} aria-expanded={showOptions} onClick={() => setShowOptions(value => !value)}>
            {t("guidedSession.options", "Session options")}
          </button>
          {compact && session.timingPolicy === "flexible" &&
            <button type="button" className={actionClass} onClick={() => setCollapsed(true)}>{t("guidedSession.hide", "Minimize")}</button>}
        </>}
      </div>
    </div>
    {(notice || paused) && !busy && <p role="status" className="mt-1 text-xs text-muted-foreground">
      {paused ? session.pauseReason === "recovery"
        ? t("guidedSession.recovered", "Session recovered. Resume when ready.")
        : t("guidedSession.paused", "Session paused.")
        : notice && notices[notice]}
    </p>}
    {(!compact || showOptions) && <div className="mt-2 grid gap-1 text-xs text-muted-foreground">
      {current?.block?.kind === "review" && <span>{t("guidedSession.reviewCount", "Cards reviewed · {count}", { count: current.block.reviewedCardIds?.length ?? 0 })}</span>}
      {upcoming && <span>{t("guidedSession.upNext", "Up next · {title}", { title: upcoming.title })}{upcoming.block?.allocatedSeconds != null && ` · ${formatSessionDuration(upcoming.block.allocatedSeconds)}`}</span>}
      {!running && last && <span>{last.title} · {formatSessionDuration(last.activeSeconds ?? 0)} · {sessionOutcomeLabel(last.block?.outcome, t)}</span>}
      <span>{t("guidedSession.stages", "{done} of {total} stages resolved", { done: completed.length, total: session.activities.length })}</span>
    </div>}
    {!compact && current?.recommendationReason && <div className="mt-2">
      <button type="button" className={actionClass} aria-expanded={showReason} onClick={() => setShowReason(value => !value)}>
        {t("guidedSession.why", "Why am I seeing this?")}
      </button>
      {showReason && <div role="region" aria-label="Recommendation explanation" className="px-3 pb-2 text-sm text-muted-foreground">
        <p>{current.recommendationReason}</p><p>{t("guidedSession.localRanking", "Deterministic local ranking")}</p>
      </div>}
    </div>}
    {showOptions && !busy && <div className="mt-2 flex flex-wrap items-end gap-2 border-t border-border pt-2">
      <label className="grid gap-1 text-xs text-muted-foreground">
        {t("guidedSession.policy", "Timing policy")}
        <select value={session.timingPolicy} onChange={event => controller.setPolicy(event.target.value as SessionTimingPolicy)}
          className="md-focus-ring min-h-10 rounded-lg border border-border bg-background px-2 text-foreground">
          {SESSION_TIMING_POLICIES.map(policy => <option key={policy} value={policy}>{t(`guidedSession.policy.${policy}`, policy)}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs text-muted-foreground">
        {t("guidedSession.budget", "Total budget")}
        <select value={session.timeBudgetMinutes ?? "unlimited"} onChange={event => controller.adjustBudget(event.target.value === "unlimited" ? null : Number(event.target.value))}
          className="md-focus-ring min-h-10 rounded-lg border border-border bg-background px-2 text-foreground">
          {[5, 15, 30, 60, 120].map(minutes => <option key={minutes} value={minutes}>{minutes} min</option>)}
          <option value="unlimited">{t("guidedSession.unlimited", "Unlimited session")}</option>
        </select>
      </label>
      {current && <>
        <button type="button" className={actionClass} onClick={() => controller.extend(300)}>{t("guidedSession.extend", "Extend activity by 5 min")}</button>
        <label className="grid gap-1 text-xs text-muted-foreground">
          {t("guidedSession.activityBudget", "Set activity budget")}
          <select defaultValue="" onChange={event => { if (event.target.value) controller.extend(Number(event.target.value) * 60, true); event.target.value = ""; }}
            className="md-focus-ring min-h-10 rounded-lg border border-border bg-background px-2 text-foreground">
            <option value="">{t("guidedSession.autoBudget", "Choose minutes")}</option>
            {[1, 2, 3, 5, 10, 15, 20, 30, 60].map(minutes => <option key={minutes} value={minutes}>{minutes} min</option>)}
          </select>
        </label>
        <button type="button" className={actionClass} onClick={() => void controller.end("finished")}>{t("guidedSession.endActivity", "End activity")}</button>
        <button type="button" className={actionClass} onClick={() => void controller.end("skipped")}>{t("guidedSession.skip", "Skip")}</button>
        <button type="button" className={actionClass} onClick={() => void controller.end("postponed")}>{t("guidedSession.postpone", "Postpone")}</button>
      </>}
      {running && !paused && <button type="button" className={actionClass} onClick={() => void controller.pause("break")}>{t("guidedSession.break", "Take a break")}</button>}
      {postponed && !current && <button type="button" className={actionClass} onClick={() => controller.revisit(postponed.id)}>{t("guidedSession.revisit", "Revisit postponed activity")}</button>}
      <button type="button" className={actionClass} onClick={() => useTabsStore.getState().addTab(createCanonicalTab("dashboard"))}>{t("guidedSession.dashboard", "Dashboard")}</button>
      <button type="button" className={actionClass} onClick={() => controller.replan()}>{t("guidedSession.replan", "Replan")}</button>
      <button type="button" className={actionClass} onClick={() => void controller.end("finished", true)}>{t("guidedSession.finish", "Finish session")}</button>
      <button type="button" className={actionClass} onClick={() => void controller.end("abandoned", true)}>{t("guidedSession.exit", "Exit session")}</button>
    </div>}
    {(notice === "activity_time" || notice === "session_time") && !busy &&
      <button type="button" className={actionClass} onClick={() => controller.continueOvertime()}>{t("guidedSession.continue", "Keep going")}</button>}
  </section>;
}

export function GlobalGuidedSessionIndicator() {
  const session = useLearningSessionStore(state => state.activeSession);
  const examOpen = useGuidedSessionClock(state => state.examOpen);
  const dashboard = useTabsStore(state => state.tabs.find(tab => tab.id === state.activeTabHistory.at(-1))?.type === "dashboard");
  return session?.timingPolicy && session.mode === "learning" && !examOpen && !dashboard
    ? <GuidedSessionControls key={session.id} session={session} compact />
    : null;
}
