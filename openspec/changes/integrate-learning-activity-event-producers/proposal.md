## Why

A unified analytics system is only as complete as its event producers. Currently, only flashcard reviews (`review_committed` / `review_undone`) and exam grading emit durable `learning_events` in SQLite. Scroll Mode, Reading Queue, document readers, video/podcast/audiobook players, Study Plans, adaptive practice, language learning, Focus Timer, and knowledge creation (extracts, flashcards, highlights, annotations, notes, summaries) need to emit authoritative events and active time intervals.

## What Changes

- Wire `learningEventBus` + `ActiveTimeTracker` into:
  - Flashcard Review View & Scroll Mode (preserving single-count semantics when inside a guided session).
  - Reading Queue & Document Readers (PDF/EPUB/Markdown/HTML/Article) for `reading_progressed`, `reading_completed`, and reading time intervals.
  - Video, Podcast, and Audiobook players for `media_progressed`, `media_completed`, and speed/background-aware playback intervals.
  - Extract, flashcard, highlight, annotation, note, and summary creation flows (distinguishing user-created vs AI-generated).
  - Study Plans, Examinations, Adaptive Practice, Language Learning, and Focus Timer (`focus_session_completed`).
- Ensure queue/scroll semantics do not mark items completed merely from scrolling past them.

## Capabilities

### New Capabilities
- `learning-event-producers`: Comprehensive instrumentation of all Plethora learning surfaces into the authoritative `learning_events` ledger and `learning_activity_intervals`.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: `establish-unified-learning-activity-ledger`, `implement-active-learning-time-accounting`.
- **Downstream**: `expand-learning-analytics-metrics`, `validate-learning-analytics-end-to-end`.
