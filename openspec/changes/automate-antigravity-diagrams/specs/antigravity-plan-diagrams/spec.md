## ADDED Requirements

### Requirement: Optional automatic illustration handoff
A learner who explicitly enables automatic Antigravity diagrams SHALL use the regular Ask action. The learner's configured model SHALL produce the answer and decide whether a standalone illustration would help. A bounded request for one illustration SHALL send only the current typed question and no chat answer, history, attachment, or library material.

#### Scenario: The configured model answers with text only
- **WHEN** the configured model does not request an illustration
- **THEN** the application displays its answer and does not contact Antigravity.

#### Scenario: The model requests an eligible illustration
- **WHEN** automatic diagrams are enabled and the configured model requests an illustration in an eligible general-knowledge turn
- **THEN** the app renders the validated diagram with the existing answer without showing protocol text or a separate draw button.

#### Scenario: The illustrator is unavailable
- **WHEN** quota, timeout, cancellation, or invalid output prevents an illustration
- **THEN** no other illustration provider is invoked and the configured model's text is not replaced with an illustrator error.

#### Scenario: The turn is outside the learner's approval
- **WHEN** local-only AI is enabled, there is a source attachment, the question incorporates web results, or only the former manual permission exists
- **THEN** the application does not contact Antigravity; existing inline visuals remain available.
