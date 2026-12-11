## ADDED Requirements

### Requirement: Schedule delayed practice from actual learning evidence
Plethora SHALL schedule one device-local review per checked idea in the current Study Plan version. A gap or uncertain response SHALL be due after one day, and a newly demonstrated idea after three days. Repeated immediate checks SHALL NOT keep postponing a review. A successful delayed review SHALL extend its interval to 3, 7, 14, then 30 days; an unsupported or unclear response SHALL reset the interval to one day. Changed topic or source evidence SHALL NOT silently inherit stale questions. No review result SHALL alter formal grades or completion.

#### Scenario: Gap returns without a manual reminder
- **WHEN** a learner leaves a starting-point check with a gap and later returns after the review becomes due
- **THEN** the Study Plan offers mixed review without changing topic completion or making a background model request

### Requirement: Review mixed ideas without revealing the method
The queue SHALL expose the count due, not a concept hint. Each problem SHALL be an open-ended scenario without the assigned idea or a supplied answer. Plethora SHALL reject known verbatim duplicates and explicit topic-name cues. It SHALL require a submitted explanation and feedback grounded in that answer before awarding a longer interval, and reveal the topic only afterward.

#### Scenario: Learner leaves while answering
- **WHEN** the learner reopens the plan before submitting their response
- **THEN** the saved problem can resume without another generation request, while the unsent answer is not stored

### Requirement: Revalidate current source permissions on every model call
Questions backed by the library SHALL require an exact supporting quote. Plethora SHALL recheck sources and privacy before generation and before sending a submitted answer; model-only review SHALL be clearly unverified. Only user-triggered model calls using the existing endpoint/consent gates are allowed.

#### Scenario: Source becomes local-only before submitting
- **WHEN** library-backed work was originally approved for a remote model and the source is later marked local-only or excluded
- **THEN** it sends no answer to that model and does not advance the schedule
