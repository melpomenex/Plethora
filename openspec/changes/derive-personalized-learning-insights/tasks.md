## 1. Deterministic Insights Engine & Persistence
- [ ] 1.1 Create `src/lib/analytics/insightsEngine.ts` implementing progress, memory, habit, balance, Study Plan, and goal insight rules with statistical validity thresholds and suppression.
- [ ] 1.2 Add dismissal & disabled-category persistence (`learning_insight_preferences` / `learning_insight_dismissals` in SQLite or `coach_signal_dismissals` reuse) and Tauri commands.
- [ ] 1.3 Build `LearningInsightsPanel.tsx` with evidence badges, confidence/sample-size details, dismissal, category toggles, and direct action buttons.

## 2. Guided Session Feedback & Optional AI Reports
- [ ] 2.1 Integrate evidence-backed session configuration suggestions into the dashboard session launcher with explicit user-applied actions (never silent mutation).
- [ ] 2.2 Implement optional `generateAnalyticsAiReport` using Plethora's existing AI provider architecture, grounded in verified local metrics with caching and privacy/consent checks.
- [ ] 2.3 Write unit tests for statistical validity thresholds, suppression on sparse data (e.g. 2 sessions), deduplication, dismissal, and AI payload redaction.
