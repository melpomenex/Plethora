## MODIFIED Requirements

### Requirement: Canonical YouTube transcript persistence across all ingestion paths

Whenever an authorized transcript is imported the system SHALL save video identity, language when available, provenance, authorization status, complete searchable text and structured cue timings. Native storage SHALL maintain youtube_transcripts and documents.content, with equivalent browser storage. Reads SHALL resolve locally and distinguish legacy records of unknown provenance from permission to acquire new content.

#### Scenario: User imports a caption file
- **WHEN** the user confirms permission and imports valid SRT, VTT or text for a video
- **THEN** playback and learning can consume the persisted local transcript, preserving available timestamps
- **AND** reopening the video or using Document Q&A does not require credentials or caption network access

#### Scenario: Invalid or unauthorized replacement
- **WHEN** a malformed timed file is supplied or permission is declined
- **THEN** the previously stored transcript remains available unchanged

#### Scenario: Switching videos invalidates stale in-memory transcript context
- **WHEN** the user switches from Video A to Video B in the viewer or Queue Scroll
- **THEN** the Assistant context immediately clears Video A's transcript and playback position and resolves strictly against Video B

#### Scenario: Desktop InnerTube transcript fetch reads and writes SQLite cache
- **WHEN** a desktop library contains an existing SQLite transcript fetched by the former InnerTube implementation
- **THEN** the viewer reads it locally, permits an authorized file replacement and never calls the private service
