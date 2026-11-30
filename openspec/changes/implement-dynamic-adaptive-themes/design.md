# Design: Dynamic & Adaptive Themes

## Composable Modifier Pipeline
A `DynamicModifier` is a pure transformation `(baseTheme: Theme, context: DynamicThemeContext) => Theme` so it can be unit-tested deterministically with fixed timestamps, mocked weather, or fixed cover palettes.

## Precedence Order
1. **Explicit Manual Override** (temporary or pinned theme)
2. **Deep Focus / Flow State** (when an explicit focus/study session is active)
3. **Contextual View / Media / Reader Override** (Adaptive Reader cover, Adaptive Media artwork, or per-view rule)
4. **Time / Season / Weather Modifier** (Circadian, Seasons, Ambient Weather)
5. **Base Theme**

## Caching & Anti-Flicker
- Extracted cover/media palettes are cached in-memory by `documentId` / `mediaId`.
- Weather responses are cached in `localStorage` for 30 minutes and only fetched when `ambientWeather.enabled === true` and `location` is configured.
- Transitions use debounced CSS variable updates so rapid tab navigation does not flicker.
