## ADDED Requirements
### Requirement: Fit inline and expanded diagrams to the available space
Plethora SHALL keep the diagram within the content bounds of its pane when first displayed inline or expanded, including when the SVG specifies a viewBox without fixed dimensions. Explicit user zoom and pan SHALL remain available after initial fitting.

#### Scenario: A saved SVG is wider than a phone conversation
- **WHEN** a learner opens a reply containing a wide SVG on a 320px or 390px screen
- **THEN** the rendered SVG starts and ends within the figure's content area without horizontal page overflow.

#### Scenario: Expand a diagram without explicit dimensions
- **WHEN** a learner expands a valid SVG with a viewBox but no specified width or height
- **THEN** it is visible and fits within the dialog canvas at the initial zoom.
