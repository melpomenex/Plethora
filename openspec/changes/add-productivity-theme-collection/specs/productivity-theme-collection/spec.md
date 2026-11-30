## ADDED Requirements

### Requirement: Seven productivity themes with static-first ergonomics
The system SHALL register `e-ink`, `manuscript`, `oled-midnight`, `nordic`, `blueprint`, `rose-pine`, and `solarized-dark` / `solarized-light` (plus documented variants) with zero default background animation loops and WCAG AA contrast compliance.

#### Scenario: E-Ink and OLED Midnight allocate zero animation loops
- **WHEN** `e-ink` or `oled-midnight` is active
- **THEN** `ThemeBackdrop` creates no WebGL2 or Canvas2D render loop, and `oled-midnight` resolves `#000000` background tokens

#### Scenario: Attribution preserved for Rosé Pine and Solarized
- **WHEN** Rosé Pine or Solarized themes are inspected or exported
- **THEN** their author/license metadata and `docs/THEME_LICENSES.md` record their MIT upstream attribution
