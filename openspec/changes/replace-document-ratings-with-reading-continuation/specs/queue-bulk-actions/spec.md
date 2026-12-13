## MODIFIED Requirements

### Requirement: Bulk postpone offers fixed and smart modes
The Bulk Postpone action SHALL offer fixed shifts of +1, +3, +7, and +30 days, which
add that exact number of days to each selected item's due date (for documents use the later of today and the due calendar day), and a Smart Postpone
mode, which SHALL apply the existing non-document per-item algorithm-weighted interval scaling used
by the single-item smart postpone path rather than a uniform shift. Smart mode SHALL report documents skipped. Extract actions SHALL never shift parent documents.

#### Scenario: Fixed shift adds the same number of days
- **WHEN** 12 items with varying future due dates are selected and the user chooses +7 days
- **THEN** each item's due date SHALL advance by exactly 7 days

#### Scenario: Smart postpone varies by item state
- **WHEN** two selected graded items have different intervals and priorities and the user chooses Smart Postpone
- **THEN** each item SHALL receive the interval increase its own state and priority produce, and the two increases MAY differ

### Requirement: Bulk lifecycle transitions extracts and documents
The Bulk Lifecycle action SHALL expose three transitions: Done, which graduates the item
out of the active queue; Dismiss, which hides it from the queue without deleting it; and
Forget for non-document targets only, which resets the item's memory state so it is treated as new. Forget SHALL be
confirmed before dispatch because it discards scheduling history. Document Done SHALL set the done flag, Dismiss SHALL set dismissal and Forget SHALL report unsupported.

#### Scenario: Done graduates the selection
- **WHEN** 12 items are selected and transitioned to Done
- **THEN** those items SHALL NOT appear in the active review queue

#### Scenario: Forget resets memory state after confirmation
- **WHEN** the user chooses Forget for 12 supported non-document items and confirms
- **THEN** each item's memory state SHALL be reset to its new-item baseline

#### Scenario: Forget is abortable
- **WHEN** the user chooses Forget and declines the confirmation
- **THEN** no item SHALL be modified
