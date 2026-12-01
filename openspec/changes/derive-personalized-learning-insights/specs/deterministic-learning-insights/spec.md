## ADDED Requirements

### Requirement: Offline deterministic learning insights with statistical validity
Plethora SHALL generate actionable learning insights offline without an LLM, enforcing minimum sample size and observation period thresholds, suppressing insights when evidence is insufficient, and allowing users to dismiss insights or disable categories.

#### Scenario: Sparse history suppresses habit inference
- **WHEN** a user has completed only 2 guided learning sessions
- **THEN** the insights engine suppresses session-length or time-of-day preference insights and displays an insufficient-evidence empty state

### Requirement: Guided session recommendations require explicit user confirmation
Plethora SHALL present evidence-backed session configuration suggestions with supporting metrics and SHALL NOT silently modify session presets, time limits, or scheduler parameters without explicit user action.

#### Scenario: User reviews and applies a session duration suggestion
- **WHEN** 30-day evidence shows 20–30 minute sessions have higher completion than 45-minute sessions
- **THEN** the dashboard offers a suggestion with supporting completion rates and applies the 30-minute duration only if the user explicitly clicks Apply
