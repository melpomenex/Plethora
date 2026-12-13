## MODIFIED Requirements

### Requirement: Mobile rating controls require a long press
On graded entities Queue Scroll Mode MUST keep mobile rating orbs hidden by default and SHALL reveal them temporarily only after an eligible long press. Whole documents SHALL show Continue later without requiring a long press and SHALL never reveal grading orbs.

#### Scenario: Long press reveals rating controls
- **WHEN** the user holds a stationary touch on eligible graded content for the configured long-press duration
- **THEN** the system SHALL reveal the rating controls temporarily

#### Scenario: Movement cancels rating reveal
- **WHEN** the user's touch moves beyond the stationary tolerance before the long-press duration elapses
- **THEN** the system SHALL keep the rating controls hidden

#### Scenario: Embedded EPUB forwards long press
- **WHEN** the user completes an eligible long press inside an embedded EPUB iframe for a graded entity
- **THEN** the embedded viewer SHALL request that Queue Scroll Mode reveal its rating controls
