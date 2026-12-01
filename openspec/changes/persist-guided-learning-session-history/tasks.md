## 1. Database Migration & Repository
- [ ] 1.1 Add migration `175_persistent_learning_sessions_and_analytics` extending `learning_sessions` and `learning_session_items` with lifecycle, timing, config snapshot, and outcome columns plus indexes.
- [ ] 1.2 Create `src-tauri/src/models/learning_session.rs` and `src-tauri/src/database/learning_session_repository.rs` with transactional upsert, checkpoint, finalize, get, list, delete, and startup interruption recovery.
- [ ] 1.3 Expose Tauri commands in `src-tauri/src/commands/learning_sessions.rs` and register them in `src-tauri/src/lib.rs`.

## 2. Frontend Integration & Recovery
- [ ] 2.1 Create `src/api/learning-sessions.ts` wrapping the Tauri commands with clean fallbacks for non-Tauri/PWA mode.
- [ ] 2.2 Update `src/stores/learningSessionStore.ts` and `src/lib/learning-runtime/guidedSessionController.ts` to checkpoint to SQLite on creation, activity transitions, pause/resume, periodic checkpoints, and finalization.
- [ ] 2.3 Implement idempotent migration of existing `localStorage` `sessionHistory` into SQLite and ensure "Done" on `GuidedSessionSummary` never deletes persisted history.
- [ ] 2.4 Write Rust repository tests and Vitest lifecycle/recovery tests including the 30-minute (8m34s + 12m51s / 6 cards + 8m35s) regression fixture.
