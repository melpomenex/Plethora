## ADDED Requirements

### Requirement: Optional starting-point check
The Study Plan lesson SHALL offer an optional self-check showing that topic's objectives. A learner MAY keep working, skip the topic for now, or mark it for later practice. A choice SHALL NOT alter plan activity, graded evidence, or mastery.

#### Scenario: An objective is already familiar
- **WHEN** the learner opens the check and chooses to skip for now
- **THEN** the app SHALL route past the topic when selecting a continuation and SHALL expose a way to restore it

### Requirement: Resume and revisit
The plan editor SHALL expose the last eligible lesson and flag topics for later practice. Topic routing SHALL be device-local and scoped to the exact plan, version, and revision; an altered, excluded, or missing topic SHALL NOT inherit old continuity data.

#### Scenario: A learner practices later
- **WHEN** the learner flags a topic and reopens the plan
- **THEN** the editor SHALL expose the topic and a route to existing targeted practice when available, otherwise back to the lesson

#### Scenario: An unfinished response is reopened
- **WHEN** the learner reopens the same lesson with an unfinished response
- **THEN** the response SHALL be restored only if its local checkpoint matches the native lesson revision and current topic/source context
