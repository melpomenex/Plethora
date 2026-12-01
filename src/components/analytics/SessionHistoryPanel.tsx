import { useState } from "react";
import {
  ArrowLeft,
  Clock,
  MagnifyingGlass,
  WarningCircle,
} from "@phosphor-icons/react";
import type {
  LearningSessionDetail,
  LearningSessionListFilter,
  LearningSessionListPage,
  PersistedLearningSession,
} from "../../api/learning-sessions";
import { formatMetricValue } from "../../lib/analytics/metricRegistry";

function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
    return "Unavailable";
  }
  return formatMetricValue(seconds, "seconds");
}

function statusBadgeClass(state: string): string {
  switch (state) {
    case "completed":
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400";
    case "ended_early":
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400";
    case "interrupted":
      return "bg-orange-500/15 text-orange-600 dark:text-orange-400";
    case "abandoned":
      return "bg-rose-500/15 text-rose-600 dark:text-rose-400";
    default:
      return "bg-muted text-muted-foreground";
  }
}

export interface SessionHistoryPanelProps {
  page: LearningSessionListPage;
  selectedDetail: LearningSessionDetail | null;
  filter: LearningSessionListFilter;
  onUpdateFilter: (patch: Partial<LearningSessionListFilter>) => void;
  onSelectSession: (sessionId: string) => void;
  onCloseDetail: () => void;
  onOpenSource?: (entityType: string, entityId: string) => void;
}

export function SessionHistoryPanel({
  page,
  selectedDetail,
  filter,
  onUpdateFilter,
  onSelectSession,
  onCloseDetail,
  onOpenSource,
}: SessionHistoryPanelProps) {
  const [searchDraft, setSearchDraft] = useState(filter.search ?? "");

  if (selectedDetail) {
    const { session, items, comparison } = selectedDetail;
    const recallRate =
      session.reviewsCount > 0
        ? `${((session.successfulRecallsCount / session.reviewsCount) * 100).toFixed(1)}%`
        : "Unavailable";

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onCloseDetail}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to session history
        </button>

        {/* Session Summary Header */}
        <section className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-foreground">
                {session.title || "Guided Learning Session"}
              </h3>
              <p className="text-xs text-muted-foreground">
                {session.startedAt ?? session.createdAt} · Preset: {session.profileId} · Policy:{" "}
                {session.timingPolicy}
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusBadgeClass(session.lifecycleState)}`}
            >
              {session.lifecycleState.replace("_", " ")}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg bg-muted/40 p-3">
              <div className="text-xs text-muted-foreground">Active learning time</div>
              <div className="mt-1 text-base font-semibold tabular-nums">
                {formatDuration(session.elapsedActiveSeconds)}
              </div>
            </div>
            <div className="rounded-lg bg-muted/40 p-3">
              <div className="text-xs text-muted-foreground">Planned duration</div>
              <div className="mt-1 text-base font-semibold tabular-nums">
                {formatDuration(session.plannedDurationSeconds)}
              </div>
            </div>
            <div className="rounded-lg bg-muted/40 p-3">
              <div className="text-xs text-muted-foreground">Wall-clock / Paused</div>
              <div className="mt-1 text-base font-semibold tabular-nums">
                {formatDuration(session.elapsedWallClockSeconds)} /{" "}
                {formatDuration(session.pausedSeconds)}
              </div>
            </div>
            <div className="rounded-lg bg-muted/40 p-3">
              <div className="text-xs text-muted-foreground">Reviews / Recall</div>
              <div className="mt-1 text-base font-semibold tabular-nums">
                {session.reviewsCount} ({recallRate})
              </div>
            </div>
          </div>

          {session.completionReason && (
            <p className="text-xs text-muted-foreground">
              Completion reason: <span className="font-medium text-foreground">{session.completionReason}</span>
            </p>
          )}

          {comparison.comparableSessionsCount >= 3 && comparison.avgActiveSeconds != null && (
            <div className="rounded-lg border border-border/60 bg-muted/20 p-3 text-xs text-muted-foreground">
              Compared with {comparison.comparableSessionsCount} prior{" "}
              <span className="font-medium text-foreground">{session.profileId}</span> sessions:
              historical average active duration is{" "}
              <span className="font-medium text-foreground">
                {formatDuration(comparison.avgActiveSeconds)}
              </span>
              .
            </div>
          )}
        </section>

        {/* Chronological Activity Timeline */}
        <section className="rounded-xl border border-border bg-card p-5">
          <h4 className="mb-3 text-sm font-semibold text-foreground">
            Activity Timeline ({items.length})
          </h4>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No individual activities recorded.</p>
          ) : (
            <ol className="space-y-3">
              {items.map((item, idx) => {
                let outcomes: { reviewedCount?: number } = {};
                try {
                  outcomes = JSON.parse(item.outcomesJson || "{}");
                } catch {
                  // ignore malformed outcomes json
                }
                return (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-muted-foreground">#{idx + 1}</span>
                        <span className="truncate text-sm font-medium text-foreground">
                          {item.title || item.kind}
                        </span>
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          {item.kind}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>Active: {formatDuration(item.activeSeconds)}</span>
                        {item.plannedSeconds != null && (
                          <span>Planned: {formatDuration(item.plannedSeconds)}</span>
                        )}
                        {item.completionReason && <span>Reason: {item.completionReason}</span>}
                        {typeof outcomes.reviewedCount === "number" && outcomes.reviewedCount > 0 && (
                          <span>Cards reviewed: {outcomes.reviewedCount}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${statusBadgeClass(item.state)}`}
                      >
                        {item.state}
                      </span>
                      {item.sourceExists ? (
                        onOpenSource && (
                          <button
                            type="button"
                            onClick={() => onOpenSource(item.targetEntityType, item.targetEntityId)}
                            className="rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                          >
                            Open source
                          </button>
                        )
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <WarningCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Source deleted
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    );
  }

  const limit = filter.limit ?? 25;
  const offset = filter.offset ?? 0;

  return (
    <div className="space-y-4">
      {/* Search & Status Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onUpdateFilter({ search: searchDraft, offset: 0 });
          }}
          className="relative flex-1 min-w-[200px]"
        >
          <MagnifyingGlass
            className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search learning sessions"
            placeholder="Search sessions or activities..."
            value={searchDraft}
            onChange={(e) => {
              setSearchDraft(e.target.value);
              onUpdateFilter({ search: e.target.value, offset: 0 });
            }}
            className="w-full rounded-lg border border-border bg-background py-1.5 pl-8 pr-3 text-sm text-foreground"
          />
        </form>

        <select
          aria-label="Session status filter"
          value={filter.lifecycleState ?? "all"}
          onChange={(e) => onUpdateFilter({ lifecycleState: e.target.value, offset: 0 })}
          className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm text-foreground"
        >
          <option value="all">All statuses</option>
          <option value="completed">Completed</option>
          <option value="ended_early">Ended early</option>
          <option value="interrupted">Interrupted</option>
          <option value="abandoned">Abandoned</option>
        </select>
      </div>

      {/* Session List */}
      {page.sessions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <Clock className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-foreground">No guided sessions recorded yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Start a guided learning session from the Dashboard to see durable session history and
            per-activity timelines here.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {page.sessions.map((s: PersistedLearningSession) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectSession(s.id)}
              className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-left transition-colors hover:bg-muted/50"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold text-foreground">
                    {s.title || "Guided Learning Session"}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass(s.lifecycleState)}`}
                  >
                    {s.lifecycleState.replace("_", " ")}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {s.startedAt ?? s.createdAt} · Preset: {s.profileId} ·{" "}
                  {s.activitiesCompletedCount}/{s.totalActivitiesCount} activities ·{" "}
                  {s.reviewsCount} reviews
                </p>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-sm font-semibold text-foreground">
                  {formatDuration(s.elapsedActiveSeconds)}
                </div>
                <div className="text-xs text-muted-foreground">
                  {s.plannedDurationSeconds != null
                    ? `of ${formatDuration(s.plannedDurationSeconds)}`
                    : "Flexible"}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Pagination */}
      {page.totalCount > limit && (
        <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
          <span>
            Showing {offset + 1}–{Math.min(offset + limit, page.totalCount)} of {page.totalCount}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => onUpdateFilter({ offset: Math.max(0, offset - limit) })}
              className="rounded border border-border px-2.5 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={offset + limit >= page.totalCount}
              onClick={() => onUpdateFilter({ offset: offset + limit })}
              className="rounded border border-border px-2.5 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
