## ADDED Requirements

### Requirement: Explicitly tagged diagram payloads tolerate model formatting
The assistant SHALL recognize a diagram marker as a fence language, a standalone first line in an untyped or JSON fence, or a standalone marker before a JSON object.

#### Scenario: Reply from an existing conversation
- **WHEN** an existing reply contains a recognized marker and valid bounded diagram data
- **THEN** the diagram renders alongside the preserved explanation without requiring another model request

#### Scenario: Unrelated code or invalid diagram
- **WHEN** a code block has no visual marker or contains unrecognized data
- **THEN** unrelated code is preserved and invalid diagrams are not executed

### Requirement: Study Plans exposes actual lessons rather than a demo
The production Study Plans list SHALL NOT expose the canned visual demo; the visual tutoring entry inside a real source-backed lesson remains available.

#### Scenario: Opening Study Plans
- **WHEN** a learner opens the plan list
- **THEN** no built-in demo action appears
