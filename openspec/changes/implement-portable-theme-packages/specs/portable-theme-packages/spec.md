## ADDED Requirements

### Requirement: Versioned portable theme packages with strict untrusted-input validation
The system SHALL export and import versioned theme packages (`schemaVersion: 2`) with bundled local assets, backward compatibility for v1 JSON themes, and strict rejection of executable scripts, unsafe CSS, malicious SVGs, path traversal, external URLs, and oversized payloads.

#### Scenario: Malicious package is rejected
- **WHEN** an imported theme package contains `<script>` in an SVG, `url(https://...)` in `customCSS`, `../` in an asset id, or exceeds size limits
- **THEN** `importThemePackage` rejects the package with a clear validation error and leaves existing themes untouched

### Requirement: Local Theme Gallery with collections, favorites, and bounded previews
The system SHALL organize themes into collections (`Immersive`, `Animated`, `Productivity`, `Minimal`, `Dynamic`, `Adaptive`, `Custom`, `Imported`, `Favorites`) with search, sorting, resource-intensity indicators, and single-card hover/focus previews.

#### Scenario: Gallery does not run simultaneous animations for all cards
- **WHEN** the Theme Gallery displays 20+ animated themes
- **THEN** cards display static thumbnails/swatches by default and never run 20 simultaneous animation loops
