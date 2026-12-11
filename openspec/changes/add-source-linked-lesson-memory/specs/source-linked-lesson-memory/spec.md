## ADDED Requirements

### Requirement: Learner-controlled source-linked reasoning
Plethora SHALL let a learner review and explicitly save a bounded proposition and ordered reasoning steps after a successful source-backed independent transfer check. The record SHALL preserve its original lesson, exact supporting quote, source revision, and extract scope. Saving SHALL NOT grade the learner or make a model call.

#### Scenario: Save and recall reasoning
- **WHEN** a learner edits and saves a claim and at least one reasoning step
- **THEN** another lesson in the same plan can show the saved claim, steps, and supporting passage if the destination still authorizes the same current source

#### Scenario: Cross-plan reuse is an explicit opt-in
- **WHEN** the learner opens another Study Plan
- **THEN** it can show a saved claim only if that record is enabled for cross-plan use and the receiving plan has a current compatible source anchor
- **AND** the learner can revoke that access or delete the record

### Requirement: Verified point-of-use context
Plethora SHALL offer a user-initiated explanation of how a selected saved claim relates to the current lesson only after checking both source scopes and privacy policies. It SHALL disclose exactly which prior reasoning and current excerpts are sent and SHALL require fresh authorization before sending this additional payload off device. Approval for ordinary tutoring SHALL NOT authorize this payload.

#### Scenario: Use a current claim to continue a lesson
- **WHEN** the learner chooses a saved claim and authorizes a connection request for the prepared model route
- **THEN** only that claim, its steps and supporting passage, plus the current objective and authorized excerpt are included
- **AND** the result distinguishes learner notes from source text

#### Scenario: The source is changed or private
- **WHEN** a source becomes stale, is missing, is AI-excluded, or is local-only for an off-device request
- **THEN** the app withholds the ineligible content and cannot send it or silently switch providers
