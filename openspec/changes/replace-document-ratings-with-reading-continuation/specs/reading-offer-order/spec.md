## Purpose

Allocate finite automatic document slots to continuity, waiting documents and persistent importance.

## ADDED Requirements

### Requirement: Exact eligibility
The system SHALL evaluate design section 3 over full typed membership before truncation, using the inclusive instant boundary and all hard exclusions at activation.

#### Scenario: Stale preview
- **WHEN** sync moves the proposed document to tomorrow or a filter changes before activation
- **THEN** discard it, select afresh and spend no turn on it

#### Scenario: Due today but later
- **WHEN** an imported instant is one millisecond ahead
- **THEN** wait until that instant despite local day labels

### Requirement: Persistent turns
Automatic document slots SHALL use the exact R,F,P cycle, scope identity, fallback and total ordering of section 3. Priority SHALL affect Priority selection only within RFP.

#### Scenario: Equal priority
- **WHEN** two equally important documents compete on Priority
- **THEN** choose smaller ticket then unsigned canonical ID

#### Scenario: Short sessions
- **WHEN** a user takes one automatic offer per restart in one scope
- **THEN** turns continue R,F,P,R even if Resume fell back

#### Scenario: Fair only
- **WHEN** every eligible row has a temporary skip demotion
- **THEN** serve the oldest ticket on any turn without changing importance

### Requirement: Confirmed service
Only an actual foreground automatic activation SHALL consume the observed invitation, move the ticket and advance the scoped cursor once under section 3.

#### Scenario: Prefetch
- **WHEN** a preview is rendered, reordered and discarded in background
- **THEN** no durable state changes

#### Scenario: Duplicate receipt
- **WHEN** the same activation is acknowledged twice
- **THEN** exactly one new ticket and one cursor change survive restart

#### Scenario: Late consumption
- **WHEN** a device merges an offer observed before a newer Continue
- **THEN** the newer invitation remains pending

### Requirement: Bounded access
For fixed scope and serialized fresh tickets the implementation SHALL meet the section 3 bound including hidden predecessors and disclose the limits of service.

#### Scenario: Imports never stop
- **WHEN** a continuously eligible target has 19 smaller keys on one installation and new arrivals always have larger keys
- **THEN** offer it within 60 committed automatic document slots

#### Scenario: Diverted turns
- **WHEN** a second collection is used on alternate days
- **THEN** it cannot spend the first scope’s Fair turns

### Requirement: Mixed sessions
The system SHALL preserve quotas, manual order, timeboxes, stable current identity and separate graded entities as in section 3.

#### Scenario: Zero quota
- **WHEN** a mixed session assigns zero document slots
- **THEN** no document appears or consumes a turn

#### Scenario: Card after Continue
- **WHEN** a refresh and sync race with advancement to a card
- **THEN** retain the same card until explicitly acted on, without grading or skipping it
