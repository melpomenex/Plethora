## ADDED Requirements

### Requirement: Diagram-first lesson workspace
Study Plans SHALL offer a focused lesson workspace with prompts, any visual and learner response in sequence, with no persistent chat column.

#### Scenario: Work on a laptop
- **WHEN** a learner opens a lesson at laptop viewport width
- **THEN** the lesson uses a single readable column and source references do not take permanent horizontal space

#### Scenario: Inspect a source without losing work
- **WHEN** a learner opens and closes source context
- **THEN** the lesson step and draft remain intact and focus returns to the source control
- **AND** a stale or missing reference is not shown as verified
- **AND** at sufficient width the learner can pin source context next to the lesson

### Requirement: Offline sample demonstrates guided and independent practice
Study Plans SHALL provide the built-in incline exercise without plan mutation, network or API key.

#### Scenario: Reveal one idea at a time
- **WHEN** the learner requests hints in the guided exercise
- **THEN** the same diagram reveals gravity and then the normal force on separate steps
- **AND** incorrect answers receive targeted feedback without progressing

#### Scenario: Check independent understanding
- **WHEN** the learner answers the guided question correctly
- **THEN** the learner can start a different question without hints and get deterministic feedback
- **AND** the demo does not record mastery or score optional free text

### Requirement: Optional model illustrations are bounded data
Lesson help SHALL render only allowlisted validated data through local app-owned rendering and SHALL preserve the existing privacy gate.

#### Scenario: Valid illustration
- **WHEN** a confirmed lesson help response includes a supported diagram specification
- **THEN** the renderer shows the illustration in the lesson next to the current response flow

#### Scenario: Invalid or unavailable illustration
- **WHEN** output contains unsupported fields, malformed data, markup instead of data, or exceeds bounds
- **THEN** it is not executed or rendered as markup
- **AND** usable text feedback remains available
