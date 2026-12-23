## ADDED Requirements

### Requirement: First-class local Chatterbox provider card in TTS settings
The system SHALL expose `chatterbox` as a first-class local TTS provider card in Settings → Text To Speech alongside existing local providers (`Pocket TTS` and `Kokoro-82M (Local)`), displaying real runtime readiness (Not Installed, Installing, Ready, Running, or Error) and active hardware acceleration status. Selecting `chatterbox` SHALL NOT require manually entering a Base URL or model ID, while the existing `openai-compatible` provider SHALL remain available for external/self-hosted endpoints.

#### Scenario: Chatterbox appears in provider grid
- **WHEN** a user opens Settings → Text To Speech
- **THEN** a dedicated `Chatterbox (Local)` card appears in the provider grid with accurate offline/setup status, and `OpenAI-compatible` remains separate for external servers

#### Scenario: Settings search discovers Chatterbox controls
- **WHEN** a user searches Settings for "Chatterbox", "voice cloning", or "local TTS"
- **THEN** Settings search navigates to and highlights the Chatterbox provider card and one-click setup controls
