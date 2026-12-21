## Why

Three reliability bugs affect local Plethora workflows: double-tap paragraph selection loses authority before sequential actions, the extension’s YouTube save button disappears after same-URL DOM replacement, and stale audio callbacks can jump generated TTS backward after navigation.

## What Changes

- **Selection (BUG A):** Make double-tap paragraph selection authoritative via immediate `ReadySelection` commit from the paragraph element plus `passive: false` on double-tap `touchstart` so `preventDefault` blocks native word-selection fallout. Add regression tests simulating post-gesture native `selectionchange`.
- **YouTube extension (BUG B):** Replace remove-then-create injection with scoped, idempotent `ensureYouTubeSaveButton()` anchored to `ytd-watch-metadata`, with rAF-debounced MutationObserver reinjection when the button is missing/disconnected (not only on URL change).
- **TTS (BUG D):** Add `playbackIdRef` epoch guards to all generated-audio (`HTMLAudioElement`) lifecycle callbacks and detach handlers in `cancelAudio` before pause.
- **Language Learning (VERIFY):** Confirmed already correct on `main` — global opt-in defaults OFF, no bypass paths. No production code changes.

## Capabilities

### New Capabilities

- `double-tap-selection-authority`: Authoritative semantic paragraph selection that survives native browser word-selection fallout from the same gesture and supports sequential AI actions.
- `youtube-save-button-lifecycle`: Idempotent, scoped YouTube watch-page save-button injection resilient to SPA navigation and same-URL subtree replacement.
- `tts-generated-audio-epoch`: Epoch-guarded generated-audio event handlers consistent with System Web Speech and Android native paths.

### Modified Capabilities

(None; this extends the existing selection and TTS requirements.)

## Impact

- `src/components/viewer/selectionInteraction/` — adapters, hook, tests
- `browser_extension/content.js` — YouTube integration; new test harness
- `src/components/common/ReaderTTSControls.tsx` — generated-audio guards
- Tests cover selection, extension and TTS races.
