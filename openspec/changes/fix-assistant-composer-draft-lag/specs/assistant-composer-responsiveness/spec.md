## ADDED Requirements

### Requirement: Desktop Assistant drafts do not rewrite history on every keystroke
The desktop Assistant SHALL coalesce input-only changes and SHALL NOT parse or rewrite the complete saved conversation history on every draft keystroke.

#### Scenario: Typing next to a document with an existing chat
- **WHEN** a user types quickly into the chat composer
- **THEN** the textbox reflects each edit
- **AND** the latest draft is saved after the burst or when context changes
- **AND** the draft does not replace newer transcript contents

#### Scenario: Leaving before the idle save
- **WHEN** the user changes documents, closes the Assistant, or navigates away before the idle save
- **THEN** the pending draft is flushed for the originating conversation
