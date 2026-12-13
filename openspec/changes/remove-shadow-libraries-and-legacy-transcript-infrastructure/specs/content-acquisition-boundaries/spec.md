## Purpose

Allow lawful content import and playback without exposing retired acquisition methods or legacy credentials.

## ADDED Requirements

### Requirement: No shadow-library acquisition

All channels SHALL remove shadow-library search, downloads, mirror discovery, artwork lookup, packaged helpers, UI, translations and IPC. Migration SHALL preserve previously imported files and associated learning state.

#### Scenario: Direct invocation or missing cover
- **WHEN** a restored library contains books without artwork and a caller invokes a removed search command
- **THEN** the command is unavailable, no removed provider receives traffic and local files and review schedules remain intact

### Requirement: Retire transcript credentials

All clients SHALL remove legacy cookie values, path preferences, diagnostic records and custom transcript server settings from app-managed storage and reject reintroduction through settings import, hydration or synchronization. No session value SHALL be logged, forwarded, tested or included in new backups.

#### Scenario: Upgrade and malicious restore
- **WHEN** an old profile contains transcript credentials and is imported a second time
- **THEN** unrelated preferences survive, retired fields disappear and neither diagnostics nor retries contact the old server

### Requirement: Explicit authority for acquisition

The application SHALL exclude undocumented caption access, proxy fallbacks and unapproved YouTube audio and video extraction in every unapproved distribution, including desktop and sideload. Consent to use local files SHALL NOT grant provider authorization.

#### Scenario: Forced refresh through IPC or study plan
- **WHEN** a caller forces transcript acquisition without a permitted source
- **THEN** the application reports unavailable without making a network request or spawning a tool
- **AND** official embedded playback, timestamp notes, flashcards and URL saving remain independent

#### Scenario: Authorized local files
- **WHEN** a user supplies local media they may process
- **THEN** supported local transcription and learning continue without a YouTube provider
