import { useState } from "react";
import { Info } from "@phosphor-icons/react";
import { getMetricDefinition } from "../../lib/analytics/metricRegistry";

export function MetricInfoTooltip({ metricId }: { metricId: string }) {
  const [open, setOpen] = useState(false);
  const def = getMetricDefinition(metricId);
  if (!def) return null;

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={`Explain ${def.name}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setOpen(false)}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open && (
        <div
          role="tooltip"
          className="absolute left-0 top-6 z-30 w-72 rounded-lg border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">{def.name}</span>
            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
              {def.epistemicKind}
            </span>
          </div>
          <p className="mt-1 text-muted-foreground">{def.description}</p>
          <p className="mt-1.5 font-mono text-[11px] text-foreground/80">{def.formula}</p>
        </div>
      )}
    </span>
  );
}
