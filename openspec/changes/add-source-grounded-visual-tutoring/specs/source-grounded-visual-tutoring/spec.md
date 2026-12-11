## ADDED Requirements

### Requirement: Visual tutoring uses actual learner material
The reader and Study Plans SHALL expose visual tutoring for the selected passage or active lesson topic.

#### Scenario: Source is available
- **WHEN** a learner launches visual tutoring from a selection or current topic reference
- **THEN** the lesson is generated from scoped material rather than a built-in sample
- **AND** cited source quotes are checked against supplied excerpts and viewable from the lesson

#### Scenario: Source or permission is unavailable
- **WHEN** the reference changed, the excerpt is insufficient, or the privacy gate denies the request
- **THEN** the app explains the limitation and does not fabricate a lesson or silently switch providers

### Requirement: The app controls the exercise and feedback
The app SHALL show a readable visual and a prediction, reveal one hint at a time, and offer a distinct transfer exercise with no hints.

#### Scenario: Wrong prediction
- **WHEN** a learner submits an incorrect prediction
- **THEN** the app gives feedback, keeps the same lesson, and lets the learner retry

#### Scenario: Independent application
- **WHEN** the learner opens the transfer exercise
- **THEN** the previous hints are hidden and the application checks the selected answer without a model call

### Requirement: Generated visuals do not execute code
The application SHALL validate typed bounded visual payloads, then render them through local trusted components.

#### Scenario: The requested visual type is unsupported
- **WHEN** the model omits a visual or provides an unsupported payload
- **THEN** no model-authored SVG, HTML, expressions or JavaScript are executed
- **AND** the learner gets an actionable fallback instead of an empty canvas

### Requirement: The layout keeps focus on learning
The main lesson SHALL remain a single readable column at laptop widths and support a source drawer without clearing the learner's answer.

#### Scenario: A response arrives after navigation
- **WHEN** the reading selection, lesson scope or active topic changes while loading
- **THEN** the earlier request is cancelled or discarded and cannot replace current work

### Requirement: Visuals are a shared conversational response capability
Assistant and Document Q&A SHALL be able to draw diagrams inline in normal chat, including library-grounded answers, without opening a Study Plans lesson.

#### Scenario: User asks the assistant to draw
- **WHEN** a user asks for a diagram, plot, or visual explanation in an existing assistant conversation
- **THEN** the existing model and source scope produce an optional bounded diagram alongside regular answer content
- **AND** the same response appears after the conversation is reopened

#### Scenario: Output is incomplete or invalid
- **WHEN** a visual block is incomplete, rejected, or beyond the per-message cap
- **THEN** no diagram payload executes or flashes as implementation JSON
- **AND** prose, citations and failed-visual status remain readable
