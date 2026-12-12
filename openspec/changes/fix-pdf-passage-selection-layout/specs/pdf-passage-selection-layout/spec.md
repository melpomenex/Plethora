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

#### Scenario: Select body text that curves around an inset figure
- **WHEN** a user drags between lines of one visually connected flow whose margins move or whose final line is short
- **THEN** the reader follows neighboring text runs in visual order, in either drag direction, without including a neighboring column or detached figure labels
- **AND** large glyphs such as a drop cap in another column do not merge distinct body-text baselines
- **AND** selection geometry and the text passed to reading actions describe the same passage
