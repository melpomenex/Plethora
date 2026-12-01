# Technical Design: Persistent Guided Learning Session History

## Schema Extension (Migration 175)

Extend `learning_sessions` with:
- `title TEXT NOT NULL DEFAULT ''`
- `mode TEXT NOT NULL DEFAULT 'learning'`
- `timing_policy TEXT NOT NULL DEFAULT 'guided'`
- `planned_duration_seconds INTEGER`
- `elapsed_wall_clock_seconds INTEGER NOT NULL DEFAULT 0`
- `paused_seconds INTEGER NOT NULL DEFAULT 0`
- `idle_seconds INTEGER NOT NULL DEFAULT 0`
- `break_seconds INTEGER NOT NULL DEFAULT 0`
- `completion_reason TEXT`
- `activities_completed_count INTEGER NOT NULL DEFAULT 0`
- `activities_skipped_count INTEGER NOT NULL DEFAULT 0`
- `study_plan_id TEXT`
- `config_snapshot_json TEXT NOT NULL DEFAULT '{}'`
- `user_feedback TEXT`
- `started_at TEXT`
- `ended_at TEXT`

Extend `learning_session_items` with:
- `title TEXT NOT NULL DEFAULT ''`
- `planned_seconds INTEGER`
- `paused_seconds INTEGER NOT NULL DEFAULT 0`
- `idle_seconds INTEGER NOT NULL DEFAULT 0`
- `ended_at TEXT`
- `completion_reason TEXT`
- `outcomes_json TEXT NOT NULL DEFAULT '{}'`
- `progress_before_json TEXT`
- `progress_after_json TEXT`

Note: Because SQLite `CHECK` constraints on `learning_sessions.status` in migration 171 only allow `('active', 'paused', 'completed', 'abandoned')`, we store the granular lifecycle state in `lifecycle_state TEXT NOT NULL DEFAULT 'active'` (`planned`, `in_progress`, `paused`, `completed`, `ended_early`, `interrupted`, `abandoned`) while keeping `status` compatible with existing constraints (`active` | `paused` | `completed` | `abandoned`).

## Repository & Checkpointing

`LearningSessionRepository` provides transactional upsert/checkpoint/finalize operations:
1. `upsert_session`: Persists initial session + `config_snapshot_json` + all `learning_session_items` in one transaction.
2. `checkpoint_session`: Updates `elapsed_active_seconds`, `paused_seconds`, `idle_seconds`, `break_seconds`, `elapsed_wall_clock_seconds`, `current_item_index`, `lifecycle_state`, and active item metrics every `SESSION_CHECKPOINT_SECONDS` (15s) and on every state transition.
3. `finalize_session`: Marks `lifecycle_state` (`completed` | `ended_early` | `abandoned`), `completed_at`, `ended_at`, `completion_reason`, and activity outcomes.
4. `mark_interrupted_on_startup`: On app startup, any session still in `in_progress` without an active window lock is transitioned to `interrupted` (recoverable) so it can be resumed without double-counting.
5. `import_legacy_local_history`: Idempotently backfills `localStorage` `sessionHistory` summaries into `learning_sessions` on first load.
