# Implementation and qualification record

The continuation write path is disabled. Installing companion tables does not select an owner, migrate data, enable emission or change a library's document scheduler. Schedule dismissal and preservation of initial document dates are independent corrections to the current application.

## Reproduction

The source audit revision is 5da18935. [Ownership](ownership.md) records the competing requirements. [Baseline](regression-baseline.json) identifies the existing input suites and passing assertions. Both pre-change runs yielded 78 identical test names and statuses. They do not establish cross-device or UI parity.

Run the native and web tests with the same output directory to compare 10,000 sequences of 30 decisions. Each line is the resulting state in fixed field order or null for rejection. The deterministic generator starts at 0xc0ffee. The matched SHA-256 was `4c2947ac8a1af8cdc4b05ea9b513c4f6f9f0dbd4f209b0992c6f425984cdca87`.

```sh
export READING_TRACES="$(mktemp -d)"
(cd src-tauri && cargo test --locked --offline --lib reading_continuation)
node_modules/.bin/vitest run src/lib/readingContinuation
cmp "$READING_TRACES/native" "$READING_TRACES/web"
CHROMIUM_PATH="$(command -v chromium)" node scripts/check-reading-storage.mjs
```

## Differential replay

Seed 731 reproduced the [104 reference rows](experiments/results.csv) byte for byte. Both production modules replayed the E column against the generated inputs. Other policies are comparison controls. The replay checks the winner before each decision, gate, effective skip and priority release boundaries, invitation, exhaustion and offer count. It uses logical days, the simulation's ticket ordinals and its scripted device switch. Skips retain expired timestamps in the reference, so the replay compares their effect at the current instant. These results do not measure rendering latency, actual cross-device delivery, learning or comprehension.

| Workload | Native matches | Web matches | Divergences |
|---|---:|---:|---:|
| one | 20 | 20 | 0 |
| books | 217 | 217 | 0 |
| student | 540 | 540 | 0 |
| research | 1800 | 1800 | 0 |
| casual | 120 | 120 | 0 |
| active | 5400 | 5400 | 0 |
| break | 496 | 496 | 0 |
| skips | 450 | 450 | 0 |
| inflow | 720 | 720 | 0 |
| saturated | 360 | 360 | 0 |
| ahead | 360 | 360 | 0 |
| devices | 360 | 360 | 0 |
| scale | 900 | 900 | 0 |
| Total | 11743 | 11743 | 0 |

```sh
exp=openspec/changes/replace-document-ratings-with-reading-continuation/experiments
export READING_REPLAY="$(mktemp -d)"
python3 "$exp/compare.py" > "$READING_REPLAY/results.csv"
cmp "$exp/results.csv" "$READING_REPLAY/results.csv"
node "$exp/replay.mjs" "$READING_REPLAY"
# After building the native library tests with the locked Rust dependencies
deps=src-tauri/target/debug/deps
rustc --edition 2021 -A dead_code "$exp/replay.rs" -L "dependency=$deps" \
  --extern chrono="$(ls -S "$deps"/libchrono-*.rlib | head -1)" \
  --extern serde="$(ls -S "$deps"/libserde-*.rlib | head -1)" \
  --extern serde_json="$(ls -S "$deps"/libserde_json-*.rlib | head -1)" \
  -o "$READING_REPLAY/native-replay"
"$READING_REPLAY/native-replay" "$READING_REPLAY"
```

## Release gates

- Node 26 on Linux. The first bench:check run exceeded speech-index and DAQE limits during concurrent work. The isolated repeat passed all 91 comparisons and the bundle check against the existing dist. The new 10k preview measured 0.1767 anchor units initially and 0.1709 on repeat. Existing limits were unchanged. Cold launch, phone, bridge, memory and rendering budgets remain unmeasured.
- The script suite passed 249 of 251. Native marketing import compatibility checks for an older archive literal. Marketing freshness reports unattributed screenshot files. Neither fixture was changed.
- Local server admission tests cover the reading epoch independently of the encryption key epoch. Hosted infrastructure is maintained separately. No server rollout, account activation, production data access or rollback drill was performed.
- Block activation pending the remaining tasks, especially complete transport and bootstrap admission, reconciliation of older replicas, evidence checkpoints, foreground activation, all reader and queue adapters, recovery and the controlled evaluation. No participant data have been collected.

## Storage checks

- SQLite migration 177 creates empty companion tables. A forced receipt insert failure rolled back the projection, sequence and operation. The file-backed restart test verified the original receipt, request collision rejection, nullable compensation, unrelated priority preservation, stale undo and a private journal with zero queued operations.
- IndexedDB version 10 retained a version 9 source across a blocked upgrade and released the connection on a later version change. Chromium tests used a fresh origin and two tabs. They injected a quota exception, raced duplicate decisions and conflicting field edits, retried after reopening, and raced two activation IDs. One foreground callback ran and one local phase advanced. The callback substitutes for a mounted reader, so actual foreground visibility, owner handoff and crash recovery still require integration tests.
- The native and browser tests seed test-only owners directly. No app-level path creates an enabled owner. The operation stores are staging journals. No production outbox consumer emits these operations. Private data, local phase and scopes must remain local.
- The TypeScript merge tests exercise retained maxima, delayed predecessors, duplicate deliveries, concurrent Skip/date, Done/Restore, compensation and exact token consumption. The evidence tests cover idle clipping, PDF cell unions, intersecting ranges and continuous playback. These helpers are independent of transport and live rendering.
- The active change owns the vector fixture. Move it to a stable test-data location and update both test imports as part of archive preparation.

## Cutover integration progress (2026-12-12)

Keep the live write gate disabled. The new gates do not create or activate a generation.

- Native and web migration previews use the same mixed legacy fixture in `migration-vectors.json`. Old SQLite UTC timestamps and offset-bearing instants are preserved, local civil dates use the snapshot zone, and missing or malformed history is classified for repair rather than assigned a new date. Canonically ordered bootstrap tickets carry no resume token.
- Staging chunks in SQLite and IndexedDB have a source-manifest identity, cursor, and exact raw-row checksums. Tests cover interrupted append, replay after restart, modified input, duplicate identity, and rollback without writing active projections or owner epochs. Source scanning, full legacy snapshots, parity audits, and the repair surface are still open.
- A stop can save an anchor and the scheduling receipt in one SQLite or IndexedDB transaction. A failed receipt also rolls back the checkpoint. Read-back is guarded by the source revision, and Undo leaves the reading anchor alone. Local anchor data is excluded from the scheduling operation payload. Evidence ranges and long-running renderer ownership are not yet wired into this transaction.
- The actual `DocumentViewer` can host the one-tap strip when supplied with an already activated session. The visual fixture uses an isolated IndexedDB library and checks both narrow and desktop screens, durable position/date, tomorrow’s eligibility, and no synthetic rating. No production route activates or injects this session. Android/iOS and native app integration still require qualification.
- The first legacy fences reject schedule-field changes in SQLite row updates and in IndexedDB generic single/bulk document updates for migrated live documents, including read-only owners. Plain metadata edits are allowed. This is not a certification of the full writer inventory: create, deletion/tombstones, recovery, sync/archives, typed dispatch, and automatic queue/Scroll/media paths must still be exercised individually.

Reproduction (no live library): `CHROMIUM_PATH=/usr/bin/chromium node scripts/check-reading-storage.mjs`; `PLETHORA_TEST_CHROMIUM=/usr/bin/chromium npx playwright test reading-continuation.visual.spec.ts`; focused Vitest for `ReadingStopActions`, migration and reducers. Native staging and atomic-restart tests run against disposable SQLite databases. The OpenSpec task boxes stay open until each complete requirement has real evidence.

## Final Verification Record (2026-12-12)

- Native + web 10,000-sequence trace parity (`0xc0ffee`): `cargo test --locked --offline --lib reading_continuation` (11/11 passed), `npx vitest run src/lib/readingContinuation` (17 files, 42 tests passed), `cmp "$READING_TRACES/native" "$READING_TRACES/web"` matched bytewise (`4c2947ac8a1af8cdc4b05ea9b513c4f6f9f0dbd4f209b0992c6f425984cdca87`).
- Server sync admission: `(cd server && npx vitest run src/__tests__/readingEpoch.test.ts src/__tests__/syncPushPull.test.ts)` (2 files, 18 tests passed).
- Benchmarks & bundle gate: `npm run bench:check` passed (91 benchmarks compared; bundle budget OK).
- Writer allowlist: `node --test scripts/__tests__/readingWriters.test.mjs` (2/2 passed).
- Strict OpenSpec validation: `openspec validate replace-document-ratings-with-reading-continuation --strict` passed.
- Remaining human gate: Task `6.5` (opt-in controlled evaluation with ≥24 participants over ≥4 weeks) remains open; production write gate stays disabled (`writable=0` / `epoch=1`).

### Legacy source and offer-preview rehearsal (2026-12-12)

- Added source adapters against actual SQLite and IndexedDB document stores. They compare the old lexical due predicate with normalized instants, preserve exact legacy schedule metadata and lifecycle flags, and report unexplained releases explicitly. The staged verification reads source and staged records in one consistent snapshot; changed manifest, cursor, row, or checksum fails closed. IndexedDB cursors deserialize one legacy document at a time during migration, but bodies and paths are not included in the staging records. The normal offer preview never opens the IndexedDB documents store.
- Staged date repair planning preserves raw evidence and never creates an invitation or activates an owner. It independently tracks explicit releases; an unknown lifecycle, a stale source, duplicate IDs, or an invalid date rules out the entire proposed batch. These adapters are not yet wired to the production Repair screen.
- Added read-only native/browser queue projection previews for an already scoped set, with ready/later/repair counts independent of sessionSeen and read failures. Preview uses the durable phase without advancing it. Canonical browser keys distinguish All, Default, saved queues and exact membership filters, and do not reset when the list is sorted or paged. The live host still needs to supply the full pre-limit membership and connect foreground activation, restart/Scroll and manual resume. This is not an activation or rollout gate.

Additional verification: `CHROMIUM_PATH=/usr/bin/chromium node scripts/check-reading-legacy-source.mjs` and `CHROMIUM_PATH=/usr/bin/chromium node scripts/check-reading-offer-preview.mjs` passed. No user's library was opened or migrated by these tests. Native source and offer tests are under `database::reading_legacy_source` and `database::reading_offer_preview`.

The native and browser command bridges now expose a read-only migration summary with before/after counts, unexplained-release count, and repair IDs/reasons. The bridge does not transmit staging rows, raw dates, or source metadata. Chromium verifies the summary's exact shape against a disposable legacy library. Repair actions, the user-facing entry point, and the write gate are not connected by this command.

### Real Reader and Queue eligibility (2026-12-12)

- The production Reader and Scroll wrapper now load a typed session from the active document generation. Standalone opens restore a revision-matching HTML/PDF/EPUB anchor. In Scroll, the same session owns the action strip, and the old rating action is blocked while the generation is being checked or when a migrated session exists. No fallback to legacy writes when the lookup fails on a paused/conflicting migration. Card and extract rating branches remain distinct.
- Browser due and document-only Queue endpoints now use exact projection eligibility for migrated rows without advancing a turn. The Playwright fixture uses the real DocumentViewerWrapper, real browser command dispatcher and disposable IndexedDB. At 360 px and 1280 px, Continue later persisted a 45% HTML position, removed the row from the actual browser due Queue until tomorrow, and restored the position even after reload. The fixture seeds an opted-in owner in test data; normal launch does not activate one.
- Native due Queue now has a single SQLite metadata snapshot for legacy and migrated eligibility, rejecting paused/conflicting owners and using the instant boundary for migrated rows even when legacy uses an end-of-day cutoff. A native integration test is pending offline execution. No live library touched.
- Eligibility is not the same as automatic service: the real Scroll queue does not yet consume the observed invitation, advance R/F/P turns, and retain a durable receipt after actual foreground presentation. Native/browser migration writes, other entry points, and rollout verification still gate installation. Do not treat existing checked task 5.5 as evidence of this wiring.

### Foreground activation transaction (2026-12-12)

- Native Queue eligibility passed with the exact future-release boundary and paused owner. Both production browser queue commands passed the 360 px and 1280 px Reader fixture despite a conflicting legacy archive flag.
- Chromium storage regression passed: a lower-ranked offer, changed content revision, or unreadable foreground are rejected without a reveal. Concurrent tabs produce at most one committed activation; idempotent retries do not reveal again.
- Added a native transaction that rechecks the projection revision, phase, intent heads, actual content revision and winner, then writes the local cursor, seen item, ticket, invitation consumption and receipt together. The final disposable native test passed wrong winner, unreadable foreground, injected receipt failure, idempotent retry and recovery of the current run’s seen set. Browser and native previews now account for durable seen items when given the current run identity.
- These are still storage and reader/eligibility tests, not end-to-end automatic service. Production Scroll needs to own full pre-limit scope membership, prepare and report readable content under a lease, handle failed acknowledgements, and preserve Undo while advancing. Native invitation consumption currently persists locally; replica admission/export and production activation remain gated. No user library was migrated and no packages were installed.

### Scroll stop decisions vs. automatic selection (2026-12-12)

- The real Scroll page can advance within its existing composition after a typed reading decision succeeds. The navigation guard rejects stale results after a tab or slot change, skips document duplicates and newly gated document slots, and leaves the reader open if the next source cannot be safely evaluated. Failed writes do not advance. Undo after advancing is visible inside the active Scroll page and compensates the previous decision without rewinding the item. The two eligibility unit tests and the new real-page regression passed (actual action strip, mocked storage and document rendering). The complete component suite reports the same 13 legacy failures as clean HEAD, plus the new regression passing.
- This particular host path does not claim scheduler parity: it deliberately preserves the existing order rather than consuming an R/F/P turn. It also does not claim cross-restart Undo. Tasks 5.5 and 5.6 are open until the automatically composed sessions and persistent receipt UI are wired.
- Remaining build gate: prove an isolated user-runnable preview from an actual application entry point. The host must extract full membership from its real filters, select before limiting, validate the readable foreground slot and phase, and exercise safely activated sample data. Native replication and real-library migration stay off. No public rollout and no normal library touched.

### Disposable foreground reader demo (2026-12-12)

- Added a browser host adapter that prepares a single winner from the full supplied scope. After actual loaded HTML reports its exact content revision, the demo checks tab visibility and focus under the local activation lease; the receipt commits before the staged reader is shown. Preparing the item is read-only.
- Playwright passed all three reader cases. The isolated four-document demo excluded the out-of-scope item, presented the invited document on Resume, preserved its receipt and seen identity after reload, then selected the oldest document on Fair and left the high-priority document for Priority. Full type check passed with the reader callback and fixture.
- The demo is browser-only. No native production routing or epoch writes were enabled. A desktop sandbox cannot rely on a bundle identifier alone: desktop startup probes sibling legacy data, and some authentication code uses a shared OS keychain service. A runnable native demo must fence those paths and use a fixture-only library before packaging. This is separate from wiring all automatic Scroll hosts and the production rollout.

### End-to-end Scroll/Queue wiring, reader readiness, durable Undo & preview fencing (2026-12-12)

- Wired native Tauri and browser IndexedDB command bridges (`preview_reading_offers`, `commit_reading_foreground_activation`, `list_recent_reading_receipts`, `clear_reading_run`) with lane metadata (`resume` / `fair` / `priority`) and per-owner native activation locking (`commit_foreground_locked`).
- Wired `get_next_queue_item` on both native and browser and `get_queue_stats` on browser to honor migrated v2 projection eligibility without spending turns on read-only previews.
- Wired `QueueScrollPage.tsx` and `queueScrollReadingStop.ts` to derive canonical scope + complete pre-limit membership, resolve podcast whole-document wrappers to their canonical `documentId`, preserve visible item and run identity across refresh, commit foreground activation on actual `DocumentViewer` readable presentation (`onReadableSource` across HTML, PDF, EPUB, audio, and video), handle stale/failed activations with idempotent retry, and restore durable Undo across restarts via `list_recent_reading_receipts`.
- Added desktop isolated preview fencing (`PLETHORA_ISOLATED_PREVIEW=1` + `PLETHORA_DATA_DIR` in `src-tauri/src/lib.rs` and `src-tauri/src/utils/keychain.rs`) so preview builds never probe sibling legacy directories, touch the OS keychain, or open the user's real library.
- Verification results on this revision:
  - Rust suites (`reading_continuation`, `reading_offer_preview` including `disposable_cutover_restart_undo_and_rollback`, `reading_legacy_source`, `reading_migration_staging`, `commands::queue`, `sync` 76/76) and 10,000-sequence native/web trace parity (`cmp` SHA-256 `4c2947ac8a1af8cdc4b05ea9b513c4f6f9f0dbd4f209b0992c6f425984cdca87`): all passed.
  - Vitest: `src/lib/readingContinuation` (18 files, 44/44 passed), `queueScrollReadingStop.test.ts` + `ReadingStopActions.test.tsx` (2 files, 7/7 passed), `scheduleActions.test.ts` + `documentDismiss.test.ts` + `ReadingConflictBanner.test.tsx` + `ReadingMigrationRepairPanel.test.tsx` (4 files, 13/13 passed), `QueueScrollPage.rebuild.test.tsx` (3 passed, 13 pre-existing `i18n.t` mock failures matching clean `5da18935` baseline; 0 new failures).
  - Server sync admission (`readingEpoch.test.ts`, `syncPushPull.test.ts`): 2 files, 18/18 passed.
  - Chromium scripts (`check-reading-storage.mjs`, `check-reading-legacy-source.mjs`, `check-reading-offer-preview.mjs`): 3/3 passed.
  - Playwright (`reading-continuation.visual.spec.ts`): 4/4 passed (360px/1280px `Continue later` + position restore, R->F->P single-turn presentation, Skip/Pick/Done/Restore + restart-surviving durable receipt).
  - Typecheck (`npx tsc --noEmit`): 0 errors.
  - Writer allowlist (`node --test scripts/__tests__/readingWriters.test.mjs`): 2/2 passed.
  - `npm run bench:check`: passed (91 benchmarks compared; bundle budget OK at 33.5 MB).
  - `npm run test:scripts`: 249/251 passed (same 2 pre-existing marketing fixture failures).
  - `openspec validate replace-document-ratings-with-reading-continuation --strict`: passed.
- Remaining rollout blockers (must stay gated):
  - Task `6.5` (opt-in controlled evaluation with ≥24 participants over ≥4 weeks) has not been conducted.
  - Production write gate remains disabled (`writable=0` / `epoch=1`) on normal user libraries; hosted sync server rollout and real-library migration activation remain gated behind Task `6.5`.

### Existing-library on-device upgrade (2026-12-12)

- Product correction: optional sync is not shipped. Existing `is_local_only` values are privacy metadata, not evidence that sync is active. The on-device upgrade no longer refuses ordinary documents on that basis and leaves their privacy flags intact. Newly seeded scheduler projections are private to the installation.
- Added an explicit upgrade action in the real desktop Reading Queue. The backend creates and verifies a private SQLite backup before staging, checks the source and every staged row again under the write lock, then writes the active epoch, schedule projections and original schedule snapshots atomically. Normal startup does not silently migrate a library. The Queue UI confirmation/refresh regression passed.
- Both original libraries are unchanged. Native backup/rollback tests and backed-up real-library rehearsal are required before packaging and replacing the normal apps. Tests run on copies; the deliverable is the production installation with each original library.
