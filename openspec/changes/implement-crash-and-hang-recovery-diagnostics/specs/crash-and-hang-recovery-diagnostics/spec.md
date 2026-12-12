## ADDED Requirements

### Requirement: Session lifecycle tracking and unclean exit classification
The diagnostics system SHALL persist a session record at startup and distinguish clean shutdown, unexpected termination, recorded panic, frontend fatal error, recorded hang, and unknown termination without mislabeling every unclean exit as a crash.

#### Scenario: Previous session ended without a clean marker
- **WHEN** Plethora launches and finds a prior active session without a clean shutdown marker
- **THEN** the diagnostics system SHALL continue to classify and record that session for local inspection and export
- **AND** an unexpected termination, unknown termination, or recorded hang alone SHALL NOT surface a startup notification

### Requirement: Incident recording with pre-incident chronological timeline
Upon detecting a hang, panic, fatal error, or severe degradation, the backend SHALL persist an `IncidentRecord` containing up to 120 seconds of preceding bounded events, active tasks, pending IPC, metrics, and explicit uncertainty metadata.

#### Scenario: Incident captures 120s pre-incident timeline
- **WHEN** a sustained hang is detected after 120 seconds of media and database events
- **THEN** the persisted incident contains a chronological timeline of those preceding sanitized events

### Requirement: Non-repeating previous-session notification
The application SHALL show a dismissible startup notification only for an unacknowledged recorded native panic or frontend fatal error, offering View incident, Export diagnostics, and Dismiss without blocking access to the app.

#### Scenario: User dismisses a confirmed error notice
- **WHEN** the learner dismisses the previous-session notification
- **THEN** the session SHALL be acknowledged and that notification SHALL NOT reappear
