## Tasks

- [x] 6.1 Implement deterministic `summary.md` generator (`src-tauri/src/diagnostics/summary.rs`) formatting environment, timeline, errors, slowest IPC/DB, pending ops, media events, background tasks, missing data, and uncertainty.
- [x] 6.2 Implement streaming ZIP bundle exporter (`src-tauri/src/diagnostics/bundle.rs`) with `manifest.json`, `README.md`, category filtering, secondary redaction pass, max archive size enforcement, path-traversal guards, progress events, and atomic rename/cancel cleanup.
- [x] 6.3 Add `diagnostics_preview_bundle` and `diagnostics_export_bundle` / `diagnostics_cancel_export` Tauri commands and wire `--diagnostics-export` CLI option.
- [x] 6.4 Add unit and integration tests for bundle structure, `summary.md` determinism, path validation, cancellation cleanup, size limits, and adversarial secret redaction across all ZIP entries.
