import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useI18n, type TranslateFn } from "../../lib/i18n";
import { highestOverlayPriority } from "../../lib/overlayStack";
import { useTabsStore } from "../../stores/tabsStore";
import { useIsActiveTab, usePaneId } from "../common/Tabs/TabContent";
import { formatKeyCombo, matchingReadingShortcut, useShortcutStore } from "../common/KeyboardShortcuts";
import { isEditableEventTarget } from "../queue/EndOfItemTriageBar";
import { cn } from "../../utils";
import type { Calendar } from "../../lib/readingContinuation/calendar";
import type { Action, State } from "../../lib/readingContinuation/model";

export interface ReadingStopReceipt {
  requestId: string;
  state: State;
}

export interface ReadingStopActionsProps {
  calendar: Calendar;
  state: State;
  standardRevisitDays: number;
  vertical?: boolean;
  compact?: boolean;
  offerReason?: "resume" | "fair" | "priority";
  /** The owner must checkpoint and commit atomically before returning. */
  commit: (requestId: string, action: Action) => Promise<ReadingStopReceipt>;
  /** Host may advance now, retaining the receipt for durable Undo. */
  onCommitted: (receipt: ReadingStopReceipt, action: Action) => void;
  /** A guarded compensating write, not a generic schedule update. */
  undo: (requestId: string, target: string) => Promise<ReadingStopReceipt>;
  onReopen?: () => void;
  onSuspend?: () => void;
  onOpenPriority?: () => void;
  createRequestId?: () => string;
}

export function ReadingStopUnavailable({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p role="status">{t("readingStop.unavailable")}</p>
      <button type="button" className="min-h-11 rounded-md px-3 font-medium" onClick={onRetry}>
        {t("common.retry")}
      </button>
    </div>
  );
}

const OFFER_EXPLANATIONS = {
  resume: "readingStop.offerResume",
  fair: "readingStop.offerFair",
  priority: "readingStop.offerPriority",
} as const;

const dayLabel = (calendar: Calendar, day: string, t: TranslateFn) => {
  const offset = calendar.difference(day);
  return offset === 0 ? t("readingStop.today") : offset === 1 ? t("readingStop.tomorrow") : day;
};

function decisionNotice(calendar: Calendar, state: State, t: TranslateFn) {
  const g = state.intent.gate;
  if (!g || g.at <= calendar.now) return t("readingStop.availableNow");
  try {
    const localDay = calendar.local(g.at);
    const offset = calendar.difference(localDay);
    const key = offset === 0 ? "LaterToday" : offset === 1 ? "Tomorrow" : "OnDate";
    const chosenElsewhere = g.zone !== calendar.zone.name || g.day !== localDay;
    return t(`readingStop.available${key}${chosenElsewhere ? "WithZone" : ""}`, {
      date: localDay, chosenDate: g.day, zone: g.zone,
    });
  } catch {
    return t("readingStop.availableZoneFallback", { date: g.day, zone: g.zone });
  }
}

export function ReadingStopActions({
  calendar,
  state,
  standardRevisitDays,
  vertical = false,
  compact = false,
  offerReason,
  commit,
  undo,
  onCommitted,
  onReopen,
  onSuspend,
  onOpenPriority,
  createRequestId = () => crypto.randomUUID(),
}: ReadingStopActionsProps) {
  const { t, locale } = useI18n();
  const [panel, setPanel] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);
  const [date, setDate] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [receipt, setReceipt] = useState<ReadingStopReceipt | null>(null);
  const [confirmed, setConfirmed] = useState<{ base: State; saved: State } | null>(null);
  const inFlight = useRef(false);
  const retry = useRef<{ identity: string; requestId: string } | null>(null);
  const change = useRef<HTMLButtonElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const controls = useRef<HTMLElement>(null);
  const focusDateAfterOpen = useRef(false);
  useEffect(() => {
    if (panel && focusDateAfterOpen.current) change.current?.focus();
    focusDateAfterOpen.current = false;
  }, [panel]);

  const isActiveTab = useIsActiveTab();
  const paneId = usePaneId();
  const shortcuts = useShortcutStore((store) => store.shortcuts);
  function shortcutProps(id: string, label = id) {
    const shortcut = shortcuts.find((item) => item.id === id);
    const combo = shortcut?.currentCombo ?? shortcut?.defaultCombo;
    return {
      "data-reading-shortcut": id,
      title: combo ? `${t(label)} (${formatKeyCombo(combo)})` : undefined,
    };
  }

  useEffect(() => {
    if (!isActiveTab) return;
    function handleShortcut(event: globalThis.KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || isEditableEventTarget(event.target) ||
          isEditableEventTarget(document.activeElement)) return;
      const shortcut = matchingReadingShortcut(event);
      if (!shortcut || highestOverlayPriority() >= 100 ||
          document.querySelector("[data-recording-shortcut]")) return;
      const owner = useTabsStore.getState().navigationPaneId;
      if (paneId && owner && owner !== paneId) return;
      const root = controls.current;
      if (!root || root.checkVisibility?.() === false ||
          root.closest("[hidden], [inert], [aria-hidden=true]") ||
          (event.target instanceof Element && event.target.closest(".assistant-panel, [role=dialog]"))) return;

      const target = root.querySelector<HTMLButtonElement>(`[data-reading-shortcut="${shortcut.id}"]`);
      if (!target) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat || target.disabled) return;
      if (target === change.current) {
        // Compact mode hides the button until More has been rendered.
        if (compact) setMoreOpen(true);
        focusDateAfterOpen.current = true;
        target.focus();
      }
      target.click();
    }
    window.addEventListener("keydown", handleShortcut, true);
    return () => window.removeEventListener("keydown", handleShortcut, true);
  }, [compact, isActiveTab, paneId]);

  const moreId = useId();
  const dateId = useId();
  const current = confirmed?.base === state ? confirmed.saved : state;
  const active = !(
    current.done ||
    current.suspended ||
    current.archived ||
    current.dismissed ||
    current.removed
  );
  const configuredRevisit =
    Number.isInteger(standardRevisitDays) && standardRevisitDays >= 1 && standardRevisitDays <= 365
      ? standardRevisitDays
      : 7;
  const button =
    cn("min-h-11 max-w-full whitespace-normal rounded-md px-2 py-1 [overflow-wrap:anywhere] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] disabled:opacity-50", vertical && "w-full", compact && "min-w-11");

  // Keep the same request ID if the response was lost. A deliberate change of
  // action creates a new request. Prevent a double click before React repaints.
  function start(identity: string) {
    if (inFlight.current) return null;
    inFlight.current = true;
    setPending(true);
    setFailure("");
    if (retry.current?.identity !== identity)
      retry.current = { identity, requestId: createRequestId() };
    return retry.current.requestId;
  }

  function finish() {
    inFlight.current = false;
    setPending(false);
  }

  async function decide(action: Action) {
    const requestId = start(JSON.stringify(action));
    if (!requestId) return;
    let result: ReadingStopReceipt;
    try {
      result = await commit(requestId, action);
      if (result.requestId !== requestId) throw new Error("Unexpected reading receipt");
    } catch {
      setFailure(t("readingStop.saveFailed"));
      return;
    } finally {
      finish();
    }
    retry.current = null;
    setReceipt(result);
    setConfirmed({ base: state, saved: result.state });
    setPanel(false);
    if (compact && moreOpen) {
      setMoreOpen(false);
      more.current?.focus();
    }
    if (action === "Skip") {
      const demoted = result.state.intent.demoted;
      setMessage(
        demoted == null
          ? t("readingStop.skipped")
          : t("readingStop.skippedUntil", { day: dayLabel(calendar, calendar.local(demoted), t) }),
      );
    } else {
      setMessage(
        typeof action === "object" && "Flag" in action
          ? t(action.Flag[1] ? "readingStop.doneNotice" : "readingStop.restoredNotice")
          : decisionNotice(calendar, result.state, t)
      );
    }
    onCommitted(result, action);
  }

  async function undoLast() {
    if (!receipt) return;
    const requestId = start(`undo:${receipt.requestId}`);
    if (!requestId) return;
    try {
      const answer = await undo(requestId, receipt.requestId);
      if (answer.requestId !== requestId) throw new Error("Unexpected Undo receipt");
      retry.current = null;
      // A successful Undo is not itself a decision with another Undo action.
      setReceipt(null);
      setConfirmed({ base: state, saved: answer.state });
      setMessage(t("readingStop.undone", { availability: decisionNotice(calendar, answer.state, t) }));
    } catch {
      setFailure(t("readingStop.undoFailed"));
    } finally {
      finish();
    }
  }

  function pick(day: string) {
    try {
      calendar.pick(day);
    } catch {
      setFailure(t("readingStop.invalidDate"));
      return;
    }
    void decide({ Pick: day });
  }

  function handleEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || !(panel || (compact && moreOpen)) || inFlight.current) return;
    event.preventDefault();
    event.stopPropagation();
    if (panel) {
      setPanel(false);
      change.current?.focus();
    } else {
      setMoreOpen(false);
      more.current?.focus();
    }
  }

  function pickCustom(event: FormEvent) {
    event.preventDefault();
    pick(date);
  }

  const presets = new Map<string, string>();
  for (const [days, label] of [
    [0, t("readingStop.today")],
    [1, t("readingStop.tomorrow")],
    [3, t("readingStop.inThreeDays")],
    [7, t("readingStop.inSevenDays")],
    [configuredRevisit, t("readingStop.standardRevisit")],
  ] as const) {
    try {
      const choice = calendar.shift(days);
      const previous = presets.get(choice.day);
      presets.set(choice.day, previous ? t("readingStop.presetPair", { first: previous, second: label }) : label);
    } catch {
      /* Host must supply enough transition data for offered dates. */
    }
  }

  return (
    <section
      ref={controls}
      lang={locale}
      aria-label={t("readingStop.title")}
      aria-busy={pending}
      className="space-y-1 [overflow-wrap:anywhere]"
      onKeyDown={handleEscape}
    >
      <div className={cn("flex flex-wrap items-center gap-1", vertical && "flex-col items-stretch")}>
        <button
          type="button"
          className={`${button} bg-primary text-primary-foreground`}
          disabled={pending || !active}
          {...shortcutProps("readingStop.continue")}
          onClick={() => void decide("Continue")}
        >
          {t("readingStop.continue")}
        </button>
        <button
          type="button"
          className={button}
          disabled={pending || !active}
          {...shortcutProps("readingStop.skip")}
          onClick={() => void decide("Skip")}
        >
          {t("readingStop.skip")}
        </button>
        <button
          type="button"
          className={button}
          disabled={pending}
          {...shortcutProps("readingStop.done", current.done ? "readingStop.restore" : "readingStop.done")}
          onClick={() => void decide({ Flag: ["done", !current.done] })}
        >
          {t(current.done ? "readingStop.restore" : "readingStop.done")}
        </button>
        {compact && (
          <button
            ref={more}
            type="button"
            className={button}
            aria-controls={moreId}
            aria-expanded={moreOpen}
            disabled={pending}
            onClick={() => {
              setMoreOpen(!moreOpen);
              setPanel(false);
              setWhyOpen(false);
            }}
          >
            {t("nav.more")}
          </button>
        )}
        <span>{decisionNotice(calendar, current, t)}</span>
        <div id={moreId} hidden={compact && !moreOpen}
          className={compact ? "min-w-0 basis-full" : "contents"}>
          <div className={compact ? "flex flex-wrap items-center gap-1" : "contents"}>
            <button
              type="button"
              className={button}
              disabled={pending || !active}
              {...shortcutProps("readingStop.availableNow")}
              onClick={() => pick(calendar.today)}
            >
              {t("readingStop.availableNow")}
            </button>
            <button
              ref={change}
              type="button"
              className={button}
              aria-controls={dateId}
              aria-expanded={panel}
              disabled={pending}
              {...shortcutProps("readingStop.changeDate")}
              onClick={() => setPanel(!panel)}
            >
              {t("readingStop.changeDate")}
            </button>
            {offerReason && (
              <button
                type="button"
                className={button}
                aria-expanded={whyOpen}
                onClick={() => setWhyOpen((prev) => !prev)}
              >
                {t("readingStop.why")}
              </button>
            )}
            {compact && onOpenPriority && (
              <button type="button" className={button} onClick={onOpenPriority} disabled={pending}>
                {t("priority.setTitle")}
              </button>
            )}
          </div>
        </div>
      </div>
      {offerReason && whyOpen && (!compact || moreOpen) && (
        <p className="text-xs text-muted-foreground">{t(OFFER_EXPLANATIONS[offerReason])}</p>
      )}
      {panel && (!compact || moreOpen) && (
        <div
          id={dateId}
          className="flex min-w-0 max-w-full flex-wrap items-end gap-2"
          role="group"
          aria-label={t("readingStop.chooseDate")}
        >
          {[...presets].map(([day, label]) => (
            <button
              className={button}
              type="button"
              key={day}
              disabled={pending}
              onClick={() => pick(day)}
            >
              {t("readingStop.datedPreset", { label, date: day })}
            </button>
          ))}
          <form onSubmit={pickCustom} className="flex min-w-0 max-w-full flex-wrap items-end gap-2">
            <label className="flex min-w-0 max-w-full flex-col gap-1">
              {t("readingStop.customDate")}
              <input
                className={cn(button, "min-w-0")}
                type="date"
                min={calendar.today}
                value={date}
                required
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
            <button className={button} type="submit" disabled={pending}>
              {t("readingStop.setDate")}
            </button>
          </form>
        </div>
      )}
      <div role="status" aria-live="polite">
        {message}
      </div>
      {failure && <p role="alert">{failure}</p>}
      {receipt && (
        <div className={cn("flex flex-wrap items-center gap-1", vertical && "flex-col items-stretch")}>
          <button type="button" className={button} disabled={pending} onClick={() => void undoLast()}>
            {t("queue.undo")}
          </button>
          {onReopen && (
            <button type="button" className={button} disabled={pending} onClick={onReopen}>
              {t("readingStop.reopen")}
            </button>
          )}
          {onSuspend && (
            <button type="button" className={button} disabled={pending} onClick={onSuspend}>
              {t("readingStop.suspend")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
