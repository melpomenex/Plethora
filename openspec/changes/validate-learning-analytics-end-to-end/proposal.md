## Why

A learning analytics system spanning session persistence, time accounting, event producers, aggregations, insights, goals, sleep correlation, and exports requires rigorous end-to-end verification and performance benchmarking under realistic workloads so regressions cannot slip in.

## What Changes

- Create comprehensive automated test suites:
  - **Session lifecycle & regression fixture**: 30-minute session (8m34s first activity, 12m51s review with 6 cards, 8m35s final activity = 30m00s active), pause/resume, early end, crash/interrupted recovery, restart, summary dismissal, immutable config snapshot.
  - **Time accounting**: idle thresholds, 2x video speed, background audio, overlapping activities, system sleep, clock jumps, midnight boundaries.
  - **Cross-feature integration**: Review View, Scroll Mode, Reading Queue, Readers, Video/Podcast/Audiobook, Extracts/Cards, Study Plans, Exams, Sleep Health Vault isolation.
  - **Statistical correctness**: date-range aggregation, previous-period comparison, weighted rates, zero denominators, SM-20 vs FSRS unavailable metrics, insight suppression thresholds, historical goal attainment, duplicate/out-of-order events.
  - **Persistence & migration**: migration `175` on populated DBs, idempotent backfill, aggregate rebuild, export & scoped deletion.
  - **UI tests**: `AnalyticsTab` loading, filtering, mode switching, session search & detail drill-down, insight dismissal, empty/error states, accessibility.
  - **Performance benchmarks**: `src/**/*.bench.ts` and Rust benchmarks verifying query latency, event ingestion, and aggregate updates against `scripts/perf-baselines.json`.

## Capabilities

### New Capabilities
- `learning-analytics-e2e-validation`: End-to-end functional, statistical, persistence, UI, and performance verification suite for Plethora's learning analytics system.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: All 11 preceding learning analytics OpenSpec changes.
- **Downstream**: None.
