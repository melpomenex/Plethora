## Why

`src-tauri/src/commands/analytics.rs` currently computes rough approximations (`reviews_today` from `learning_items.last_review_date`, `retention_rate` from `lapses == 0`) and has no formal metric registry, no incremental aggregates, no scheduler-aware FSRS/SM-20 adapters, and no support for guided sessions, reading, media, Study Plans, exams, or knowledge creation metrics.

## What Changes

- Define a formal **Metric Registry** (`src/lib/analytics/metricRegistry.ts` & mirrored Rust definitions) specifying every supported metric's `id`, `name`, `description`, `unit`, `formula`, `dataSources`, `supportedFilters`, `applicableModes`, `minDataRequirement`, `emptyStateBehavior`, and `epistemicKind` (`measured` | `estimated` | `inferred`).
- Add `analytics_daily_aggregates` materialization table (migration `175`) + incremental updater and rebuildable-from-authoritative-data command, plus idempotent historical backfill from `review_results`, `documents`, `extracts`, `learning_items`, and `exam_attempts` (never inventing historical study durations that were never recorded).
- Implement comprehensive analytics query commands in Rust (`get_analytics_summary`, `get_analytics_timeseries`, `get_memory_analytics`, `get_reading_media_analytics`, `get_study_plan_exam_analytics`, `get_workload_analytics`, `rebuild_analytics_aggregates`) with proper zero-denominator handling, weighted averages, and scheduler-aware FSRS vs SM-20 adapters.

## Capabilities

### New Capabilities
- `learning-analytics-metrics`: Formal metric registry, incremental daily/entity aggregates, idempotent backfill, scheduler-aware memory metrics, and statistically sound aggregations.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: `persist-guided-learning-session-history`, `establish-unified-learning-activity-ledger`, `implement-active-learning-time-accounting`, `integrate-learning-activity-event-producers`.
- **Downstream**: `redesign-learning-analytics-dashboard`, `derive-personalized-learning-insights`, `implement-learning-analytics-export-and-privacy-controls`.
