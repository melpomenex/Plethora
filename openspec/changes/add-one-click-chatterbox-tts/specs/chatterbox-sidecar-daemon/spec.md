## MODIFIED Requirements

### Requirement: Chatterbox Sidecar Process Lifecycle Management
The system SHALL manage the execution lifecycle of an isolated background Chatterbox TTS daemon process launched from the app-managed runtime environment (`app_data_dir()/chatterbox-runtime/`). The daemon SHALL be spawned on-demand upon the first text-to-speech request when auto-start is enabled or upon explicit user enablement in Settings, and SHALL be terminated cleanly when the application exits. The supervisor SHALL bind an ephemeral localhost port (`127.0.0.1:0`) and expose its resolved base URL dynamically to the frontend adapter so callers never hardcode or copy ports. If the daemon process crashes or terminates unexpectedly, the system SHALL automatically restart the process without losing UI playback state.

#### Scenario: Lazy startup upon first synthesis request
- **WHEN** the user initiates audio playback with `chatterbox` selected, auto-start is enabled, and the Chatterbox daemon is not running
- **THEN** the system SHALL launch the daemon process using the app-managed Python environment, establish connectivity to its dynamically bound local HTTP server, and proceed with synthesis once warm

#### Scenario: Health check status reporting
- **WHEN** the system polls the daemon's `GET /health` endpoint
- **THEN** the daemon SHALL respond immediately with HTTP 200 containing status metrics including active hardware backend, memory footprint, whether the model is currently loading or warm (`model_loaded`), and the active model variant

#### Scenario: Daemon auto-recovery after unexpected termination
- **WHEN** the running daemon process terminates abnormally during application runtime
- **THEN** the system SHALL detect process exit, restart the daemon within 2 seconds, and notify the playback queue to retry pending requests without crashing the application

#### Scenario: Clean daemon shutdown on application exit
- **WHEN** the Plethora desktop application initiates shutdown
- **THEN** the system SHALL send a termination signal to the sidecar daemon and wait up to 3 seconds for clean exit before forcibly killing the process

### Requirement: Standardized OpenAI-Compatible Streaming Synthesis API
The system SHALL expose a standardized OpenAI-compatible HTTP API serving `POST /v1/audio/speech`, `GET /v1/models`, `GET /v1/audio/voices`, and `POST /v1/audio/voices` backed by real Chatterbox neural inference (not synthetic placeholder tones). The speech endpoint SHALL accept `{ model, input, voice, response_format, speed }`, enforce the safe per-request character cap (`<= 500` characters) to avoid GPU kernel crashes, and return 24 kHz mono 16-bit WAV or streaming PCM/Opus audio. The voice cloning endpoint SHALL extract real speaker conditioning data from the uploaded reference audio.

#### Scenario: Gapless streaming audio generation via standard endpoint
- **WHEN** a synthesis request is sent to `POST /v1/audio/speech` with valid input text and voice identifier
- **THEN** the daemon SHALL synthesize speech using the loaded Chatterbox model and stream valid 24 kHz mono audio bytes (or return HTTP 503 with a retryable status while cold-loading)

#### Scenario: Safe character cap enforcement
- **WHEN** a synthesis request exceeds the configured safe character limit for the active Chatterbox model
- **THEN** the daemon SHALL reject the request with an explicit HTTP 400 error describing the limit instead of crashing the inference worker

#### Scenario: Models enumeration via standard endpoint
- **WHEN** a request is sent to `GET /v1/models`
- **THEN** the daemon SHALL return an OpenAI-compatible list of available models including `chatterbox-nano` and `chatterbox-turbo` (indicating which variants are installed and active) and supported features including voice cloning

#### Scenario: Immediate cancellation of active streaming request
- **WHEN** the client terminates the HTTP connection or sends a cancellation signal during an active synthesis stream
- **THEN** the daemon SHALL abort active inference within 50 ms to free compute resources

### Requirement: Model Asset Management and Integrity Verification
The system SHALL download real Chatterbox model assets (weights, vocoder, and configuration) into `app_data_dir()/chatterbox-models/` instead of writing placeholder files. The system SHALL verify file integrity (existence, non-empty size, and checksum/manifest verification where pinned) before marking `models_ready: true` or loading the model into memory. If model assets are absent or corrupted, the system SHALL report the condition structurally and offer one-click download or repair.

#### Scenario: Missing model assets trigger download workflow
- **WHEN** the user enables Chatterbox local TTS and required model files are not found on disk
- **THEN** the system SHALL prompt the user with the one-click setup action and stream real phase and byte-level progress events to the UI

#### Scenario: Checksum verification detects corruption
- **WHEN** model files fail integrity verification during startup or preflight
- **THEN** the system SHALL quarantine corrupted files, report the integrity error structurally, and offer a one-click redownload/repair
