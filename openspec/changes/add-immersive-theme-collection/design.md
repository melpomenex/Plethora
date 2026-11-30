# Design: Immersive Theme Collection

Each of the 12 immersive themes is defined as a full `Theme` v2 object with:
- Semantic palette tuned from the design direction to satisfy WCAG AA (>= 4.5:1 text contrast on surface/card/reader).
- Intentional typography (using bundled `@fontsource` families: e.g. Crimson Text / Cormorant / Playfair for Dark Academia & Art Nouveau, JetBrains Mono for Neural Terminal, Space Grotesk / Outfit for Retro Futurism & Vaporwave, Inter / Plus Jakarta Sans for Liquid Glass).
- `materials` (`texture`, `panelOpacity`, `backdropBlur`, `borderStyle`, `accentGlow`).
- `customCSS` ensuring translucent chrome where appropriate while keeping reading surfaces (`data-reader-surface`) and popovers legible.
- Original SVG/procedural base artwork + static poster fallback so offline builds and reduced-motion users get the complete aesthetic without external network requests.
