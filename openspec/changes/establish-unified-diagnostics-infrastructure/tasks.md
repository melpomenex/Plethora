## Tasks

- [x] 1.1 Define structured `DiagnosticEvent` schema (`schema_version: 1`), `DiagnosticLevel`, `DiagnosticSubsystem` (21 categories), `DiagnosticMode` (`Standard`, `Enhanced`, `Investigation`), and `DiagnosticsConfig` in `src-tauri/src/diagnostics/schema.rs` and `config.rs`.
- [x] 1.2 Implement configuration precedence resolver (CLI args, `PLETHORA_DIAGNOSTICS*` env vars, active investigation, persisted user preferences, defaults) and wire CLI flags in `src-tauri/src/main.rs` / `lib.rs`.
- [x] 1.3 Implement allowlist metadata sanitizer and secondary redaction pipeline (`src-tauri/src/diagnostics/redaction.rs`) stripping secrets, tokens, signed URLs, full document paths, and raw learning content.
- [x] 1.4 Implement bounded in-memory ring buffer, priority-preserving backpressure, rate limiter, and non-blocking rotating JSONL file writer (`src-tauri/src/diagnostics/writer.rs`) with 50 MB log / 100 MB total caps and retention cleanup.
- [x] 1.5 Implement `DiagnosticsService` (`src-tauri/src/diagnostics/mod.rs`) with runtime level/mode switching, investigation timer auto-expiration, and `tauri-plugin-log` / `tracing` bridge.
- [x] 1.6 Implement frontend diagnostics bridge (`src/lib/diagnostics/client.ts`) with batched IPC emission, correlation ID helpers, and integration with `src/diagnostics/errorRecorder.ts`.
- [x] 1.7 Add Rust and TypeScript unit tests for schema versioning, config precedence, rate limiting, rotation, retention, backpressure, and redaction.
