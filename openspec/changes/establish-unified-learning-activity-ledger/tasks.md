## 1. Ledger Schema & Models
- [ ] 1.1 Update migration `175` to expand `learning_events` `event_type`, `surface`, and `entity_kind` CHECK constraints while preserving all existing rows and foreign keys.
- [ ] 1.2 Update `src-tauri/src/models/learning_event.rs` and `src/types/learningEvent.ts` with the expanded event types, surfaces, and entity kinds.
- [ ] 1.3 Add batch append command `append_learning_events_batch` in `src-tauri/src/commands/learning_events.rs` for low-overhead persistence.

## 2. Frontend-Backend Bridge & Deduplication
- [ ] 2.1 Update `src/lib/learning-events/learningEventBus.ts` to persist eligible events to SQLite via `appendLearningEvent` / batching in Tauri mode, with strict Health Vault boundary enforcement.
- [ ] 2.2 Ensure `review_committed` events include `session_id` when committed during an active guided session without creating duplicate review rows.
- [ ] 2.3 Add unit and integration tests for idempotency, batch append, Health Vault boundary rejection, and guided-session deduplication.
