# Plethora Diagnostics Developer Guide

## Architecture

The diagnostics system is centered in `src-tauri/src/diagnostics/` (Rust) and `src/lib/diagnostics/` (TypeScript), operating independently of `plethora.db` and the React UI.

- **Schema & Config** (`schema.rs`, `config.rs`): `DiagnosticEvent` (`schema_version: 1`), 21 `DiagnosticSubsystem` categories, 5 levels (`error`..`trace`), 3 modes (`standard`, `enhanced`, `investigation`), and deterministic precedence (`CLI > Env > Investigation > Preferences > Defaults`).
- **Privacy Redaction** (`redaction.rs`): Allowlist-first `sanitize_metadata` + secondary regex/URL/path redaction (`redact_string`, `redact_url`) applied before persistence and again during bundle export.
- **Bounded Non-blocking Writer** (`writer.rs`): Rate-limited (`RATE_LIMIT_BURST = 5/s` per key), priority-preserving 2000-event ring buffer, `sync_channel(1024)` drained by `plethora-diag-writer` OS thread to rotating `application.jsonl` files (`0700`/`0600` on Unix).
- **Independent Watchdog** (`watchdog.rs`): Dedicated OS thread (`plethora-watchdog`) reading atomic heartbeat timestamps and probing the Tokio runtime without acquiring DB or UI locks. Thresholds: 2s degraded, 5s suspected hang, 15s sustained hang, 30s severe hang. Suppresses startup grace, system sleep clock jumps, minimization, suspension, and shutdown.
- **Session & Incident Persistence** (`sessions.rs`, `incidents.rs`): Atomic JSON writes for `current-session.json` / `previous-session.json` and `IncidentRecord` with 120s pre-incident chronological timeline.
- **Runtime Metrics & Graphics** (`metrics.rs`, `graphics_probe.rs`): `sysinfo` process/child/system metrics into a 3600-sample ring buffer; platform-adaptive graphics probe integrating `crate::graphics`.
- **Task, IPC, and DB Instrumentation** (`task_registry.rs`, `ipc.rs`, `db.rs`, `src/lib/tauri.ts`): Centralized `BackgroundTaskRegistry` (9 states + RAII `TaskGuard`), `invokeCommand` IPC timing, and SQLite operation/WAL/busy tracking.
- **Bundle Exporter & Summary** (`bundle.rs`, `summary.rs`): Streaming ZIP export with path-traversal validation, cancellation (`AtomicBool`), max archive size, and deterministic `summary.md`.

## Instrumenting a New Subsystem

1. Choose the appropriate `DiagnosticSubsystem` variant (or add one to `schema.rs` + `client.ts`).
2. Only pass allowlisted metadata keys (see `ALLOWED_METADATA_KEYS` in `redaction.rs`). Never pass raw user content, file paths, or secrets.
3. On frontend: call `emitDiagnostic({ level, subsystem, component, event, correlation_id, duration_ms, metadata })`.
4. On Rust: call `diagnostics::global_diagnostics()?.emit(...)` or wrap long work in `TaskGuard::new(...)`.

## Troubleshooting Video Playback Freezes (e.g., Linux NVIDIA/Wayland)

1. Check `summary.md` and `system/graphics.json` for `graphics_backend`, `session_type` (`wayland` vs `x11`), `webkit_version`, `renderer`, and `overrides` (`WEBKIT_DISABLE_DMABUF_RENDERER`, `__NV_DISABLE_EXPLICIT_SYNC`).
2. Inspect `incidents/incident-index.json` to see whether `kind` is `sustained_frontend_hang` (WebView/UI froze) or `media_playback_stall` (`ui_responsive: true`).
3. Correlate `logs/media.jsonl` with `performance/metrics.csv` (`frontend_lag_ms`, `backend_lag_ms`, `process_rss_bytes`) and `tasks/background-tasks.json` around the freeze timestamp.

## Fault Reproduction Harness (Dev/Test Only)

In development builds (`import.meta.env.DEV` or `cfg!(debug_assertions)`), **Settings → Diagnostics** exposes triggers for `slow_ipc`, `db_contention`, `long_background_task`, and `media_stall`, and `diagnostics_trigger_fault` supports `blocked_executor` for testing real watchdog detection.
