# Technical Design: Learning Analytics Export and Privacy Controls

## Export Format & Schema

Exports are generated deterministically from SQLite:
- **JSON**: Includes `schemaVersion`, `exportedAtUtc`, `metricDefinitions` (from registry), `sessions`, `dailyAggregates`, `reviewStats`, and `goals`.
- **CSV**: Separate downloadable CSVs or bundled sections with explicit column headers including units (e.g., `active_duration_seconds`, `planned_duration_seconds`, `observed_recall_rate_pct`).

## Retention & User-Controlled Deletion

- `delete_learning_analytics_history(scope, beforeDate?)` runs in a transaction:
  - `sessions`: deletes from `learning_sessions` (cascading `learning_session_items`).
  - `intervals`: deletes from `learning_activity_intervals`.
  - `aggregates`: clears `analytics_daily_aggregates` (or rebuilds).
  - Never deletes `review_results` or `learning_items` SRS state.
