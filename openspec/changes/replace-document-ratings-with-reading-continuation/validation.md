# Design validation record

Source baseline 5da18935. Only planning artifacts, analytical experiments and the existing document-rating purpose text changed. Implementation tasks remain open.

| Check | Result |
|---|---|
| openspec status --change replace-document-ratings-with-reading-continuation | 4/4 artifacts, 32 unchecked tasks |
| openspec validate replace-document-ratings-with-reading-continuation --strict | Pass, 41 requirements across 14 deltas, 96 scenarios |
| Trial archive in a temporary copy of the ten affected current specs and change, then openspec validate --specs --strict | 18 requirements added and 23 modified, 14/14 resulting specs passed. The live proposal remains active |
| Two runs of experiments/compare.py | 104 identical CSV data rows, SHA-256 254dcd92a2c7c6ede4d5ae5178e28bcccb6aff68e37f3f8cef1c427f042597bc |
| Independent selection, fairness, causality | 10,000 matches, 40 bound checks, modulo failure reproduced, 12 merge permutations converged with retained heads |
| Additional checks | Ten seed vectors independently checked with Python calendar and order calculations. Local links resolve |
| openspec validate --all --strict | 862/914 passed. No new failures. Remaining failures below also failed before deltas were written |

The initial global scan included the empty scaffold. During shaping, strict validation caught a changed scenario title, which was restored to retain the full current scenario set. The isolated archive exposed the existing placeholder purpose in document-rating. Its purpose was clarified directly as required by the CLI. None of the following failures belong to the changed capability set. No unrelated proposal was rewritten or granted an exemption.

## Existing global failures

### Changes

- `add-deck-context-menu-to-review-decks-modal`
- `add-supertonic-3-cross-platform-tts`
- `battery-optimization`
- `bound-sync-boot-memory`
- `canonicalize-arxiv-html-reader`
- `command-palette-perf`
- `fix-browser-extension-extract-and-test`
- `fix-cmd-k-cross-platform`
- `fix-command-palette-freeze-linux`
- `fix-interface-font-family`
- `fix-youtube-iframe-csp`
- `flashcard-deck-manager`
- `flashcard-modal-queue-persistence`
- `gpu-first-local-transcription-runtime`
- `migrate-to-phosphor-icons`
- `mobile-lifecycle-webview-reliability`
- `native-external-open`
- `ollama-model-listing`
- `optimize-linux-build-pipeline`
- `optimize-performance-hotspots`
- `podcast-subscription-playback`
- `podcast-whisper-transcription`
- `respect-session-composition-settings`
- `scope-rating-orbs-to-queue`
- `streamline-pdf-ocr-extract`
- `sync-everything-v1`
- `tauri-runtime-modernization`
- `unified-extract-view-for-browser-imports`
- `unify-assistant-experience`
- `vim-normal-mode-cursor-scrolling`
- `youtube-transcript-playback-sync`

### Specs

- `backup-compression`
- `backup-core-operations`
- `backup-encryption`
- `collapsible-sidebar-auto-collapse`
- `exact-search-hit-navigation`
- `extract-reader-stability`
- `flashcard-studio-section-mentions`
- `import-export-cleanup`
- `insert-podcast-to-queue`
- `local-data-plane`
- `mistral-ocr-integration`
- `oauth-token-persistence`
- `performance-benchmark-gate`
- `queue-item-type-routing`
- `rss-import-navigation`
- `smart-queue-cleanup`
- `toast-extract-feedback`
- `toolbar-url-import-modal`
- `transcript-karaoke-sync`
- `window-state-recovery`
- `youtube-playback`
