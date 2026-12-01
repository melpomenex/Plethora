## Why

When Plethora suffers a hang, panic, fatal frontend error, or forced termination after a freeze, the current session may end before the user can inspect logs. Plethora needs persistent session tracking, structured incident records with pre-incident timelines, panic capture, and a non-intrusive next-launch recovery notification.

## What Changes

- Implement persistent `SessionRecord` tracking (`src-tauri/src/diagnostics/sessions.rs`) recording `session_id`, app version, build/git SHA, start/end timestamps, platform info, diagnostic mode, and exit classification (`clean_shutdown`, `unexpected_termination`, `recorded_panic`, `frontend_fatal_error`, `recorded_hang`, `unknown_termination`).
- Implement structured `IncidentRecord` persistence (`src-tauri/src/diagnostics/incidents.rs`) covering suspected/sustained frontend hangs, backend responsiveness degradation, unexpected termination, recorded panic, frontend fatal error, media playback stall, severe memory pressure, and performance degradation—retaining up to 120 seconds of pre-incident chronological events and post-recovery context.
- Integrate Rust panic hook (`src-tauri/src/main.rs` / `diagnostics`) to record sanitized panic location/message and mark the active session as `recorded_panic`.
- On next launch after an unacknowledged incident or unexpected termination, surface a small dismissible notification: `"Plethora detected an unexpected interruption during your previous session. Diagnostic information is available."` with actions: `View incident`, `Export diagnostics`, and `Dismiss` (persisting dismissal so it does not repeat).

## Capabilities

### New Capabilities
- `crash-and-hang-recovery-diagnostics`: Session lifecycle tracking, structured incident timeline persistence, panic capture, and previous-session recovery notice.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: `establish-unified-diagnostics-infrastructure`, `implement-application-responsiveness-monitoring`, `implement-runtime-performance-monitoring`
- **Downstream**: `implement-diagnostic-bundle-export`, `implement-diagnostics-settings-and-dashboard`, `validate-diagnostics-and-observability-end-to-end`

## Performance & Privacy Constraints

- Never label an unclean shutdown automatically as a "crash" (forced kill / power loss share the same evidence).
- Never claim to capture stack traces for SIGKILL/OOM/process-wide deadlocks where in-process code cannot execute.
- Never automatically upload crash data.
- Incident storage capped at 50 MB with automatic eviction of oldest incidents.

## Acceptance Criteria

- Clean exit marks session `clean_shutdown`; simulated abrupt exit is detected on next launch as `unexpected_termination` (or `recorded_hang` if a hang preceded it).
- Incident timeline preserves chronological pre-incident events up to 120s.
- Dismissing the previous-session banner persists dismissal across restarts.
