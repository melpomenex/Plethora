## Purpose

Keep resume position, estimated activity and observed coverage useful independently of rotation and recall.

## ADDED Requirements

### Requirement: Revision-specific resume
Renderers SHALL persist the strongest available format-specific anchor and fallbacks under design section 4 and reject stale writes.

#### Scenario: Jump or reread
- **WHEN** a PDF jumps 10 to 100 and then returns to page 8
- **THEN** resume on 8 and infer no intermediate coverage

#### Scenario: Layout change
- **WHEN** font size changes on the same EPUB
- **THEN** restore the CFI independently of page number

#### Scenario: Replacement
- **WHEN** an edited article loses a unique quote match
- **THEN** retain old evidence, show unresolved position and keep the schedule

### Requirement: Observed activity only
The system SHALL apply section 4 sample boundaries, idle clipping, event identity and range unions. Active time, coverage and understanding SHALL remain separate.

#### Scenario: Unmoving proof
- **WHEN** one page remains open an hour without interaction
- **THEN** stop visual accrual at idle cutoff with no schedule penalty

#### Scenario: Fast scroll
- **WHEN** content scrolls past between samples
- **THEN** claim no exposure for unseen ranges

#### Scenario: Repeated observation
- **WHEN** two owners report the same playing session and the reader later rereads a span
- **THEN** deduplicate overlapping time, count genuinely new time, count the span once

### Requirement: Media continuity
Media SHALL apply the rate-aware segment rules of section 4 across editions, parts, background play and ownership transfer.

#### Scenario: Seek and stall
- **WHEN** an audiobook plays for 120 seconds at 2× then seeks ahead and buffers
- **THEN** credit at most 240 source seconds and 120 active seconds, excluding the seek and stall

#### Scenario: Background
- **WHEN** the phone locks during confirmed audio playback
- **THEN** count confirmed audio once and no hidden visual time
