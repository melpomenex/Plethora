## ADDED Requirements

### Requirement: Clear source provenance and passage grounding
Plethora SHALL track and display provenance on every diagram (`source-annotated`, `source-derived`, or `general-knowledge`) and link source-grounded labels to their originating document passages without falsely implying a model-generated figure appeared in the original document.

#### Scenario: Source-derived diagram in Document Q&A shows provenance
- **WHEN** a diagram is generated from a selected passage or Ask Library retrieval
- **THEN** `UniversalDiagramCard` displays a `Based on your source` badge and clickable passage references while distinguishing it from original document figures.

#### Scenario: PDF figure annotation persists as a visual artifact
- **WHEN** a user explains and annotates a cropped PDF figure in `PdfFigureDialog`
- **THEN** the annotated figure can be saved/exported as a `VisualArtifactV2` with `provenance.kind = 'source-annotated'` while respecting all existing vision and cloud-disclosure gates.
