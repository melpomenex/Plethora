## ADDED Requirements

### Requirement: Portable privacy-redacted diagnostic ZIP bundle
The diagnostics system SHALL generate a local ZIP archive at a user-selected destination containing `manifest.json`, `README.md`, `summary.md`, and categorized diagnostic records, enforcing secondary redaction, path safety, bounded memory, max archive size, progress reporting, and cancellation.

#### Scenario: Exported bundle excludes secrets and supports cancellation
- **WHEN** a user previews a diagnostic bundle, optionally excludes a category, and exports it (or cancels mid-export)
- **THEN** completed exports contain no redacted secrets or unsafe archive paths, and cancelled exports leave no corrupted final archive

### Requirement: Deterministic AI-agent-friendly summary
Every diagnostic bundle SHALL include a deterministically generated `summary.md` summarizing environment, incident timeline, errors, slowest operations, pending operations, media/task state, missing information, and explicit uncertainty without requiring an AI provider.

#### Scenario: Summary generated deterministically offline
- **WHEN** a diagnostic bundle is exported with no AI provider configured
- **THEN** `summary.md` is generated deterministically with event IDs, correlation IDs, timestamps, and explicit uncertainty notes
