## ADDED Requirements

### Requirement: Opt-in practice from selected reader text
The reader SHALL let a learner open a short practice exercise from a text selection without creating a Study Plan or sending an ordinary chat message.

#### Scenario: Generate practice
- **WHEN** the learner opens practice from selected text and authorizes the configured model
- **THEN** the app generates two structured questions using only that passage as the source
- **AND** the app checks the returned quotation against the supplied text

#### Scenario: Unavailable source or model
- **WHEN** generation is disallowed, the passage is insufficient, or output cannot be validated
- **THEN** the app shows a recoverable error without replacing or fabricating the source

### Requirement: Prediction, explanation, and independent application
The app SHALL reveal reasoning and the correct answer only after a correct prediction or an explicit review following an attempt.

#### Scenario: Misconception and retry
- **WHEN** the learner makes an incorrect prediction
- **THEN** the app shows feedback tailored to the choice without exposing the answer
- **AND** the learner can retry or explicitly review the explanation

#### Scenario: Transfer to a new problem
- **WHEN** the learner chooses to try a variation from the explanation
- **THEN** the app offers a different scenario applying the same idea without the previous hints or answer
- **AND** the app checks the new response without another model call

#### Scenario: End without changing the document
- **WHEN** the learner dismisses practice or switches away
- **THEN** the active reading session is left intact, with no Study Plan or chat changes
- **AND** abandoned generation cannot update a later session
