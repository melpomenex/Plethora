# Technical Design: Expand Learning Analytics Metrics

## Formal Metric Registry

Every metric is registered in `METRIC_REGISTRY` with:
- `id`: stable snake_case identifier (e.g. `active_learning_time_seconds`, `session_completion_rate`, `observed_recall_success_rate`, `estimated_retrievability`, `goal_adherence_ratio`).
- `epistemicKind`: `"measured"` | `"estimated"` | `"inferred"`.
- `emptyBehavior`: `"unavailable"` (never fabricated as `0` when denominator is 0 or data is unsupported by the active scheduler).
- `formula`: human-readable formula string displayed in UI tooltips/explanations.

## Incremental Aggregation & Backfill

`analytics_daily_aggregates` stores daily buckets keyed by `(date_utc, mode_scope, modality)` or computed fast via indexed queries on `learning_events`, `learning_activity_intervals`, `learning_sessions`, and `review_results`.
- **Idempotent Backfill**: On first run (tracked via `learning_event_checkpoints` consumer `analytics_backfill_v1`), backfills historical `review_results` counts/ratings/lapses, `exam_attempts`, and `extracts`/`learning_items` creation counts without fabricating missing durations.
- **Rebuildable**: `rebuild_analytics_aggregates` truncates `analytics_daily_aggregates` and replays from authoritative tables in bounded batches.

## Scheduler-Aware Memory Metrics

- FSRS cards expose `memory_state_stability`, `memory_state_difficulty`, and retrievability $R = (1 + \frac{t}{9 \cdot S})^{-1}$ (`estimated`).
- SM-20 cards expose `ease_factor` / `interval` and **do not** fabricate FSRS stability/retrievability (marked `unavailable` for SM-20-only decks).
- Observed recall success rate (`measured`) = `SUM(rating >= 3) / COUNT(eligible graded reviews)` — never averaged across unweighted percentages.
