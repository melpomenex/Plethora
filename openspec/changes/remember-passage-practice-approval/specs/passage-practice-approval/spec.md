## ADDED Requirements

### Requirement: Remember explicit passage-practice approval
Passage practice SHALL let readers remember a confirmed approval for the same model configuration, endpoint, transfer scope, and execution limits on this device. It SHALL NOT authorize any other workflow.

#### Scenario: First use and repeat use
- **WHEN** the learner confirms the required disclosures and elects to remember approval
- **THEN** the app stores only an approval fingerprint, not any selection, document title, or credential
- **AND** the next explicit Generate action can use the same authorized scope without showing the confirmation again

#### Scenario: Scope changed or approval revoked
- **WHEN** the active model, endpoint, approval scope, or execution limits change, or the learner forgets the saved approval
- **THEN** the app requests fresh approval before sending any applicable data or incurring provider charges

#### Scenario: Privacy denial or cancellation
- **WHEN** the selected document is AI-excluded, the destination violates a local-only rule, or required approval is denied or cancelled
- **THEN** no generation occurs, regardless of the saved approval
