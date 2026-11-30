## ADDED Requirements

### Requirement: Twelve immersive themes registered and selectable
The system SHALL register all twelve immersive themes (`dark-academia`, `neural-terminal`, `liquid-glass`, `zen-garden`, `infinite-architecture`, `event-horizon`, `retro-futurism`, `obsidian`, `vaporwave`, `abyss`, `art-nouveau`, `fractal-consciousness`) in the built-in theme registry with complete semantic palettes, typography, surface materials, and bundled offline visual assets.

#### Scenario: Flagship themes render animated environments and static fallbacks
- **WHEN** `retro-futurism`, `abyss`, or `neural-terminal` is active with animations enabled
- **THEN** its layered procedural animation (animated CRT screens, multi-layer jellyfish/caustics, or neural signal graph) runs cleanly, and switches to a static poster/frame when reduced motion is active

#### Scenario: All twelve immersive themes meet WCAG AA reading contrast
- **WHEN** `resolveThemeAppearance` resolves reader and surface tokens for any of the twelve immersive themes
- **THEN** foreground/background and reader text/background contrast ratios are >= 4.5:1
