## Why

Dashboard-configured guided learning sessions currently live only in `localStorage` (`plethora.learningSession.v1`) with `sessionHistory` capped at 50 summaries. Although migration `171_learning_activity_runtime` created `learning_sessions` and `learning_session_items` tables in SQLite, no backend repository or Tauri command reads or writes them. Dismissing the completion summary or exceeding 50 sessions loses historical session configuration, per-activity timing, completion reasons, and outcomes, and prevents Analytics from querying durable session history.

## What Changes

- Extend `learning_sessions` and `learning_session_items` (migration `175_persistent_learning_sessions_and_analytics`) to store complete session lifecycle states (`planned`, `active`, `paused`, `completed`, `ended_early`, `interrupted`, `abandoned`), `elapsed_wall_clock_seconds`, `paused_seconds`, `idle_seconds`, `break_seconds`, `completion_reason`, `config_snapshot_json`, `study_plan_id`, `user_feedback`, `started_at`, `ended_at`, and per-activity `planned_seconds`, `paused_seconds`, `idle_seconds`, `completion_reason`, `outcomes_json`, `progress_before_json`, `progress_after_json`.
- Implement `src-tauri/src/database/learning_session_repository.rs` and Tauri commands (`upsert_learning_session`, `checkpoint_learning_session`, `finalize_learning_session`, `get_learning_session`, `list_learning_sessions`, `delete_learning_session`, `recover_interrupted_sessions`).
- Wire `learningSessionStore.ts` and `guidedSessionController.ts` to checkpoint sessions and activities durably to SQLite during ongoing sessions, on pause/resume, on activity transitions, and on completion/early-end, while keeping `localStorage` as a fast PWA/offline fallback and migrating any existing `localStorage` `sessionHistory` idempotently.
- Ensure dismissing the completion summary ("Done") never deletes persisted session history, and interrupted sessions recover cleanly after unexpected application closure without double-counting previously recorded activity.

## Capabilities

### New Capabilities
- `guided-session-persistence`: Durable SQLite storage, checkpointing, configuration snapshots, crash recovery, and lifecycle management for dashboard-configured guided learning sessions and their activities.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: Migration `171_learning_activity_runtime` (`learning_sessions`, `learning_session_items`).
- **Downstream**: `establish-unified-learning-activity-ledger`, `implement-active-learning-time-accounting`, `implement-learning-session-history-and-details`, `expand-learning-analytics-metrics`.

## Migration & Privacy Considerations

- Additive `ALTER TABLE` / `CREATE INDEX` migration in `175_persistent_learning_sessions_and_analytics` preserves all existing rows.
- `is_local_only` and `is_ai_excluded` flags are inherited and persisted on session records.
