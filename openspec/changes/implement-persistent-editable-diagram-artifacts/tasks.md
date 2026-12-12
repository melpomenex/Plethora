## 1. SQLite & Tauri Persistence

- [x] 1.1 Add migration `176_add_visual_diagram_artifacts` in `src-tauri/src/database/migrations.rs` and CRUD commands in `src-tauri/src/commands/visuals.rs`; verify Rust unit tests pass.

## 2. Frontend Repository & Conversational Editing

- [x] 2.1 Implement `src/lib/visuals/persistence/repository.ts` (Tauri SQLite + IndexedDB fallback + v1 upgrade + edit target resolver) and wire into `src/lib/ai/assistant/orchestrator.ts`; verify offline reopen and revision tests pass.
