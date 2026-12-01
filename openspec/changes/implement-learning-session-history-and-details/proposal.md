## Why

Users currently have no way to browse past guided learning sessions, inspect what they did during a session, or navigate from a session completion summary to a detailed session report or Analytics.

## What Changes

- Add a **Learning Sessions** section inside `AnalyticsTab.tsx` with searchable, filterable, paginated session history (date/time, preset, planned vs active duration, lifecycle status, activities completed, flashcards reviewed, main outcomes).
- Add a **Session Detail Report** (`SessionDetailView.tsx`) showing:
  - Session summary (active, planned, wall-clock, pause, break, idle durations; completion status & reason; learning objectives; outcomes; comparison against user's historical comparable sessions when sufficient data exists).
  - Chronological activity timeline (activity type, source title, time spent, progress achieved, activity-specific stats, completion reason, and deep-link to open the original document/deck/media/Study Plan if available, with graceful handling if deleted).
- Extend `GuidedSessionSummary.tsx` (dashboard completion card) with concise metrics (active time, planned vs actual, activities completed, cards reviewed, recall outcomes, reading/media progress, knowledge creation, goal progress, top insight when available) and actions: **Done** (dismisses without deleting history), **View session details**, **View analytics**, **Start another session**.
- Add compact optional dashboard learning statistics widget/strip respecting `dashboardLayoutStore` customization.

## Capabilities

### New Capabilities
- `learning-session-history-ui`: Searchable historical session list, detailed session drill-down report, and enhanced dashboard completion summary card.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: `persist-guided-learning-session-history`, `redesign-learning-analytics-dashboard`.
- **Downstream**: `validate-learning-analytics-end-to-end`.
