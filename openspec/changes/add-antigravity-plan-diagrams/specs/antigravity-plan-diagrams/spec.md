## ADDED Requirements
### Requirement: Connect an existing Antigravity plan
The desktop application SHALL let users check and connect their existing Antigravity account using the unmodified installed CLI, without importing credentials, modifying the CLI configuration, or falling back to a separate billed route.

#### Scenario: Eligible account is connected
- **WHEN** the learner clicks Connect existing plan and the official CLI reports valid Gemini plan quota
- **THEN** the diagram action is enabled without an API key.

#### Scenario: Quota or billing route cannot be confirmed
- **WHEN** there is no signed-in plan, no quota remains, or separate billing is configured
- **THEN** the application explains the problem and SHALL NOT invoke another provider.

### Requirement: Explicit text-only diagram request
The application SHALL send only the typed general-knowledge question on explicit request, use an isolated CLI session, and validate the returned SVG before displaying it.

#### Scenario: Document data or strict-local mode is active
- **WHEN** the user has a source attached or local-only AI is enabled
- **THEN** the Antigravity diagram action is unavailable and no source material is sent.

#### Scenario: A diagram request cannot finish
- **WHEN** the user cancels or the CLI times out or returns an invalid diagram
- **THEN** the draft is preserved and the app does not silently retry using a different provider.
