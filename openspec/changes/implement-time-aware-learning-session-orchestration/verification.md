# Guided learning session verification

Baseline commit `bda822fa`. The umbrella change contains five capability deltas, validated together with `openspec validate implement-time-aware-learning-session-orchestration --type change --strict`.

| Capability | Implementation | Verification |
| --- | --- | --- |
| Active time, policies, deadline precedence and breaks | `guidedSessionController.ts`, `sessionTiming.ts`, `GuidedSessionHost.tsx` | Deterministic controller tests exercise delayed callbacks, wall-clock corrections, inactivity, navigation, pauses, Strict boundaries, Flexible overtime and Guided continuation. |
| Serialized lifecycle, recovery and migration | `guidedSessionController.ts`, `learningSessionStore.ts` | Controller tests check stale launch cleanup, overlapping transitions, old snapshots, recovery and the absence of credited offline time. |
| Review batch scheduling and expiry | `reviewStore.ts`, `ReviewSession.tsx`, `sessionSurfaces.ts` | Review-store tests reserve the commit boundary and withhold the next card. Chromium verifies the review-to-queue handoff and checks that unanswered cards remain due. The native FSRS suite exercises scheduling and migration. |
| Incremental and reader checkpoints | `sessionSurfaces.ts`, `QueueScrollPage.tsx`, `DocumentViewer.tsx`, PDF and EPUB viewers | Controller tests check queue eligibility and checkpoint dispatch. Chromium exercises the real Markdown reader after leaving Review. Per-format native checkpoint playback and recovery still need device coverage. |
| Media ownership and checkpointing | `sessionMedia.ts`, `useSessionSurface.ts`, audiobook and video viewers | Tests check buffering, background clock accounting and checkpoint isolation across source or generation changes. Chromium plays an offline WAV through the legacy viewer, pauses at three seconds of active playback and checks the saved partial position. The existing global-audio rollout remains controlled by the app. Physical device suspend and external podcast and YouTube playback still need coverage. |
| Remaining time allocation | `orchestrator.ts`, `sessionTiming.ts`, `StartLearningHero.tsx` | Deterministic tests verify early exhaustion, explicit allocations, no budget overflow, missing sources and no replan loop. Queue eligibility is refreshed on stage launch. Newly available candidates are picked up through queue-backed stages or a new session. |
| Session controls, summaries and Settings search | `GuidedSessionControls.tsx`, `UnifiedSessionRunnerBar.tsx`, `GuidedSessionSettings.tsx`, `LearningInsightsTab.tsx` | Dashboard, Settings and search tests verify profile timing, actionable settings and no competing launcher. Browser checks use desktop and phone viewports. |
| Study and exam boundaries | `StudyModeWorkspace.tsx`, `AttemptRunner.tsx`, `sessionSurfaces.ts` | Controller and attempt-runner tests verify that guided transitions yield to an active exam. Study Plan entry reuses the native plan destination. Attempt-specific submission and grading stay with the existing runner. |

## Repeatable checks

- Focused tests use `npm run test:run -- src/lib/learning-runtime src/lib/__tests__/unifiedLearningOs.scenarios.test.ts src/stores/__tests__/reviewStore.test.ts src/components/today/__tests__/TodayWorkspace.test.tsx src/components/settings/__tests__/LearningSettings.multiScheduler.test.tsx src/components/settings/search/__tests__/settingsSearch.test.ts src/components/settings/search/__tests__/settingsSearchCoverage.test.ts src/stores/__tests__/tabsStore.test.ts src/components/layout/__tests__/MainLayout.defaultView.test.tsx src/components/study-plans/attempts/__tests__/AttemptRunner.test.tsx`.
- The actual browser test uses `npm run test:visual -- guided-session.spec.ts --workers=1`. Playwright starts the dev server on port 5199 and uses an isolated browser profile.
- Native tests use `cargo test --offline --lib learning_event` and `cargo test --offline --lib fsrs` from `src-tauri/`.
- Build checks use `npm run build:pwa`, `npm run build:tauri`, `npm run docs:validate` and `npm run bench:check`. The two build commands run sequentially because both write metadata under `dist/`.
- Full-suite and performance differences are checked against the same baseline checkout before attributing them to the change.

## Observed results

- Chromium passed the five-minute Strict workflow at 1440 × 900 and 390 × 844. The browser starts the real Review surface, advances the controlled clock to the activity boundary, confirms the unanswered cards remain due, opens a Markdown document in the scoped Scroll Mode tab, then advances to the total boundary and verifies the summary. The offline local-audio checkpoint case and seven existing session-customization visual tests also passed.
- All 213 tests in the 18 targeted frontend suites passed. The full frontend run and a detached baseline checkout both recorded 156 failing tests with the same failure names, one failing snapshot and 14 unhandled test errors. The intermediate run also found a new Insights fixture import failure. The fixture was updated to supply the new history dependency, and the entire Insights suite passed afterward.
- The native learning-event and FSRS tests passed, four and nineteen tests respectively. Tauri-target frontend, PWA, TypeScript and documentation validation also passed. The isolated performance gate passed all 88 comparisons. The real Settings catalog measurement reflects the nine additional searchable destinations. The final bundle gate uses a 33,150,000-byte budget. The baseline build was 33,026,734 bytes and the final implementation build was 33,091,977 bytes.
- Bulk strict OpenSpec validation reported 53 errors in unrelated existing items. The new umbrella change passed individually.
- Script checks passed 247 tests in the working directory and reported two failures in local marketing assets and fixture generation. Both failures reproduced when the detached baseline checkout read the same local marketing assets.

## Five-minute manual QA

1. Prepare at least three due cards and one eligible document. On the Dashboard choose **Customize session → Balanced → 5m → Strict** and start.
2. Set the review allocation to **1 min** in **Session options**. Rate one card and leave the next unanswered. At the boundary, verify that the committed card counts once and Scroll Mode opens without flashcards.
3. Read and scroll in the document. Pause for ten seconds, resume, and confirm the countdown resumes from the same value and position.
4. Let the total reach zero. Verify that the session summary reports five minutes of active learning, that the remaining cards are still due, and that the unfinished document resumes at its saved position.
5. Repeat with **Free Exploration** and **Flexible** timing and keep reading past the suggested duration. For recovery, close Plethora mid-stage and verify that it opens paused and resumes only on request.
