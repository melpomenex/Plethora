# Technical Design: Unified Learning Activity Ledger

## Event Schema Extension

Because SQLite `CHECK` constraints on `learning_events.event_type`, `surface`, and `entity_kind` cannot be altered in place, migration `175` will recreate `learning_events` (preserving all existing rows and sequence numbers) with the expanded `CHECK` constraints, or validate new types cleanly while preserving all foreign keys (`retracted_by_event_id`, `competency_evidence.source_event_id`).

To avoid breaking `competency_evidence` foreign keys during migration, we use `PRAGMA foreign_keys = OFF` inside the transactional migration, copy all rows 1:1 into `learning_events_new`, drop `learning_events`, rename `learning_events_new` to `learning_events`, recreate all indexes, and verify `PRAGMA foreign_key_check`.

## Guided vs Independent Attribution & Deduplication

- Every `learning_event` has `session_id: Option<String>` and `surface: LearningSurface`.
- When `session_id` is `Some(id)` (from `GuidedSessionController`), the event is attributed to **both** that guided session and the user's global learning statistics.
- Because the event is a single row in `learning_events` with a unique `idempotency_key` (e.g. `review:{review_result_id}`), counting events globally (`COUNT(DISTINCT id)`) never double-counts a review performed inside a guided session.
- `learningEventBus.ts` forwards events to `appendLearningEvent` when running in Tauri so frontend-originated events (media, reader, focus timer) are durably persisted in SQLite.
