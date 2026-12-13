import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useI18n, type TranslateFn } from "../../lib/i18n";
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
  offerReason?: "resume" | "fair" | "priority";
  /** The owner must checkpoint and commit atomically before returning. */
  commit: (requestId: string, action: Action) => Promise<ReadingStopReceipt>;
  /** Host may advance now, retaining the receipt for durable Undo. */
  onCommitted: (receipt: ReadingStopReceipt, action: Action) => void;
  /** A guarded compensating write, not a generic schedule update. */
  undo: (requestId: string, target: string) => Promise<ReadingStopReceipt>;
  onReopen?: () => void;
  onSuspend?: () => void;
  createRequestId?: () => string;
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
    const key = offset === 0 ? "LaterToday" : offset === 1 ? t("readingStop.tomorrow") : "OnDate";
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
  offerReason,
  commit,
  undo,
  onCommitted,
  onReopen,
  onSuspend,
  createRequestId = () => crypto.randomUUID(),
}: ReadingStopActionsProps) {
  const { t, locale } = useI18n();
  const [panel, setPanel] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);
  const [date, setDate] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [receipt, setReceipt] = useState<ReadingStopReceipt | null>(null);
  const [confirmedState, setConfirmedState] = useState<State | null>(null);
  const inFlight = useRef(false);
  const retry = useRef<{ identity: string; requestId: string } | null>(null);
  const change = useRef<HTMLButtonElement>(null);
  const current = confirmedState ?? state;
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
    cn("min-h-11 max-w-full whitespace-normal rounded-md px-2 py-1 [overflow-wrap:anywhere] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] disabled:opacity-50", vertical && "w-full");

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
    setConfirmedState(result.state);
    setPanel(false);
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
      setConfirmedState(answer.state);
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
    if (event.key !== "Escape" || !panel || inFlight.current) return;
    event.preventDefault();
    event.stopPropagation();
    setPanel(false);
    change.current?.focus();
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
          onClick={() => void decide("Continue")}
        >
          {t("readingStop.continue")}
        </button>
        <button
          type="button"
          className={button}
          disabled={pending || !active}
          onClick={() => void decide("Skip")}
        >
          {t("readingStop.skip")}
        </button>
        <button
          type="button"
          className={button}
          disabled={pending}
          onClick={() => void decide({ Flag: ["done", !current.done] })}
        >
          {t(current.done ? "readingStop.restore" : "readingStop.done")}
        </button>
        <span>{decisionNotice(calendar, current, t)}</span>
        <button
          ref={change}
          type="button"
          className={button}
          aria-expanded={panel}
          disabled={pending}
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
      </div>
      {offerReason && whyOpen && (
        <p className="text-xs text-muted-foreground">{t(OFFER_EXPLANATIONS[offerReason])}</p>
      )}
      {panel && (
        <div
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
