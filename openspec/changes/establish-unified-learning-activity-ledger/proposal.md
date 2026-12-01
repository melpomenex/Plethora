## Why

Plethora already has a `learning_events` spine (migration `168`), but its event vocabulary and producer coverage are incomplete for full-fidelity learning analytics. Media playback, reading progress, focus sessions, notes/highlights/annotations, and activity time intervals are not uniformly recorded in the ledger, and guided-session events need clean deduplication against global learning events.

## What Changes

- Extend `learning_events` (via migration `175` or `176` table rebuild/extension) to support `media_progressed`, `media_completed`, `focus_session_completed`, `highlight_created`, `annotation_created`, `note_created`, `summary_generated`, `activity_interval_recorded`, and `session_ended_early`, plus `queue_item_completed` / `queue_item_skipped` / `queue_item_deferred` and `study_plan_objective_completed`, along with surfaces (`video_player`, `podcast_player`, `audiobook_player`, `focus_timer`, `study_plan`, `adaptive_practice`, `language_learning`, `analytics`) and entity kinds (`media_item`, `highlight`, `annotation`, `note`, `summary`, `focus_session`, `queue_item`).
- Ensure `learningEventBus.ts` bridges frontend-emitted events to `append_learning_event` in SQLite (with batched/debounced flush where appropriate) while preserving strict Health Vault boundary rejection.
- Enforce deterministic `idempotency_key` generation and transactional persistence so reviewing a card inside a guided session contributes to both the session and global review stats while counting the underlying review event exactly once.

## Capabilities

### New Capabilities
- `unified-learning-activity-ledger`: Authoritative, idempotent, deduplicated learning event ledger spanning all learning modalities and distinguishing guided-session vs independent activity without double-counting.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: `persist-guided-learning-session-history`, migration `168_unify_learning_state_events`.
- **Downstream**: `implement-active-learning-time-accounting`, `integrate-learning-activity-event-producers`, `expand-learning-analytics-metrics`.
