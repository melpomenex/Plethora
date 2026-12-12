## Why

Generated diagrams must be first-class persistent conversational artifacts that reopen offline without re-running LLM inference and can be edited naturally in follow-up turns ("Make the arrows red", "Add another hidden layer").

## What Changes

- Add SQLite migration `176_add_visual_diagram_artifacts` in `src-tauri/src/database/migrations.rs` and Tauri commands (`visual_artifact_save`, `visual_artifact_get`, `visual_artifact_list_by_conversation`, `visual_artifact_delete`) in `src-tauri/src/commands/visuals.rs`.
- Implement frontend persistence repository (`src/lib/visuals/persistence/repository.ts`) with Tauri SQLite backend, IndexedDB (`plethora-visual-artifacts`) browser/PWA fallback, revision history, conversational edit target resolution, and legacy v1 `LessonVisual` read-compatibility.

## Capabilities

### New Capabilities
- `persistent-editable-diagram-artifacts`: Durable SQLite/IndexedDB storage, offline viewing, revision history, schema migration compatibility, and conversational edit targeting.

### Modified Capabilities

## Impact

- Affected code: `src-tauri/src/database/migrations.rs`, `src-tauri/src/commands/visuals.rs`, `src-tauri/src/lib.rs`, `src/lib/visuals/persistence/repository.ts`, `src/lib/ai/assistant/orchestrator.ts`.
