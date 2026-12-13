## ADDED Requirements

### Requirement: Preserve historical interval modifiers for export
Legacy modifiers SHALL remain exportable and inert under document-interval-modifier.

#### Scenario: Import with a modifier
- **WHEN** a migrated document has a modifier of 1.5 and a manually chosen date
- **THEN** the export retains 1.5 and the chosen date stays unchanged

### Requirement: Parked count matches visible Parked documents

The Library sidebar `Parked` count SHALL use the same active search, file-type, and category filter predicates as the main document list so the displayed count agrees with the visible Parked items.

#### Scenario: Filtering by category updates Parked count to match visible items
- **WHEN** 9 documents are parked globally but 0 match the active `Finance` category filter
- **THEN** the Parked count under that filter reports `0` (matching the 0 displayed documents)

### Requirement: Schedule View opens the exact selected entity

Selecting an item in Schedule View SHALL open that exact entity by its typed identifier (`document`, `extract`, or `learning-item`), fetching future-scheduled items when not in the current due queue, and never substituting `queue[0]`.

#### Scenario: Studying a future-scheduled card from Schedule View opens that exact card
- **WHEN** the user clicks Study Now on a future-scheduled card in Schedule View
- **THEN** the Review session opens that exact card rather than the first due card in `queue[0]`

### Requirement: Suspended documents display Unsuspend and are discoverable

Documents with dedicated suspension or legacy suspended-as-dismissed state SHALL display a `Suspended` indicator, offer `Unsuspend` in context menus and bulk actions, and be discoverable via a `Suspended` Library filter. Legacy Unsuspend clears only legacy dismissal. Dedicated Unsuspend SHALL preserve any independent dismissal.

#### Scenario: Suspended document shows Unsuspend action and badge
- **WHEN** a document is suspended
- **THEN** its row/card displays a `Suspended` badge and its context menu offers `Unsuspend` instead of `Suspend`
