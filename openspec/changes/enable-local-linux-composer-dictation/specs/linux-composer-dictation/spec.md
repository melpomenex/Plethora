## ADDED Requirements

### Requirement: Local Linux composer dictation
Plethora SHALL support Linux AppImage composer dictation when a local PipeWire capture utility, the bundled Whisper runtime, and installed language-compatible model are available.

#### Scenario: Dictate to the current field
- **WHEN** the user selects Dictate, speaks, and stops
- **THEN** the app recognizes the capture on-device and inserts only a final transcript into the unchanged originating draft
- **AND** it neither submits the draft nor downloads a model or contacts a cloud service

#### Scenario: Missing local prerequisite
- **WHEN** no supported local capture service, runtime or installed language-compatible model is available
- **THEN** Plethora gives a reason and leaves typing available without silent fallback

#### Scenario: Capture and cancellation are bounded
- **WHEN** dictation reaches its audio duration or decoding limit, is cancelled, or changes field
- **THEN** Plethora stops the applicable background process and does not insert late results
- **AND** raw microphone audio is bounded, temporary, and not saved as a recording
