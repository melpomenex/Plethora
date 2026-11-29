## ADDED Requirements

### Requirement: Authoritative catalog

The system SHALL expose every supported official model and all documented official voices plus Daan through one validated catalog shared by the Settings and native provider.

#### Scenario: Explicit model and voice

- **WHEN** a user selects a compatible official pair
- **THEN** the selected configuration and matching voice revision reach inference

#### Scenario: Unavailable voice

- **WHEN** the selected model lacks a verified embedding for the requested voice
- **THEN** the UI reports the incompatibility and offers compatible choices

### Requirement: Local model asset management

Users SHALL be able to inspect, download, repair, remove and cancel individual managed model installations, with verified assets, accurate disk reporting and offline use.

#### Scenario: Concurrent removal

- **WHEN** a model is used by synthesis
- **THEN** its assets stay valid throughout the active request

### Requirement: Local voice profiles

The provider SHALL support authorized local reference recordings and reusable model-specific voice embeddings with bounded input, consent, revision tracking and safe removal.

#### Scenario: Model changes

- **WHEN** a profile has an embedding from a different revision
- **THEN** the provider regenerates it from an authorized retained reference or reports the required action

### Requirement: Community configurations

Community configurations SHALL be authorized explicitly, verified against pinned manifests and a bounded schema, and resolved to local managed assets before inference.

#### Scenario: Unsafe config

- **WHEN** a config references external or arbitrary local resources
- **THEN** the app refuses it before inference

