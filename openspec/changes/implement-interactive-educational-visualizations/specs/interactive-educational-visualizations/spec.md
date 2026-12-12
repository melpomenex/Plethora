## ADDED Requirements

### Requirement: Safe declarative interactive educational visualizations
Plethora SHALL support declarative interactive visualizations (`function-plot`, `physics-sandbox`, `distribution`, `step-walkthrough`) evaluated via a safe recursive-descent expression parser without `eval`, `new Function`, or model-authored JavaScript, and every interactive widget SHALL provide a static SVG fallback for persistence and export.

#### Scenario: Interactive math/physics widget updates safely without eval
- **WHEN** a learner adjusts a slider on a `function-plot` or `physics-sandbox` diagram
- **THEN** the widget re-evaluates the bounded mathematical expression safely and updates the rendered SVG smoothly.

#### Scenario: Static SVG fallback is available for export and persistence
- **WHEN** an interactive diagram is exported to SVG/PNG or persisted
- **THEN** `compileInteractiveFallbackSvg` produces a valid sanitized static SVG snapshot.
