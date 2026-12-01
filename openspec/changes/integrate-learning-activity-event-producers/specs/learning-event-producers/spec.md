## ADDED Requirements

### Requirement: Cross-feature learning event producer coverage
Plethora SHALL emit authoritative, idempotent learning events and modality-aware time intervals from Review View, Scroll Mode, Reading Queue, Document Readers, Video/Podcast/Audiobook players, Study Plans, Examinations, Adaptive Practice, Language Learning, Focus Timer, and knowledge creation flows.

#### Scenario: Scrolling past a queue item does not mark it completed
- **WHEN** a user scrolls past a document or card in Scroll Mode or Reading Queue without completing it
- **THEN** no `reading_completed` or `queue_item_completed` event is emitted

#### Scenario: Knowledge creation distinguishes user vs AI origin
- **WHEN** a user creates a flashcard manually versus generating flashcards or summaries with AI
- **THEN** the emitted `card_created` or `summary_generated` event records `origin` as `user` or `ai_generated` respectively
