## Why

A book cover lookup can contact a removed acquisition provider even when search is hidden. Transcript requests can disclose session credentials, call private endpoints and launch external binaries through several independent paths. Public playback alone does not establish authorization to extract media.

## What Changes

- **BREAKING** Retire shadow-library acquisition and all custom or hosted transcript transport and cookie management on every channel.
- Keep user documents, authorized URL import and playback, locally available transcripts and their learning features. Add explicit local caption provenance and import.
- Exclude unapproved transcript, media and audio extraction, including indirect IPC, retry and indexing paths.

## Capabilities

### New Capabilities

- `content-acquisition-boundaries` defines removal, migration and enforcement across channels.

### Modified Capabilities

- `youtube-canonical-transcript-intelligence` replaces network fallback with permission-aware import and cache lookup.

## Impact

Affects browser backend, native commands, Python resources, persisted settings, search, translations, transcript indexing, media UI and npm dependencies. See docs/release/content-audit.md for policy evidence. Existing historical records and independent local media tooling stay intact.
