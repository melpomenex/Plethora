## ADDED Requirements

### Requirement: End-to-end learning analytics regression and performance suite
Plethora SHALL include automated tests verifying session lifecycle persistence (including the 30-minute 8m34s / 12m51s 6-card / 8m35s fixture), modality-aware time accounting, overlap deduplication, statistical correctness, UI filtering/drill-down, and acceptable query/ingestion performance.

#### Scenario: 30-minute observed session fixture passes end-to-end
- **WHEN** the 30-minute guided session fixture (8m34s first activity, 12m51s review with 6 cards, 8m35s final activity) is executed, persisted, dismissed, and queried in Analytics
- **THEN** total active learning time equals 1800 seconds, 6 cards are counted once globally and once in the session, and the Session Detail report displays all three activities and completion reasons accurately
