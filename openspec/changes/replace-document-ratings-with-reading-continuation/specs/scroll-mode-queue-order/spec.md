## MODIFIED Requirements

### Requirement: Scroll Mode Launch in Queue Order
The system SHALL support launching Scroll Mode using the exact sequential order and filtering of the active Reading Queue list items.

#### Scenario: User launches Scroll Mode from Queue header
- **WHEN** the user clicks the "Scroll Mode" button in the Queue header
- **THEN** the system SHALL open a Scroll Mode session populated with the visible items of the Reading Queue in their exact displayed sequence without applying variety mixing reordering.

#### Scenario: User launches Optimal Session
- **WHEN** the user clicks the "Start Optimal Session" button in the Queue header
- **THEN** the system SHALL open a Scroll Mode session using existing graded-item ordering and composition with RFP for automatic document slots. Both modes SHALL enforce document eligibility on automatic navigation.
