## ADDED Requirements

### Requirement: Grounded misconception bridge
Plethora SHALL offer a bounded optional concept bridge when a user-requested reasoning check identifies a gap that can be explained by the currently authorized source excerpt. A bridge MUST cite a literal portion of that excerpt, distinguish its short check from independent practice, and leave the plan and grades unchanged.

#### Scenario: Repair a prediction before independent transfer
- **WHEN** a source-backed prediction reveals a misconception and the model supplies a valid bridge
- **THEN** the learner can review the concept and try a brief check before resuming independent transfer
- **AND** completing the bridge check does not demonstrate mastery of the full topic

#### Scenario: A bridge is not supportable
- **WHEN** the source is no longer eligible, an exact supporting quote is unavailable, or the proposed bridge is malformed
- **THEN** Plethora does not use that bridge
- **AND** the learner retains access to ordinary tutoring or can continue without further checking

#### Scenario: Learner bypasses the bridge
- **WHEN** the learner skips the optional bridge
- **THEN** the regular transfer problem or follow-up options remain available without an additional model request

### Requirement: Private route focus
Plethora SHALL accept an optional free-text goal for the current lesson, match it locally against the eligible check route, and change the starting focus only with the learner's explicit choice.

#### Scenario: Focus a first check
- **WHEN** the learner selects a matching route focus before generating the first check
- **THEN** the next explicit generation uses that existing prerequisite
- **AND** the goal text is not sent to a model or persisted

#### Scenario: Open a lesson from a plan-wide goal
- **WHEN** the learner enters a goal in the Study Plan editor
- **THEN** Plethora searches the plan's included, eligible topics locally and lets the learner open a match
- **AND** it does not generate a new curriculum, send the goal off device, or save the goal
