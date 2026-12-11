## ADDED Requirements

### Requirement: Learner-selected independent practice
Plethora SHALL let learners start an ungraded open-answer exercise from an included topic in the curriculum graph without waiting for the topic to come due.

#### Scenario: Practice before the next review
- **WHEN** the learner chooses Practice independently on a supported topic
- **THEN** Plethora lets them request a fresh concrete problem, write their reasoning, view feedback, and request another problem
- **AND** no exercise modifies due dates, formal scores, completion, or mastery

#### Scenario: Resume a verified question
- **WHEN** the learner closes and reopens the same graph topic in the same plan version
- **THEN** the current exercise can resume without a generation request if its support and scope still validate
- **AND** a changed, missing, or now-ineligible source blocks model submission
- **AND** an unanswered draft is not persisted

#### Scenario: Grounded practice
- **WHEN** the learner asks to generate or check a problem
- **THEN** the app uses the same current-source and model preflight as its existing tutoring requests
- **AND** prior local prompt history is not sent and explicit model-only practice is labeled unverified

### Requirement: Optional lesson reasoning controls
Plethora SHALL allow an optional confidence self-report and dictation for the current reasoning field.

#### Scenario: Dictation is stopped or cancelled
- **WHEN** the learner explicitly dictates reasoning and stops on the same unchanged field
- **THEN** the transcript is inserted into the unsubmitted draft
- **AND** changing step, cancelling, or switching fields prevents late text from reaching another step

#### Scenario: Confidence is not mastery
- **WHEN** the learner sets or clears confidence
- **THEN** it stays local and is not considered a correct answer or formal score

#### Scenario: Network speech is unavailable or not permitted
- **WHEN** an on-device speech policy applies or the learner does not approve network recognition
- **THEN** the app does not start network recognition
- **AND** the learner can still type or use keyboard dictation
