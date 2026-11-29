## ADDED Requirements

### Requirement: Verified native executable

The application SHALL choose a pinned archive for each qualified desktop target, validate its length and SHA-256 before extraction, extract only authorized regular members, and verify executable identity before running it.

#### Scenario: Clean desktop with no Python

- **WHEN** an eligible user installs Pocket TTS
- **THEN** the verified native binary performs synthesis without a Python dependency

#### Scenario: Invalid archive

- **WHEN** an archive is corrupt or contains an unexpected path or link
- **THEN** the app refuses it before publication

### Requirement: Transactional install and migration

The application SHALL publish a verified native runtime atomically after a real synthesis probe and retain an applicable working runtime across interruption, cancellation or failure.

#### Scenario: Migration fails

- **WHEN** a native staging test fails or is cancelled
- **THEN** the prior installation and audio remain usable

#### Scenario: Advanced request on legacy

- **WHEN** a legacy runtime cannot support the selected model or voice
- **THEN** synthesis reports the incompatibility without substituting either selection

### Requirement: Runtime management

Settings SHALL display artifact release, executable version, source, current operation and actionable errors, and support installation, retry, repair, cancellation and removal of managed files.

#### Scenario: Download in progress

- **WHEN** network delivery is slow or offline
- **THEN** the UI reports measured bytes or indeterminate progress and exposes cancellation or retry

