## ADDED Requirements

### Requirement: Self-documenting CSV and JSON analytics export
Plethora SHALL allow users to export their guided session history, daily learning aggregates, review statistics, and learning goals in CSV and JSON formats with explicit field names, units, UTC timestamps, and metric definitions, completely offline.

#### Scenario: Exporting session history and daily aggregates to JSON and CSV
- **WHEN** a user exports learning analytics in JSON or CSV format
- **THEN** the exported output contains accurate session records, daily aggregates, review statistics, and goals with explicit unit labels and UTC timestamps

### Requirement: User-controlled analytics deletion and retention
Plethora SHALL allow users to configure retention policies and delete persisted session history or time intervals without destructively altering spaced-repetition review history (`review_results`).

#### Scenario: Deleting session history preserves SRS review state
- **WHEN** a user deletes their guided learning session history
- **THEN** `learning_sessions` and `learning_session_items` are removed while `learning_items` and `review_results` remain intact
