## 1. Export Backend & UI
- [ ] 1.1 Implement `export_learning_analytics` Tauri command supporting JSON and CSV formats for sessions, daily aggregates, review stats, and goals with explicit units and timestamps.
- [ ] 1.2 Integrate export controls into `StatisticsExport.tsx` and `AnalyticsTab.tsx`.

## 2. Retention & Deletion Controls
- [ ] 2.1 Implement `delete_learning_analytics_history` and retention policy settings (`analytics_retention_days`) in Rust and frontend settings/analytics.
- [ ] 2.2 Write tests verifying CSV/JSON export completeness, unit headers, and scoped deletion preserving SRS `review_results`.
