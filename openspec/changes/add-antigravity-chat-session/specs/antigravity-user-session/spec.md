## ADDED Requirements

### Requirement: Antigravity chat is a user-visible official harness session
The app SHALL present Antigravity chat as an explicitly opened official CLI conversation, not as a generic inference provider. Only the learner’s typed messages in the Antigravity session SHALL be submitted to it.

#### Scenario: A learner opens Antigravity chat
- **WHEN** Antigravity chat is enabled and the learner opens it
- **THEN** the app starts the official isolated Gemini subscription session and does not attach a document, other chat history, files, or tools

#### Scenario: The subscription cannot serve the turn
- **WHEN** the runtime is unsupported, quota is exhausted, a tool is requested, or eligible plan usage cannot be confirmed
- **THEN** the app fails closed without using paid credits or another provider as a fallback

### Requirement: Model and thinking controls reflect available provider options
The app SHALL keep chat and diagram choices independent and show only provider-supported model/effort combinations.

#### Scenario: The learner changes thinking level for diagrams
- **WHEN** the learner selects another allowed effort for a diagram model
- **THEN** the exact provider variant is saved for diagrams without changing chat

#### Scenario: Antigravity emits thought and answer events
- **WHEN** the official CLI session produces separate thought and answer events
- **THEN** the app retains only visible answer text for its output limit while leaving provider quota accounting unchanged
