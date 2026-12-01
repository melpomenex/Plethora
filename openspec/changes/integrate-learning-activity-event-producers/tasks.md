## 1. Review, Reading, and Queue Producers
- [ ] 1.1 Pass active `session_id` and `surface` from Review View and Scroll Mode into review submission and time tracking.
- [ ] 1.2 Instrument Document Readers and Reading Queue for `reading_progressed`, `reading_completed`, `queue_item_completed`, `queue_item_skipped`, `queue_item_deferred`, and reading time intervals.

## 2. Media, Knowledge Creation, and Structured Study Producers
- [ ] 2.1 Instrument Video, Podcast, and Audiobook players with `ActiveTimeTracker` (speed, background, buffering/seeking) and `media_progressed` / `media_completed` events.
- [ ] 2.2 Instrument extract, flashcard, highlight, annotation, note, and summary creation with `origin` metadata (`user` vs `ai_generated`).
- [ ] 2.3 Instrument Study Plans, Examinations, Adaptive Practice, Language Learning, and Focus Timer (`focus_session_completed`).
- [ ] 2.4 Write integration tests verifying each producer emits idempotent events and accurate intervals without breaking existing workflows.
