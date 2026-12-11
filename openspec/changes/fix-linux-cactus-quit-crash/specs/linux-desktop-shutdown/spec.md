## ADDED Requirements

### Requirement: Clean quit after probing the local vision runtime
On Linux, Plethora SHALL keep the Cactus shared library mapped for the lifetime of the process after it is opened, so native shutdown callbacks remain valid. Checking runtime availability SHALL NOT load model weights.

#### Scenario: Quit after querying Mirage status without model weights
- **WHEN** Plethora probes a bundled Cactus runtime without loading a Mirage model and the user closes the app
- **THEN** the native runtime does not crash or block normal process exit because of an unloaded Cactus callback
