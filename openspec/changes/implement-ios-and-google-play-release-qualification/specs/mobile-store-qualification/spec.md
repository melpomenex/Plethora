## Purpose

Ensure the store submission decision traces to an inspected mobile artifact and verifiable release evidence.

## ADDED Requirements

### Requirement: Explicit store builds

Production builders SHALL require the designated platform, release profile, architecture, SDK, identity, version, frontend metadata, Rust features, merged configuration, plugins, permissions, resources and signing. Direct store build paths SHALL fail closed on conflicting inputs while independent APKs and desktop builds retain their own policy.

#### Scenario: Override targets development

- **WHEN** a store archive is requested with a development override or simulator destination
- **THEN** the builder rejects it before invoking signing tools

#### Scenario: Missing upload key

- **WHEN** a release bundle task runs without Play upload signing configured
- **THEN** it fails instead of substituting the debug key

### Requirement: Artifact inspection

The gate SHALL inspect the signed IPA, archive, application and extensions, Mach-O dependencies, provisioning, entitlements, privacy manifests, metadata and packaged assets on Apple. It SHALL inspect the signed AAB, merged manifest, permissions, derived APKs, native libraries, resources and billing dependencies on Android. It SHALL require structural and runtime evidence beyond text scans and avoid disclosing secrets.

#### Scenario: Prohibited install permission

- **WHEN** the decoded Play manifest declares package installation permission
- **THEN** the artifact fails qualification even when source configuration excludes the permission

#### Scenario: Missing inspection tool

- **WHEN** a required platform tool or device is unavailable
- **THEN** the incomplete check blocks qualification with an actionable reason

### Requirement: Evidence identity and completeness

JSON and readable reports SHALL include commit, channel, build configuration, artifact SHA-256, tool versions, policy version, named checks, references, test results, blockers and manual steps. Results SHALL distinguish PASS, FAIL, UNVERIFIED, NOT_APPLICABLE and MANUAL_REVIEW_REQUIRED. Missing, stale, malformed or mismatched evidence SHALL never authorize release.

#### Scenario: Replay

- **WHEN** a prior report references another commit, target, policy or artifact
- **THEN** the release decision rejects it

#### Scenario: Missing evidence

- **WHEN** only a platform and profile are supplied
- **THEN** readiness remains unverified without claims about compliance, encryption or deletion

### Requirement: User and reviewer verification

Release owners SHALL record source, dependency, native command, security, migration, privacy, functionality, accessibility and physical device results for each candidate. Submission drafts SHALL match actual availability, disclosures, review access, permissions and metadata and distinguish technical validation from review approval.

#### Scenario: Simulator-only coverage

- **WHEN** UI checks pass on a simulator without required phone or tablet results
- **THEN** physical qualification remains open and submission is blocked

#### Scenario: Validation without review

- **WHEN** an upload validation succeeds
- **THEN** no App Review or Play approval is inferred
