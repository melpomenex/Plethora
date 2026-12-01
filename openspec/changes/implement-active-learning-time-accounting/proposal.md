## Why

Equating application uptime or open tabs with active learning distorts analytics. Plethora needs modality-aware, accurate active learning time accounting that distinguishes active learning, paused time, inactive time, background media listening, and wall-clock elapsed time, while preventing concurrent activities (e.g., listening to an audiobook while reviewing flashcards) from double-counting total learning time.

## What Changes

- Create `learning_activity_intervals` table in SQLite (migration `175`) storing closed time intervals: `id`, `idempotency_key`, `modality` (`flashcard_review`, `reading`, `video`, `podcast`, `audiobook`, `study_plan`, `exam`, `practice`, `language`, `focus`, `knowledge_creation`), `surface`, `session_id`, `entity_kind`, `entity_id`, `document_id`, `started_at`, `ended_at`, `active_seconds`, `paused_seconds`, `inactive_seconds`, `background_seconds`, `wall_clock_seconds`, `content_covered_seconds`, `playback_rate`, `is_background`.
- Implement a unified `ActiveTimeTracker` (`src/lib/learning-runtime/activeTimeTracker.ts`) using monotonic `performance.now()` deltas + UTC timestamps, conservative inactivity thresholds for reading/reviews, playback-rate-aware content coverage for video/audio, background audio eligibility, and system sleep/clock-jump/midnight-boundary handling.
- Implement server-side interval-union attribution in Rust (`learning_time_accounting.rs`): total active learning time merges overlapping `[started_at, ended_at]` intervals so concurrent activities never inflate total active time, while modality-specific breakdowns retain their own modality durations (documented attribution policy: union for totals, per-modality attributed duration for breakdowns).

## Capabilities

### New Capabilities
- `active-learning-time-accounting`: Modality-aware, monotonic-clock time accounting with overlap deduplication, background audio support, and sleep/clock-jump resilience.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: `persist-guided-learning-session-history`, `establish-unified-learning-activity-ledger`.
- **Downstream**: `integrate-learning-activity-event-producers`, `expand-learning-analytics-metrics`.
