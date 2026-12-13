## Purpose

Protect local content, credentials and health records across native, browser and automated processing boundaries.

## ADDED Requirements

### Requirement: Recipient and purpose authorization
Every off-device AI transport SHALL check current local-only and document restrictions and explicit permission before content leaves, including retries, background jobs and native IPC. Grants SHALL bind the local profile or account, service, origin, downstream processors, purpose, data categories and disclosure revision. Records SHALL include grant time and support revocation. Disclosures SHALL state what leaves, who receives it, purpose, third-party involvement, retention and training uncertainty and local alternatives. Billing consent SHALL remain separate.

#### Scenario: Equivalent requests
- **WHEN** two concurrent requests share the same scope and the user approves
- **THEN** a single prompt suffices for both and subsequent equivalent requests after restart

#### Scenario: Routing change
- **WHEN** a new model changes processors, a gateway origin changes, or a synchronized setting selects another provider
- **THEN** a previous grant cannot authorize that dispatch and no credentials go to an unrelated origin

#### Scenario: Legacy or missing permission
- **WHEN** the presenter is absent and the only stored acceptance identifies a provider class
- **THEN** the client denies dispatch without sending content

#### Scenario: Revoked pending work
- **WHEN** permission is revoked, a request is cancelled, or a document becomes local-only while authorization is pending
- **THEN** the request cannot send content and late approval cannot restore revoked authority

#### Scenario: Local inference
- **WHEN** the user enables strict local-only and an on-device engine fails
- **THEN** no cloud fallback, external tool or remote endpoint receives content

### Requirement: Secret custody and removal
Native clients SHALL protect AI, account, OAuth, health, synchronization, model and store secrets with platform security, including iOS Keychain and Android Keystore-backed protection. Clients SHALL prevent disclosure through logs, errors, prompts, diagnostics, ordinary sync, exports, localStorage, configuration or backups. Credentials SHALL be scoped to the intended recipient and removed on applicable disconnect, deletion, sign-out and revocation.

#### Scenario: Interrupted migration
- **WHEN** a protected write or read-back fails
- **THEN** the client preserves the source, avoids overwriting existing protected material and refuses insecure fallback

#### Scenario: Unexpected redirect
- **WHEN** an authenticated gateway redirects to an unrelated origin
- **THEN** neither a secret nor the protected body is forwarded to that origin

### Requirement: Untrusted content isolation
The application SHALL constrain navigation and privileged IPC to authorized contexts, sanitize or isolate imports, validate diagram data and bound rendering cost. It SHALL reject unauthorized tool calls and active content while retaining declarative mobile visualizations.

#### Scenario: Dangerous diagram
- **WHEN** generated content contains scripting, event attributes, unsafe schemes, remote resources or excessive complexity
- **THEN** the renderer removes or rejects the unsafe content before insertion and no privileged operation occurs

#### Scenario: Remote or imported content
- **WHEN** an imported article, external page, EPUB, embedded frame or generated lesson requests IPC, tools or secrets
- **THEN** the request has no inherited privilege and tool authorization is independently checked

### Requirement: Health isolation
Initial iOS store builds SHALL exclude HealthKit linkage, permissions, entitlement, native access and connection actions while preserving the manual sleep workflow. Health records SHALL remain outside general AI, indexing, sync, backup, telemetry, advertising, unrelated exports and unrelated analytics. Health insights SHALL avoid diagnostic claims.

#### Scenario: Existing connection after upgrade
- **WHEN** an old profile contains Apple Health state and the distribution disables the connector
- **THEN** automatic and direct sync remain blocked and existing local data and manual tracking remain accessible

#### Scenario: Health data protection
- **WHEN** a marked health fixture is present during ordinary sync, AI context assembly, export, backup or indexing
- **THEN** no marked record enters these outputs

### Requirement: Release privacy evidence
Generated permissions SHALL be deterministic, unique, contextual and limited to enabled features. Release checks SHALL reconcile app and SDK manifests, required reasons, tracking, actual collection and retention, privacy policy, Privacy Center and store disclosures.

#### Scenario: Repeat generation and denial
- **WHEN** iOS overrides run twice and microphone access is denied on device
- **THEN** only one accurate microphone key exists and unrelated reading works

#### Scenario: Incomplete release evidence
- **WHEN** a linked SDK, backend retention rule or required reason lacks verification
- **THEN** qualification records the gap and cannot report a privacy pass
