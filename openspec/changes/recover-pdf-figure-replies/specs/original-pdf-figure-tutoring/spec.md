## ADDED Requirements

### Requirement: Preserve usable figure summaries
Plethora SHALL display a valid bounded figure summary even if optional annotations fail validation. It SHALL render at most six individually valid and distinct marks. It MAY extract one unambiguous fenced JSON response.

#### Scenario: Invalid marker in a usable reply
- **WHEN** a reply includes a valid summary and a marker outside the selected crop
- **THEN** the summary remains visible and the invalid marker is not rendered

### Requirement: Distinguish figure reply failures
Plethora SHALL distinguish truncation, missing final output, refusal, and unexpected format where provider metadata allows, without resending the crop or silently selecting another provider.

#### Scenario: Output budget is exhausted
- **WHEN** a truncated reply cannot produce a usable explanation
- **THEN** the dialog reports the output limit rather than suggesting a clearer crop
