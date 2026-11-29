## Purpose

Connect existing learning surfaces to a session-scoped execution and checkpoint contract.

## ADDED Requirements

### Requirement: Review batch safe boundary
The existing review scheduler SHALL commit and undo ratings. A scoped due-card batch SHALL count successful reviews and detect exhaustion. On timeout, a committed or in-flight rating SHALL reach its existing transaction boundary, while the next card stays unstarted and unanswered cards remain due.

#### Scenario: Expiration races a commit
- **WHEN** a Strict batch expires during a rating
- **THEN** the rating can resolve once and no further card can be rated in that block.
- **AND** the block outcome records actual progress without inventing learning evidence.

### Requirement: Scoped incremental and media surfaces
Incremental work SHALL reuse Scroll Mode and the canonical reader and player hosts with temporary stage eligibility and ordered queue data. Existing position, notes and annotations SHALL survive timed boundaries. Only explicitly owned playback can count toward a media block or be stopped by it. Unsupported checkpoint capabilities SHALL be identified and handled through explicit user controls.

#### Scenario: Review hands off to incremental work
- **WHEN** the next stage is reading, extracts or media
- **THEN** its Scroll Mode instance excludes flashcards and preserves the user's queue preferences.

#### Scenario: A media block stops
- **WHEN** a timed media block ends
- **THEN** the player preserves the source position and unrelated audio remains independent.
