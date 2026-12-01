## ADDED Requirements

### Requirement: Structured diagnostic event schema
The diagnostics service SHALL record events using a versioned structured JSON schema containing `schema_version`, `timestamp`, `monotonic_ms`, `session_id`, `event_id`, `correlation_id`, `level`, `subsystem`, `component`, `event`, `duration_ms`, and sanitized `metadata`.

#### Scenario: Event serialized with required fields
- **WHEN** a diagnostic event is emitted from either Rust or the frontend bridge
- **THEN** the persisted JSONL record includes `schema_version: 1`, UTC `timestamp`, monotonic `monotonic_ms`, `session_id`, `event_id`, `level`, `subsystem`, `component`, and `event`

### Requirement: Configurable diagnostic modes and verbosity precedence
The system SHALL support `Standard`, `Enhanced`, and `Investigation` modes and global plus per-subsystem verbosity (`Error`, `Warn`, `Info`, `Debug`, `Trace`), resolving configuration in order: CLI arguments > environment variables > active investigation > user preferences > defaults.

#### Scenario: Investigation mode expires and restores prior configuration
- **WHEN** a user starts an `Investigation` for a bounded duration (e.g., 15 minutes) and the duration elapses
- **THEN** the service automatically stops the investigation and restores the previous mode and verbosity levels

#### Scenario: CLI and environment overrides take precedence
- **WHEN** Plethora is launched with `--diagnostics-level debug` or `PLETHORA_LOG_LEVEL=debug`
- **THEN** the effective global log level is `Debug` regardless of saved user preferences

### Requirement: Bounded non-blocking storage, rotation, and rate limiting
The diagnostics writer SHALL operate off critical rendering, playback, and IPC paths using bounded buffers, rate-limit repeated identical events, rotate log files, and enforce storage caps (50 MB logs, 100 MB total) and retention policies without crashing on I/O errors.

#### Scenario: Repeated identical events are rate-limited
- **WHEN** the same `(subsystem, component, event, level)` occurs rapidly in a tight loop
- **THEN** the writer aggregates duplicates into a summary with `suppressed_count` rather than flooding disk

#### Scenario: Unwritable diagnostics directory does not crash Plethora
- **WHEN** the diagnostics directory is read-only or disk space is exhausted
- **THEN** the diagnostics service records the writer failure internally or degrades silently while Plethora continues normal operation

### Requirement: Allowlist-first privacy redaction before persistence
The diagnostics pipeline SHALL sanitize metadata via an allowlist and apply a secondary redaction pass before writing any event to disk or returning it to diagnostic UIs.

#### Scenario: Secret fields and bearer tokens are redacted before disk write
- **WHEN** an event metadata map or error message contains an API key, `Authorization: Bearer ...` header, or signed URL query token
- **THEN** the persisted JSONL record contains `[REDACTED]` and never the raw secret
