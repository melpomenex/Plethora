## ADDED Requirements

### Requirement: Controlled development-only fault reproduction harness
Plethora SHALL provide a development/test-gated fault reproduction harness capable of exercising real hang detection, slow IPC, executor starvation, DB contention, media stalls, and writer failures without exposing destructive triggers to ordinary production users.

#### Scenario: Fault harness triggers real watchdog detection
- **WHEN** the developer fault harness halts frontend heartbeats for longer than the suspected hang threshold
- **THEN** the independent watchdog detects the hang through the normal monitoring path and persists an incident record

### Requirement: Adversarial privacy and failure resilience verification
Automated tests SHALL verify that canary secrets and private learning content never appear in persisted logs, incidents, summaries, or exported ZIP bundles, and that diagnostic storage failures never crash or freeze Plethora.

#### Scenario: Canary secrets absent from exported ZIP bundle
- **WHEN** adversarial fixtures containing fake API keys, bearer tokens, signed URLs, and private document text are processed and a diagnostic bundle is exported
- **THEN** no canary value appears in any file inside the resulting ZIP archive
