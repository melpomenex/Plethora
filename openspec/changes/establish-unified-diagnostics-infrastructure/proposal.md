## Why

Plethora's diagnostic output is currently fragmented across `tauri-plugin-log` (hardcoded `Info` level), `early_log` in `main.rs`, `src/diagnostics/` (dev/harness-gated error/heartbeat helpers), `src/lib/audiobookDiagnostics.ts`, and `src/lib/ai/diagnostics.ts`. Investigating freezes, crashes, or regressions in production requires a unified, structured, privacy-preserving, bounded, local-first diagnostics infrastructure that operates independently of the React UI and primary SQLite database.

## What Changes

- Introduce a centralized Rust `DiagnosticsService` (`src-tauri/src/diagnostics/`) managing structured JSONL event logging, bounded in-memory ring buffers, rate limiting/deduplication, log rotation, retention enforcement, and allowlist-based privacy redaction.
- Define a versioned structured diagnostic event schema (`schema_version: 1`, `timestamp`, `monotonic_ms`, `session_id`, `event_id`, `correlation_id`, `level`, `subsystem`, `component`, `event`, `duration_ms`, `metadata`).
- Support three diagnostic modes (`Standard`, `Enhanced`, `Investigation` with auto-expiration and previous-config restoration) plus configurable global and per-subsystem log levels (`Error`, `Warn`, `Info`, `Debug`, `Trace`).
- Bridge `tauri-plugin-log` / `tracing` and frontend diagnostic events (`src/lib/diagnostics/`) into the unified pipeline without creating competing logging frameworks.
- Add CLI flags (`--diagnostics`, `--diagnostics-level`, `--diagnostics-preset`, `--diagnostics-duration`, `--diagnostics-export`) and environment variable overrides (`PLETHORA_DIAGNOSTICS`, `PLETHORA_LOG_LEVEL`, `PLETHORA_DIAGNOSTICS_PRESET`) with explicit configuration precedence.

## Capabilities

### New Capabilities
- `unified-diagnostics-infrastructure`: Centralized structured logging, event schema, diagnostic modes, configuration precedence, bounded storage/rotation, and allowlist privacy redaction.

### Modified Capabilities
- None (extends `tauri-plugin-log` and `src/diagnostics/` additively).

## Dependencies

- **Upstream**: None (foundation for all other diagnostics proposals).
- **Downstream**: `implement-application-responsiveness-monitoring`, `implement-runtime-performance-monitoring`, `instrument-media-and-learning-subsystems`, `implement-crash-and-hang-recovery-diagnostics`, `implement-diagnostic-bundle-export`, `implement-diagnostics-settings-and-dashboard`, `validate-diagnostics-and-observability-end-to-end`.

## Performance & Privacy Constraints

- Standard mode target: <1% average CPU overhead, <20 MB incremental RSS, zero synchronous disk writes on critical frontend/rendering/playback paths.
- Local-first: zero automatic network transmission; allowlist metadata + secondary redaction before persistence; restrictive file permissions (`0600` on Unix).
- Storage independence: diagnostic persistence uses `<app_local_data>/diagnostics/` and never depends on `plethora.db` availability.

## Acceptance Criteria

- Structured JSONL events conform to `schema_version: 1` with monotonic and wall-clock timestamps.
- Configuration precedence (CLI > env > active investigation > user preferences > defaults) is deterministic and unit-tested.
- Storage limits (50 MB logs, 50 MB incidents, 100 MB total, configurable retention) and rate limiting prevent unbounded disk/memory growth.
- Adversarial secret fixtures are redacted before persistence.
