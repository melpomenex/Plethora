## ADDED Requirements

### Requirement: Formal metric registry and unavailable-metric honesty
Plethora SHALL define every analytics metric in a centralized registry with stable ID, unit, formula, data sources, and epistemic kind (`measured`, `estimated`, `inferred`), and SHALL represent unsupported or zero-denominator metrics as unavailable rather than fabricating `0`.

#### Scenario: SM-20 deck does not fabricate FSRS stability
- **WHEN** memory analytics are queried for cards scheduled only with SM-20 without FSRS memory state
- **THEN** FSRS stability and estimated retrievability are reported as unavailable while observed recall success rate and interval distributions are reported accurately

### Requirement: Rebuildable incremental aggregation and honest backfill
Plethora SHALL maintain rebuildable aggregate tables and an idempotent historical backfill from existing review, document, and exam records without inventing unrecorded historical study durations.

#### Scenario: Historical backfill preserves unrecorded durations as unavailable
- **WHEN** idempotent backfill runs on a library with historical `review_results` that lack `time_taken`
- **THEN** historical review counts and recall outcomes are populated while unrecorded study durations remain unavailable rather than fabricated
