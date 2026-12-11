## ADDED Requirements

### Requirement: Standalone goal route
Plethora SHALL generate two to five validated teaching steps from an explicitly submitted goal. It SHALL preview ordered dependencies before acceptance and SHALL NOT modify any existing curriculum or grades.

#### Scenario: Revision before or during study
- **WHEN** a learner explicitly requests a revision
- **THEN** Plethora previews a separate result, preserving the accepted route and progress until the learner accepts replacement

#### Scenario: Grounded pasted material
- **WHEN** learner pastes supporting text
- **THEN** every step cites a literal quote from that text or the route is rejected
- **AND** no linked library material is sent automatically

#### Scenario: Practice and recovery
- **WHEN** the learner submits original practice work and reveals the reference explanation
- **THEN** they can self-check, complete that step, and resume the route after reopening
- **AND** the app does not treat the self-check as formal grading

#### Scenario: Revise without retaking completed steps
- **WHEN** a learner previews a revised route after completing part of it
- **THEN** the preview retains the original completed prefix and its local work
- **AND** the model receives only the previous route titles and dependencies, active step title, and explicit goal, material and revision input, never practice work
