## Why

LLMs frequently emit diagrams with minor structural bugs (missing `xmlns`, unescaped `&`, clipped `viewBox`), overlapping text labels, broken `#id` references, or domain inconsistencies (such as incline orientation contradicting prose). A deterministic validation and bounded repair loop fixes these issues reliably, even for text-only models.

## What Changes

- Implement deterministic SVG geometry and layout analysis (`src/lib/visuals/svg/geometry.ts`) returning machine-readable bounding boxes, text overlap, out-of-bounds, contrast, and reference diagnostics.
- Implement domain-aware scientific validation (`src/lib/visuals/svg/scientificValidator.ts`) for chemistry, physics, math expressions, and CS graph connectivity.
- Implement Tier 2 local auto-repair and Tier 3 bounded model-assisted revision (`src/lib/visuals/agent/repair.ts`) supporting both text-only geometry feedback and optional vision-model raster inspection.

## Capabilities

### New Capabilities
- `iterative-diagram-validation-and-repair`: Deterministic geometry/layout/scientific validation, zero-inference local repair, and bounded text-or-vision revision loop.

### Modified Capabilities

## Impact

- Affected code: `src/lib/visuals/svg/geometry.ts`, `src/lib/visuals/svg/scientificValidator.ts`, `src/lib/visuals/agent/repair.ts`.
