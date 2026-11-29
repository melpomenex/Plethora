## ADDED Requirements

### Requirement: Hardware-aware settings

The app SHALL expose supported quantization and thread controls and provide a conservative hardware-aware recommendation without changing explicit model choices.

#### Scenario: Unsupported CPU

- **WHEN** the native artifact fails its hardware gate
- **THEN** the app reports the missing capability and preserves available alternative speech providers

### Requirement: Mobile qualification

The app SHALL provide Pocket TTS only on verified mobile inference paths and preserve existing Android and iOS providers until a compatible bundled implementation is qualified.

#### Scenario: Desktop-only artifact

- **WHEN** Pocket TTS settings are opened on Android or iOS
- **THEN** the application does not download or execute a desktop binary

### Requirement: Reproducible verification

The project SHALL validate new OpenSpec deltas, run targeted deterministic tests and real inference, and record comparative performance and measured quality using documented reproducible fixtures.

#### Scenario: Platform unavailable

- **WHEN** the test runner lacks the SDK, signature, dependency or hardware
- **THEN** the results identify the exact constraint and leave the missing verification open

