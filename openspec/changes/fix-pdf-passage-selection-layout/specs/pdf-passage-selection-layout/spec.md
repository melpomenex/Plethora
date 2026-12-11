## ADDED Requirements

### Requirement: A fixed PDF selection follows a coherent visual text lane
The PDF reader SHALL use visual line geometry to avoid selecting unrelated text across a visible gap when both drag endpoints are in the same clear text lane.

#### Scenario: Select a caption next to another column
- **WHEN** a user drags between two lines in a caption next to body text or figure labels
- **THEN** the selection highlights only the intended caption text between the endpoints
- **AND** copy and passage practice receive the same cleaned selection

#### Scenario: Drag through a deliberate broader range
- **WHEN** the user selects across columns or pages, or the endpoints do not resolve to a confident visual lane
- **THEN** the reader retains ordinary document range behavior rather than silently clamping the selection
