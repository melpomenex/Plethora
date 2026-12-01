## Why

When Plethora's WebView or async runtime freezes (such as ~90 seconds into video playback on Omarchy Linux with NVIDIA/Wayland), the frozen thread cannot report its own failure. Plethora needs independent frontend and backend responsiveness monitoring that detects stalls without relying on the stalled subsystem.

## What Changes

- Extend `src/diagnostics/livenessHeartbeat.ts` (and keep `data-plethora-heartbeat` compatibility) to send lightweight periodic IPC heartbeats (`diagnostics_frontend_heartbeat`) carrying monotonic timestamp, session ID, active view, document/media type, main-thread responsiveness lag, and visibility/sleep state.
- Add a dedicated OS-thread watchdog in Rust (`src-tauri/src/diagnostics/watchdog.rs`) that monitors frontend heartbeat freshness (2s degraded, 5s suspected hang, 15s sustained hang, 30s severe hang) and backend Tokio executor scheduling latency.
- Suppress false hang positives during system sleep, app suspension/mobile backgrounding, window minimization, startup grace period, and shutdown.
- Deduplicate ongoing hangs into a single incident lifecycle (updating duration and recording recovery when heartbeats resume).
- Add lightweight JS responsiveness instrumentation (`src/lib/diagnostics/jsResponsiveness.ts`) using feature-detected `PerformanceObserver` (Long Tasks), RAF jitter, event-loop lag, and global error/rejection hooks.

## Capabilities

### New Capabilities
- `application-responsiveness-monitoring`: Independent frontend heartbeat, dedicated OS-thread hang watchdog, backend executor probe, and feature-detected JS responsiveness monitoring.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: `establish-unified-diagnostics-infrastructure`
- **Downstream**: `implement-crash-and-hang-recovery-diagnostics`, `implement-diagnostics-settings-and-dashboard`, `validate-diagnostics-and-observability-end-to-end`

## Performance & Privacy Constraints

- Heartbeat interval (1–2 s) and JS observers use <0.2% CPU and zero allocations on hot render paths.
- Watchdog reads lock-free/atomic or try-lock diagnostic state and never acquires application DB/UI locks.
- Heartbeat payload contains only view/media type enums and timing metrics—never document titles or content.

## Acceptance Criteria

- Dedicated OS thread detects simulated frontend freeze (blocked JS main thread) and backend Tokio executor starvation without frontend cooperation.
- Sleep/suspension/minimization/startup/shutdown do not generate false hang incidents.
- Repeated missed heartbeats for the same freeze update one incident rather than creating duplicates, and recovery is recorded when heartbeats resume.
