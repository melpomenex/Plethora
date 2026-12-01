import { useState } from "react";
import type {
  AnalyticsDatePreset,
  AnalyticsSectionId,
} from "../../stores/analyticsStore";
import type { AnalyticsQueryFilter } from "../../api/analytics";
import { cn } from "../../utils/cn";

const DATE_PRESETS: Array<{ id: AnalyticsDatePreset; label: string }> = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "90d", label: "Last 90 days" },
  { id: "year", label: "This year" },
  { id: "all", label: "All time" },
  { id: "custom", label: "Custom" },
];

const SECTIONS: Array<{ id: AnalyticsSectionId; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "sessions", label: "Learning Sessions" },
  { id: "memory", label: "Memory & Reviews" },
  { id: "reading_media", label: "Reading & Media" },
  { id: "study_plans", label: "Study Plans" },
  { id: "habits_goals", label: "Habits & Goals" },
  { id: "insights", label: "Learning Insights" },
];

export interface AnalyticsFilterBarProps {
  activeSection: AnalyticsSectionId;
  onSelectSection: (section: AnalyticsSectionId) => void;
  datePreset: AnalyticsDatePreset;
  onSelectDatePreset: (preset: AnalyticsDatePreset, customStart?: string, customEnd?: string) => void;
  filter: AnalyticsQueryFilter;
  onUpdateFilter: (patch: Partial<AnalyticsQueryFilter>) => void;
}

export function AnalyticsFilterBar({
  activeSection,
  onSelectSection,
  datePreset,
  onSelectDatePreset,
  filter,
  onUpdateFilter,
}: AnalyticsFilterBarProps) {
  const [customStart, setCustomStart] = useState(filter.startDate ?? "");
  const [customEnd, setCustomEnd] = useState(filter.endDate ?? "");

  return (
    <div className="space-y-3">
      {/* Section Tabs */}
      <nav
        aria-label="Analytics sections"
        className="flex flex-wrap gap-1.5 border-b border-border pb-2"
      >
        {SECTIONS.map((sec) => (
          <button
            key={sec.id}
            type="button"
            aria-pressed={activeSection === sec.id}
            onClick={() => onSelectSection(sec.id)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              activeSection === sec.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {sec.label}
          </button>
        ))}
      </nav>

      {/* Global Controls */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3">
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span>Range</span>
          <select
            aria-label="Date range"
            value={datePreset}
            onChange={(e) => {
              const next = e.target.value as AnalyticsDatePreset;
              onSelectDatePreset(next, customStart, customEnd);
            }}
            className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground"
          >
            {DATE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>

        {datePreset === "custom" && (
          <div className="flex items-center gap-1.5 text-xs">
            <input
              type="date"
              aria-label="Custom start date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground"
            />
            <span className="text-muted-foreground">to</span>
            <input
              type="date"
              aria-label="Custom end date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground"
            />
            <button
              type="button"
              onClick={() => onSelectDatePreset("custom", customStart, customEnd)}
              className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
            >
              Apply
            </button>
          </div>
        )}

        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span>Mode</span>
          <select
            aria-label="Learning mode filter"
            value={filter.modeScope ?? "all"}
            onChange={(e) =>
              onUpdateFilter({
                modeScope: e.target.value as "all" | "guided" | "independent",
              })
            }
            className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground"
          >
            <option value="all">All learning activity</option>
            <option value="guided">Guided sessions only</option>
            <option value="independent">Independent learning only</option>
          </select>
        </label>

        <label className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={Boolean(filter.comparePrevious)}
            onChange={(e) => onUpdateFilter({ comparePrevious: e.target.checked })}
            className="rounded border-border"
          />
          <span>Compare previous period</span>
        </label>
      </div>
    </div>
  );
}
