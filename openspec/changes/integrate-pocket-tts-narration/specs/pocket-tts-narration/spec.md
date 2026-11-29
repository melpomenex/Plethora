## ADDED Requirements

### Requirement: Language-aware read-aloud

Read-aloud SHALL honor the explicit model and language or supported local document-language resolution with compatible voices and correct playback speed semantics.

#### Scenario: Known document language

- **WHEN** an unconfigured document supplies a supported language
- **THEN** the provider can recommend a compatible model and voice without sending document text to an external service

### Requirement: Managed persistent inference

The provider SHALL support a bounded native inference worker with private IPC or authenticated local transport, per-request cancellation, idle unloading and crash recovery.

#### Scenario: Model switches during use

- **WHEN** the current session ends and a new session uses different weights
- **THEN** the manager replaces or reuses a worker without keeping unbounded models resident

### Requirement: Incremental audio delivery

The app SHALL support incremental playback where the runtime and platform allow it, with existing transport controls, bounded buffering and a completed-WAV fallback.

#### Scenario: Stop during generation

- **WHEN** an active generation is cancelled
- **THEN** its process or worker request stops and stale audio cannot enter later playback

