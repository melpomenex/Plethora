## Context

`zip = "0.6"` is already in `src-tauri/Cargo.toml`. Writing to a temporary `.tmp` file in the destination directory (or `tempfile`) and atomically renaming on completion prevents partial/corrupted ZIPs if cancelled or interrupted.

## Goals / Non-Goals

- **Goals**:
  - Deterministic `summary.md` builder (`src-tauri/src/diagnostics/summary.rs`) that never invents root causes and explicitly lists missing information and uncertainty.
  - `BundleExportOptions` allowing category selection (`logs`, `performance`, `tasks`, `incidents`, `sessions`, `system`, `application`, `investigation`), time window, and max archive size.
  - Cancellation token (`AtomicBool`) checked between archive entries; clean removal of temp file on cancel.
- **Non-Goals**:
  - Automatic upload to any remote endpoint.

## Platform Considerations

- Desktop: Native save dialog via `tauri-plugin-dialog` or CLI `--diagnostics-export`.
- Mobile: Export to app-accessible export/share path when supported.
