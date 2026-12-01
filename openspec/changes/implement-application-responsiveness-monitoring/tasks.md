## Tasks

- [x] 2.1 Implement atomic responsiveness state and dedicated OS-thread `WatchdogService` (`src-tauri/src/diagnostics/watchdog.rs`) with 2s/5s/15s/30s hang thresholds, backend Tokio probe, sleep/wake/minimization/shutdown suppression, and duplicate suppression.
- [x] 2.2 Implement `diagnostics_frontend_heartbeat` and `diagnostics_report_lifecycle` Tauri commands and wire them into `DiagnosticsService`.
- [x] 2.3 Extend `src/diagnostics/livenessHeartbeat.ts` and add `src/lib/diagnostics/jsResponsiveness.ts` for feature-detected Long Task, RAF, event-loop lag, and visibility-aware IPC heartbeat delivery.
- [x] 2.4 Wire global error/rejection handlers (`src/main.tsx`) and `ErrorBoundary` to emit structured diagnostic events alongside `recordError`.
- [x] 2.5 Add deterministic unit tests for heartbeat timeout classification, duplicate suppression, recovery recording, sleep/suspension suppression, and backend executor probe timeouts.
