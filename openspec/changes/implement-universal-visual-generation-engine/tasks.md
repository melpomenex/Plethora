## 1. Shared Visual Engine Contracts

- [x] 1.1 Create `src/lib/visuals/types.ts` defining `VISUAL_ARTIFACT_SCHEMA_VERSION`, `VisualArtifactV2`, `ValidationIssue`, `ValidationReport`, `ModelVisualCapabilities`, and `VisualBudget`; verify `tsc --noEmit` passes.
- [x] 1.2 Create `src/lib/visuals/designTokens.ts` with theme-aware semantic colors, typography, stroke weights, and marker definitions; verify unit tests cover light and dark token resolution.

## 2. Tiered Orchestration & Specialized Preservation

- [x] 2.1 Implement progressive Tier 1–4 routing and budget enforcement in `src/lib/visuals/agent/orchestrator.ts` and verify existing `LessonVisual` specialized renderers remain functional via `vitest run`.
