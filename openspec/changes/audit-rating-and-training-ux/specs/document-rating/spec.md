## MODIFIED Requirements

### Requirement: Document Review and Navigation
Whole documents SHALL offer ungraded continuation controls in all origins. Queue origin SHALL control advancement only.

#### Scenario: User rates a document after reading
- **WHEN** the user selects Continue later from a document in a queue
- **THEN** save the checkpoint and effective date and advance once on success without grade, haptic grade signal or recall call

#### Scenario: Accessible controls on a narrow viewport
- **WHEN** a reader navigates with the keyboard or by touch
- **THEN** show the effective availability date, logical focus order and a visible focus ring and ignore numeric grading keys
