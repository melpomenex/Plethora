## MODIFIED Requirements

### Requirement: Single-item postpone uses algorithm-aware computation
For non-document graded items the queue context menu "Postpone" action SHALL compute the new interval using the postpone engine instead of adding a fixed number of days. The context menu SHALL show the computed increase and allow the user to confirm or cancel.

#### Scenario: Context menu shows computed postpone result
- **WHEN** a user right-clicks a learning item in the queue and selects "Postpone"
- **THEN** a dialog SHALL show the computed new interval (e.g., "Postpone by 30 days? New interval: 60 days") with Confirm and Cancel buttons

#### Scenario: Postpone document from queue
- **WHEN** a user right-clicks a document in the queue and selects "Postpone"
- **THEN** the system SHALL open the date picker with the current gate and confirm the selected date without topic calculations

### Requirement: Postpone-all action postpones eligible items in batch
The queue toolbar SHALL include a "Postpone All" button that postpones all eligible items (learning items and only those whole documents with a separately confirmed fixed shift) in the current queue view. The system SHALL show a confirmation dialog with the count of items to be postponed before executing.

#### Scenario: Postpone-all with confirmation
- **WHEN** a user clicks "Postpone All" with 25 eligible items in the queue
- **THEN** a dialog SHALL show "Postpone 25 items?" with Confirm and Cancel buttons

#### Scenario: Postpone-all skips ineligible items
- **WHEN** a user clicks "Postpone All" with 40 items in the queue, 15 of which pass eligibility checks
- **THEN** the dialog SHALL show "Postpone 25 items?" (40 total minus 15 skipped) and upon confirmation, only the 25 eligible items SHALL have their intervals increased

#### Scenario: Postpone-all with empty queue
- **WHEN** a user clicks "Postpone All" with no items in the queue
- **THEN** the action SHALL be disabled or show a message "No items to postpone"

### Requirement: Postpone settings are configurable in the learning settings panel
The learning settings page SHALL include a "Postpone" section with controls for: auto-postpone toggle, simple mode toggle, randomization toggle, item increase percentages, min/max increase limits, eligibility thresholds, and floor/cap values. Retired document-only parameters SHALL be hidden. All remaining controls SHALL include labels and tooltips explaining what each parameter does.

#### Scenario: Settings panel displays all postpone parameters
- **WHEN** a user navigates to Settings > Learning > Postpone
- **THEN** all active postpone parameters SHALL be displayed with their current values and the ability to modify them

#### Scenario: Settings are validated before saving
- **WHEN** a user sets itemMinIncrease greater than itemMaxIncrease
- **THEN** the system SHALL show a validation error and SHALL NOT save the invalid configuration
