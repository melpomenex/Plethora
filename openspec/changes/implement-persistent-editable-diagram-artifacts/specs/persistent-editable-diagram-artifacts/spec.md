## ADDED Requirements

### Requirement: Persistent offline-viewable diagram artifacts
Plethora SHALL persist `VisualArtifactV2` records (including `sanitizedSvg`, semantic payload, validation metadata, provenance, model metadata, and revision history) in SQLite on Tauri and IndexedDB on PWA/browser so saved diagrams reopen offline without inference.

#### Scenario: Saved diagram reopens offline and migrates legacy v1 payloads
- **WHEN** a user reopens a conversation offline containing either a `VisualArtifactV2` or a legacy v1 `LessonVisual`
- **THEN** the artifact renders immediately from stored data with zero model calls.

### Requirement: Conversational editing of existing diagrams
Plethora SHALL resolve follow-up diagram edit requests against existing conversation artifacts and append new revisions rather than creating disconnected replacements when editing is appropriate.

#### Scenario: Follow-up edit patches existing artifact
- **WHEN** a user asks "Make the arrows red" or "Add another hidden layer" after a diagram was generated
- **THEN** the orchestrator identifies the referenced artifact, applies the edit, validates the new revision, and appends it to `revisions`.
