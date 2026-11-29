## ADDED Requirements

### Requirement: Durable Pocket TTS sections and provenance

New Pocket TTS editions SHALL checkpoint completed audio as durable local media and store provider, runtime, model, model revision, language, voice, available voice revision and synthesis options along with locally recoverable narration inputs.

#### Scenario: Reload after completion

- **WHEN** an edition is reopened after restarting the app
- **THEN** its completed sections are available through existing playback and export without requiring their regeneration

#### Scenario: Resume with a different inference identity

- **WHEN** the current runtime or requested synthesis settings differ from the persisted generation identity
- **THEN** the app pauses before appending any mixed-identity section and retains completed audio
