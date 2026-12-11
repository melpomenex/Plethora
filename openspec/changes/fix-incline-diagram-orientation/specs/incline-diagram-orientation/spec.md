## ADDED Requirements

### Requirement: Incline figures match the uphill direction
The application SHALL support both uphill directions in its typed incline figure.

#### Scenario: Ramp rises to the left
- **WHEN** a validated incline is described as rising left
- **THEN** its uphill end is left and its normal force points up-right
- **AND** gravity still points vertically down and the angle label stays readable

#### Scenario: Saved reply has no orientation field
- **WHEN** the reply contains exactly one legacy incline and explicitly describes its uphill direction
- **THEN** the app can use this direction without regenerating or rewriting the reply

#### Scenario: Single diagram conflicts with explicit prose
- **WHEN** the orientation field contradicts the single unambiguous uphill direction described in answer prose
- **THEN** the app withholds the contradictory figure and keeps the prose readable

### Requirement: Useful visuals are offered on the first answer
The shared chat instructions SHALL prefer a supported visual on the first answer when it materially improves understanding, even if the learner did not explicitly ask for a picture.

#### Scenario: A natural physics question implies a useful figure
- **WHEN** a learner asks which way a block accelerates on a described incline
- **THEN** the instructions ask the model to include a matching incline figure alongside the first explanation

#### Scenario: A drawing would not help or is disallowed
- **WHEN** the answer is a simple fact, the learner requests text only, or the figure cannot be supported by the available evidence and renderer
- **THEN** the model is instructed not to add a misleading or unnecessary visual
