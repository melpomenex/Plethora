import { Lightbulb, X } from "@phosphor-icons/react";
import type { LearningInsight } from "../../lib/analytics/insightsEngine";

export interface LearningInsightsPanelProps {
  insights: LearningInsight[];
  disabledCategories: string[];
  onDismiss: (dedupeKey: string, category: string) => void;
  onToggleCategory: (category: string) => void;
  onAction?: (insight: LearningInsight) => void;
}

const ALL_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: "progress", label: "Progress" },
  { id: "memory", label: "Memory" },
  { id: "habit", label: "Habits" },
  { id: "balance", label: "Balance" },
  { id: "study_plan", label: "Study Plans" },
  { id: "goal", label: "Goals" },
];

export function LearningInsightsPanel({
  insights,
  disabledCategories,
  onDismiss,
  onToggleCategory,
  onAction,
}: LearningInsightsPanelProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3">
        <span className="text-xs font-medium text-muted-foreground">
          Offline deterministic insights (minimum sample & validity gated)
        </span>
        <div className="flex flex-wrap gap-1.5">
          {ALL_CATEGORIES.map((cat) => {
            const enabled = !disabledCategories.includes(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={enabled}
                onClick={() => onToggleCategory(cat.id)}
                className={`rounded-full px-2.5 py-0.5 text-xs transition-colors ${
                  enabled
                    ? "bg-primary/15 text-primary"
                    : "bg-muted text-muted-foreground line-through"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {insights.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <Lightbulb className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-foreground">
            Not enough learning history for insights yet
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Insights are suppressed when sample sizes are too small (for example, fewer than 5
            guided sessions or 20 graded reviews) to avoid misleading conclusions.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {insights.map((insight) => (
            <article
              key={insight.id}
              className="flex flex-col justify-between rounded-xl border border-border bg-card p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-primary/10 px-2 py-0.5 text-[11px] font-medium uppercase text-primary">
                      {insight.category.replace("_", " ")}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {insight.confidence} confidence · n={insight.sampleSize}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Dismiss ${insight.title}`}
                    onClick={() => onDismiss(insight.dedupeKey, insight.category)}
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <h4 className="mt-2 text-sm font-semibold text-foreground">{insight.title}</h4>
                <p className="mt-1 text-xs text-muted-foreground">{insight.explanation}</p>
                <dl className="mt-3 flex flex-wrap gap-3 text-xs">
                  {insight.supportingMetrics.map((m) => (
                    <div key={m.label} className="rounded bg-muted/50 px-2 py-1">
                      <dt className="text-[10px] text-muted-foreground">{m.label}</dt>
                      <dd className="font-medium text-foreground">{m.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              {insight.suggestedAction && onAction && (
                <div className="mt-3 pt-2 border-t border-border/60">
                  <button
                    type="button"
                    onClick={() => onAction(insight)}
                    className="rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/20"
                  >
                    {insight.suggestedAction.label}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
