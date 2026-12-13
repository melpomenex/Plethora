## Purpose

Preserve document intent through interrupted local writes, concurrent replicas, upgrades and recovery.

## ADDED Requirements

### Requirement: One durable command boundary
All writers in the audit inventories SHALL use the typed validation and transaction in design section 5 or reject obsolete writes before mutation.

#### Scenario: Duplicate commit
- **WHEN** an offline command is retried after its response was lost
- **THEN** return the original receipt, without a duplicate event, phase change or second advancement

#### Scenario: Identity mismatch
- **WHEN** an operation ID is reused with different data or the generation was deleted
- **THEN** reject without mutation

#### Scenario: Partial bulk
- **WHEN** one entry has stale heads
- **THEN** report its conflict, commit valid entries once and expose per-row undo

### Requirement: Replica convergence
The system SHALL implement causal maxima, conflict indicators, token-specific consumption and merge rules of section 5, including durable pending dependencies.

#### Scenario: Race
- **WHEN** a manual Friday date competes with an offline ordinary Continue and Done competes with Restore
- **THEN** retain Friday and Done in every delivery order, show conflicts and permit explicit resolution

#### Scenario: Missing source
- **WHEN** a decision arrives before its parent
- **THEN** persist pending across restart, bind on canonical resolution and reject obsolete generations

### Requirement: Guarded compensation
Undo SHALL implement section 5 across restart, synchronization, nullable dates and unrelated changes.

#### Scenario: Null date
- **WHEN** undo follows a first Continue and subsequent annotation
- **THEN** restore null without removing activity, position, annotation or display receipt

#### Scenario: Later intent
- **WHEN** another device has already changed the same field
- **THEN** report stale Undo without overwriting it

### Requirement: Generation cutover
All platforms SHALL follow the Migration Plan in design.md, fencing legacy writers and preserving raw data, snapshots and eligibility counts.

#### Scenario: Malformed historical data
- **WHEN** a migration restarts halfway through mixed timestamp, null and invalid inputs
- **THEN** match uninterrupted results, show ambiguous rows for repair and preserve valid future instants

#### Scenario: Old replica
- **WHEN** a migrated owner receives old full-row, bootstrap, assistant grade or automatic recovery writes
- **THEN** reject obsolete mutations and retain unsent independent work for upgrade

#### Scenario: Rollback
- **WHEN** post-cutover writes exist
- **THEN** preserve epoch and log, prove isolated recovery without legacy write access

### Requirement: Release qualification
The implementation SHALL satisfy the automation, performance, regression and controlled evaluation gates in verification.md before general release.

#### Scenario: Missing evidence
- **WHEN** only a synthetic trial or a single platform passes
- **THEN** withhold rollout and record the missing gate
