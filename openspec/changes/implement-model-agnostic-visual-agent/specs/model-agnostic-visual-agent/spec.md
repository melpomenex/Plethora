## ADDED Requirements

### Requirement: Model-agnostic visual invocation and capability adaptation
Plethora SHALL support diagram generation and revision across text-only, vision-capable, tool-calling, and non-tool-calling models using the user's selected model without silently substituting a frontier or paid provider.

#### Scenario: Model without native tool calling generates and revises a diagram
- **WHEN** a model configured without native tool calling emits a `plethora-diagram` or `plethora-svg` fenced or tagged block
- **THEN** the streaming protocol parser extracts and validates it incrementally without converting ordinary `svg` or `json` code examples into diagrams.

#### Scenario: Privacy and cloud-disclosure gates are respected
- **WHEN** `strictLocalOnly` is active or cloud disclosure is declined
- **THEN** the visual agent refuses off-device calls and preserves the user's selected local execution boundary.
