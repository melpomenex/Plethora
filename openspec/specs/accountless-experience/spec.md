# Accountless experience

## Requirements

### Requirement: Local use

Plethora SHALL offer the library, reading, annotation, learning and on-device tools from a clean local profile without registration, activation or subscription.

#### Scenario: Offline startup
- **WHEN** a user opens an installed application with networking disabled
- **THEN** the local library and learning tools are available.

### Requirement: Independent integrations

Plethora SHALL allow users to configure supported third-party model and backup providers from Settings.

#### Scenario: Optional provider credentials
- **WHEN** a user configures an integration
- **THEN** the app requests credentials and permissions for the selected provider where needed.
