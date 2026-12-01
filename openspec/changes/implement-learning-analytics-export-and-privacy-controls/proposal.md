## Why

Learners own their learning data. Plethora's analytics must work completely offline without external telemetry, accounts, or AI providers, and must provide clear data retention controls, user-controlled deletion, and structured CSV/JSON exports of session history, daily aggregates, review statistics, and learning goals.

## What Changes

- Add **Analytics Export** commands and UI (`export_learning_analytics` in Rust + `StatisticsExport.tsx` integration) supporting CSV and JSON exports for:
  - Guided learning session history (including activities).
  - Daily learning aggregates.
  - Review statistics.
  - Learning goals & target history.
  - Clear field names, units, UTC timestamps, and metric definitions.
- Add **Retention & Deletion Controls** (`analytics_retention_days` preference, `delete_learning_analytics_data` scoped to sessions, intervals, aggregates, or date range) without destructively modifying `review_results` unless explicitly requested.
- Enforce privacy: `is_local_only` / `is_ai_excluded` documents are excluded from cloud AI reports and optional sync payloads; no sensitive document contents are duplicated into analytics events.

## Capabilities

### New Capabilities
- `analytics-export-and-privacy`: Offline-first data ownership, retention & deletion controls, and self-documenting CSV/JSON analytics exports.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: `persist-guided-learning-session-history`, `expand-learning-analytics-metrics`, `integrate-learning-goals-and-consistency-tracking`.
- **Downstream**: `validate-learning-analytics-end-to-end`.
