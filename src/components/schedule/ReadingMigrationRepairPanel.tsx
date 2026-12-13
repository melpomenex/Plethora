import React, { useState } from "react";
import type { MigrationAudit } from "../../lib/readingContinuation/migrationAudit";

export interface ReadingMigrationRepairPanelProps {
  audit: MigrationAudit;
  writeGateEnabled: false;
  onOpenSource: (documentId: string) => void;
  onRepairRow: (documentId: string, day: string) => void;
  onBulkRepairToday: (documentIds: string[]) => void;
  today: string;
}

export const ReadingMigrationRepairPanel: React.FC<ReadingMigrationRepairPanelProps> = ({
  audit,
  writeGateEnabled,
  onOpenSource,
  onRepairRow,
  onBulkRepairToday,
  today,
}) => {
  const [customDates, setCustomDates] = useState<Record<string, string>>({});
  const [previewIds, setPreviewIds] = useState<string[] | null>(null);

  if (writeGateEnabled) {
    throw new Error("Migration repair UI must remain behind a disabled write gate");
  }

  const repairIds = audit.repairRows.map((row) => row.id);

  return (
    <section
      role="region"
      aria-label="Reading migration preview and repair"
      className="space-y-3 rounded-lg border border-border bg-card p-4 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">Reading continuation migration preview</h3>
          <p className="text-xs text-muted-foreground">
            Staging only — write gate disabled. {audit.totalRows} documents scanned,{" "}
            {audit.eligibleIds.length} ready, {audit.preservedDateCount} dates preserved,{" "}
            {audit.repairRows.length} need review.
          </p>
        </div>
        {repairIds.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewIds(repairIds)}
              className="min-h-[44px] rounded-md border border-border px-3 py-1.5 text-xs font-medium"
            >
              Preview bulk Today ({repairIds.length})
            </button>
            {previewIds && (
              <button
                type="button"
                onClick={() => {
                  onBulkRepairToday(previewIds);
                  setPreviewIds(null);
                }}
                className="min-h-[44px] rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
              >
                Confirm bulk Today
              </button>
            )}
          </div>
        )}
      </div>

      {audit.repairRows.length > 0 && (
        <ul className="space-y-2" aria-label="Documents needing review">
          {audit.repairRows.map((row) => {
            const picked = customDates[row.id] ?? today;
            return (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-border/70 p-2"
              >
                <div className="space-y-0.5">
                  <div className="font-medium">{row.id}</div>
                  <div className="text-xs text-muted-foreground">
                    Reason: {row.reason} · Raw date: {row.rawDate ?? "none"}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenSource(row.id)}
                    className="min-h-[44px] rounded border border-border px-2.5 py-1 text-xs"
                  >
                    Open source
                  </button>
                  <button
                    type="button"
                    onClick={() => onRepairRow(row.id, today)}
                    className="min-h-[44px] rounded border border-border px-2.5 py-1 text-xs"
                  >
                    Today
                  </button>
                  <input
                    type="date"
                    aria-label={`Repair date for ${row.id}`}
                    value={picked}
                    onChange={(e) =>
                      setCustomDates((prev) => ({ ...prev, [row.id]: e.target.value }))
                    }
                    className="min-h-[44px] rounded border border-border bg-background px-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => onRepairRow(row.id, picked)}
                    className="min-h-[44px] rounded border border-border px-2.5 py-1 text-xs"
                  >
                    Apply date
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
