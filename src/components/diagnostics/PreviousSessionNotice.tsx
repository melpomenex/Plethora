import React, { useEffect, useState } from "react";
import { Warning, DownloadSimple, Eye, X } from "@phosphor-icons/react";
import {
  acknowledgePreviousSession,
  exportDiagnosticBundle,
  getPreviousSessionInterruption,
  type SessionRecord,
} from "../../lib/diagnostics/client";

interface PreviousSessionNoticeProps {
  onViewIncident?: (incidentId?: string | null) => void;
}

export const PreviousSessionNotice: React.FC<PreviousSessionNoticeProps> = ({
  onViewIncident,
}) => {
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;
    void getPreviousSessionInterruption().then((prev) => {
      // An absent shutdown marker is common when the OS reclaims a
      // background app. Even a recorded hang may have recovered. Keep
      // these in Incident History without implying a crash at startup.
      if (active && prev && !prev.acknowledged &&
        (prev.exit_classification === "recorded_panic" ||
         prev.exit_classification === "frontend_fatal_error")) {
        setSession(prev);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (!session) return null;

  const handleDismiss = async () => {
    setSession(null);
    await acknowledgePreviousSession();
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const { save } = await import("@tauri-apps/plugin-dialog");
      const dest = await save({
        defaultPath: `plethora-diagnostics-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.zip`,
        filters: [{ name: "ZIP Archive", extensions: ["zip"] }],
      });
      if (dest) {
        await exportDiagnosticBundle({
          destination_path: dest,
          excluded_categories: [],
        });
      }
    } catch {
      // Non-fatal if dialog unavailable
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 z-50 max-w-md sm:left-auto rounded-lg border border-amber-500/40 bg-card p-3.5 shadow-lg text-card-foreground"
    >
      <div className="flex items-start gap-2.5">
        <Warning className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium">
            Plethora recorded an error in your previous session. Diagnostic information is available.
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Classification: {session.exit_classification.replace(/_/g, " ")}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onViewIncident?.(session.last_incident_id)}
              className="inline-flex items-center gap-1 rounded bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:opacity-90"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              View incident
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExport}
              className="inline-flex items-center gap-1 rounded border border-border bg-background px-2.5 py-1 text-xs font-medium hover:bg-muted disabled:opacity-50"
            >
              <DownloadSimple className="h-3.5 w-3.5" aria-hidden="true" />
              {exporting ? "Exporting..." : "Export diagnostics"}
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-muted-foreground hover:bg-muted"
            >
              Dismiss
            </button>
          </div>
        </div>
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={handleDismiss}
          className="rounded p-1 text-muted-foreground hover:bg-muted"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
