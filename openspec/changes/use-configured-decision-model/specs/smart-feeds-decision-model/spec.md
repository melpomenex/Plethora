## Purpose

Ensures Smart Feeds adjudicates articles, reports capabilities, and renders runtime controls using the user's globally configured decision model across local, on-device, and cloud providers rather than hardcoding Laya Classic on port 8000.

## ADDED Requirements

### Requirement: Smart Feeds uses the user's configured decision model

When a Smart Feed escalates an article beyond fast local filtering, the system SHALL adjudicate that article using the decision model configured in the user's Settings (`decisionModelProviderId` and its associated endpoint, model, Cloudflare account ID, timeout, and remote opt-in), across all supported providers: local/on-device (`laya`, `laya-vega`, `qwen-rerank`, `local-decision-engine`) and remote (`jev`, `clef`, `openrouter-decisions`, `openai-decisions`, `gemini-decisions`). When a specific decision model is configured, the system SHALL NOT silently substitute an unrelated local Laya Classic server on port 8000.

#### Scenario: User configures local Qwen for Smart Feeds
- **GIVEN** the user's configured decision model is `qwen-rerank` and the managed Qwen server is running
- **AND** a Smart Feed uses `intelligent_local` mode
- **WHEN** Smart Feeds evaluates escalated articles
- **THEN** adjudication SHALL invoke the managed Qwen rerank runtime
- **AND** it SHALL NOT attempt to connect to `http://127.0.0.1:8000/v1/systemone`

#### Scenario: User configures Laya Vega for Smart Feeds
- **GIVEN** the user's configured decision model is `laya-vega` and the managed Vega server is running
- **AND** a Smart Feed uses `intelligent_local` mode
- **WHEN** Smart Feeds evaluates escalated articles
- **THEN** adjudication SHALL target the Vega endpoint with its managed ephemeral bearer key and model `"vega"`

#### Scenario: User configures a cloud decision model for Smart Feeds
- **GIVEN** the user's configured decision model is a remote provider (`jev`, `clef`, `openrouter-decisions`, `openai-decisions`, or `gemini-decisions`)
- **AND** remote decision models are opted in, strict local-only mode is disabled, and the Smart Feed has `cloud_consent_granted` enabled
- **WHEN** Smart Feeds evaluates escalated articles in `cloud` or `hybrid` mode
- **THEN** adjudication SHALL call the configured remote decision model using its provider-specific endpoint, request body shape, and OS keychain credential

#### Scenario: User configures no decision model or spine
- **GIVEN** the user's configured decision model is `none` or `spine`
- **WHEN** a Smart Feed uses `intelligent_local`, `hybrid`, or `cloud` mode
- **THEN** Smart Feeds SHALL fall back to the existing AI/Ollama provider path or non-destructive fast-local fallback

### Requirement: Qwen rerank scores map deterministically to Smart Feed decisions

When `qwen-rerank` adjudicates Smart Feed articles, the system SHALL respect Qwen's per-call candidate limit and serialize calls through the managed Qwen runtime, mapping each returned `[0.0, 1.0]` relevance score into `INCLUDE`, `UNCERTAIN`, or `EXCLUDE` using the Smart Feed's `curation_strictness` and `minimum_relevance` thresholds.

#### Scenario: Qwen score exceeds include threshold
- **GIVEN** a Smart Feed with `balanced` strictness and `qwen-rerank` active
- **WHEN** Qwen returns a calibrated relevance score at or above the include threshold
- **THEN** the article SHALL be classified as `INCLUDE` with that score and Qwen-attributed evidence/reason

#### Scenario: Qwen batch is unavailable or fails
- **GIVEN** `qwen-rerank` is selected but the managed Qwen runtime is stopped or returns an error
- **WHEN** Smart Feeds evaluates escalated articles
- **THEN** articles SHALL fall back non-destructively (never mapped to `EXCLUDE` solely because the provider failed) and SHALL report an error message naming Qwen rather than Laya

### Requirement: Privacy, remote opt-in, and keychain credentials are enforced

Smart Feeds SHALL resolve remote decision model credentials exclusively from the OS keychain at call time and SHALL NEVER transmit article data to a remote decision model when `strict_local_only` is true, when `allowRemoteDecisionModel` is false, or when the Smart Feed lacks `cloud_consent_granted`.

#### Scenario: Remote decision model selected but feed is intelligent_local
- **GIVEN** the user's configured decision model is a remote provider such as `jev` or `clef`
- **AND** a Smart Feed is set to `intelligent_local` mode
- **WHEN** Smart Feeds evaluates the feed
- **THEN** the system SHALL NOT contact the remote provider for that feed
- **AND** it SHALL preserve local-only execution and explain that a local decision model is required for `intelligent_local` mode

#### Scenario: Remote opt-in or feed consent missing
- **GIVEN** a remote decision model is configured and a Smart Feed uses `cloud` or `hybrid` mode
- **WHEN** `allowRemoteDecisionModel` is false, `strict_local_only` is true, or `cloud_consent_granted` is false
- **THEN** no outbound request SHALL be sent to the remote decision provider

### Requirement: Diagnostics, errors, and UI controls reflect the active decision model

Decision reasons, evidence tags, diagnostic `model_id`, error badges, capabilities payloads, and Smart Feeds UI controls SHALL identify the active configured decision model rather than hardcoding `"Laya"` or port 8000.

#### Scenario: Provider unavailable error names the configured model
- **GIVEN** the user configured `qwen-rerank`, `laya-vega`, `jev`, or `clef`
- **WHEN** that endpoint is unavailable during Smart Feed evaluation
- **THEN** the article error badge and diagnostics SHALL name that configured model and endpoint (not `Laya endpoint unavailable at http://127.0.0.1:8000`)

#### Scenario: Capabilities reflect configured decision models
- **GIVEN** the user has configured `qwen-rerank` or `jev`
- **WHEN** the UI requests Smart Feed capabilities
- **THEN** the reported local or cloud model label and availability SHALL reflect the configured provider rather than defaulting to `Laya (typed-decisions)`

#### Scenario: Quick control manages the selected local runtime
- **GIVEN** the user has selected `laya`, `laya-vega`, or `qwen-rerank`
- **WHEN** the Smart Feeds decision model control renders
- **THEN** it SHALL display the running/stopped status and start/stop actions for that specific managed runtime variant

### Requirement: Switching decision models invalidates cached non-override Smart Feed decisions

When the user changes their configured decision model provider or model, previously cached non-override Smart Feed decisions produced by a different model SHALL be treated as stale on re-evaluation so new decisions reflect the active model.

#### Scenario: Re-evaluating after switching from Laya to Qwen
- **GIVEN** an article has a cached non-override Smart Feed decision produced by `laya` (`typed-decisions`)
- **WHEN** the user switches their decision model to `qwen-rerank` and evaluates the Smart Feed
- **THEN** the article SHALL be re-evaluated with Qwen
- **AND** user-override decisions SHALL remain preserved
