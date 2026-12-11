## ADDED Requirements

### Requirement: Optional diagnosis in passage practice
Reader passage practice SHALL allow a learner who has selected a prediction to submit a bounded optional free-text explanation for feedback and a different standalone transfer problem targeting the reasoning they supplied. Transfer questions SHALL withhold hints and their answer until checked or reviewed.

#### Scenario: Same prediction for different reasons
- **WHEN** two learners select the same option but request feedback on different explanations
- **THEN** the configured model receives each explanation as data, and displayed personalized feedback references the actual reasoning and includes an independently answerable transfer problem.

#### Scenario: Reader uses quick check
- **WHEN** the learner leaves the reasoning blank or chooses Check prediction
- **THEN** the exercise checks the selection and offers the initial variation without additional model calls or transmitting their reasoning.

### Requirement: Separate reasoning consent and graceful fallback
Passage practice SHALL use live document restrictions, a pinned model and separate authorization for transmission and billable use in the optional reasoning request. Existing generation approval SHALL NOT authorize transmitting learner answers. Dismissing the practice SHALL cancel pending work. Invalid or unavailable feedback SHALL leave the standard lesson usable.

#### Scenario: Additional reasoning sent off-device
- **WHEN** the learner requests feedback using an off-device model
- **THEN** the UI names the destination, the data disclosed and model-call budget, and remains silent until the learner explicitly consents.

#### Scenario: Restrictions or configuration change
- **WHEN** the document becomes restricted or the model route changes before confirmation
- **THEN** the app does not send reasoning to an unapproved destination and standard practice remains usable.

#### Scenario: Learner explicitly remembers reasoning approval
- **WHEN** the learner opts to remember reasoning approval for a specific model, endpoint, payload and call budget
- **THEN** the app stores only a revocable fingerprint separate from the initial generation receipt, and uses it only after the learner explicitly requests personalized feedback and the current source passes privacy checks.
