## ADDED Requirements

### Requirement: Published study plans can launch and resume lessons
Plethora SHALL offer Start lesson for an included topic in a published plan and open the lesson against that version without editing the curriculum.

#### Scenario: Start from a published plan
- **WHEN** the learner starts the recommended or selected topic from Plan Home or the plan toolbar
- **THEN** the matching lesson opens for the current plan version
- **AND** saved lesson state remains scoped to that version and topic

### Requirement: Illustration-based contextual practice
Plethora SHALL provide contextual multiple-choice practice for eligible lessons and offer it beneath a shown diagram.

#### Scenario: Practice from a diagram
- **WHEN** a learner starts practice from a supported lesson diagram
- **THEN** generation receives the topic, objective, diagram, and authorized source context
- **AND** the question offers three plausible choices and one keyed answer underneath the diagram
- **AND** checking an incorrect choice does not reveal the correct answer

#### Scenario: Source authority
- **WHEN** contextual practice uses a library plan
- **THEN** the exercise requires an exact matching source quote
- **AND** model-only practice is visibly unverified and never presented as source-backed
