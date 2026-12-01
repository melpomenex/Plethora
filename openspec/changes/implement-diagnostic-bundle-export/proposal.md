## Why

When users encounter a freeze, playback stall, or error, they need a one-click, privacy-safe, portable ZIP archive they can inspect or hand to a developer or AI coding agent—without manually hunting for log files or risking exposure of API keys, document contents, or personal notes.

## What Changes

- Implement streaming, bounded-memory ZIP diagnostic bundle exporter (`src-tauri/src/diagnostics/bundle.rs`) using the existing `zip` crate.
- Produce the structured bundle layout (`manifest.json`, `README.md`, `summary.md`, `application/`, `system/`, `logs/`, `performance/`, `tasks/`, `incidents/`, `sessions/`, `investigation/`).
- Generate a deterministic, AI-agent-friendly `summary.md` from collected evidence (version, build, OS, graphics, WebView, diagnostic window, incident classification/duration, chronological timeline, recent errors/warnings, slowest operations, pending operations, memory/CPU deltas, media events, background tasks, supporting files, missing evidence, explicit uncertainty, and suggested starting point—no AI provider required).
- Enforce secondary privacy redaction, safe archive path validation (no path traversal), configurable category exclusions, maximum archive size, progress events, and cancellation.
- Support CLI export (`--diagnostics-export /path/to/bundle.zip`).

## Capabilities

### New Capabilities
- `diagnostic-bundle-export`: Local-first, privacy-redacted ZIP diagnostic bundle generation with deterministic `summary.md`, progress/cancellation, and category preview.

### Modified Capabilities
- None.

## Dependencies

- **Upstream**: `establish-unified-diagnostics-infrastructure`, `implement-runtime-performance-monitoring`, `implement-crash-and-hang-recovery-diagnostics`
- **Downstream**: `implement-diagnostics-settings-and-dashboard`, `validate-diagnostics-and-observability-end-to-end`

## Performance & Privacy Constraints

- Entirely local generation to a user-selected destination.
- Bounded memory streaming into ZIP; enforce maximum archive size (e.g. 50 MB).
- Secondary redaction pass runs on every exported entry; path traversal (`..`, absolute paths) is rejected.
- Bundle preview exposes included/excluded categories, estimated size, time range, and redaction status before export.

## Acceptance Criteria

- Exported ZIP contains valid `manifest.json` (`schema_version: 1`), `README.md`, and deterministic `summary.md`.
- Adversarial secrets/content fixtures never appear anywhere in the exported ZIP.
- Export supports progress reporting and cancellation without leaving corrupted output at the final destination.
