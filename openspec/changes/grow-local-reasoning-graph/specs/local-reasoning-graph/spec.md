## ADDED Requirements

### Requirement: Explicit automatic growth
Plethora SHALL offer a per-plan, disabled-by-default option to retain a source proposition and a short literal learner explanation after a successful, independently reasoned, library-backed answer. It SHALL verify the source scope used for grading and SHALL NOT keep raw transcripts, guesses, misconceptions, or model-only claims. Capture SHALL NOT call a model, change grades, or synchronize records.

#### Scenario: A supported answer grows the local graph
- **WHEN** a learner opts in and demonstrates supported reasoning on a source-backed transfer or independent practice
- **THEN** the local store gains a source proposition and its associated literal reasoning evidence
- **AND** previous evidence or another plan is not implicitly opted in

#### Scenario: Stop collection or revoke reuse
- **WHEN** a learner turns off collection or deletes the plan's automatically captured entries
- **THEN** new checks cannot grow that plan's graph until re-enabled, or the collected evidence is deleted respectively
- **AND** manually saved records are left intact
- **AND** cross-plan visibility still requires separate permission and an authorized current source

### Requirement: Grounded graph projection
Plethora SHALL project locally verified reasoning into a browsable directed graph that merges identical proposition and premise text, preserves source-backed evidence for each edge, and skips self-links or paths that form cycles. It SHALL NOT infer logical dependencies from co-occurrence or from semantically similar wording.

#### Scenario: Reuse earlier reasoning in an eligible lesson
- **WHEN** a later lesson has an authorized, current source matching stored evidence
- **THEN** the graph shows the relevant premise, proposition, source passage and originating lesson
- **AND** a selected record can be used through the existing explicitly confirmed model connection flow
- **AND** independent practice does not display graph evidence while an answer is still open
