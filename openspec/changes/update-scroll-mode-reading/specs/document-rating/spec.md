## MODIFIED Requirements

### Requirement: Document Review and Navigation
Whole documents SHALL offer ungraded continuation controls in all origins. Queue origin SHALL control advancement only.

#### Scenario: User rates a document after reading
- **WHEN** the user selects Continue later from a document in a queue
- **THEN** save the checkpoint and effective date and advance once on success without grade, haptic grade signal or recall call

#### Scenario: Whole document in Scroll Mode
- **WHEN** the reader chooses Continue later in Scroll Mode
- **THEN** the host owns the single action and advances once after saving, without submitting a review
