## Why

Plethora is a learning and document-reading app. Users need diagrams grounded in their selected passages, Ask Library RAG results, and original PDF figures, with clear provenance distinguishing source-annotated figures from model-generated illustrations.

## What Changes

- Support `provenance` metadata (`source-annotated`, `source-derived`, `general-knowledge`) and `sourceRefs` linking diagram labels back to document IDs, pages, and quoted passages.
- Connect `PdfFigureDialog` (`src/components/viewer/PdfFigureDialog.tsx`) annotated figure crops into `VisualArtifactV2` (`kind: 'annotated-figure'`) for persistence and export while preserving existing privacy/disclosure/vision gates.

## Capabilities

### New Capabilities
- `source-grounded-visual-annotations`: Source-grounded diagram provenance, label-to-passage links, and persistent PDF/image figure annotations.

### Modified Capabilities

## Impact

- Affected code: `src/lib/visuals/types.ts`, `src/components/visuals/UniversalDiagramCard.tsx`, `src/components/viewer/PdfFigureDialog.tsx`, `src/lib/ai/tasks/definitions/libraryTask.ts`.
