## ADDED Requirements

### Requirement: Authoritative unified learning activity ledger
Plethora SHALL maintain a single authoritative append-only `learning_events` ledger with deterministic `idempotency_key` deduplication, supporting review, reading, media, knowledge creation, Study Plan, examination, adaptive practice, language learning, focus timer, and guided session events.

#### Scenario: Guided session review is counted once globally and once in session
- **WHEN** a user reviews a flashcard while a guided learning session is active
- **THEN** a single `review_committed` event with `session_id` set is persisted in `learning_events`, contributing to both the guided session's review count and the user's global review statistics without double-counting

#### Scenario: Duplicate event submission is idempotent
- **WHEN** an event with an already-committed `idempotency_key` is submitted again
- **THEN** the ledger returns the existing event with `inserted: false` and does not create a duplicate row
