## Why

A 29-theme ecosystem with layered animations, dynamic modifiers, Knowledge Universe visualization, Theme Studio, portable packages, and a Performance Governor requires systematic end-to-end verification across unit, integration, visual screenshot, animation progression, security, accessibility, benchmark, and bundle-budget gates.

## What Changes

- Add automated unit, integration, animation, security, and accessibility tests covering all 29 new/upgraded themes, dynamic modifiers, Knowledge Universe, Theme Studio, Theme Gallery, portable packages, and Performance Governor.
- Add deterministic Playwright visual regression harness & screenshot generation for all 29 themes across desktop and mobile viewports.
- Run `npm run test:run` (or targeted + full suites), `npm run build:check`, `npm run bench:check`, and `npm run test:scripts`, documenting baseline vs newly introduced results.

## Capabilities

### New Capabilities
- `theme-system-e2e-validation` defines the cross-platform integration, visual screenshot, animation progression, accessibility, and performance verification gates.

## Impact

- **Testing**: `src/themes/__tests__/`, `src/components/settings/__tests__/`, `src/visual/`, `src/themes/themeSystem.bench.ts`.
