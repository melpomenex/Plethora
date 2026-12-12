## ADDED Requirements

### Requirement: Deterministic structural, layout, and scientific validation
Plethora SHALL validate every generated diagram deterministically for structural validity, viewport bounds, text legibility, label collisions (allowing intentional overlap marked `data-overlap="allow"`), unresolved references, contrast, and domain-specific invariants.

#### Scenario: Text-only model receives actionable geometry diagnostics
- **WHEN** a diagram has `LABEL_OVERLAP` or `OUT_OF_BOUNDS` issues that cannot be auto-repaired locally
- **THEN** the validator returns structured diagnostics (`code`, `severity`, `objects`, `suggestion`) and a `GeometrySummary` so a text-only model can revise the diagram without vision.

#### Scenario: Intentional overlaps are permitted
- **WHEN** shapes are inside a Venn diagram or cross-section group marked `data-overlap="allow"`
- **THEN** shape intersection is not flagged as an error.

### Requirement: Bounded repair and scientific honesty
The system SHALL apply zero-inference Tier 2 local repairs first, limit Tier 3 model revisions to `VisualBudget.maxRevisions`, and never label a diagram scientifically verified merely because it rendered cleanly.

#### Scenario: Revision budget exhaustion preserves prose
- **WHEN** bounded revisions fail to resolve an error-severity issue
- **THEN** the loop halts, preserves the textual explanation and prior accepted artifacts, and withholds known-invalid graphics.
