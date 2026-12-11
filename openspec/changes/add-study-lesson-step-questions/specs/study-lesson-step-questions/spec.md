## ADDED Requirements

### Requirement: A separate conversation for each lesson step
A learner SHALL be able to ask a follow-up about the current visible lesson step without changing the in-progress answer, grade, main lesson conversation, or curriculum.

#### Scenario: Revisit a step
- **WHEN** a learner returns to the same step with unchanged material
- **THEN** their completed side exchanges are available on this device
- **AND** a different step does not automatically receive or overwrite those exchanges

#### Scenario: Ask during an unsubmitted exercise
- **WHEN** a learner asks for help with an unanswered exercise
- **THEN** the model receives the visible prompt and an instruction to give a hint, not the answer key, protected feedback, or unsent main draft

### Requirement: Source and destination boundaries
The side-question feature SHALL honor current source restrictions and the explicitly approved route. It SHALL not send a request when opened or when restoring history.

#### Scenario: Ask on a library-backed lesson
- **WHEN** the learner submits a question
- **THEN** the app rechecks source eligibility before model dispatch
- **AND** it renders grounded replies with an exact verified supporting excerpt, or an explicit insufficient-evidence message

#### Scenario: Off-device conversation
- **WHEN** this model and destination are not approved for this payload and budget
- **THEN** the app discloses that it can send the visible step, question, recent side replies, and verified excerpts
- **AND** it waits for approval without exposing data before that action
