## 1. Metric Registry & Formulas
- [ ] 1.1 Create `src/lib/analytics/metricRegistry.ts` defining all supported metrics across General, Guided Sessions, Flashcards/Memory, Incremental Reading, Video/Podcast/Audiobook, Knowledge Creation, Study Plans/Exams, Consistency/Habits, and Queue/Workload.
- [ ] 1.2 Document exact formulas, zero-denominator rules, weighted aggregation rules, and `unavailable` vs `0` semantics.

## 2. Backend Aggregation Engine & Backfill
- [ ] 2.1 Add `analytics_daily_aggregates` table and indexes in migration `175`.
- [ ] 2.2 Implement `src-tauri/src/database/analytics_repository.rs` with indexed queries, interval-union time aggregation, scheduler-aware FSRS/SM-20 memory adapters, idempotent historical backfill, and rebuild support.
- [ ] 2.3 Expose comprehensive analytics query commands in `src-tauri/src/commands/analytics.rs` and `src/api/analytics.ts`.
- [ ] 2.4 Write Rust and Vitest statistical correctness tests (zero denominators, weighted rates, empty datasets, FSRS vs SM-20, period-over-period comparisons).
