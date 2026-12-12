## Context

See `proposal.md` — Why.

## Goals / Non-Goals

**Goals:**
- Surface explicit provenance badges and source passage links on `UniversalDiagramCard`.
- Bridge `PdfFigureDialog` callouts into `VisualArtifactV2` export/persistence.

**Non-Goals:**
- Bypassing `figureModelBlock` or `enforceAssistantPrivacyAndConsent`.

## Decisions

- **Three-tier provenance enum**: `'source-annotated' | 'source-derived' | 'general-knowledge'` prevents misleading learners about what came from the author vs the AI.

## Verification Requirements

- Unit/component tests verify provenance badge rendering, passage links, and PDF figure artifact conversion.
