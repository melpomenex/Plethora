## Context

See `proposal.md` — Why. Plethora currently has `LessonVisual` (`src/lib/ai/schemas/lessonVisual.ts`) and `LessonIllustration` (`src/components/study-plans/lessons/LessonIllustration.tsx`). Rather than replacing them or creating per-surface visual pipelines, the Universal Visual Engine provides one shared contract, design token system, and tiered orchestrator.

## Goals / Non-Goals

**Goals:**
- Define `VisualArtifactV2`, `ValidationReport`, `ModelVisualCapabilities`, and `VisualBudget` in `src/lib/visuals/types.ts`.
- Define theme-aware design tokens in `src/lib/visuals/designTokens.ts` compatible with Plethora's CSS custom properties and headless rasterization.
- Support progressive execution tiers (Tier 1–4) and clean failure isolation.

**Non-Goals:**
- Implementing a custom chemical structure drawer (preserve `smiles-drawer` + `src/lib/chemistry/pubchem.ts`).
- Bundling heavy copyleft/Node-only libraries (`@glyphicjs/core`, `elkjs`, `mermaid`, `d2`) into the frontend entry chunk.

## Decisions

- **Unified artifact envelope (`VisualArtifactV2`)**: Holds both the semantic source payload (`svg`, `scene`, `interactive`, `specialized`, `annotated-figure`) and the compiled `sanitizedSvg` so offline viewing, export, and conversational editing all share one representation.
- **Dependencies**: Zero new npm dependencies for the core contract; Rust `resvg` (Apache-2.0/MIT) handles native rasterization in the companion runtime change.
- **Security**: All SVG output stored in `sanitizedSvg` must pass `sanitizeSvg` before rendering or persistence.
- **Cross-Platform**: Pure TypeScript contracts run identically on Linux, Windows, macOS, Android, iOS, and PWA.
- **Failure Behavior**: Any validation, budget, or provider failure preserves the textual answer and any previously accepted artifact.

## Risks / Trade-offs

- [Dual schema maintenance between v1 `LessonVisual` and v2 `VisualArtifactV2`] → Adapter layer wraps v1 `LessonVisual` as `kind: 'specialized'` so v1 callers and saved messages continue working unchanged.

## Verification Requirements

- TypeScript compilation (`tsc --noEmit`) passes with 0 errors.
- Unit tests verify `VisualArtifactV2` creation, v1 `LessonVisual` compatibility, tier routing, and budget enforcement.
