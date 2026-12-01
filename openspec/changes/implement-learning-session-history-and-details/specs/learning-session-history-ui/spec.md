## ADDED Requirements

### Requirement: Searchable session history and detailed drill-down
Plethora SHALL provide a searchable, filterable Learning Sessions section in Analytics and a detailed session report displaying session summary, chronological activity timeline, outcomes, historical comparison, and graceful handling of deleted sources.

#### Scenario: Inspecting a completed session after summary dismissal
- **WHEN** a user dismisses the dashboard completion summary with "Done", opens Analytics -> Learning Sessions, and selects that session
- **THEN** the full session report displays exact active/planned/wall-clock/pause durations, chronological activities, card review outcomes, and completion reasons

#### Scenario: Deleted source document in historical session
- **WHEN** a user opens a historical session whose referenced document was later deleted
- **THEN** the session statistics remain intact and the missing source is indicated gracefully without crashing or broken navigation
