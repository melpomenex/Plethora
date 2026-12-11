## ADDED Requirements

### Requirement: Chat math preserves notation under the desktop security policy
Plethora SHALL display superscripts and accents from stored chat LaTeX without requiring author-controlled inline styling.

#### Scenario: Opening a stored physics reply
- **WHEN** a stored response contains a degree sign, vector accent, or squared acceleration unit
- **THEN** Document Q&A and Assistant render those marks in their proper positions
- **AND** the stored content, surrounding text, and current security policy remain unchanged
