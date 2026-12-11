## 1. Lesson-local route
- [x] Implement a validated single-concept bridge with independent mastery kept separate.
- [x] Add a private goal matcher and optional route focus.
- [x] Cover routes, bridge checks, stale sources, limits and bypass with regressions.

Verification: 12 focused unit tests (adaptive lesson and bridge); 4 Playwright checks using the existing production lesson entry point with mock provider/sources, including 320 px, reload, source exclusion, local goal focus, and skipping a bridge. No live remote requests or native-mobile qualification.
