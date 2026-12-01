import { useState } from "react";
import { Download, Trash } from "@phosphor-icons/react";
import {
  deleteLearningAnalyticsHistory,
  exportLearningAnalytics,
  type AnalyticsQueryFilter,
} from "../../api/analytics";
import { isTauri } from "../../lib/tauri";

export function AnalyticsPrivacyExportPanel({
  filter,
  onDeleted,
}: {
  filter: AnalyticsQueryFilter;
  onDeleted: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function handleExport(format: "json" | "csv") {
    if (!isTauri()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const content = await exportLearningAnalytics(format, filter);
      const blob = new Blob([content], {
        type: format === "csv" ? "text/csv;charset=utf-8" : "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `plethora-learning-analytics-${new Date().toISOString().slice(0, 10)}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg(`Exported ${format.toUpperCase()} analytics bundle.`);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(scope: "sessions" | "intervals") {
    if (!isTauri()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const removed = await deleteLearningAnalyticsHistory(scope);
      setStatusMsg(`Deleted ${removed} ${scope} record(s). Spaced-repetition review history preserved.`);
      onDeleted();
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : "Deletion failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-foreground">Data Ownership, Export & Privacy</h4>
          <p className="text-xs text-muted-foreground">
            All analytics run locally and offline. Export your history or delete session/time records
            without affecting spaced-repetition scheduling.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || !isTauri()}
            onClick={() => void handleExport("json")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </button>
          <button
            type="button"
            disabled={busy || !isTauri()}
            onClick={() => void handleExport("csv")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={busy || !isTauri()}
            onClick={() => void handleDelete("sessions")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50"
          >
            <Trash className="h-3.5 w-3.5" aria-hidden="true" />
            Clear session history
          </button>
        </div>
      </div>
      {statusMsg && (
        <p role="status" className="text-xs text-muted-foreground">
          {statusMsg}
        </p>
      )}
    </section>
  );
}
