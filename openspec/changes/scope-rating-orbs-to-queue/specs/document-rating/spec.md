## MODIFIED Requirements

### Requirement: Document Review and Navigation
Whole documents SHALL offer ungraded continuation controls in all origins. Queue origin SHALL control advancement only.

#### Scenario: User rates a document after reading
- **WHEN** the user selects Continue later from a document in a queue
- **THEN** save the checkpoint and effective date and advance once on success without grade, haptic grade signal or recall call

## ADDED Requirements

### Requirement: Reader navigation origin
The document-viewer tab SHALL carry an open-origin signal indicating whether the document was opened from the library/Documents context or from the queue-review context. The viewer SHALL use this signal to advance only after a committed queue decision.

#### Scenario: Origin is carried when opening from Documents
- **WHEN** the user opens a document from the Documents view
- **THEN** the resulting document-viewer tab SHALL be marked as opened from the library/documents context

#### Scenario: Origin is carried when opening from the Queue
- **WHEN** the user opens a document from the Queue view
- **THEN** the resulting document-viewer tab SHALL be marked as opened from the queue context

#### Scenario: Origin signal is forwarded to the viewer
- **WHEN** a document-viewer tab created with an origin signal is rendered through the viewer wrapper
- **THEN** the origin signal SHALL reach the underlying viewer component and SHALL NOT be dropped
