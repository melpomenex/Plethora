## ADDED Requirements

### Requirement: Comprehensive media playback diagnostics
The media subsystem SHALL emit structured lifecycle, buffering, stall, decoder/player error, transcript synchronization, and cleanup events, and SHALL distinguish UI responsiveness from media playback stalls without claiming an unverified root cause.

#### Scenario: Video playback buffers and stalls while UI stays responsive
- **WHEN** a video player enters `waiting` and makes no playback progress beyond the stall threshold while frontend heartbeats remain healthy
- **THEN** the diagnostics service records a `media_playback_stall` event with player backend, source type, position, and `ui_responsive: true`

### Requirement: Privacy-safe learning, AI, and network instrumentation
The learning, AI, and network subsystems SHALL record operation categories, timings, result classifications, and sanitized counts while excluding document contents, flashcards, transcripts, AI prompts/responses, API keys, and signed URLs.

#### Scenario: Network or AI failure strips credentials and query tokens
- **WHEN** an AI or network operation fails on a URL containing `?token=secret` or with an `Authorization` header
- **THEN** the recorded diagnostic event contains only the sanitized domain/path and failure category with all secrets excluded
