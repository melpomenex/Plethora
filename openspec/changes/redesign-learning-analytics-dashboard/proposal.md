## Why

The existing `AnalyticsTab.tsx` only shows basic flashcard review counts, a static 30-day chart, and legacy streak/energy cards. It lacks global date-range and mode filtering, guided session analytics, reading & media breakdowns, Study Plan & exam analytics, habit/goal views, and progressive disclosure.

## What Changes

- Redesign and extend `src/components/tabs/AnalyticsTab.tsx` in-place (preserving existing routes/tabs) with structured navigation sections:
  1. **Overview**: Concise summary cards (Active Learning Time, Cards Reviewed, Sessions Completed, Recall Performance, Learning Streak, Daily/Weekly Goal Progress), stacked daily activity chart, modality breakdown, review workload trend, consistency heatmap, subject breakdown, recent sessions, and top learning insights.
  2. **Learning Sessions**: Searchable, filterable session history + detailed drill-down view.
  3. **Memory & Reviews**: FSRS/SM-20-aware retention trends, rating distribution, due/overdue backlog, review speed, difficult cards/leeches, interval distribution.
  4. **Reading & Media**: Documents studied/completed, reading time, extracts/notes/highlights/cards created, video/podcast/audiobook playback time vs content covered, completion rates.
  5. **Study Plans & Exams**: Study Plan objective progress, exam scores, rubric/objective performance, knowledge gaps.
  6. **Habits & Goals**: Learning days, streaks (when enabled), time-of-day & day-of-week heatmaps, daily/weekly goal adherence, optional sleep correlation link.
  7. **Learning Insights**: Evidence-based local insights + optional AI-generated learning reports.
- Add **Global Analytics Controls**: Date range (`Today`, `Yesterday`, `Last 7 days`, `Last 30 days`, `Last 90 days`, `This year`, `All time`, `Custom`), `Previous-period comparison` toggle, `Learning Mode` (`All` | `Guided sessions only` | `Independent learning only`), and entity filters (subject/category, tag, document, deck, Study Plan, modality, preset).
- Add metric explanation popovers/tooltips powered by `METRIC_REGISTRY`, accessible chart alternatives, responsive layouts, theme compatibility, and section visibility customization.

## Capabilities

### New Capabilities
- `analytics-dashboard-redesign`: Unified, filterable, multi-section Analytics experience integrated into `AnalyticsTab.tsx` with progressive disclosure and accessible visualizations.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: `expand-learning-analytics-metrics`.
- **Downstream**: `implement-learning-session-history-and-details`, `derive-personalized-learning-insights`, `integrate-learning-goals-and-consistency-tracking`, `implement-learning-analytics-export-and-privacy-controls`.
