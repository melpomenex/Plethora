## ADDED Requirements

### Requirement: Wait for slow local figure inference
On-device native Ollama figure inference SHALL use one endpoint-pinned, cancellable request with a bounded deadline of five minutes. The app SHALL distinguish waiting from receipt of explanation text without showing partial JSON. The remote request deadline SHALL remain unchanged.

#### Scenario: Local inference takes longer than the cloud deadline
- **WHEN** a reader confirms a local figure request that takes more than 85 seconds but completes before five minutes
- **THEN** Plethora keeps showing elapsed progress and renders only the validated final explanation

#### Scenario: Cancel or timeout
- **WHEN** a reader cancels, closes, or reaches the local deadline
- **THEN** Plethora cancels the request and does not render late output
