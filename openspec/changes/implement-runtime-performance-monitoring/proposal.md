## Why

Diagnosing performance regressions, memory leaks, GPU/Wayland stalls, IPC bottlenecks, and SQLite contention requires continuous, bounded runtime metrics across system/process resources, graphics adapters, IPC, database operations, and background jobs.

## What Changes

- Implement a Rust `RuntimeMetricsCollector` (`src-tauri/src/diagnostics/metrics.rs`) using `sysinfo` and platform adapters to sample Plethora process CPU, WebView child process CPU/count, RSS, memory growth, thread count, system CPU/RAM pressure, and diagnostic storage usage at configurable bounded intervals.
- Implement platform-adaptive graphics telemetry (`src-tauri/src/diagnostics/graphics_probe.rs`) exposing GPU vendor/model, driver info, graphics backend, hardware acceleration status, renderer, Wayland/X11 session type, WebView rendering mode, and recognized Linux overrides—marking unavailable metrics explicitly as `unavailable` rather than `0`.
- Implement a centralized `BackgroundTaskRegistry` (`src-tauri/src/diagnostics/task_registry.rs`) tracking substantial background jobs (`queued`, `running`, `waiting_network`, `waiting_database`, `waiting_resource`, `cancelling`, `completed`, `failed`, `timed_out`) with queue/execution duration and correlation IDs.
- Instrument centralized Tauri IPC (`src/lib/tauri.ts` `invokeCommand` + backend IPC tracker) and SQLite operations (`src-tauri/src/database/connection.rs` + pool/file/WAL metrics) with configurable slow-operation thresholds and zero raw payload/SQL parameter logging.

## Capabilities

### New Capabilities
- `runtime-performance-monitoring`: Bounded process/system/graphics metrics collection, centralized background task registry, IPC latency tracking, and SQLite observability.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: `establish-unified-diagnostics-infrastructure`
- **Downstream**: `implement-crash-and-hang-recovery-diagnostics`, `implement-diagnostic-bundle-export`, `implement-diagnostics-settings-and-dashboard`, `validate-diagnostics-and-observability-end-to-end`

## Performance & Privacy Constraints

- Bounded ring buffers for 1m, 5m, 15m, and current-session time windows; no unbounded metric history.
- Unavailable hardware/GPU/VRAM metrics are represented as `null` / `unavailable`, never coerced to `0`.
- Never run `PRAGMA integrity_check` or expensive DB scans in the periodic metrics loop; only lightweight `stat` on DB/WAL files and pool counters.
- Never log raw IPC arguments/responses or SQL parameter values by default.

## Acceptance Criteria

- Metrics collector produces valid snapshots on Linux without requiring NVIDIA drivers.
- Background task registry tracks state transitions and exposes active/queued counts.
- Slow IPC and SQLite operations are surfaced without blocking normal execution.
