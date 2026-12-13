import React from "react";
import { type Key } from "../../lib/readingContinuation/model";
import { type ConflictOption, type ReadingConflictDescriptor } from "../../lib/readingContinuation/conflicts";

export interface ReadingConflictBannerProps {
  conflicts: readonly ReadingConflictDescriptor[];
  onResolve: (field: ReadingConflictDescriptor["field"], choice: ConflictOption, observedHeads: readonly Key[]) => void;
}

export const ReadingConflictBanner: React.FC<ReadingConflictBannerProps> = ({
  conflicts,
  onResolve,
}) => {
  if (!conflicts.length) return null;

  return (
    <section
      role="region"
      aria-label="Reading schedule conflicts"
      className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
    >
      <div role="status" aria-live="polite" className="font-medium text-amber-900 dark:text-amber-100">
        {conflicts.length === 1
          ? "Conflicting reading update detected"
          : `${conflicts.length} conflicting reading updates detected`}
      </div>
      <div className="mt-2 space-y-2">
        {conflicts.map((conflict) => (
          <div key={conflict.field} className="space-y-1.5">
            <div className="text-xs opacity-80">
              Choose which <span className="font-semibold">{conflict.field}</span> update to keep:
            </div>
            <div className="flex flex-wrap gap-2">
              {conflict.options.map((option) => (
                <button
                  key={`${option.key[1]}:${option.key[2]}`}
                  type="button"
                  onClick={() => onResolve(conflict.field, option, conflict.observedHeads)}
                  className="min-h-[44px] rounded-md border border-amber-600/30 bg-background px-3 py-1.5 text-xs font-medium hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  Keep {option.label} ({option.actor})
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
