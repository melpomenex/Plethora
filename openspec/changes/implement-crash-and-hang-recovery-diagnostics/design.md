## Context

`src-tauri/src/main.rs` currently writes panics to `/tmp/plethora-startup.log` via `install_early_panic_hook`. There is no session state file or incident timeline store.

## Goals / Non-Goals

- **Goals**:
  - Atomic write-and-rename for `sessions/current-session.json` and `sessions/previous-session.json` so partial writes never corrupt metadata.
  - On clean Tauri `RunEvent::Exit` / window close shutdown, mark `exit_classification: "clean_shutdown"`.
  - If `previous-session.json` (or leftover `current-session.json` from prior PID) has `exit_classification: "active"` (no clean shutdown), classify as `unexpected_termination` (or `recorded_hang` / `recorded_panic` if an incident/panic was recorded in that session).
  - Incident store (`incidents/index.json` + `incidents/<id>.json`) with 50 MB cap.
- **Non-Goals**:
  - External out-of-process crashpad/breakpad daemon (left as optional future extension).

## Platform Considerations

- Android/iOS: OS background kill does not always run `RunEvent::Exit`; mobile backgrounding lifecycle marks `suspended` so OS eviction while suspended is distinguished from an active-foreground unexpected termination where possible.
