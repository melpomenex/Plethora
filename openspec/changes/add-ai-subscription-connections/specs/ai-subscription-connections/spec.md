## ADDED Requirements

### Requirement: Subscription connections use official provider interfaces
The system SHALL use documented provider integrations for subscription entitlements and SHALL keep credentials out of the webview and synced settings.

#### Scenario: A subscription is not authorized or has no quota
- **WHEN** the selected subscription cannot serve the request
- **THEN** Plethora reports the limitation without sending the request to a different paid provider

### Requirement: Subscription settings separate chat and illustration
The system SHALL offer a single provider selector and distinguish default text generation from optional illustrations.

#### Scenario: An illustration adds value
- **WHEN** an eligible source-free turn needs a diagram and the main response does not already include one
- **THEN** only the typed question can be sent to the explicitly enabled illustration provider and a failure preserves the answer

### Requirement: Connected accounts retain remote privacy checks
Connections SHALL NOT bypass local-only or AI-excluded content rules or acquire permission to send additional data merely because sign-in succeeds.

#### Scenario: Local-only mode is enabled
- **WHEN** a connected remote provider would receive a turn
- **THEN** Plethora blocks that route before sending learner content


### Requirement: Provider-specific model discovery
The desktop picker SHALL obtain the visible model IDs and display names from the selected connected provider. It SHALL ignore catalog responses for providers that are no longer selected and SHALL NOT invent models for an ineligible account.

#### Scenario: A learner switches providers during a catalog request
- **WHEN** the learner selects a different provider while models are loading
- **THEN** only options from the newly selected provider may be selected or saved

#### Scenario: A local ChatGPT preview starts from the desktop launcher
- **WHEN** the app was explicitly packaged with the local preview capability
- **THEN** ChatGPT appears in the subscription picker without a launch-time environment variable, and sign-in still requires provider consent and the protected OS keychain


#### Scenario: ChatGPT returns a catalog with extensive metadata
- **WHEN** the signed-in account returns a normal model catalog larger than the OAuth record limit
- **THEN** Plethora accepts it within a separate bounded decoded-catalog budget, lists only visible models, and does not request sign-in again
