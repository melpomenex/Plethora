## MODIFIED Requirements

### Requirement: Provider transport is shared with the connection probe

Endpoint resolution, request-body construction, authentication header selection, and response envelope unwrapping SHALL have a single implementation shared across the connection probe, Queue ranking, Smart Feeds, and any other decision-model consumer. Adding a provider to one path SHALL NOT require a separate change to the others, and callers SHALL NOT disagree about which endpoint, model name, or credential slot a provider id resolves to.

#### Scenario: Probe and ranking agree on the endpoint
- **GIVEN** any configured decision provider
- **WHEN** its endpoint is resolved for a probe and for a ranking evaluation
- **THEN** both SHALL resolve to the same URL

#### Scenario: Smart Feeds agrees with probe and ranking on the endpoint
- **GIVEN** any configured decision provider
- **WHEN** its endpoint is resolved for a probe, a Queue ranking evaluation, or a Smart Feed evaluation
- **THEN** all three SHALL resolve to the same URL

#### Scenario: Clef's Workers AI path is resolved, not the System One path
- **GIVEN** the Clef provider and a Cloudflare account id
- **WHEN** a judgement is requested by any consumer
- **THEN** the resolved endpoint SHALL be the Workers AI `ai/run` path for the selected model
- **AND** it SHALL NOT be the System One path

#### Scenario: Wrapped REST envelopes are unwrapped on the ranking path
- **GIVEN** a provider that returns `{ "result": { "answers": { ... } } }`
- **WHEN** the ranking path parses that response
- **THEN** the answers SHALL be read from `result.answers`

#### Scenario: Wrapped REST envelopes are unwrapped across consumers
- **GIVEN** a provider that returns `{ "result": { "answers": { ... } } }`
- **WHEN** the probe, ranking path, or Smart Feeds parses that response
- **THEN** the answers SHALL be read from `result.answers`

#### Scenario: Gemini request shaping and auth header are shared
- **GIVEN** the Gemini Decisions provider
- **WHEN** a request is sent by the probe, ranking path, or Smart Feeds
- **THEN** the body SHALL place the context in `input` (string) rather than `state`
- **AND** authentication SHALL use the `x-goog-api-key` header resolved from the `gemini` keychain slot
