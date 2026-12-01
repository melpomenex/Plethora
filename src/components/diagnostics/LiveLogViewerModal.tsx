import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, CaretDown, CaretRight, Copy, DownloadSimple, Pause, Play, MagnifyingGlass, X } from "@phosphor-icons/react";
import {
  queryDiagnosticEvents,
  type DiagnosticEvent,
  type DiagnosticLevel,
  type DiagnosticSubsystem,
} from "../../lib/diagnostics/client";

interface LiveLogViewerModalProps {
  open: boolean;
  onClose: () => void;
}

const LEVELS: DiagnosticLevel[] = ["error", "warn", "info", "debug", "trace"];
const SUBSYSTEMS: DiagnosticSubsystem[] = [
  "app_lifecycle",
  "frontend_rendering",
  "backend_runtime",
  "media",
  "graphics",
  "database",
  "ipc",
  "networking",
  "background_jobs",
  "sync",
  "ai_inference",
  "rag_embeddings",
  "transcription",
  "tts",
  "readers",
  "study_plans",
  "spaced_repetition",
  "rss_smart_feeds",
  "import_export",
  "updates",
  "platform_integration",
];

export const LiveLogViewerModal: React.FC<LiveLogViewerModalProps> = ({ open, onClose }) => {
  const [events, setEvents] = useState<DiagnosticEvent[]>([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [limit, setLimit] = useState(100);
  const [search, setSearch] = useState("");
  const [minLevel, setMinLevel] = useState<DiagnosticLevel>("info");
  const [subsystem, setSubsystem] = useState<DiagnosticSubsystem | "">("");
  const [correlationId, setCorrelationId] = useState("");
  const [paused, setPaused] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const listRef = useRef<HTMLDivElement | null>(null);

  const fetchLogs = useCallback(async () => {
    if (!open) return;
    const res = await queryDiagnosticEvents({
      search: search.trim() || undefined,
      min_level: minLevel,
      subsystem: subsystem || undefined,
      correlation_id: correlationId.trim() || undefined,
      offset: 0,
      limit,
    });
    setEvents(res.events);
    setTotalMatched(res.total_matched);
    setHasMore(res.has_more);
  }, [open, search, minLevel, subsystem, correlationId, limit]);

  useEffect(() => {
    if (!open) return;
    void fetchLogs();
    if (paused) return;
    const timer = setInterval(() => {
      void fetchLogs();
    }, 1000);
    return () => clearInterval(timer);
  }, [open, paused, fetchLogs]);

  const selectedEvents = useMemo(
    () => events.filter((e) => selectedIds.has(e.event_id)),
    [events, selectedIds],
  );

  if (!open) return null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopy = async () => {
    const target = selectedEvents.length > 0 ? selectedEvents : events.slice(0, 50);
    await navigator.clipboard?.writeText(JSON.stringify(target, null, 2));
  };

  const handleExportFiltered = () => {
    const blob = new Blob([events.map((e) => JSON.stringify(e)).join("\n")], {
      type: "application/x-ndjson",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `plethora-logs-filtered-${Date.now()}.jsonl`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Live Log Viewer">
      <div className="flex h-[85vh] w-full max-w-6xl flex-col rounded-xl border border-border bg-card text-card-foreground shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h2 className="text-base font-semibold">Live Diagnostic Logs</h2>
            <p className="text-xs text-muted-foreground">
              Showing {events.length} of {totalMatched} matched events
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex items-center gap-1 rounded border border-border px-2.5 py-1 text-xs hover:bg-muted"
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {paused ? "Resume" : "Pause"}
            </button>
            <button
              type="button"
              onClick={() => listRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
              className="inline-flex items-center gap-1 rounded border border-border px-2.5 py-1 text-xs hover:bg-muted"
            >
              <ArrowDown className="h-3.5 w-3.5 rotate-180" />
              Jump to latest
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded border border-border px-2.5 py-1 text-xs hover:bg-muted"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy {selectedEvents.length > 0 ? `(${selectedEvents.length})` : "visible"}
            </button>
            <button
              type="button"
              onClick={handleExportFiltered}
              className="inline-flex items-center gap-1 rounded border border-border px-2.5 py-1 text-xs hover:bg-muted"
            >
              <DownloadSimple className="h-3.5 w-3.5" />
              Export JSONL
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close live log viewer"
              className="rounded p-1 hover:bg-muted"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2 bg-muted/30">
          <div className="relative flex-1 min-w-[200px]">
            <MagnifyingGlass className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search event, component, metadata..."
              className="w-full rounded border border-border bg-background pl-8 pr-2.5 py-1.5 text-xs"
            />
          </div>
          <select
            aria-label="Minimum severity"
            value={minLevel}
            onChange={(e) => setMinLevel(e.target.value as DiagnosticLevel)}
            className="rounded border border-border bg-background px-2 py-1.5 text-xs"
          >
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                Level: {l}
              </option>
            ))}
          </select>
          <select
            aria-label="Subsystem filter"
            value={subsystem}
            onChange={(e) => setSubsystem(e.target.value as DiagnosticSubsystem | "")}
            className="rounded border border-border bg-background px-2 py-1.5 text-xs"
          >
            <option value="">All subsystems</option>
            {SUBSYSTEMS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={correlationId}
            onChange={(e) => setCorrelationId(e.target.value)}
            placeholder="Correlation ID"
            className="w-40 rounded border border-border bg-background px-2.5 py-1.5 text-xs"
          />
        </div>

        <div ref={listRef} className="flex-1 overflow-y-auto p-3 space-y-1 font-mono text-xs">
          {events.length === 0 ? (
            <p className="p-6 text-center text-muted-foreground">No diagnostic events match the current filters.</p>
          ) : (
            events.map((ev) => {
              const isExpanded = expandedId === ev.event_id;
              return (
                <div key={ev.event_id} className="rounded border border-border/60 bg-background">
                  <div className="flex items-center gap-2 px-2.5 py-1.5 hover:bg-muted/40">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(ev.event_id)}
                      onChange={() => toggleSelect(ev.event_id)}
                      aria-label={`Select event ${ev.event_id}`}
                    />
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : ev.event_id)}
                      className="flex flex-1 items-center gap-2 text-left min-w-0"
                    >
                      {isExpanded ? <CaretDown className="h-3.5 w-3.5 shrink-0" /> : <CaretRight className="h-3.5 w-3.5 shrink-0" />}
                      <span className="text-muted-foreground shrink-0">{ev.timestamp.slice(11, 23)}</span>
                      <span className={`uppercase font-semibold shrink-0 ${ev.level === "error" ? "text-red-500" : ev.level === "warn" ? "text-amber-500" : "text-emerald-500"}`}>
                        {ev.level}
                      </span>
                      <span className="text-primary shrink-0">{ev.subsystem}:{ev.component}</span>
                      <span className="truncate">{ev.event}</span>
                      {ev.duration_ms !== undefined && (
                        <span className="ml-auto text-muted-foreground shrink-0">{ev.duration_ms}ms</span>
                      )}
                    </button>
                  </div>
                  {isExpanded && (
                    <pre className="border-t border-border/60 bg-muted/20 p-2.5 text-[11px] overflow-x-auto">
                      {JSON.stringify(ev, null, 2)}
                    </pre>
                  )}
                </div>
              );
            })
          )}
          {hasMore && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setLimit((l) => l + 100)}
                className="rounded border border-border px-3 py-1 text-xs hover:bg-muted"
              >
                Load more events
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
