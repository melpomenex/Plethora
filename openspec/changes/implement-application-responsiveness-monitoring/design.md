## Context

Existing `src/diagnostics/livenessHeartbeat.ts` only updates `data-plethora-heartbeat` on `document.body` when the dev/harness gate is armed. `src-tauri/src/lib.rs` has no background watchdog thread.

## Goals / Non-Goals

- **Goals**:
  - Dedicated `std::thread::Builder::new().name("plethora-watchdog")` monitoring atomic heartbeat timestamps and probing the Tokio runtime via `tokio::runtime::Handle::spawn`.
  - Feature-detected JS responsiveness observer (`PerformanceObserver` longtask, `requestAnimationFrame` delta, `setTimeout` drift) that degrades gracefully on WebKitGTK, WKWebView, WebView2, and mobile WebViews.
  - Sleep/suspension awareness via `document.visibilityState` + backend `audio_lifecycle` / OS sleep hooks + wall-vs-monotonic clock jump detection.
- **Non-Goals**:
  - Claiming an in-process watchdog can diagnose a kernel/process-wide SIGSTOP or hard deadlock of all OS threads; architecture leaves a clean hook for an optional external watchdog process.

## Decisions

1. **Lock-free state**: Watchdog reads `AtomicU64` (`last_frontend_heartbeat_ms`, `last_executor_probe_ms`, `app_lifecycle_state`) and `try_lock` on the bounded event ring.
2. **Wall-vs-monotonic jump guard**: If wall clock jumps forward significantly more than monotonic elapsed time (or monotonic clock pauses across OS suspend), the watchdog enters a brief post-wake grace window instead of firing a hang.
3. **Configurable thresholds**: Default 2s degraded, 5s suspected, 15s sustained, 30s severe, tunable for tests via deterministic clock injection.
