## Tasks

- [x] 5.1 Implement `SessionTracker` (`src-tauri/src/diagnostics/sessions.rs`) with atomic session metadata persistence, clean-shutdown marking, and previous-session classification on startup.
- [x] 5.2 Implement `IncidentStore` (`src-tauri/src/diagnostics/incidents.rs`) capturing 120s pre-incident chronological timeline, active background tasks, pending IPC, graphics/media state, recovery status, uncertainty notes, and 50 MB storage cap.
- [x] 5.3 Wire Rust panic hook and frontend fatal error reporting into `SessionTracker` and `IncidentStore`.
- [x] 5.4 Implement `PreviousSessionNotice` UI component (`src/components/diagnostics/PreviousSessionNotice.tsx`) with `View incident`, `Export diagnostics`, and `Dismiss` actions, persisted dismissal state, and Tauri commands.
- [x] 5.5 Add unit and integration tests for session lifecycle, unclean exit detection, panic recording, 120s timeline capture, and notification dismissal persistence.
- [x] Regression: suppress startup notices for ambiguous closures and hangs; retain evidenced fatal errors and persisted dismissal.
