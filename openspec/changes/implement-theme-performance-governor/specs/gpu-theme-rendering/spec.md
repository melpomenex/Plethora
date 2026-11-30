## MODIFIED Requirements

### Requirement: Battery-aware and mobile quality tiers
The system SHALL apply tiered frame budgets — fps, render scale and density — governed by the Performance Governor preset (`off`, `battery-saver`, `low`, `balanced`, `high`, `ultra`, `auto`) and device/battery state, with mobile tiers substantially more conservative than desktop, and native mobile keeping animated themes default-off.

#### Scenario: Battery halves Canvas2D density
- **WHEN** a laptop reports it is on battery with a Canvas2D effect active
- **THEN** particle density is reduced to half while fps stays 30

#### Scenario: Mobile quality is bounded
- **WHEN** a native mobile device runs a WebGL2 effect with animations enabled
- **THEN** fps does not exceed 24, render scale does not exceed 0.6, and density does not exceed 0.6 of the user setting while on AC, and drops further on battery

#### Scenario: Explicit Low preset caps fps and render scale
- **WHEN** `themeQualityPreset` is set to `low`
- **THEN** `resolveQuality` caps `fps` at 15, `renderScale` at 0.5, and `densityScale` at 0.4
