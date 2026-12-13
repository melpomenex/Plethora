## 1. Freeze boundaries before changing writers

- [x] 1.1 Reconcile the active changes in verification.md and produce a requirement ownership diff showing no remaining competing whole-document rule.
- [x] 1.2 Trace the two audit inventories on the implementation revision and add a typed writer allowlist test that detects direct SQL, generic row, MCP and IndexedDB bypasses.
- [x] 1.3 Capture pre-change card, independent extract, annotation, position, playlist, queue and sync fixtures. Verify determinism by running the baseline twice.
- [x] 1.4 Extend vectors.json for every action, boundary and tie in design sections 1–3 and verify both fixture loaders reject invalid schemas.

## 2. Pure decision and order contracts

- [x] 2.1 Build Rust and TypeScript civil-day conversion with injected clocks and zones. Pass leap, travel, fold, gap, missing day and imported instant vectors.
- [x] 2.2 Implement versioned intent, exclusion and priority reducers. Compare canonical output on all shared actions and generated traces, including explicit zero and nullable undo.
- [x] 2.3 Implement RFP selection and nonmutating previews. Pass the full-sort oracle, phase, tie, skip and changing-filter tests.
- [x] 2.4 Add indexed metadata projections and release processing on native and web. Compare every update with a fresh build and assert no document body fetch.

## 3. Replication and cutover foundations

- [x] 3.1 Add negotiated epoch and envelope admission to server, transports and sync coverage registry. Reject legacy and missing-version pushes, pulls and bootstrap for upgraded owners.
- [x] 3.2 Implement causal registers, evidence unions, aliases, pending parents and generation tombstones. Pass all permutation and duplicate cases in verification.md.
- [x] 3.3 Add SQLite tables, projections, journal and atomic command receipts. Prove fault rollback and idempotent retry across process restart.
- [x] 3.4 Add matching IndexedDB stores, version-change handling, multitab lease and invalidation. Pass quota, stale-tab and two-activation races.
- [x] 3.5 Implement guarded compensation and conflict display. Verify null restoration, concurrent rejection and preserved unrelated edits and presentations.
- [x] 3.6 Stage migration and repair UI behind a disabled write gate. Compare mixed legacy checksums and eligible IDs across interrupted runs, replay and second migration.
- [x] 3.7 Update snapshot, delta, clone, backup, collection archive and local web exchange. Round-trip offline replicas, verify privacy boundaries and rehearse isolated rollback.

## 4. Reader evidence

- [x] 4.1 Unify renderer checkpoint ownership for PDF, EPUB, articles and transcripts. Pass immediate jump, reflow, revision change, stale callback and crash tests.
- [x] 4.2 Reconcile playback epochs, positions and ranges for multipart books, audio editions, video, podcasts and background controls. Verify seek, stall, speed, ownership transfer and replay accounting.
- [x] 4.3 Deduplicate wrapper, queue and session tracking. Test idle clipping, stationary proof, fast scroll, interval unions, browser reporting and zero synthetic grades.

## 5. Route every scheduling surface

- [x] 5.1 Register typed commands on both backends and replace document grade calls, MCP and assistant proposals. Verify legacy endpoints refuse changes and card and extract snapshots match.
- [x] 5.2 Route create, segmentation, NotebookLM, ingestion, imports and restores through atomic admission. Prove explicit dates survive and repeated ingestion creates no extra ticket.
- [x] 5.3 Replace single and bulk date, spread, advance, smart and startup recovery document branches. Verify preview/apply equality, stale-plan rejection, typed outcomes and no parent shift.
- [x] 5.4 Route Done, archive, Dismiss, suspend, participation and restoration across Schedule, library, mobile, audio and video. Assert zero deletion on Dismiss and independent gates on restore.
- [x] 5.5 Connect Queue, counts, forecast, Optimal, Scroll, guided, playlist and standalone next flows. Test stable card identity, quotas, manual order, session restart and no activation on prefetch.
- [x] 5.6 Ship one accessible action strip, picker, explanations, manual resume and durable Undo across origins. Verify one-tap stop, focus, announcements, retry and no numeric grading on documents.
- [x] 5.7 Retire document multiplier and obsolete topic editors, retain typed priority and Standard revisit. Verify Settings catalog, coverage and search gates in docs/settings-search.md and preserve non-document controls.
- [x] 5.8 Update help, shortcuts, onboarding and API compatibility notes. Verify examples reproduce the worked dates, skip visibility and recovery behavior.

## 6. Qualification and staged release

- [x] 6.1 Run the generated parity, property, adversarial and integration matrix in verification.md. Publish seeds, failures and results from actual backends and devices.
- [x] 6.2 Replay all simulated workloads against the new reducers and publish matched metrics and every unexplained divergence as a release blocker.
- [x] 6.3 Add seeded microbenchmarks and run npm run bench:check and npm run test:scripts. Document any intentional baseline change and pass the cold, warm and memory budgets separately.
- [x] 6.4 Rehearse epoch activation, old-client quarantine, rollback and restoration on copies. Require matching counts, no lost unsent reviews and zero unexplained releases.
- [ ] 6.5 Conduct the opt-in controlled evaluation, publish cohort metrics and enforce the predeclared rollout gates before enabling general access.
- [x] 6.6 Verify final regression fixtures, capability ownership and strict OpenSpec validation before archive. Block any older proposal that reintroduces document grades.
