## Purpose
Use policy/distribution.json as a positive grant list consumed by Vite and Cargo. Resolve the OS and runtime independently. Device support, authorization and consent can only narrow grants. Bind the frontend metadata to the native target to catch stale dist directories.

## ADDED Requirements

### Requirement: Channel binding
Builds SHALL distinguish development, Linux, Windows, macOS, Android sideload, Play, App Store and web, with explicit matching store profile, OS and native runtime.

#### Scenario: Mixed build
- **WHEN** an iOS archive uses development defaults or Android metadata
- **THEN** the build stops before packaging

### Requirement: Effective permission
A denied or unknown sensitive capability SHALL remain denied across settings, search, links, tools, remote flags and IPC.

#### Scenario: Imported override
- **WHEN** a Play user imports APK installation preferences
- **THEN** installation is unavailable even via a direct command

### Requirement: Accountless core
Local reading, review, search, diagrams, imports and supported offline AI SHALL work without billing or registration. Existing users SHALL retain export and deletion access.

#### Scenario: Cloud closed
- **WHEN** a signed-in user deletes a hosted account with registration disabled
- **THEN** the client reports server failure honestly and retains local documents

### Requirement: Commerce
Public store builds SHALL reject mock purchases, test overrides and activation of unaudited commerce. Future native purchases require verified transactions, restore, pending, expiration, refund, revocation and duplicate handling.

#### Scenario: Injected billing
- **WHEN** a development flag enables Cloud on a store build
- **THEN** the build fails and cannot grant a test entitlement
