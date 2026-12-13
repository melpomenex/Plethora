## MODIFIED Requirements

### Requirement: Postpone settings include topic increase parameters
`PostponeSettings` SHALL include `topicIncrease` (percentage, default 40), `topicMinIncrease` (days, default 1), `topicMaxIncrease` (days, default 200), `topicCap` (days, default 180), and `topicFloor` (days, default 1). These SHALL remain compatibility data only for whole documents and SHALL NOT affect their timing.

#### Scenario: Default topic increase parameters
- **WHEN** a new user installs the app
- **THEN** topicIncrease defaults to 40, topicMinIncrease to 1, topicMaxIncrease to 200, topicCap to 180, topicFloor to 1

### Requirement: Postpone settings include topic eligibility thresholds
`PostponeSettings` SHALL include `topicPriorityMin` (0–100, default 60), `topicRepMin` (repetitions, default 10), and `topicElapsedMin` (days, default 14). All whole documents SHALL bypass these thresholds and smart postponement.

#### Scenario: Topic eligibility thresholds work independently
- **WHEN** a document has priority 50, rep count 5, and days since review 20 with topicPriorityMin=60, topicRepMin=10, topicElapsedMin=14
- **THEN** the document SHALL remain unchanged because these stored thresholds are inactive for whole documents
