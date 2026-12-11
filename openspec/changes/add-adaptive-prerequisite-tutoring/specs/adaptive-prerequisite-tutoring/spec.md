## ADDED Requirements

### Requirement: Diagnose declared Study Plan prerequisites
The existing lesson view SHALL offer a starting-point diagnostic using included, declared prerequisites, or the current topic if no suitable prerequisite exists. Source-backed plans SHALL use verified current source excerpts; explicitly model-only plans SHALL be labeled unverified. The tutor SHALL distinguish correctness from evidence in freely provided reasoning.

#### Scenario: Correct prediction with an incorrect explanation
- **WHEN** the learner chooses the right option but their explanation reveals a misconception
- **THEN** the tutor branches to the missing principle instead of crediting understanding

### Requirement: Repair a gap and check transfer
The tutor SHALL explain a detected gap before offering a distinct standalone question that tests transfer without hints. A wrong first attempt, an unclear explanation, or a correct guess alone SHALL NOT count as demonstrated understanding. The original lesson SHALL remain accessible without completing the check.

#### Scenario: A learner resolves a diagnosed gap
- **WHEN** the learner completes a fresh transfer question at the first attempt with supported reasoning
- **THEN** Plethora records demonstrated understanding as tutoring evidence, without changing formal assessment or marking the Study Plan topic complete

### Requirement: Carry evidence into later practice privately
Plethora SHALL save bounded diagnostic evidence, source identity, and unfinished check state on device for the current plan version and source revisions. New practice SHALL prioritize unresolved gaps, then unchecked prerequisites, and SHALL reject previously used prompts. Model calls SHALL be explicitly initiated and SHALL use existing endpoint, source privacy, disclosure, and cost preflight, including disclosure of any submitted reasoning.

#### Scenario: Resume a weak topic
- **WHEN** a learner returns after an unresolved gap
- **THEN** an unfinished check resumes, or a new problem prioritizes that prerequisite without sending prior written reasoning

#### Scenario: Changed plan or sources
- **WHEN** the plan revision or supporting source changes
- **THEN** outdated tutoring evidence is not used for routing or an active exercise

### Requirement: Responsive and cancellable prerequisite requests
For an adaptive starting-point check or reasoning evaluation using a configured loopback Ollama model, Plethora SHALL pin the authorized endpoint, send a compact text-only JSON request with a bounded per-request context, and make the actual model request cancellable. It SHALL NOT modify the saved chat provider settings or automatically route to a different provider. Starting-point generation SHALL require a valid prediction, distinct transfer question, and an exact verified quote when using library sources, but SHALL NOT require optional visual or hint fields.

#### Scenario: Local model has a large configured chat context
- **WHEN** the learner starts an adaptive check using loopback Ollama configured with a 128k chat context
- **THEN** the check uses a text-only streaming request with at most a 4k context and reports that it is waiting for the model rather than ending at the ordinary 75-second generation limit

#### Scenario: Learner cancels
- **WHEN** the learner cancels or leaves during an adaptive model request
- **THEN** Plethora cancels that model request without recording an attempt or sending anything to another provider

#### Scenario: Model cannot complete the check
- **WHEN** the model times out, exceeds its context or output budget, or returns invalid structured data
- **THEN** Plethora describes the kind of failure without exposing raw provider output and allows the learner to keep studying

### Requirement: Remember explicitly authorized lesson model use
Plethora SHALL remember an explicit interactive text tutoring approval on the device for the exact approved remote model, endpoint, and disclosed per-request call budget. The disclosure SHALL include lesson passages, exercise text, and written reasoning deliberately submitted for feedback. A changed destination, model, or call budget SHALL NOT inherit the approval. Document exclusions, local-only restrictions, and source revalidation remain mandatory. The student SHALL be able to forget saved approvals.

#### Scenario: Generate, explain, then revisit the lesson
- **WHEN** a student approves eligible lesson text tutoring for the disclosed remote model and later submits reasoning or resumes a lesson using that same route
- **THEN** the check proceeds without displaying the same approval again

#### Scenario: Forget approval or change models
- **WHEN** the student forgets approval or the selected model or remote endpoint changes
- **THEN** a new explicit approval is required before sending any tutoring data on that unapproved route

### Requirement: Guide the learner through the next instructional step
The active starting-point check SHALL be the primary lesson surface and SHALL not require a switch to Scoped Tutor. Plethora SHALL use the published or draft plan's supported prerequisite links to offer checkable prerequisite topics in dependency order, and retain source-scoped evidence. After transfer, Plethora SHALL recommend targeted additional practice when evidence is incomplete or identifies a gap, the next unfinished prerequisite when there is one, or return to the original lesson objective when the checkable prerequisites are demonstrated. The learner SHALL be able to return without completing the check; this flow SHALL NOT change formal grades or mark the lesson complete.

#### Scenario: Transfer uncovers a gap
- **WHEN** a variation is answered incorrectly, or a correct selection does not demonstrate reasoning
- **THEN** the learner sees an explanation and a primary action to practice the same idea with a fresh problem

#### Scenario: Transfer shows understanding
- **WHEN** independent reasoning correctly applies the prerequisite
- **THEN** the next unfinished prerequisite is offered; if none remains, the primary action returns focus to the original lesson answer

#### Scenario: Open and complete a check on a narrow phone or with the keyboard visible
- **WHEN** a learner uses a 320–390 px-wide phone viewport or the software keyboard reduces the visible height
- **THEN** the dialog remains inside the available viewport, figures and controls stay within its width, and the lesson can scroll vertically to reach each touch-sized primary action
