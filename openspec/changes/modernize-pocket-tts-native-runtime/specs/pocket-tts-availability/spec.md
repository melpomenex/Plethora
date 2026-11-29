## MODIFIED Requirements

### Requirement: Clear availability error in settings UI

When Pocket TTS is unavailable, Settings SHALL display the runtime status, indicate whether the app can provision the pinned native artifact, and show an applicable recovery action.

#### Scenario: Missing module shown in settings

- **WHEN** the legacy launcher is missing the Python module and the desktop supports the pinned native release
- **THEN** Settings offers native install or repair

#### Scenario: Operating system is unsupported

- **WHEN** the app has no supported Pocket TTS artifact for the target
- **THEN** Settings indicates current unavailability and presents existing compatible speech providers
