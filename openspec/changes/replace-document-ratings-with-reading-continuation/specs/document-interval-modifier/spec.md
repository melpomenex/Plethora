## MODIFIED Requirements

### Requirement: Per-document interval modifier
The system SHALL retain legacy interval_modifier values as inert export data only.

#### Scenario: Default modifier has no effect
- **WHEN** a migrated value is 1
- **THEN** Continue uses the calendar rule

#### Scenario: Modifier accelerates review pace
- **WHEN** a migrated value is 0.5
- **THEN** a date ten days ahead remains ten days ahead

#### Scenario: Modifier slows review pace
- **WHEN** a migrated value is 3
- **THEN** a date ten days ahead remains ten days ahead

### Requirement: Interval modifier UI control
The system SHALL retire document pacing inputs from details, header and all alternate editors and offer explicit dates instead.

#### Scenario: User adjusts interval modifier
- **WHEN** a reader opens details to change timing
- **THEN** Change date is available and no multiplier can be written

#### Scenario: Extreme value warning
- **WHEN** a stored modifier is 0.1 or 5
- **THEN** keep it for export without an active pacing warning
