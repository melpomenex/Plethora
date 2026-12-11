## ADDED Requirements

### Requirement: Reviewable prerequisite discovery
Plethora SHALL let the learner request prerequisite suggestions for a selected topic from the existing Study Plan graph. It SHALL constrain suggestions to existing included topics and validate IDs, duplicates, cycles, and source evidence before offering to keep a link.

#### Scenario: A missing library-backed link is proposed
- **WHEN** a current verified excerpt supports a proposed prerequisite for the selected topic
- **THEN** Plethora shows the prerequisite, rationale and exact supporting quote before adding any link

#### Scenario: Model-only or unavailable sources
- **WHEN** the plan explicitly uses model knowledge only
- **THEN** suggestions are visibly unverified
- **AND** a library-backed plan without usable evidence never falls back to model-only inference

#### Scenario: Private content and invalid proposals
- **WHEN** the learner asks for discovery
- **THEN** only the eligible topic labels, selected objective and verified excerpts go to the explicitly approved route
- **AND** excluded or local-only material is not sent to a disallowed destination, no previous learner answers are sent, and invalid suggestions cannot alter the graph

### Requirement: Device-local graph adaptation
Plethora SHALL use accepted prerequisite links for starting-point routing alongside authored links, reusing valid prior checks for the same topic in other lessons. It SHALL keep this layer separate from published curriculum, orders, grades and progress.

#### Scenario: Keep, remove or invalidate a link
- **WHEN** a learner keeps a valid link
- **THEN** it survives reopening and can inform starting-point checks
- **AND** the learner can remove it without editing the original curriculum
- **AND** deleted or changed topics, stale evidence and different plan revisions cannot keep obsolete links active

#### Scenario: Evidence changes the route
- **WHEN** an eligible prerequisite was already checked in another lesson
- **THEN** the graph displays the local check status and lessons can target gaps rather than repeating demonstrated prerequisites
- **AND** the learner remains free to continue without checking
