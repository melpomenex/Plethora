# Technical Design: Learning Activity Event Producers

## Producer Integration Pattern

Every producer emits through two thin, non-blocking primitives:
1. `emitLearningEvent(input)` -> `learningEventBus.emit(...)` -> batched/transactional `append_learning_event` in SQLite, automatically attaching `sessionId` if `useLearningSessionStore.getState().activeSession?.status === 'active'`.
2. `activeTimeTracker.startSpan(...)` / `heartbeat(...)` / `endSpan(...)` -> flushes `learning_activity_intervals` on pause, unmount, or 30s intervals.

## Producer-Specific Semantics

- **Review View & Scroll Mode**: `repository.rs` already emits `review_committed` / `review_undone` transactionally. Frontend passes `session_id` and `surface` (`review` | `scroll_mode` | `quick_review` | `zen_review`) when invoking `submit_review`.
- **Reading Queue & Document Readers**: Emit `reading_progressed` on meaningful page/scroll/chapter milestones (debounced, never marking `reading_completed` from mere scrolling without explicit completion or reaching the end with active reading).
- **Video / Podcast / Audiobook**: Track `playback_rate`, `is_background`, `currentTime` delta, and emit `media_progressed` / `media_completed` + intervals.
- **Knowledge Creation**: `extract_created`, `card_created`, `highlight_created`, `annotation_created`, `note_created`, `summary_generated` include `origin: 'user' | 'ai_assisted' | 'ai_generated'` in `payload_json`.
- **Focus Timer**: Emits `focus_session_completed` on work-phase completion.
- **Study Plans / Exams / Adaptive Practice / Language**: Emit `study_plan_objective_completed`, `assessment_submitted`, `practice_attempted` with `surface` and `sessionId`.
