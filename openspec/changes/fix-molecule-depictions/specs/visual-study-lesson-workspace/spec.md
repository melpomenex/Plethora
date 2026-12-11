## ADDED Requirements

### Requirement: Readable structures for curated molecules
Plethora SHALL render supported molecules with visible heteroatom symbols and explicit bond orders in inline and expanded illustrations using only app-owned structures.

#### Scenario: Caffeine in a saved assistant reply
- **WHEN** Plethora renders an inline caffeine illustration from an existing reply
- **THEN** its four nitrogen and two oxygen labels and explicit bonds are visible without regenerating the reply
- **AND** the expanded view displays the same structure
