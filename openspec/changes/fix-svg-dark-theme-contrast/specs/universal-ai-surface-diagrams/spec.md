## ADDED Requirements

### Requirement: Readable standalone SVGs in dark themes
Standalone SVG figures SHALL use a light artboard behind transparent artwork in dark mode, in both the conversation and expanded view, without rewriting the markup or overriding authored paints.

#### Scenario: Transparent diagram in a dark conversation
- **WHEN** a learner opens an SVG with transparent areas in dark mode
- **THEN** the inline and expanded views SHALL show a light artboard behind the artwork, with a dark default currentColor
- **AND** switching the app to light mode SHALL restore the previous light-theme presentation without regenerating the SVG

#### Scenario: SVG declares its own background
- **WHEN** a standalone SVG contains a painted background
- **THEN** the SVG's authored background and marks SHALL render above the artboard unchanged
- **AND** exporting the SVG SHALL NOT include the view-only artboard
