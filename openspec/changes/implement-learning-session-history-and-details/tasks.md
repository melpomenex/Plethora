## 1. Session History & Detail UI
- [ ] 1.1 Build `SessionHistoryList.tsx` with search, status/preset/date filtering, and pagination.
- [ ] 1.2 Build `SessionDetailView.tsx` with session summary, chronological activity timeline, source deep-links with deleted-source fallback, outcomes, and historical comparison.
- [ ] 1.3 Wire `Learning Sessions` section and session drill-down into `AnalyticsTab.tsx` (including deep-link support from Dashboard).

## 2. Dashboard Completion Card & Compact Stats
- [ ] 2.1 Extend `GuidedSessionSummary.tsx` with planned vs actual, recall/reading/media/creation outcomes, goal progress, top insight, and Done / View session details / View analytics / Start another session actions.
- [ ] 2.2 Add compact optional dashboard learning stats respecting `dashboardLayoutStore` customization.
- [ ] 2.3 Write UI tests for session search, drill-down, deleted-source handling, and summary dismissal preserving SQLite history.
