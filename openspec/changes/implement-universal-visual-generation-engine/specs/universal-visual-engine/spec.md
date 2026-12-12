## ADDED Requirements

### Requirement: Versioned universal visual artifact contract
Plethora SHALL represent every generated, edited, or persisted visual explanation using a versioned `VisualArtifactV2` contract (`schemaVersion: 2`) supporting `svg`, `scene`, `interactive`, `specialized`, and `annotated-figure` payloads alongside sanitized SVG output, dimensions, validation metadata, provenance, and revision history.

#### Scenario: Arbitrary diagram is represented without a predefined template
- **WHEN** an AI model generates a diagram for a novel topic such as an annotated chloroplast or CPU cache hierarchy
- **THEN** the engine produces a `VisualArtifactV2` with `kind: 'svg'` or `kind: 'scene'`, a sanitized SVG string, bounding dimensions, and a `ValidationReport`
- **AND** no domain-specific React template is required to display, zoom, export, or persist it.

#### Scenario: Existing specialized renderers remain functional
- **WHEN** a model emits a `LessonVisual` (`sequence`, `graph`, `incline`, `molecule`, `quadratic`)
- **THEN** the engine wraps or renders it without breaking existing `parseLessonVisual`, `InteractiveMathPlot`, or `MoleculeVisual` behavior.

### Requirement: Progressive execution tiers and cost control
The Universal Visual Engine SHALL route visual requests through progressive tiers (Tier 1 direct rendering, Tier 2 zero-inference local repair, Tier 3 bounded model-assisted revision, Tier 4 selective recursive decomposition) respecting configured token, tool-call, and revision budgets.

#### Scenario: Simple diagram completes in Tier 1 without extra LLM calls
- **WHEN** the main conversational model emits a valid inline visual specification
- **THEN** the engine validates and renders it deterministically in Tier 1 with zero additional inference requests.

#### Scenario: Complex or invalid diagram escalates within budget
- **WHEN** a generated diagram has deterministic layout or structural issues that Tier 2 local repair cannot resolve
- **THEN** Tier 3 requests targeted revisions up to `VisualBudget.maxRevisions` and preserves the surrounding textual explanation if the budget is exhausted.
