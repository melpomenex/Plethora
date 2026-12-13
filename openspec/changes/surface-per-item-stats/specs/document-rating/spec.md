## MODIFIED Requirements

### Requirement: Tracking Reading Time
The system SHALL report only observed activity under reading-evidence independently of scheduling.

#### Scenario: Time tracking
- **WHEN** a document sits idle for an hour after opening
- **THEN** exclude the unobserved interval even when Continue later is selected

#### Scenario: Reader and Queue report the same observations
- **WHEN** two surfaces report overlapping active intervals for one document
- **THEN** count their union once even when there is no scheduling action
