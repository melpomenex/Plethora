## ADDED Requirements

### Requirement: Document offer eligibility
Every queue SHALL use reading-offer-order for automatic document slots. New participating documents without a gate SHALL be immediately eligible. Learning items retain their own scheduler.

#### Scenario: Queue excludes future-dated documents by default
- **GIVEN** a document has a future gate or active skip
- **WHEN** the default queue view is loaded
- **THEN** the document SHALL NOT appear in the queue
- **AND** the document SHALL only appear in the queue when both boundaries have elapsed
- **AND** the user MAY opt-in to seeing future-dated documents via a "All Items" filter

### Requirement: Cross-Platform Queue Parity
The queue scheduling behavior MUST be identical across all platforms (Tauri desktop app, PWA, Webapp) to ensure consistent user experience regardless of access method.

#### Scenario: Tauri and Webapp show identical queue order
- **GIVEN** the same user account with identical document library, time, local phase, session history and filters
- **WHEN** the user opens the queue in the Tauri desktop app
- **AND** the user opens the queue in the webapp (or PWA)
- **THEN** the queue order SHALL be identical
- **AND** due documents SHALL appear in the same sequence
- **AND** document counts SHALL match

#### Scenario: Mobile Scroll Mode preserves mixed scheduling
- **GIVEN** the user is accessing the application on a mobile device via PWA
- **WHEN** the user enters Scroll Mode
- **THEN** the document cycle order SHALL follow reading-offer-order for automatic slots
- **AND** flashcard interleave SHALL respect FSRS due dates for learning items
- **AND** the mobile experience SHALL match the desktop Scroll Mode behavior

### Requirement: Queue Performance at Scale
The queue system MUST maintain responsive performance even with large document libraries (1000+ documents) by leveraging database indexing and compact metadata.

#### Scenario: Queue loads quickly with large library
- **GIVEN** a user has 1000+ documents in their library
- **WHEN** the user loads the queue
- **THEN** the queue SHALL load within 2 seconds
- **AND** the query SHALL use a database index on the effective release instant
- **AND** the application SHALL paginate display rows only after selection
