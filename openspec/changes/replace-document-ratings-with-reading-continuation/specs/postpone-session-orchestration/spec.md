## MODIFIED Requirements

### Requirement: Candidate detection uses persisted scheduling data and explicit scope
The system SHALL derive candidates from persisted scheduling data for the active collection at session start, independently of visible rows, search, filters, or cached Queue and Document state. A scheduled item is overdue only when its valid due calendar date in the user's local timezone is strictly earlier than the local current date. Date-only values SHALL be interpreted as local calendar dates. Missing or invalid dates, unscheduled new items, suspended learning items, all whole documents including active overdue ones, dismissed extracts, and inactive or deleted records SHALL NOT be postponed. Ineligible overdue records that can be identified SHALL be reported with a skip reason.

#### Scenario: New and future items are not overdue
- **WHEN** a new item has no due date, or a scheduled item is due today or later in the user's local timezone
- **THEN** neither item is selected for postponement

#### Scenario: Inactive overdue items are excluded
- **WHEN** overdue records are suspended, archived, dismissed, inactive, or deleted
- **THEN** they are not mutated, and any persisted record reported as skipped includes its reason

#### Scenario: Filtered Queue does not limit candidates
- **WHEN** only a subset of overdue rows is visible because of a Queue filter or search
- **THEN** detection still considers the full active-collection persisted candidate population

#### Scenario: Collection scope is respected
- **WHEN** more than one collection has overdue items
- **THEN** only items in the collection active when the session-start operation begins are considered

### Requirement: Automatic execution is type-aware, bounded, and idempotent
The system SHALL plan future due dates for eligible learning items and supported scheduled extracts only. Whole documents SHALL be excluded at plan and execution, including stale plans. Every successful target date SHALL be later than the user's current local date. Planning SHALL distribute postponed items across the next 30 calendar days, accounting for already scheduled workload and using a stable tie-break so a backlog is not placed on one day. Execution SHALL apply a coherent type-aware batch with per-item outcomes, and a repeated or concurrent execution SHALL NOT move an item that has already received a future date. An entity type that cannot be safely scheduled or synchronized SHALL be reported as skipped with its reason.

#### Scenario: Old overdue items are recovered into the future
- **WHEN** an eligible item has a historical due date far earlier than today
- **THEN** its applied due date is in the future relative to today, regardless of whether adding its calculated interval to the historical date would still leave it overdue

#### Scenario: Backlog is distributed
- **WHEN** 49 eligible overdue items are processed and the next 30 days have no existing workload
- **THEN** all 49 receive future dates distributed across multiple days in the 30-day window rather than all being assigned to tomorrow

#### Scenario: Concurrent or repeated request
- **WHEN** two session-start requests overlap or the same request is retried after a partial item failure
- **THEN** successfully updated items are not postponed a second time, and remaining failures are reported accurately

#### Scenario: Unsupported scheduled entity
- **WHEN** an overdue scheduled entity lacks a safe type-specific persistence or synchronization path
- **THEN** it remains unchanged and is counted as skipped with an explicit reason
