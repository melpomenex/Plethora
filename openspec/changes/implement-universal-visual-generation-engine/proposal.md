## Why

Plethora's current visual tutoring system is limited to five hardcoded diagram types (`sequence`, `graph`, `incline`, `molecule`, `quadratic`) in `LessonVisual`. Learners asking about biology, circuits, algorithms, economics, optics, philosophy, or novel multi-panel concepts cannot receive inline visual explanations unless a developer adds a dedicated template.

## What Changes

- Introduce a shared Universal Visual Engine (`src/lib/visuals/`) with a versioned artifact contract (`VisualArtifactV2`, `VISUAL_ARTIFACT_SCHEMA_VERSION = 2`) that unifies arbitrary SVG, composable scene graphs, safe interactive widgets, source-annotated figures, and existing specialized renderers.
- Implement progressive execution tiers (Tier 1 Direct, Tier 2 Local Auto-Repair, Tier 3 Model-Assisted Revision, Tier 4 Recursive Subfigure Composition) so simple diagrams incur zero extra inference cost while complex figures are iteratively refined.
- Preserve all existing `LessonVisual` specialized renderers (`sequence`, `graph`, `incline`, `molecule`, `quadratic`) as first-class deterministic engines.

## Capabilities

### New Capabilities
- `universal-visual-engine`: Shared artifact schema (`VisualArtifactV2`), progressive execution tier routing, design tokens, and extension registry for all Plethora AI visual capabilities.

### Modified Capabilities

## Impact

- Affected code: `src/lib/visuals/types.ts`, `src/lib/visuals/designTokens.ts`, `src/lib/visuals/agent/orchestrator.ts`, `src/lib/ai/schemas/lessonVisual.ts`, `src/components/study-plans/lessons/LessonIllustration.tsx`.
- Dependencies: None (pure TypeScript shared contract layer; native rasterization and scene graph handled by companion changes).
