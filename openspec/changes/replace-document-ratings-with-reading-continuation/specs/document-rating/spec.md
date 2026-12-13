## MODIFIED Requirements

### Requirement: Document Review and Navigation
Whole documents SHALL offer ungraded continuation controls in all origins. Queue origin SHALL control advancement only.

#### Scenario: User rates a document after reading
- **WHEN** the user selects Continue later from a document in a queue
- **THEN** save the checkpoint and effective date and advance once on success without grade, haptic grade signal or recall call

### Requirement: Persistence of Scheduling Data
The system SHALL persist versioned intent independently of legacy memory and expose the committed result in Queue.

#### Scenario: Document scheduling persistence
- **WHEN** the reader chooses a date
- **THEN** the date persists with no change to reps, review timestamps, memory or observed time

#### Scenario: Document with interval modifier
- **WHEN** a migrated document has modifier 2 and the reader selects tomorrow
- **THEN** the persisted eligibility day is tomorrow

### Requirement: Tracking Reading Time
The system SHALL report only observed activity under reading-evidence independently of scheduling.

#### Scenario: Time tracking
- **WHEN** a document sits idle for an hour after opening
- **THEN** exclude the unobserved interval even when Continue later is selected

### Requirement: Rating-triggered relevance propagation
Reading actions SHALL leave grade-driven recommendation and tag caches alone. Existing real graded-item updates SHALL continue.

#### Scenario: Good/Easy rating boosts similar items
- **WHEN** a reader chooses Done or Continue
- **THEN** no positive grade or overlap boost is generated

#### Scenario: Again/Hard rating reduces similar items
- **WHEN** a reader chooses Skip or Dismiss
- **THEN** no negative grade or overlap penalty is generated

#### Scenario: Rating updates tag affinity cache
- **WHEN** a genuinely graded item is rated
- **THEN** update the in-memory tag affinity cache using the last 100 ratings, excluding reading decisions
