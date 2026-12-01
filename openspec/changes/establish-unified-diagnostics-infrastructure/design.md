## Context

Plethora runs on Linux (WebKitGTK), macOS (WKWebView), Windows (WebView2), Android, and iOS. `tauri-plugin-log` currently writes plain-text logs at `LevelFilter::Info` to stdout/Logcat and desktop `LogDir`. Existing frontend helpers (`src/diagnostics/gate.ts`, `errorRecorder.ts`, `livenessHeartbeat.ts`) are inert in production unless gated.

## Goals / Non-Goals

- **Goals**:
  - Single `DiagnosticsService` in Rust (`src-tauri/src/diagnostics/`) with non-blocking bounded channel (`mpsc::sync_channel` / ring buffer) and background writer thread.
  - Structured JSONL format alongside `tauri-plugin-log` compatibility.
  - 21 diagnostic subsystems matching Plethora's architecture.
  - Three modes: `Standard` (default), `Enhanced`, `Investigation` (timed, auto-restoring).
  - Allowlist metadata sanitization + regex/key-value redaction layer before disk write.
- **Non-Goals**:
  - Remote telemetry or crash upload servers.
  - Replacing `tauri-plugin-log` stdout/Logcat forwarding on mobile.

## Decisions

1. **Non-blocking writer thread**: Events are pushed into a bounded in-memory ring buffer (`Arc<Mutex<VecDeque<DiagnosticEvent>>>` or lock-free/try-lock queue) and drained by a dedicated background writer thread. On overflow, `Error`/`Warn` events are prioritized over `Debug`/`Trace`, and `dropped_events_count` is tracked.
2. **Independent storage root**: `<app_local_data>/diagnostics/` (`logs/`, `incidents/`, `sessions/`, `investigations/`, `config.json`), completely decoupled from `plethora.db`.
3. **Configuration precedence**: `CLI args > Environment vars > Active Investigation > User Preferences (diagnostics-config.json) > Defaults`.
4. **Rate limiting**: Identical `(subsystem, component, event, level)` tuples within a sliding window are aggregated with a `suppressed_count` field rather than flooding disk.

## Platform Considerations

- Unix: `0700` directory, `0600` files where supported.
- Mobile (Android/iOS): lower storage caps or standard app-private data dir; no desktop CLI flags required.
- Storage failures (disk full, read-only, permissions) degrade gracefully without panicking or blocking Plethora.
