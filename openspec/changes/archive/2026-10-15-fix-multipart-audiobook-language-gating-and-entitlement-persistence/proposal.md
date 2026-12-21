# Change: Fix Multipart Audiobook Imports and Language Learning Opt-In Gating

## Why

Three independent product-correctness defects share one theme: state that should be *semantic and durable* is currently *physical and ephemeral*.

1. **Multi-file audiobook imports explode into N library documents.** Picking a folder like `The Hobbit/01 - An Unexpected Party.mp3 … 33 - Return to Erebor.mp3` creates 33 separate library items. The dedicated `AudiobookImportDialog` has a half-implemented multipart path that imports only the *first* file, stores the remaining original (unstaged, desktop) paths in `localStorage["audiobook-{docId}"]`, writes fake chapters with `startTime: 0`, and never measures durations. The `Audio Edition` model (`audio_editions` / `audio_edition_sections`, migration 089) already supports exactly the right shape — one edition, N ready sections with per-section `audio_file_path`, `duration_sec`, `title`, `section_index` — and the player already consumes it (AudiobookViewer.tsx:913-989) — but **nothing in the import path ever creates an edition**.
2. **Language Learning UI is not opt-in.** `DocumentViewerWrapper` mounts the full `LanguageLearningHostProvider` stack (suggestion banner, association gate, `LanguageReaderHostPanel` bottom bar, four overlays) on **every** document. `LanguageLearningSettings` has only `suggestionsEnabled`/`showUnavailableProviders`, both of which are dead settings with zero consumers. There is no master toggle anywhere, and the reader bar renders regardless.

## Current State (Code-Grounded Audit, 2026-08-30)

### Audiobook import

- `documentStore.importFromFolder` → `pickFolderDocuments()` → `importFromFiles(paths)` → per-file `importDocument` loop (`src/stores/documentStore.ts:1024-1157`): one Document per audio file, no grouping. The folder plugin returns `relativePath` per staged file, which is discarded.
- `detectMultiPartAudiobook` (`src/api/audiobooks.ts:111-202`) exists and is wired only into `AudiobookImportDialog`; it uses plain lexicographic sort (so `10` sorts before `2`), has no directory awareness, no metadata evidence, and no tests.
- The multipart import path (`AudiobookImportDialog.tsx:641-685`) imports only `selectedFiles[0]`, writes `multiPart.partFiles` to localStorage, and its `updateDocumentApi` call silently drops `fileType`/`coverImageUrl`/`metadata` because `Repository::update_document` does not persist those columns (`repository.rs:1493-1521`).
- Audio dedup does not exist: `extract_content` returns empty text for audio → no `content_hash` → the duplicate check is skipped (`commands/document.rs:252-274`).
- No natural-sort utility exists anywhere (frontend or Rust).
- Mobile folder import already stages every picked file into app-private storage (`<filesDir>/imports/...`), so per-part paths are readable after the picker closes; desktop keeps original user paths until `import_document` copies media into `{app_data_dir}/audio/`.
- Audio Editions/sections never sync (`EntityType` has no audio-edition variants); audio binaries never sync. Documents sync with `file_path` stripped.

### Language learning

- Settings: `languageLearning?: { suggestionsEnabled: boolean; showUnavailableProviders: boolean }` at settings schema v10, defaults `true/true`, both fields dead (no consumers anywhere). Added without a version bump, so existing installs silently merged the defaults.
- Reader: `LanguageLearningHostProvider` wraps every `BaseDocumentViewer` unconditionally; `LanguageReaderHostPanel` (the always-visible "Language Mode" bar with its Enable button) is always mounted (`DocumentViewerWrapper.tsx:568-654`). Overlays null themselves when the host snapshot is not `ready`, and the per-document toggle (`plethora.language-mode.<documentId>`) only feeds `languageModeEnabled`, which the controller treats as `disabled` when off — but the *surfaces* still render.
- `DictionaryPeek` (selection flow) and `SelectionActionsSheet` bypass per-document mode by reading the global `activeProfileId` from `languageProfileStore` directly.
- Settings migration protocol: sequential `if (version < N)` blocks in `migrate()`; v2→v3 is the precedent for an intentional default-OFF flip.

## What Changes

### Feature 1 — Multipart audiobook imports

- **Canonical representation**: ONE library Document (fileType `audio`) + ONE ready `AudioEdition` (provider `"imported"`, status `"ready"`) + N `audio_edition_sections` (one per physical file, `generation_status "ready"`, staged `audio_file_path`, probed `duration_sec`, derived title, deterministic `cache_key`). No schema changes — the migration-089 model is already sufficient.
- **Import planning stage** (new pure module `src/utils/audiobookImportPlanner.ts`): folder picker → classify candidates → group semantic units (directory-boundary + disc-folder merging + filename-pattern evidence for loose root files) → `ImportPlan { audiobooks, standalonePaths }`. Physical file count no longer equals document count.
- **Atomic Rust import** (new command `import_multipart_audiobook` in `src-tauri/src/commands/audiobook.rs`): probes tags/duration via lofty (cross-platform incl. Android; ffmpeg ffmetadata remains a desktop fallback), computes a deterministic import fingerprint, dedups against previously imported books, stages every part into app storage, then creates Document + Edition + N sections in one SQLite transaction. Failure removes staged files and leaves no partial book.
- **Ordering**: natural sort (`Intl.Collator` numeric) everywhere; embedded track/disc numbers outrank filenames when present.
- **Chapter titles**: embedded tag title → cleaned filename (numbering prefix stripped) → `Chapter N`.
- **Dedup**: fingerprint = ordered set of per-part identities (file size + duration + normalized basename); stored in document metadata (`importFingerprint`) and edition `generation_settings`; re-import returns the existing document instead of duplicating.
- **Player**: section sources that are filesystem paths resolve through the existing media-server/local-media resolution instead of being handed raw paths.

### Feature 2 — Language Learning opt-in

- New master flag `languageLearning.enabled` (default `false`), settings v10 → v11 migration that sets `enabled: false` for all existing installs (no persisted master state exists to preserve; `suggestionsEnabled: true` is NOT treated as opt-in).
- `effectiveLanguageModeEnabled = globalEnabled && perDocumentEnabled`. Global OFF mounts **no** language provider, panel, banner, gate, overlays, or selection-flow learner context — the reader behaves as if the feature does not exist. Per-document preferences persist untouched for later re-enable.
- `suggestionsEnabled` finally gets a consumer: the suggestion banner renders only when master + per-document mode + suggestions are all on.
- Settings UI gains a master toggle with explicit copy; the tab stays visible for discoverability on desktop and mobile.

## Capabilities

### New Capabilities
- `multipart-audiobook-import`: Semantic folder-import planning, atomic one-document-per-book persistence, ordering/title derivation, dedup identity, and player consumption of multi-file audiobooks.
- `language-learning-opt-in`: Global master opt-in for Language Learning surfaces, default OFF, migration semantics, global-over-local dominance, and settings UI.

### Modified Capabilities
<!-- No existing openspec/specs/ capabilities are altered; the three areas above have no prior source-level capability specs. -->

## Impact

- **Frontend**: audiobook import planning and APIs, folder selection, and Language Learning controls.
- **Rust**: multipart import commands, metadata extraction, and reusable document handling.
- **Data/migrations**: no new schema needed for these two local features.
- **Privacy**: no new external calls are required for audiobook import. Existing opt-in enrichment remains separate.

## Definition of Done

This change is complete only when **all** hold:

1. Importing a directory representing one audiobook creates exactly one logical audiobook whose tracks appear as ordered chapters; N physical files ≠ N documents.
2. Multiple audiobook groups in one selected root are separated; mixed content (PDF/EPUB/Markdown + book folders) still imports correctly; standalone audio files are unaffected.
3. Import is atomic (no orphan documents/editions/sections/staged files on failure) and idempotent (re-import dedups by fingerprint).
4. The audiobook player treats sections as one continuous book: chapter navigation across files, total duration, resume across restart.
5. Language Learning is OFF by default; existing installs migrate OFF; reader language UI is entirely absent (not mounted, not hidden) while disabled; global OFF overrides per-document ON; the setting persists across restart and applies immediately when toggled while a reader is open.
10. All new suites pass together with typecheck, lint, the existing vitest run, `cargo test`, and `openspec validate --strict` for this change.
