## 1. Backend & Statistical Integration Tests
- [ ] 1.1 Run full Rust test suite for `learning_session_repository`, `learning_event_repository`, `time_accounting_repository`, `analytics_repository`, and `migrations`.
- [ ] 1.2 Verify the 30-minute (8m34s + 12m51s / 6 cards + 8m35s) session fixture end-to-end in Rust and TypeScript.

## 2. Frontend UI, E2E, and Performance Verification
- [ ] 2.1 Run Vitest suites for time accounting, event producers, metric registry, insights engine, `AnalyticsTab`, `SessionDetailView`, and `GuidedSessionSummary`.
- [ ] 2.2 Run TypeScript typecheck (`npx tsc --noEmit`), bundle/perf benchmark check (`npm run bench:check` / `vitest bench`), and verify zero regressions across existing tests.
