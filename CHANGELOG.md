# Changelog

## [4.0.0] - 2026-12-22

### Visual Highlights

<table>
  <tr>
    <td width="50%" valign="top" align="center">
      <a href="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/01-inline-svg-forces.png">
        <img src="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/01-inline-svg-forces.png" width="420" alt="A 30° incline with labeled weight and normal-force arrows in Plethora's Obsidian Noir theme." />
      </a>
      <br />
      <sub><strong>Inline SVG:</strong> Ask why a block accelerates down a ramp and see the forces right in the answer.</sub>
    </td>
    <td width="50%" valign="top" align="center">
      <a href="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/02-inline-svg-aspirin.png">
        <img src="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/02-inline-svg-aspirin.png" width="420" alt="Plethora Ask displays the aspirin structure, formula C₉H₈O₄, and PubChem CID 2244." />
      </a>
      <br />
      <sub><strong>Molecular structure:</strong> View aspirin’s structural formula inline, with its PubChem reference.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" align="center">
      <a href="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/03-rotate-enantiomers.gif">
        <img src="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/03-rotate-enantiomers.gif" width="420" alt="A looping Plethora 3D viewer recording showing one labeled tetrahedral molecule rotating beside its stationary mirror image." />
      </a>
      <br />
      <sub><strong>Interactive 3D:</strong> Rotate one mirror-image molecule while the other stays put. Can you line up all four groups?</sub>
    </td>
    <td width="50%" valign="top" align="center">
      <a href="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/04-explain-figure.png">
        <img src="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-screenshots/4.0/04-explain-figure.png" width="420" alt="Plethora's Explain figure dialog annotates a brain schematic and displays a numbered interpretation beside it." />
      </a>
      <br />
      <sub><strong>Explain a figure:</strong> Select a diagram in an EPUB and get a guided explanation with numbered arrows pointing directly to the relevant visual elements. Save the annotated explanation as a visual artifact.</sub>
    </td>
  </tr>
</table>

### Added

- **Ask workspace** — Document Q&A is now Ask, connecting library-grounded answers and citations with the reader, Assistant, and Study Plans.
- **Inline SVG diagrams & readable math** — render inline study diagrams and formatted math directly in answers, with expand, zoom, export, and safe SVG validation.
- **Verified molecular structures** — render PubChem-backed structural formulas inline as SVG alongside their molecular formula and PubChem reference.
- **Interactive 3D scenes** — explore 3D scenes on demand with labels, rotation, independent controls, and bounded scientific review and repair. The JSON builder plan remains explicitly opt-in for comparison.
- **Explain & practice selected material** — explain original figure selections with numbered annotations and visualize or practice highlighted passages directly from PDF and EPUB readers.
- **Adaptive visual Study Plans** — source-grounded study plans with starting-point checks, pinned evidence, guided feedback, independent variations, prerequisite practice, mixed review, side questions, goal-based entry, and reusable reasoning.
- **Reading continuation separated from recall grading** — replace document ratings with Continue later, Skip for now, Done reading, date selection, Undo, Schedule integration, and reader shortcuts, while preserving position across PDF and EPUB and keeping recall grades for cards and extracts.
- **Goal-aware queue ranking & local rerankers** — optional, permission-scoped excerpt context for queue ranking plus verified local Vega and Qwen reranker setup with GPU preference and CPU guidance, while retaining Strict Manual ordering.
- **YouTube transcripts (InnerTube + local captions)** — restore on-device YouTube InnerTube transcript fetching (updated to `ANDROID_VR 1.65.10` with `IOS 20.10.4` fallback) alongside local caption file import while preserving saved captions and skipping empty timed cues.
- **Subscription AI providers** — support configured subscription provider routing with provider/model inheritance, bounded context, consent handling, and quota UX.
- **Offline Linux reasoning dictation** — on-device reasoning dictation on Linux, alongside local Kokoro narration improvements.

### Fixed & Improved

- **SVG diagram security & dark-mode legibility** — reject unsafe SVG presentation styles, keep diagrams readable in dark themes, and center expanded SVGs with wheel and pinch zoom.
- **Verified model downloads** — verify downloaded models before replacing installed copies.
- **PDF & EPUB selection and repaint** — keep text selection working in wrapped text beside figures, stabilize passage selection and tab repaint, and refine EPUB selection, reader menus, mobile layouts, and audiobook playback/resume.
- **AI routing, vision, and streaming** — route vision input and local model requests correctly, improve stream completion, and stop rewriting Assistant conversation history on every keystroke.
- **Diagnostics startup notices** — only surface confirmed fatal startup notices.
- **Article image preservation** — preserve real article images while dropping empty viewer placeholders.
- **Accountless web/PWA reading** — improved offline startup, capture, and local storage compatibility without first-party cloud wiring.
- **Linux Cactus shutdown safety** — preserve Cactus callbacks during shutdown.

## [3.16.0] - 2026-12-01

### Added

- **Learning Analytics workspace** — a unified learning activity ledger records reviews, guided sessions, and study time across all surfaces, with modality-aware active-learning-time accounting and durable guided-session persistence. A comprehensive analytics backend (aggregates, schema, repository layer) powers a redesigned Analytics dashboard with session history, insights panels, a filter bar, metric tooltips, and a privacy-respecting export panel.
- **Diagnostics system** — unified diagnostics infrastructure with a frontend client and monitoring, instrumentation of media and learning subsystems, and a new Diagnostics settings tab and dashboard (incident history, performance dashboards). Ships with developer and user guides.
- **Theme Studio** — replaces the legacy customizer with a full studio for building and editing themes.
- **Theme Gallery upgrade** — collections and portable theme packages: export and share complete themes.
- **Semantic theme engine v2** — new schema and token resolution, dynamic adaptive themes with a modifier engine, and a layered scene animation runtime.
- **Knowledge Universe theme** — a data-driven theme visualizing your library.
- **Immersive and productivity theme collections** — bundled artwork, performance governor presets, and ambient soundscapes.
- **Smart Feeds** — launch scroll mode directly from smart feeds, and choose 1-day or 3-day freshness windows.
- **Assistant** — quote Assistant replies as grounded follow-up context, and clear the reader selection when a pinned selection is cleared.
- **Review on mobile** — a mobile extract rating dock, card tools sheet, and TTS playback footer.
- **Pocket TTS** — hardened spoken-word follow and DOM speech extraction.
- **Theme validation** — end-to-end unit, visual, and security tests for the theme system.

### Fixed & Improved

- **Import** — drop decorative chrome images and preserve inline pixel sizing on import; use a surface-container-high background in the Arxiv dialog. 
- **Review** — suspending a card from a session now advances immediately.
- **Android** — prevent a LiteRT startup crash when an incompatible GGUF embedding model is present.

## [3.15.0] - 2026-11-29

### Added

- **Pocket TTS native runtime** — the app now bundles a verified, checksummed native TTS runtime provisioned at build time, replacing the old Python sidecar. Speech synthesis runs fully offline, in-process, with no external interpreter to install or maintain.
- **Pocket TTS model and voice catalog** — choose from 26 downloadable models across seven languages (English, French, German, Spanish, Italian, Portuguese, Dutch), including compact 1.9M, 6.9M, and 18.2M parameter English variants, reward-tuned and 24-layer snapshots, and dated revisions. 27 voices ship in the catalog with managed, verified downloads; import your own voice recordings to clone a custom voice with preview.
- **Pocket TTS narration** — narrate reading sessions and generate audio editions with the new pocket models, with per-model/per-voice provenance recorded on every audio edition.
- **Learning system foundation** — canonical learning state and events with sync integration, a persistent 5D learner competency model with the Atlas inspector, unified learning goals with deadline feasibility, a resumable heterogeneous session runtime, and DAQE candidate orchestration with baselines.
- **Adaptive progression** — competency-based adaptive curricula, evidence-driven grading with dimension remediation, a deterministic learning coach with settings search, an extensible activity registry with templates, and optional motivational systems with reading goals.
- **Redesigned Today dashboard** — a new learning dashboard workspace, consolidated learning destinations, and a universal workspace launcher.
- **Study Mode workspace** — a source-grounded learning workspace with playable lesson media, a contextual tutor and concept map, adaptive practice and progress tracking, and source-scoped persistence.
- **Guided sessions** — time-aware session orchestration with timed surface adapters.
- **Queue-scroll improvements** — reuse an existing scroll tab instead of opening duplicates, and keep popovers inside the viewport.
- **Podcast tuning** — refined ad detection and playback, plus normalized transcript timestamps.
- **Assistant** — summarize saved flashcard types.
- **Database reliability** — immediate write transactions with busy retry and shared busy timeouts across backup, restore, and legacy imports.
- **Pocket TTS platform qualification** — new benchmarking tooling and published platform benchmarks for the pocket TTS runtime.

### Fixed & Improved

- **SM algorithm (precision) fixes** — the SM-19 (M3) scheduler now initializes first reviews binary-faithfully (fresh items skip the matrix path and no longer mutate shared matrices), derives retrievability from M3's own stability instead of the Arena's previous interval, and preserves the final ensemble interval; the SM-20 (M4) per-user optimizer now fits by monotone coordinate descent with the Expert 2 prediction bounded in `(0, 1]`. SM-19/SM-20 behavior in the Arena now matches the decoded reference binary and produces honest fitted parameters.
- **Review reliability** — autosave preserves extract content, images, and notes; scroll-mode review prunes rated items and skips rescheduled cards on reopen.
- **AI robustness** — improved structured-output recovery, sized reasoning-model output budgets, and configured managed Laya model routing for DAQE.
- **TTS lifecycle** — the Sherpa worker shuts down cleanly on engine drop.
- **Startup** — retry stalled tabs and viewer chunks on launch.
- **Benchmark gate** — stale baselines refreshed for improved hot paths.

## [3.14.1] - 2026-11-26

### Added

- **Customizable dashboard** — configure a personal widget layout and quick actions, with focus timer, streak goals, queue, pinned documents, saved queues, and scratchpad widgets.
- **Sleep and health export imports** — import Apple Health, Garmin, Oura, WHOOP, Google/Fitbit, Samsung Health, Withings, RingConn, Polar, Plethora JSON, and mapped CSV exports or supported archives. Imports include provider detection, preview, progress and cancellation, provenance, safe reimport/reconciliation, and optional watched folders; aggregate-only sleep stages remain aggregate data and new records flow into sleep and learning insights.
- **Language Learning workspace** — discover the new guided workspace with onboarding, vocabulary management, assessments, content recommendations, language packs, practice, and analytics; surfaces use shared theme tokens and support six languages.
- **Language practice in readers and media** — add multilingual adapters, dictionary Peek and lookup history, translation, reading assistance, sentence-aligned original-audio replay, and practice entry points across supported readers, queues, transcripts, and video. Preserve original-media ranges when sending language material to flashcard creation and practice.
- **Learner-aware tutoring and speaking** — personalize tutor guidance from learner context, add capability-gated voice conversations, and manage durable tutor sessions with resume, delete, clear, and export actions.
- **Language-linked study plans** — optionally connect a language profile to a study plan and generate evidence-based gap recommendations.
- **Library and review workflows** — search extracts across libraries, manage saved views with delete and undo plus cross-tab sync, and pin or highlight source context in review before creating an extract.
- **Smarter RSS curation** — add local Laya decision controls and token-aware multi-passage classification for Smart Feeds.
- **Podcast ad skipping** — detect ad intervals and skip them during playback.
- **Scroll-mode editing and navigation** — insert images into extracts and configure horizontal-wheel page navigation.
- **Progressive transcript rendering** — render long transcripts incrementally so large media sessions remain responsive.

### Fixed & Improved

- **Review and scheduling consistency** — synchronize scheduled-review state and undo across review modes; preserve scroll-mode ratings, bulk deletion, and tags; persist interval modifiers and item identity; and validate language-source provenance when saving.
- **Saved views and PDF highlights** — repair saved-view handling and align PDF highlights with the correct source text; keep saved-view updates synchronized across tabs.
- **Import, indexing, and model diagnostics** — persist EPUB import paths, harden AI indexing, stabilize curriculum preflight and Mirage Vision FFI probing, and explain missing or unpulled embedding models with an Ollama warning.
- **Reading and assistant rendering** — unify rich-text list indentation and fix assistant math rendering.
- **Language privacy and playback** — require consent before cloud speech recognition and improve subtitle controls and replay reliability.
- **Command-palette actions** — keep Study Plan selection actions unique and in a stable order; include the Language Learning destination.
- **Startup and build reliability** — use one lazy-view cache with bounded boot prefetch, share the Cargo job policy in Tauri development builds, and provision the macOS Cactus library with the required loading entitlement.
- **Benchmark stability** — fold startup-timeline benchmark results into a scalar sink so repeated measurements do not grow an allocation array or incur avoidable garbage-collection noise.
- **Android wearable-import builds** — compile the local folder picker only for desktop targets while retaining the explicit unsupported response on Android and iOS.

## [3.14.0] - 2026-11-26

### Added

- **Customizable dashboard** — configure a personal widget layout and quick actions, with focus timer, streak goals, queue, pinned documents, saved queues, and scratchpad widgets.
- **Sleep and health export imports** — import Apple Health, Garmin, Oura, WHOOP, Google/Fitbit, Samsung Health, Withings, RingConn, Polar, Plethora JSON, and mapped CSV exports or supported archives. Imports include provider detection, preview, progress and cancellation, provenance, safe reimport/reconciliation, and optional watched folders; aggregate-only sleep stages remain aggregate data and new records flow into sleep and learning insights.
- **Language Learning workspace** — discover the new guided workspace with onboarding, vocabulary management, assessments, content recommendations, language packs, practice, and analytics; surfaces use shared theme tokens and support six languages.
- **Language practice in readers and media** — add multilingual adapters, dictionary Peek and lookup history, translation, reading assistance, sentence-aligned original-audio replay, and practice entry points across supported readers, queues, transcripts, and video. Preserve original-media ranges when sending language material to flashcard creation and practice.
- **Learner-aware tutoring and speaking** — personalize tutor guidance from learner context, add capability-gated voice conversations, and manage durable tutor sessions with resume, delete, clear, and export actions.
- **Language-linked study plans** — optionally connect a language profile to a study plan and generate evidence-based gap recommendations.
- **Library and review workflows** — search extracts across libraries, manage saved views with delete and undo plus cross-tab sync, and pin or highlight source context in review before creating an extract.
- **Smarter RSS curation** — add local Laya decision controls and token-aware multi-passage classification for Smart Feeds.
- **Podcast ad skipping** — detect ad intervals and skip them during playback.
- **Scroll-mode editing and navigation** — insert images into extracts and configure horizontal-wheel page navigation.
- **Progressive transcript rendering** — render long transcripts incrementally so large media sessions remain responsive.

### Fixed & Improved

- **Review and scheduling consistency** — synchronize scheduled-review state and undo across review modes; preserve scroll-mode ratings, bulk deletion, and tags; persist interval modifiers and item identity; and validate language-source provenance when saving.
- **Saved views and PDF highlights** — repair saved-view handling and align PDF highlights with the correct source text; keep saved-view updates synchronized across tabs.
- **Import, indexing, and model diagnostics** — persist EPUB import paths, harden AI indexing, stabilize curriculum preflight and Mirage Vision FFI probing, and explain missing or unpulled embedding models with an Ollama warning.
- **Reading and assistant rendering** — unify rich-text list indentation and fix assistant math rendering.
- **Language privacy and playback** — require consent before cloud speech recognition and improve subtitle controls and replay reliability.
- **Command-palette actions** — keep Study Plan selection actions unique and in a stable order; include the Language Learning destination.
- **Startup and build reliability** — use one lazy-view cache with bounded boot prefetch, share the Cargo job policy in Tauri development builds, and provision the macOS Cactus library with the required loading entitlement.
- **Benchmark stability** — fold startup-timeline benchmark results into a scalar sink so repeated measurements do not grow an allocation array or incur avoidable garbage-collection noise.

## [3.13.0] - 2026-11-23

### Added

- **PDF Reader Overhaul: Thumbnails, Spread Layouts, Rotation & Navigation History** — Added a virtualized page thumbnail sidebar (`PdfPageThumbnails`), view controls (`PdfViewControls`) for continuous, single-page, two-page spread, and cover-spread layouts with LTR/RTL reading order and view rotation, persistent zoom mode/scale, embedded PDF link navigation, and verified back/forward navigation history (`PdfNavigationHistory`) across fixed and reflow modes.
- **PDF Annotations Panel & Text/Region Markup** — Added `PdfAnnotationsPanel` and `pdfTextMarks` supporting highlight, underline, strikethrough, note, rectangle, ellipse, ink, free-text, and stamp markups with customizable colors, inline editing, and visual regression coverage.
- **PDF File Operations, Export & Print** — Added `PdfFileActions` and backend `lopdf` structural operations to export selected or reordered pages, crop margins, rotate pages into a saved copy (`PdfSaveRotatedCopyButton`), extract text or HTML, and print pages, alongside mobile PDF backend commands.
- **PDF Semantic Indexing & Grounded Assistant Citations** — Integrated PDF semantic projection, chunking, and FTS/embedding indexing with outline- and page-grounded assistant context (`pdfOutlineContext`, `pdfAssistantEvidence`) and clickable verified page citations (`PdfAssistantCitations`) that jump directly to the cited page.
- **Animated Image Theme Backgrounds** — Import GIFs as animated theme backgrounds using a dedicated Rust/WASM GIF decoder (`gif-decoder.wasm`), frame composition, flash-risk preflight checks, desktop theme persistence, and smooth animated playback.
- **AI Smart RSS Feeds & Local Laya Decision Runtime** — Added AI-curated Smart RSS Feeds supporting local, hybrid, and cloud curation with Laya typed classification decisions, managed local Laya server setup in Settings, pinned tokenizer/checkpoint integrity verification, and benchmarked local decision models.
- **Streaming LLM Responses & Generation Stages** — Streamed LLM responses token-by-token with live generation stage indicators across chat surfaces and reliable final-chunk flushing on completion.
- **Zoomable Embedded Image Viewer** — Click embedded images in documents and RSS article views (`RSSReader`, `RSSFullContentView`, `RSSScrollMode`, `StoryView`) to open a zoomable `EmbeddedImageViewer` modal with system-color-adaptive controls and backdrop/Escape dismissal.
- **YouTube Playlist Import, Transcript Export & Persistent Podcast Chat** — Select specific videos from YouTube playlists in the command palette, perform block-level transcript actions with multi-format export, and preserve podcast transcript assistant conversations across navigation and app reloads.
- **Dashboard Quick Review, Split-Screen Toolbar & Queue Audio Feedback** — Powered dashboard quick review with due cards, added middle-click on toolbar buttons to open items in split screen, added rating confirmation sounds in the study queue, and refined desktop/dashboard interactions.
- **Mobile RSS Pull-to-Refresh** — Added pull-to-refresh gestures with haptic feedback to mobile RSS feeds and articles.
- **Plethora Capture 1.17.0** — Hardened link and page saving in the browser extension with queued fallbacks and status toasts.

### Fixed & Improved

- **PDF Selection Menu, Reading Position & Translations** — Enabled the text-selection action menu on PDFs, retained reading position across reloads, and added PDF viewer and annotation translations across all 6 locales (`en`, `de`, `es`, `fr`, `ja`, `zh`).
- **Search & Command Palette Extract Retrieval** — Added scored `LIKE` fallback with primary hits for extract search, included unassigned documents in collection filters, and returned standalone extract results in the command palette's in-memory fallback.
- **Stability, Tab Preloading & Database Integrity** — Recovered lazy-loaded views on failure, isolated reader stats, preloaded tab chunks earlier for faster tab switching, and kept extract graph writes transactional.
- **Build & Documentation** — Relocated Cargo temporary files in Linux build scripts when needed, refreshed the README for v3.12+ features, and documented Socket Firewall (`sfw`) usage in `AGENTS.md`.

## [3.12.0] - 2026-11-20

### Added

- **Sleep Tracking & Learning Insights Dashboard** — Dedicated Learning Insights tab with an interactive multi-month Sleep Chart, biological wake-date anchoring, sleep stage visualization (Deep, REM, Light, Awake), and study session overlays mapping flashcard reviews and reading directly against sleep blocks.
- **Circadian modeling & Sleep Regularity Index (SRI)** — Track day-to-day sleep schedule consistency with SRI, simulate homeostatic sleep pressure and circadian alertness via the Borbély two-process model to identify peak learning windows, and monitor autonomic recovery with overnight HRV (RMSSD and SDNN) and resting heart rate.
- **Memory performance & FSRS-7 recall residuals** — Quantify how sleep duration and architecture impact memory by comparing observed flashcard recall against FSRS-7 predictions, controlling for time-of-day circadian rhythms, card difficulty, and study workload with day-clustered bootstrap confidence intervals and Benjamini-Hochberg FDR control.
- **Evidence Inspector & Study Plan health insights** — Inspect statistical confidence, sample sizes, and limitations for every personal pattern, with embedded health cards in Study Plan progress and home views advising on sleep-informed pacing and readiness.
- **Wearable connections & device priority** — Native mobile bridges for Apple HealthKit (iOS) and Android Health Connect, direct OAuth 2.0 PKCE connectors for Oura Ring, WHOOP, and Google Health (Fitbit / Pixel Watch), and configurable provider priority ordering to resolve multi-device overlaps.
- **Manual sleep logging, sample data & encrypted backups** — Log sleep manually with quality ratings and optional stages, explore features via an interactive synthetic dataset, and import or export records via Apple Health XML, CSV, JSON, or passphrase-encrypted bundles (`.plethora-health.enc`).
- **Local-first Health Vault privacy** — Health telemetry resides in a physically isolated on-device SQLite database (`health.db`) with strict zero-cloud and zero-AI egress guarantees, plus complete vault wiping and compaction under Settings.
- **Comprehensive handbook documentation in 6 locales** — Documented all sleep tracking, wearable integrations, circadian analytics, and privacy guarantees across English, German, Spanish, French, Japanese, and Simplified Chinese.

### Fixed & Improved

- **PDF triple-click paragraph selection & column-gap boundary** — Updated multi-click selection in `PDFViewer` and `pdfCharLayout` (`paragraphRangeAtPdfCaret`, `lineRangeAtPdfCaret`) so triple-clicking selects full paragraphs without crossing column gutters or diagrams.
- **Study plan generation test assertions** — Aligned curriculum coordinator and pinned task assertions across study plan generation suites.

## [3.11.0] - 2026-11-19

### Added

- **PDF image region detection & save overlay** — Automatically detect embedded image regions on PDF pages (`pdfImageRegions`) and display an interactive `ImageSaveOverlay` to save or extract PDF figures.

### Fixed & Improved

- **SumatraPDF-style geometric PDF text selection** — Added character-level geometric layout (`pdfCharLayout`), improved CJK word spacing, and optimized Windows PDF rendering and selection performance.
- **Right-click text selection menu on OCR & fixed PDFs** — Fixed context menu handling in `PDFViewer` and `DocumentViewer` so right-clicking selected text reliably opens the selection menu on OCR and fixed-layout PDFs.
- **PDF triple-click paragraph selection & column-gap boundary** — Updated multi-click selection in `PDFViewer` and `pdfCharLayout` (`paragraphRangeAtPdfCaret`, `lineRangeAtPdfCaret`) so triple-clicking selects the whole paragraph instead of crossing column gutters or diagrams.

## [3.10.0] - 2026-11-18

### Added

- **Custom OKLCH image-to-theme creator** — Upload any image to automatically generate a balanced, accessible OKLCH color theme (`ImageThemeModal`), with live preview, mobile WebView file-upload support, and fuzzy search in the Theme Gallery.
- **Knowledge Atlas, Directory View & Context Inspector** — Redesigned the Knowledge Graph with a Knowledge Atlas, hierarchical Directory View, and a Context Inspector for exploring connected concepts and sources.
- **Settings Integrations master-detail redesign** — Rebuilt the Settings Integrations tabs into a responsive master-detail layout for cleaner navigation across desktop and mobile.
- **Guided Reading Trails & Study Queue checks** — Added an end-to-end guided study trail pipeline with a `StudyQueueView`, `GuidedReadingPanel` navigation, and inline multiple-choice comprehension checks.
- **Cactus Compute Mirage vision engine** — Integrated the Mirage vision engine across document ingestion, image occlusion, FTS5 full-text search, and the browser clipper.
- **Instant local media playback & HLS streaming** — Added instant local media playback and HTTP Live Streaming (HLS) support for smoother video and audio scrubbing.
- **Mobile Assistant chat & history** — Added New Chat and Recent Chat History support to the mobile assistant.
- **Mouse & wheel navigation across views** — Support mouse back/forward buttons globally across views, horizontal wheel page turning in the reader, and EPUB iframe mouse navigation.
- **Right-click context menus** — Added right-click context menus across all dashboard elements and audiobook cards.
- **Plethora Capture 1.16.0** — Persisted highlights and smart-tag extracts in the browser extension with upgraded priority UX.

### Fixed & Improved

- **Startup & document loading performance** — Accelerated app launch and streamlined the startup lifecycle, added `epub_server` for instant document/EPUB loading, batched query embeddings with precomputed corpus analysis for study trails, and added a scoped document lexical fast-path for retrieval.
- **Video playback & transcription** — Preserved and flushed initial seek positions across HLS and compatibility streams, auto-hid controls on mouse inactivity, added CORS headers to HLS stream routes, cached X/Twitter videos with inline transcription, and supported Cactus Whistle (`Needle`) in `generate_video_transcript`.
- **DAQE & decision-model ranking** — Wired Clef and decision-model ranking and added the Gemini decision model.
- **Assistant & study plans** — Persisted assistant panel conversations to SQLite with unified video/document keys, isolated text selection/context menus/scroll position, allowed resuming study plan generation jobs after reviewing updated model/embedding configs, and fixed mobile button wrapping and theme-aware surface tokens.
- **EPUB, PDF & HTML reading** — Resolved relative section resource URLs with local server CSP support in EPUBs, clipped PDF passage highlights, and supported converted HTML views.
- **UI layering, themes & shortcuts** — Fixed Theme Gallery and modal layering (`ResponsiveDialogSheet` on mobile), prevented preview/revert flicker loops in `ImageThemeModal`, clamped off-screen menus, wired default keybindings through `useShortcutStore`, and hid mobile-only settings on desktop.
- **Android & Linux packaging** — Preserved `RustWebChromeClient` file chooser when hooking permissions on Android, updated the Android launcher icon to a transparent bird-only icon, and updated the Linux AppImage packaging script and tests.
- **Handbook documentation** — Documented guided reading trails, media streaming, Mirage vision, and UX overhaul features/shortcuts across all 6 locales.

## [3.9.0] - 2026-11-15

### Added

- **Unified session chrome & end-of-item triage** — Consolidated reading and review session headers with a provenance pill (`QueueProvenancePill`) showing why an item appeared, plus an end-of-item triage bar (`EndOfItemTriageBar`) for fast post-item actions.
- **Split Q&A / Cloze creation & chained clozes** — Dedicated `QACreatorPopup` and `ClozeCreatorPopup` with inline selection action bar support and chained cloze creation for multi-part cards.
- **Progressive disclosure density modes** — Switch between UI density modes (`uiStore`) to declutter reading and review surfaces, paired with expanded command palette actions and navigation.
- **Ghost Context Peek & Subway Minimap** — Preview surrounding source context inline during review (`GhostContextPeek`) and navigate long documents via a visual `SubwayMinimap`.
- **Timebox session playlists** — Build timeboxed study playlists (`TimeboxSessionLauncher` and `timeboxPlaylistBuilder`) tailored to available session minutes.
- **Triage Compost Sweep & Leech Refactor Wizard** — Batch-sweep stale or postponed queue items with `TriageCompostSweepModal` and split or rewrite stubborn leeches inline with `LeechRefactorWizard`.
- **Transcript video slicing & role-voice TTS PiP** — Extract timed video slices directly from `TranscriptSync`, and listen with multi-voice/role-voice TTS in a persistent `MiniAudioPlayer` picture-in-picture bar.
- **Breakout View & Socratic Margin** — Open focused `BreakoutOverlayModal` views for dense content and iframes, and ask/reflect in-context with `SocraticMarginThread` alongside documents, EPUBs, and markdown.
- **Today's Horizon & Knowledge Gap queue injection** — See daily learning focus in `TodaysHorizonBanner` on the dashboard and inject targeted items from `KnowledgeGapCard` directly into the active queue.
- **Graceful AI fallbacks & Knowledge Graph heatmaps/lasso** — Degrade cleanly when AI providers are unavailable (`GracefulAiFallbackCard`), and explore `ObsidianGraph` with mastery/activity heatmaps and lasso multi-selection.
- **Ingestion Airlock & automatic heading splitter** — Stage, preview, and split incoming documents by headings (`IngestionAirlockModal`, `documentHeadingSplitter`) before committing them to the library.
- **Mobile thumb-arc & double-tap ergonomics** — Redesigned `MobileQueueView` with one-handed thumb-arc controls and double-tap gestures.

### Fixed & Improved

- **EPUB & HTML iframe shortcuts and Breakout View** — Forward keyboard shortcuts reliably out of EPUB/HTML iframes, guard `j`/`k` navigation against modifier keys, and support Breakout View inside iframe viewers.
- **Ingestion Airlock & mobile fallbacks** — Wired `IngestionAirlockModal` into `ImportNeedsReviewPage` and added default thumb-arc fallbacks in `MobileQueueView`.
- **CI build performance across all platforms** — Parallelized Cargo release builds (`CARGO_BUILD_JOBS=4`) on Linux, macOS, Windows, and Android, disabled ThinLTO on 16 GB CI runners, added Windows Defender exclusions, and removed redundant frontend/sidecar build passes.

## [3.8.0] - 2026-11-15

### Added

- **Interactive study plan graph** — Explore plans visually, inspect their structure, and navigate the learning path and its sources.

### Fixed & Improved

- **Study sources and search** — Improve source grounding and validation, remove stale indexed chunks when sources disappear, and expand command palette search and navigation.
- **Assessment preflight** — Preserve a usable AI assessment generation route when provider checks need a fallback.
- **YouTube transcripts** — Use canonical timed transcript content so saved transcripts retain the intended text and timing.
- **Android release builds** — Harden build memory handling to reduce out-of-memory failures.
- **Mobile Study Plans & scoped tutor** — Prevent Study Plan lesson and draft-preview dialogs from overflowing horizontally on mobile viewports, tighten mobile header/row wrapping across Study Plan views, and guard keyless local AI providers when opening the scoped tutor.

## [3.7.1] - 2026-11-14

### Fixed & Improved

- **Assistant conversation scroll position** — Preserve the user's position when reading earlier messages, preventing automatic jumps to the top during temporary panel layout changes beside a document or EPUB.
- **Transcription runtime packaging** — Pin Cactus 4.1.0 at an immutable upstream revision so release builds use a stable transcription sidecar.
- **Release packaging reliability** — Improve release asset backfills and make release script tests more portable across environments.

## [3.7.0] - 2026-11-13

### Added

- **Adaptive Study Plans** — Create guided curricula with diagnostics, structured lessons, practice, tutoring, progress evidence, and remediation.
- **Research and evidence workflows** — Verify plan objectives against sources and track learning evidence through assessment and review.
- **Podcast chapters and ad skipping** — Ingest chapter metadata and skip sponsor segments locally, with transcript modes, scrubber markers, interval editing, and instant undo.
- **Strict manual queue ordering** — Keep a deliberate reading order while protecting active work from accidental postponement.
- **Extract reading navigation** — Move between source passages and saved extracts with improved reading context.

### Fixed & Improved

- **Faster Settings search and queue updates** — Reuse prepared search terms and reduce allocations when projecting large queue rankings.
- **Study Plan reliability** — Strengthened curriculum generation, evidence indexing, authorization checks, assessment settlement, and practice handoffs.
- **Mobile Study Plans** — Improved small-screen editing, navigation, and localized study flows.
- **Assistant and reader continuity** — Preserve context across assistant actions and improve source-grounded learning workflows.
- **Review and session consistency** — Tightened editing behavior and synchronized learning-session state.
- **Podcast efficiency and stability** — Reuse saved transcripts and defer heavy mobile processing based on charging, battery, and thermal state.

## [Unreleased]

### Added

- **Local-first podcast ad removal & chapter ingestion** — End-to-end automated detection and preemptive skipping of sponsor segments and promotions in podcast episodes without modifying or re-encoding media files on disk.
- **Preemptive 120ms lookahead audio skip** — Seamless real-time audio skips governed by a 120ms lookahead guard in the global audio controller with zero audible leakage and automatic seek-target collision resolution.
- **Floating skip toast with instant Undo** — Non-intrusive floating notification toast on ad skip with immediate one-click undo and temporary segment bypass.
- **Visual scrubber ad indicators & interval editor** — Amber/yellow striped ad segments on seekbars, context menu editing, and a responsive manual interval editor sheet with waveform preview.
- **Universal chapter parser** — Ingestion for Podcasting 2.0 JSON chapters (`<podcast:chapters>`), Podlove Simple Chapters (`<psc:chapters>`), native ID3v2/MP4 CHAP metadata, and episode description timestamps.
- **Dual transcript display modes** — Seamless switching between Clean mode (collapsing or excising detected sponsor segments) and Verbatim mode (full transcript with visual ad badges and read-along sync).
- **Mobile energy & thermal policies** — Device-aware charging and battery-state scheduling (deferring heavy transcription/detection on mobile until plugged in) and multi-tier thermal throttling (core scaling and thread suspension).

## [3.6.0] - 2026-11-03

### Added

- **Local media playback codec compatibility** — Dynamic media compatibility engine with codec probing, hardware-accelerated transcoding, cache management, and on-the-fly streaming fallback so unsupported formats (H.265/HEVC, AV1, VP9, proprietary audio codecs) play smoothly within the local media viewer.
- **Contextual Assistant reading & study actions** — Action strip for instant contextual exploration directly from reader and review views, supporting quick explanations, study prompts, concept breakdowns, and flashcard generation.
- **Learning Agent contract & tool orchestration** — Pinned provider and model bindings throughout agent runs to prevent drift, typed turn outcomes with truncated/empty response separation, structured flashcard batch proposals (`propose_flashcard_batch`), bounded recovery protocols, and full trace export with diagnostic telemetry.
- **Shared section mention picker** — Restored shared section picker across Assistant and reader contexts with fuzzy matching and document-anchored navigation.

### Fixed & Improved

- **Library QA response recovery** — Robust recovery and fallback handling when AI providers return empty or unparseable payloads during document and library Q&A.
- **Apple Foundation Model flashcards** — Reliable card creation and formatting for Apple Foundation Models integration on macOS.
- **Uniform reading priority** — Normalized priority calculations and interactions across all learning item types, with synchronized Alt+P shortcut handling for the scroll priority overlay.
- **Video extract queue & review lifecycle** — Repaired extract membership tracking and review lifecycle state transitions for video captures.
- **Queue scroll position preservation** — Assistant view maintains scroll position and reading context when advancing between queue items.
- **Filtered browser save document queries** — Fixed SQLite query filtering when importing browser captures.
- **Passage scoring overlay** — Cleanly hides the passage scoring overlay when scoring is disabled in settings.
- **Desktop Assistant provider picker** — Improved layout and bounded positioning so the model selection menu stays fully on-screen.
- **Linux WebKit repaint performance** — Disabled main window transparency under Linux to eliminate WebKit repaint artifacts.
- **macOS audio lifecycle stability** — Inferred Objective-C callback receiver lifetimes to prevent crashes on wake/suspend.
- **AppImage runtime permissions** — Normalized permissions for bundled runtime sidecars inside Linux AppImages.

## [3.5.0] - 2026-10-24

### Added

- **Global persistent audio playback** — One application-lifetime playback owner with checkpoint persistence: a persistent mini player dock on desktop and mobile with a lazily loaded expanded surface (transport, scrub, rate, chapters, bookmarks, sleep timer, source return, queue editing), and a single focus lease so reader TTS, video, hands-free feedback and recording capture pause competing audio instead of overlapping.
- **Suspend-aware desktop audio** — Linux (login1/BlueZ), Windows (power) and macOS (workspace) observers deliver audio-lifecycle events so suspend checkpoints keep playback paused after wake, with owner-scoped media-control workers on all platforms.
- **Android playback in the media service** — ExoPlayer-backed playback coordinator inside the existing media service: queue progression, rate, sleep, focus ducking, native transport receipts and a single MediaSession/notification.
- **Unified recording ingestion & Learning Studio** — Captured sessions are now playable and transcribable end-to-end, feeding recording study panels in the expanded player and the Learning Studio.
- **AI Learning Agent** — Explicit Learning Agent mode in the Assistant and palette with frozen scope, destination preflight, source-grounded flashcard proposals with edited/individual approval, reader worthiness indicators, knowledge prerequisite analysis, a readiness registry with capability-aware Enable All, and a diagnostics modal with redacted export.
- **Native whole-interface zoom** — Ctrl/Cmd +/−/0 scales the entire desktop interface (70–150%, persisted) with a Settings control and palette commands; document zoom keeps its toolbar actions and is renamed Zoom Document so the chords no longer collide.
- **Precise settings search** — Search resolves individual settings and meaningful groups across every reachable section with localized text and bounded typo tolerance, revealing the exact target without changing values.
- **Clearer Assistant controls** — A single Chat / Learning Agent switch with an always-visible "Answer from" grounding picker (General knowledge / This document only / My library), plus an on-screen searchable source picker replacing the dropdown.
- **Scoped remote passage-scoring consent** — Persisted, provider-scoped, finite allowances (10/25/60) counted device-locally, shown and revocable in Settings, and rehydrated on restart instead of silently re-granting.
- **Mobile knowledge-graph filters** — A responsive filter sheet with active-filter summary chips, live result counts and safe-area-aware canvases replacing the fixed sidebar.
- **RSS list article cards** — Responsive measured cards with multi-line headlines, expanded excerpt/author, a permanent details toggle and keyboard focus throughout the List view.
- **Mobile reading priority** — The priority control is reachable on phones with a themed preset sheet (five presets + fine-tune slider), safe-area-aware toolbars and labeled levels.

### Fixed & Improved

- **Linux AppImage runtime & graphics** — Isolated AppImage runtimes and refined the NVIDIA graphics policy.
- **Desktop session customization** — Restored bounded customization in the session dialog.
- **Podcast transcription** — Podcast views reuse already-saved queue transcripts instead of re-transcribing.
- **Assistant fixes** — The Learning Agent readiness message names the real blocker, the mobile model picker stays in-sheet and scrollable, and explicit response sources are preserved when generating flashcards.
- **RSS & review on mobile** — Article selection survives context menus, and the review source title is contained with a details disclosure.

## [3.4.0] - 2026-10-19

### Added

- **Unified Assistant Experience & Conversation Architecture** — Rebuilt the AI assistant foundation with a canonical SQLite conversation repository, automated migrations, legacy conversation import, deterministic context routing, fail-closed scope authorization, and reading-state return links across desktop and mobile.
- **Mobile Assistant Chat Composer & Gesture Sheet** — Redesigned the mobile assistant with a chat-style composer, slash-command add menu, gesture-driven bottom sheet, semantic haptic feedback, native dictation integration, and compact chrome.
- **Unified Command Palette Registry** — Centralized command actions into a unified registry with expanded destination coverage and implemented previously unhandled actions.
- **Fal.ai Audio Editions** — Added Fal.ai voice synthesis integration for creating Audio Editions across desktop and mobile platforms.
- **Legal Pad Paper Theme** — Added a classic yellow Legal Pad paper texture material to the reader and theme collection.
- **Windows Sparse Package Identity** — Added sparse MSIX package identity registration and automated manifest validation for shipped Windows release artifacts.

### Fixed & Improved

- **Windows Launch & Manifest Resolution** — Fixed application startup by shipping a launchable embedded manifest and reading it directly without external mt.exe dependencies.
- **Extract Summaries Opt-in** — Made progressive-disclosure AI summaries opt-in so that reviews default to full extract content unless explicitly enabled in settings.
- **Document Q&A & Video Grounding** — Grounded single-video turns in complete transcripts and ensured Document scope grounds directly in live document evidence.
- **Android Stability & Plugin Manager** — Restored `TauriActivity` as `MainActivity` superclass to ensure plugin manager initialization and proper lifecycle handling.
- **Mobile Layout & Viewports** — Simplified mobile deck management, ensured queue customization dialogs layer above the bottom navigation bar, and kept Audio Edition cards constrained within mobile viewports.

## [Unreleased]

### Changed
- **Extract AI summaries are now opt-in** — Progressive-disclosure summaries for extracts are generated only when *Settings → AI → Summarization → Generate AI summaries for extracts during review* is enabled (off by default). New extracts start with progressive disclosure off, choosing level 0 in the extract editor now persists, and disabling the setting shows the full extract text without deleting cached summaries.

## [3.3.0] - 2026-10-15

### Added
- **Command Palette** — Rebuilt the palette as a themed command hub for searching and launching actions across Plethora.

<img src="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-assets/v3.3.0/command-palette.png" alt="Command palette" width="720">

- **Document Q&A — Ask your library** — Open library questions in a grounded workspace, choose source collections, and get answers from matching passages with citations.

<img src="https://raw.githubusercontent.com/melpomenex/Plethora/main/docs/release-assets/v3.3.0/document-qa.png" alt="Document Q&A — Ask your library" width="720">

- **Capture activity** — Added saved browser links to the Dashboard capture activity, alongside captured content.
- **Windows transcription acceleration** — Added GPU acceleration for transcription on Windows.

### Fixed & Improved
- **Dashboard and tab recovery** — Fixed dashboard reopening and detached tabs after split collapse, and unified capture activity.
- **Queue navigation** — Restored the Back to Queue and Go to Dashboard actions, improved mobile queue detail scrolling and dismissal, and preserved the volume rocker for queue audio.
- **EPUB covers** — Improved cover sizing and section selection so covers fit the reader correctly.
- **Default theme** — Set Obsidian Noir as the default theme.

## [3.2.0] - 2026-10-11

### Added
- **Chatterbox Local TTS & Voice Cloning** — Integrated local text-to-speech and zero-shot voice cloning with an OpenAI-compatible API, GPU acceleration probing, and preset integration in the Create Audio Edition dialog.
- **EmbeddingGemma 2 Multimodal Embeddings** — Added EmbeddingGemma 2 support with Matryoshka Representation Learning (MRL) dimension slicing, dynamic model listing in settings, vision embeddings on mobile, and automated library re-indexing.
- **Native Mobile Haptics & Feedback Engine** — Complete native haptic feedback foundation for review grading, navigation, pull-to-refresh, and deck management, with a General settings opt-out switch.
- **Mobile Ask Sheet & Selection Actions** — Bottom-sheet Q&A composer on mobile with passage, document, and library scopes, docked citations, and intelligent gesture handling.
- **App-Wide Context Menus** — Unified right-click context menu framework delivering surface-tailored actions across documents, decks, review queues, citations, and RSS feeds.
- **Model Reasoning in Assistant Replies** — Interactive disclosure to inspect internal model thinking tokens and reasoning chains during assistant conversations.
- **Coordinated Mobile Back Navigation** — Robust multi-layer Android back handling architecture preventing startup races and coordinating drawer, sheet, and tab dismissals.

### Fixed & Improved
- **Anki Cloze & Package Export** — Correctly map raw cloze markers to native Anki clozes during APKG and CSV exports, and connect native file save dialogs to deck exports.
- **TTS Chunk Recovery & Subprocess Safety** — Resume failed read-aloud chunks at the active reading position without restarting from the beginning, cap request payloads at 500 characters, and sanitize AppImage Python environments.
- **Dynamic Adaptive Queue Engine (DAQE)** — Consult the decision model immediately on initial queue loading when adaptive ranking is active.
- **RSS Feed Reading & Selection** — Retain unread item selection and scroll offsets during reading sessions, and expose full document selection menus in article readers.
- **Mobile Reader & UI Polish** — Correct EPUB cover aspect ratios, improve reader table-of-contents navigation, refine pull-to-refresh animations, and restore transparency for animated background themes.
- **Android Native Library Packaging** — Resolve startup back recovery races and enable legacy packaging so native libraries extract reliably to native directories.

## [3.1.0] - 2026-10-04

### Added
- **Saved Queues** — Create, manage, and persist custom queue presets with customizable filters, sorting, and session goals. Features dedicated toolbar and dropdown integration, quick-switching via Command Palette, and starter presets across 6 locales.
- **Dynamic Adaptive Queue Engine (DAQE)** — Adaptive queue ranking that dynamically balances cognitive load, urgency, spacing, retention goals, and session targets. Supports decision-model providers including OpenAI and Cloudflare Workers AI with explicit session goal guidance.
- **Cactus Whistle Speech-to-Text** — Cross-platform on-device speech recognition powered by the Cactus Whistle STT model, with exhaustive native handling across desktop and mobile.
- **Audio Editions in Queue & Voice Selection** — Listen to long-form content, articles, and PDFs directly in your review queue with multi-part position resume, voice selection, live auditioning, and section synthesis.
- **Pocket-TTS Runtime Provisioning** — Automatically provision and execute the Pocket-TTS runtime directly from the application via `uv`.
- **Enhanced Mobile Web & Article Reader** — Generalized selection actions to saved web articles, ranking the most-used actions on mobile and maintaining an active selection bridge across iframes.
- **Inline Product Showcase** — Added a 49-second animated preview reel directly to documentation showcasing Plethora's core workflows.

### Fixed & Improved
- **Audio Edition Extraction & Playback** — Support PDF text extraction for Audio Editions, repair section synthesis extraction, improve generation UX, and resolve codec playback errors.
- **Saved Queue & Review Invariants** — Resolve foreign key errors on saved queues, sync session goals and DAQE presets to settings upon selection, and properly resolve stored queue strategies.
- **Mobile UI & Styling** — Fix audio edition dialog clipping and tag editor translucency on mobile, repair mobile queue layouts, and prevent raw icon names from rendering as text labels.
- **Review Fallbacks & Media Controls** — Repair card source fallback navigation, SponsorBlock settings, and narrow command scoping when archiving finished videos.
- **Linux AppImage Subprocess Environment** — Prevent `PYTHONHOME` from leaking into Python subprocesses, and restore YouTube HTML5 playback in AppImages.
- **Cross-Platform CI & Packaging Stability** — Extensive build and packaging hardening: Linux runner swap and memory allocation, serial linking with LLD, Windows sparse identity MSIX integration, MSVC build fixes, and Android/iOS build timeout and signing improvements.

## [3.0.0] - 2026-09-23

# What’s changed since Incrementum?

Plethora is much more than a rebrand of Incrementum. Since the transition, the app has received major new learning, reading, AI, audio, mobile, synchronization, and interface capabilities.

## New and significantly expanded features

* **FSRS-7 scheduling** — Plethora now uses FSRS-7 as its production spaced-repetition scheduler.
* **Material 3 interface** — a major redesign of navigation, dialogs, controls, review UI, settings, document surfaces, TTS controls and mobile navigation while retaining Plethora's themes and E-Ink mode.
* **Flashcard source navigation** — jump from a flashcard directly back to the exact passage it came from, then return to your review session.
* **On-device AI** — expanded local AI support across Apple Intelligence/Foundation Models, Android native AI/ML Kit, and Windows System AI/Foundry Local.
* **On-device speech recognition** — including offline Android audiobook and podcast transcription.
* **Improved local transcription** — Nemotron support, GPU acceleration, automatic CPU/GPU selection, resumable model downloads and better progress reporting.
* **Audiobook upgrades** — import multi-file audiobooks as a single book with chapters, improved M4B handling, and synchronized ebook/audiobook word highlighting.
* **Language Learning Mode** — vocabulary and phrase tracking, sentence learning, practice history, tutoring, SRS integration and video/audio language-learning tools.
* **Smarter browser capture** — save images, capture image occlusions, import X/Twitter threads, improved YouTube capture, offline queuing and better capture provenance.
* **Native X/Twitter thread reading** — threads, quoted posts and sources are imported into a dedicated reader instead of being treated as generic webpages.
* **Improved article and arXiv importing** — better reader-mode extraction, offline images, dark-theme support, fixed figure loading and more reliable resource handling.
* **Capture Activity dashboard** — see how much you're capturing and whether it came from the browser extension, native sharing, RSS or manual imports.
* **Smart Tagging and knowledge tools** — expanded semantic tagging, knowledge connections, learning paths, knowledge-health analytics and AI-assisted learning workflows.
* **Privacy controls** — explicit consent for cloud AI operations and stronger local-only/on-device routing.
* **Expanded iOS support** — native sharing, document/photo scanning, Apple Intelligence integration, and major startup/reliability work.
* **Animated themes and improved customization** — GPU-accelerated visual themes, improved theme selection and extensive accessibility/contrast refinements.

## Major improvements and fixes

* Dramatically faster importing of certain large EPUBs.
* More reliable EPUB rendering and theming, especially on Android.
* Better text selection and double-tap paragraph actions on mobile.
* More reliable TTS position saving, pause/resume and word highlighting.
* Working Android lock-screen/headset media controls with document metadata.
* Improved YouTube playback and capture.
* Better cold-start and first-open performance.
* Major synchronization reliability improvements.
* Better handling of article images and arXiv figures.
* Reduced memory/resource retention in long-running reading and audio sessions.
* Numerous Linux, macOS, Windows, Android and iOS platform-specific stability fixes.
* Major build, packaging and release-pipeline improvements.

## Existing Incrementum data is preserved

Plethora includes migration support for Incrementum databases, application data, archives, keychain entries, browser-extension protocols and integrations. Existing `.incrementum` archives remain supported alongside the new Plethora formats.

In short: Plethora retains Incrementum's core incremental-reading foundation, but the reader, review system, AI stack, audio system, mobile experience, synchronization layer and visual interface have all undergone substantial development since the rename.

## [2.7.0] - 2026-08-16

### Added

- **PDF Reflow Engine (1st pass)** — Transforms fixed multi-column PDFs into a responsive, continuous reading view tailored for mobile screens and custom font sizes. Powered by a high-performance Rust analysis engine that reconstructs reading order, multi-column blocks, paragraphs, headings, tables, equations, and figures with automated caption association. This is a **1st pass** release of the reflow engine and will be actively refined and improved upon in subsequent updates.
- **20 Rules of Knowledge Formulation command (`/20rules`)** — Invoke `/20rules` or `/formulate` across the Assistant Panel, Document Q&A, and Flashcard Studio to generate high-retention, atomic flashcards strictly adhering to Dr. Piotr Wozniak's 20 Rules of Knowledge Formulation (minimum information principle, cloze deletion, combating interference, avoiding complex enumerations).
- **Desktop PDF context menu** — Right-clicking selected text in the desktop PDF viewer now brings up the full selection context menu (Create Extract, Add Note, Highlight colors, Dictionary/Thesaurus, Flashcard formulation, Explain, Summarize, Learn This), bringing parity with the EPUB reader.
- **Gauntlet Loop workflow** — Added the Gauntlet Loop skill and workflow for systematic build-and-critique evaluation loops against concrete quality bars.

### Fixed & Improved

- **Mobile PDF toolbar spacing & notch clearance** — Reader toolbars consume horizontal safe area insets and minimum edge padding, preventing controls from hugging screen edges in portrait and landscape orientations.
- **Touch selection dismissal in reflow view** — Scrolling through reflowed documents on touch screens reliably dismisses the selection actions sheet without wedging native text selection.
- **First-activation view loading reliability** — Resolved a hydration race condition where Queue and Documents views could render empty on first launch until navigating away and back.
- **Backend memory & formatting hygiene** — Standardized formatting and tightened safety invariants across database, queue, and background transcription subsystems.

## [2.6.2] - 2026-08-14

### Fixed & Improved

- **In-place updates repaired on Windows and Linux** — "The in-place update failed. You can still download the installer manually." had three separate root causes, all fixed. **Windows** had shipped no updater artifacts at all since v2.3.0: the release build succeeded, but the post-build verification step crashed on a `tar` invocation it couldn't resolve on Windows runners, and the failure was silently ignored — so the installer and its signature never uploaded and the update manifest carried no Windows entry. The verification script now resolves `tar` explicitly, and a missing Windows artifact fails the release loudly instead of being dropped. **Linux (AppImage)**: the v2.6.1 update package's signature did not match the bytes actually uploaded (v2.6.0 was fine — a release-pipeline flake nothing detected), so every in-place update to 2.6.1 failed signature verification mid-download; releases now re-verify each platform's signature against the published update manifest after shipping, so this class of breakage can't reach users silently again. **Linux (deb/rpm)**: in-place updates are architecturally impossible for system packages (the updater must replace the running `/usr/bin` binary), so the update dialog now offers the matching package download instead of an install that could never succeed.
- **Windows installer ships the real ONNX Runtime again** — the NSIS bundle had degraded to carrying only a 10 KB re-export shim instead of the full `onnxruntime.dll`, which crashed local transcription at model load with an API-version mismatch. The build now copies exactly the ONNX Runtime DLLs the sherpa-onnx sidecar imports, provisioning is keyed on the runtime version so exe/DLL mismatches can't ride a stale cache, and the bundle verifier requires the real DLL inside the installer archive before upload.
- **Update errors are now readable** — when an in-place update does fail, the dialog shows the updater's actual error (previously a technicality in how errors are delivered meant every failure displayed the same generic message, hiding the real cause from users and logs).

## [2.6.1] - 2026-08-14

### Fixed & Improved

- **Scroll Mode no longer skips the flashcard you're looking at** — Rating a document (e.g. an EPUB) revealed the next item — frequently a flashcard — which flashed on screen and was then silently skipped in favor of the following document. Any store refresh that landed after the rating (the sync engine's debounced document reload being the usual one) rebuilt the scroll session around a numeric index, displacing whatever you were viewing. Rebuilds now re-anchor to the item itself: it stays current no matter what triggered the rebuild, its reveal state survives, and an item the recomposition dropped is re-inserted so you can still finish it (only externally deleted/suspended items advance off). The session's composed mix is also frozen for the session's lifetime, so rating a document no longer shrinks the session and quietly drops cards it had promised from the tail. Queue-list sessions get the same guarantee.
- **Pinned so it can't regress** — The stability invariant is locked down by three layers of tests: pure-function tests for the re-anchor helper plus pinning tests that document the displacement hazard itself (rating each document and rebuilding changed the item at the rater's index in 11 of 11 positions with the real composition and ordering code), an effect-sequence simulation of the exact build → rate → unlock → rebuild race, and a full component-level regression test that renders Scroll Mode, rates a document, fires a document reload, and asserts the flashcard is still on screen and unrated — verified to fail on the pre-fix code, so any future trigger of this class trips it immediately.
- **Overlay controls recover anywhere over the content** — The scroll-mode controls (rating orbs, bottom actions, progress bar) are revealed by mouse movement on the window and hide after a few idle seconds — but the EPUB/HTML reading surface renders in an iframe that swallows pointer events, so once they hid you had to reach the top bar, a side rail, or a screen edge to summon them back. Pointer movement inside the content is now bridged to the app window: moving the cursor to the bottom of the screen (or anywhere over the page you're reading) brings the controls right back.

## [2.6.0] - 2026-08-14

### Added

- **Edit cards during review** — Press Cmd/Ctrl+E or the pencil button on a review card to open the inline editor right over the session, Anki "edit during review" style. Basic and Q&A cards edit question, answer, and tags; cloze cards edit the raw cloze markup with a live preview (saves without a cloze marker go through with a warning, mirroring Anki). Complex cards such as image occlusion hand off to the Studio composer. Edits are versioned, persist immediately, and never touch scheduling state, so due dates and review history are safe while you fix a typo mid-session.

### Fixed & Improved

- **Occlusion images fully visible before the reveal** — A tall source image used to overflow the review card and clip occlusion regions out of view until you answered. The image is now aspect-preserved inside a height-capped frame, so every region is on screen while the answer is hidden, and the answer-hidden card area scrolls on desktop exactly like the answer-shown one.
- **Occlusion masks are now opaque** — The boxes used to render at 85-88% transparency, letting the answer show through. They now render fully opaque by default (an explicit color chosen in the composer is still honored), consistently across review, the composer's card preview, and the lightbox.
- **Card edits persist directly** — Content edits now write question/answer/cloze text straight to the database instead of relying on the sync subsystem's upsert, and tag edits from the inline editor go through the real tag-update path instead of a no-op call. The browser (PWA) backend gained the same content and tag semantics, and image assets resolve identically under either backend.

## [2.5.1] - 2026-08-14

### Fixed & Improved
- **Windows Release Build** — Fixed environment PATH resolution during sidecar verification so Windows bundles pass CI validation.
- **Arch Linux Build Workflow** — Added `cmake` dependency to `build-arch` CI pipeline.

## [2.5.0] - 2026-08-14

### Added

- **Expanded on-device AI (Gemini Nano) on Android** — summary/Q&A, flashcard generation, explanations, extract analysis, review hints, and image study now run entirely on-device through ML Kit / AICore with streaming, cancellation, and capability-aware routing. The model downloads inside the app and works fully offline and private. Gemini Nano runs on flagship devices with sufficient RAM, including the **Google Pixel 8, 8a, 8 Pro, Pixel 9, 9 Pro, 9 Pro XL, and Samsung Galaxy S24 series**; the status panel reports `device_unsupported` and falls back to your cloud provider elsewhere.
- **AI actions on a text selection (mobile)** — selecting text in the reader now surfaces AI actions, and the surrounding context is sent along with the selection so responses stay grounded in the page you're reading.
- **Camera capture → flashcards (Image Registry)** — take a photo on-device and generate flashcards from it without the image or text ever leaving the device.

### Fixed & Improved

- **Queue filters show the right items** — "Due All" now includes due documents, extracts, and flashcards across all collection scopes instead of omitting learning items, and "New Only" now excludes read, scheduled, and overdue items so only genuinely new items appear.
- **Scroll Mode is no longer a dead end** — the "Nothing to Read" empty state now offers Reset Filters and Customize Session actions, so you're never trapped when session filters yield zero items.
- **Document Q&A `#` section mentions resolve correctly** — section references now skip zero-length Table of Contents entries and resolve the actual chapter body heading in EPUB and PDF, so `#section` mentions land on the real prose instead of the TOC.
- **Knowledge Universe stays centered** — the WebGL galaxy now recenters its camera target on the layout center on load and resize, so node clusters no longer drift into the screen corners.
- **Schedule workload headers render their values** — the daily-average and peak-day labels now format their `{count}` and `{date}` values instead of showing raw template placeholders.
- **NotebookLM auth/listing errors** — authentication and listing failures now surface a clear error with a re-authenticate flow instead of displaying an empty workspace under a misleading "Connected" badge.
- **Library import and category filter** — imported items now pick up the default category instead of landing uncategorized, and the Library gained a category filter.

## [2.4.0] - 2026-08-13

### Added

- **Editable tags across the app** — documents, extracts, and flashcards now share one accessible tag editor with optimistic persistence, rollback, and live synchronization across Documents, Queue, Schedule, Review, and detail surfaces; the Schedule data grid also keeps headers, rows, and expanded metrics aligned through scrolling and overflow.
- **Per-item learning statistics** — documents, extracts, flashcards, and RSS items gain compact summaries plus a full statistics view for active time, sessions, scheduling, review history, content, and progress. Reader and Queue tracking now records idle-aware active time instead of inflating totals with unattended wall-clock time.
- **Reader memory lifecycle and measurement foundation** — PDF and EPUB resources are disposed when readers close, desktop PDFs use bounded range loading instead of whole-file IPC copies, expensive reader residency is capped with state restoration, and a deterministic Linux memory harness plus non-blocking CI diagnostics make retention regressions measurable.
- **Gemini in the Assistant provider list** — Gemini is available in the static Assistant provider catalog, with regression coverage ensuring provider choices persist across documents and sessions.
- **Podcast Assistant flashcard workflow** — Podcast View now renders generated card batches with copy and state-aware Create deck/Open deck actions, and its Assistant panel can be resized on desktop while retaining its mobile sheet behavior.

### Fixed & Improved

- **Optimal Sessions honor their composition sliders** — Documents, Extracts, and Flashcards percentages are now the authoritative mix, ordering follows the configured ratio, zero excludes a type, and shortages are reported instead of silently replacing the requested composition.
- **Transcription provider routing is truthful and resumable** — audiobook, podcast, Documents, bulk, and background transcription paths consistently honor the selected provider, model, and language; progress labels name the engine actually running, unavailable choices fail with actionable guidance, and interrupted audiobook jobs resume from persisted checkpoints.
- **Audiobook chapter context works across AI surfaces** — Assistant, Document Q&A, and Flashcard Studio share transcript-backed chapter catalogs, rehydrate visible `#` mentions at send time, and send only the selected chapter instead of front matter, a stale range, or the full transcript.
- **Generated cards stay attached to the right source and deck** — Assistant, Document Q&A, Flashcard Studio, and Podcast card batches preserve card IDs, document ownership, and deck tags. Named decks are tag-scoped instead of absorbing unrelated cards, Anki imports create their source deck, and historical card-only imports restore missing decks without duplicating cards.
- **Section recovery is more reliable** — deep EPUB outlines, repeated table-of-contents headings, flattened content, and title-page matches now resolve to the real section body with clearer diagnostics when a mention cannot be resolved.

## [2.3.0] - 2026-08-10

### Added

- **Redesigned Schedule workspace** — the Schedule tab is now a unified three-level workspace: a header with date scope and Agenda/Data grid toggle, a workload band with an interactive 14-day forecast rail and insight strip, and a windowed content region built from a pure schedule view model.
- **Image Occlusion Composer** — a dedicated full-screen composer is now the single authoring surface for occlusion cards: draw, select, move and resize (corner/edge handles), zoom and pan (100–800% with fit-to-view), keyboard nudge/resize, multi-select, undo/redo, touch-first input, and in-context AI suggestions you can accept or reject.
- **Library-wide Extracts tab** — a new Extracts toolbar button opens a tab listing extracts across all documents, grouped by source document with jump-to-source navigation, and the toolbar rail expands on hover to reveal button labels.
- **Q&A answers cite exact locations** — document Q&A answers now carry retrieval citations as structured data and render an interactive sources footer that jumps to the exact passage the answer came from.

### Fixed & Improved

- **Accurate PDF text selection** — PDF selection now spans correctly and the committed-selection overlay persists, so highlights and selections stay put.
- **Queue View decluttered** — the unused "Manual Browse" mode is removed: no more toolbar toggle, browse control bar, or conditional hint. The queue stays fully navigable by clicking items, and the inspector keeps showing details for the focused item.
- **Desktop audiobook playback fixed** — audio plays back through a loopback media server instead of stalling.
- **EPUB source jumps fixed** — jumping to a source span lands on the right page anchor, and document Q&A focus stays on the Whole Library scope.
- **Rating orbs hidden in Documents view** — opening a document from the Documents view no longer flashes the queue's rating orbs.

## [2.2.0] - 2026-08-10

### Added

- **NotebookLM artifact import** — every Studio artifact type can now be brought into your library: Reports and Study Guides import as Markdown documents; Mind Maps and Data Tables keep their interactive viewers; Audio Overviews import as podcast-style items, Video Overviews as video items; Slide Decks import as PDFs; and Infographics import as image documents that are also added to the Image Registry (deduplicated by content). Imported artifacts land at the collection library root and become Queue-eligible.
- **Image document type** — images are now a first-class file type with their own viewer (display, zoom, pan), shown distinctly in library listings and tabs.
- **Slide Deck and Infographic generation** — two new Studio tiles with per-type options (deck format/length, infographic orientation/detail/style), plus a dedicated Report tile.
- **Artifact viewer actions** — Copy, Copy as Markdown, Save to Library (honors the active collection), and Export via the native save dialog.
- **Playback position memory** — video and audio artifacts remember where you left off, and the position carries over when the artifact is imported into the library.
- **Handbook search** — search the in-app handbook with jump-to-match navigation.
- **Attach library documents as sources** — pick an existing library document to add as a NotebookLM source, with pending-status tracking and duplicate detection.

### Fixed & Improved

- **Notebook creation works on the first click** — the title is sent directly to NotebookLM via an in-app dialog (no more `window.prompt`/closure bug), with spinner and error toasts; creating from the empty state selects the new notebook.
- **Artifact viewing fixed for images, PDFs, video, and audio** — infographics display as images and slide decks as PDFs; video/audio now resolve through the app's media pipeline with a blob fallback, so previously "unplayable" artifacts play.
- **Study Guide now produces a study guide** — the tile was previously generating a briefing doc; the backend `study-guide` arm is now reachable.
- **NotebookLM CLI JSON parsing fixed** — notebook creation and source-add now parse the pinned CLI's nested output shapes, so both operations succeed instead of failing with "did not return ID".
- **Handbook translation pipeline fixed** — translated handbooks no longer lose paragraph breaks (table rows/list items glued to paragraphs) and fullwidth/marker characters are normalized.

## [Unreleased]

### Added

- **Images as a document type** — image files can now be stored, listed, and opened as first-class library documents with their own viewer (display, zoom, pan) instead of falling through to the generic type. Infographics imported from NotebookLM arrive this way, and are OCR'd on import through your configured provider so they stay extractable.

### Changed

- **NotebookLM Study Guide now produces a study guide** — the Studio's "Study Guide" button previously requested the briefing-doc report format; it now requests the study-guide format the label always promised. Previously generated jobs are unaffected.

## [2.1.1] - 2026-08-09

### Fixed & Improved

- **Faster SM-20 review scheduling** — the per-review preview path (used every time you grade a card) was spending almost all of its time cloning internal scheduler matrices. Replacing that clone with a purpose-built copy makes each grade evaluation over **25× faster**, so grade previews and multi-grade "what-if" computations return near-instantly even on large collections. Scheduling output is unchanged.
- **Faster Scroll Mode session ordering** — the combined-criterion sort that arranges each Scroll Mode session was recomputing a per-card hash on every comparison. Hoisting that work out of the sort makes session building **~38× faster**, cutting the wait when you open or rebuild a session.
- **Faster file manifest sync** — adding files during sync re-read the sync feature flags twice per entry; reading them once cuts the bulk-add cost roughly in half.
- **Faster large Anki deck import** — looking up each imported card's note was an O(n²) scan that scaled poorly with deck size. Indexing notes by id makes importing a 2,000-card deck **~4× faster**, with larger decks benefiting more.

## [2.1.0] - 2026-08-08

### Added

- **Neural review ("Go neural")** — an optional exploratory mode built on spreading activation. While reading in Scroll Mode, click "Go neural" to build a fresh review sequence that spreads outward from the current document, card, or extract through five kinds of connections: concept groups (your tags), inter-element references, descendants, semantic similarity (via your RAG embeddings), and parent/siblings. Closer connections surface earlier; the queue refills automatically as you work through it. Exit returns you to exactly where you were — neural review never touches your priority queue or scheduling.
- **Hierarchical priority queue** — every document, extract, and card now sits in one ranked priority queue. Priority is a *position*, not a stored value: setting 70% moves an item to the 70% mark of your collection, and the percentage shifts naturally as your library grows. Cards gain the same 0–100 priority control as documents, and the priority popup shows each element's live rank ("Position X of N"). Bulk-setting many items to the same percentage arranges them in order rather than creating ties.
- **Auto-postpone** — when outstanding material exceeds a session's capacity, the lowest-priority surplus is postponed automatically, with settings for the capacity, priority threshold, and difficulty bias.
- **Card search in the Documents view** — searching now returns matching flashcards in a "Cards" result group alongside documents, using the same query grammar (`text`, `tag:`). `tag:` matching is now substring-based, so `tag:occlusion` finds `image-occlusion`.
- **Maintained "Browser Extension" deck** — cards imported from the browser extension are now surfaced in the Deck Manager through an auto-maintained deck, with provenance tags preserved when moving cards between decks.
- **Composition sliders** — Scroll Mode composition is set with Documents / Extracts / Flashcards sliders instead of a single flashcard percentage, and the help text clarifies that sliders control *count* while priority controls *order*.
- **Scroll Mode keyboard shortcuts** — Space reveals a flashcard's answer; the 1–4 number keys rate the current item.
- **Performance benchmark gate** — a CI gate compares every benchmark suite against recorded baselines (anchor-normalized to survive runner-class differences) and enforces a bundle budget, guarding against silent regressions.

### Fixed & Improved

- **Scroll Mode skipped flashcards/extracts** — residual wheel momentum or a queued swipe event arriving after advancing onto a card would flash it and immediately skip it; flashcards and extracts now require an explicit rating or dismissal.
- **Dismissed documents reappeared in Scroll Mode** — Dismiss advanced the item but a later rebuild re-inserted it; the documents store is now patched immediately so the dismissed item stays gone.
- **"All flashcards sequentially" queue bug** — a flashcard-leaning filter no longer degrades Scroll Mode to sequential cards; the document pool is topped up from the wider store and ordered by priority.
- **`#` section index froze Scroll Mode on open** — the section-tree build now runs on first input focus instead of document open, so opening a large EPUB no longer stalls.
- **Enter did nothing in input modals** — the priority popup and other input-driven custom modals now confirm on Enter (Confirm dialogs stay click-only).
- **Dismissible "viewed this session" badge** — the Due Today progress badge can now be hidden with a dismiss button; it reappears only once more items are viewed.
- **Document count drift** — `extract_count` / `learning_item_count` only ever grew; they are now maintained by triggers and a one-time repair, so the "has extracts/has cards" signals stay accurate across deletes and cascades.
- **OpenRouter pricing** — provider pricing is normalized to USD per 1K tokens for correct cost accounting.
- **EPUB rendition crash** — the rendition task queue is stopped before teardown to avoid a `_display` crash.
- **RAG retrieval state** — retrieval now reports hits / no-match / empty-index explicitly instead of failing silently, and the database open path is hardened.

## [2.0.0] - 2026-08-07

### Added

- **Reader extraction with manual occlusion & richer mentions** — a new reader pass extracts cleaner content, adds manual occlusion support, produces richer `#` section mentions, and surfaces explicit browser-side failure states instead of failing silently.
- **Loopback web proxy for the in-app browser** — web pages now load through a loopback proxy with direct selection extraction, so paywalled/rewritten and chunked pages capture reliably.
- **Queue multi-select & bulk actions** — select multiple queue items for bulk actions, with stable order preserved on reactivation and improved list performance.
- **Scroll Mode follows the Queue List's order** — Scroll Mode now tracks the Queue List's exact ordering rather than an independent one.

### Fixed & Improved

- **`#` mentions delivered placeholder bodies** — the assistant now delivers the real chapter body for `#` mentions and rebuilds the section tree on retry so mentions resolve on the first send.
- **LLM provider persistence** — provider selection is now centralized, so it survives restarts consistently instead of drifting between views.
- **Chunked upstream pages failed to render** — hop-by-hop headers are now stripped in the browser proxy, so chunked upstream responses render correctly.
- **Queue ignored the flashcard percentage and Item Types toggles** — both are now honored, so the queue composition matches the configured filters.
- **Queue froze and jumped to #1 on session exit** — session teardown no longer stalls the queue or resets its position.
- **i18n gaps and placeholder mismatches** — backfilled missing translations across the queue and sync surfaces and fixed placeholder mismatches; the handbook documents queue ordering and backfills its translations.
- **Sync startup/runtime lag** — real-time Yjs sync is hard-disabled to eliminate the boot and runtime stalls it caused.
- **General stability and performance** — assorted hardening across sync, the queue, and the browser pipeline.
- **Firefox extension install path** — the signed browser-sync XPI is now hosted on GitHub Releases and the install links point at the working download URL.

## [1.99.1] - 2026-08-04

### Fixed & Improved

- **QR scan-to-join silently failed on Android** — `scanner.start()` was rejected with a `play()`-interrupted `AbortError` that surfaced as a permanent scan failure; the camera start is now retried so joining a room by QR works on Android.
- **QR scan failures were invisible** — errors from the scanner were swallowed silently; they now surface to the user instead of leaving the scan modal hanging.
- **Auto-download never triggered on Android** — `isOnWifi` returned false inside the Android WebView (the Network Information API isn't available there), so file auto-download was blocked; Wi-Fi detection now works on Android.
- **EPUB files failed to download from sync** — the `encryptedMetadata` field used Rust serde casing the TS side didn't send, and metadata wasn't included in the file summary; both fixed so EPUBs transfer correctly.
- **Duplicate documents on re-download** — the document `fileId` dedup check re-read the whole library on every candidate; now cached, eliminating repeated full scans during sync download.
- **Per-device room key could desync from the shareable secret** — older builds replicated the derived room key, which could leave the cached key and secret out of sync; a non-secret binding digest now lets `roomCrypto` detect that state on every boot and deterministically repair the key from the shareable secret.
- **Native secure-storage calls starved the async worker pool** — `keyring` calls are blocking OS/Keystore IPC; running them inline in `async fn`s starved the Tokio worker pool and stalled the boot chain on Android. They now run via `spawn_blocking`.
- **Old document rows were rejected by Rust on sync** — several Rust `Document` fields were added after sync first shipped while the TS interface kept them optional; passing a stale compacted row through made Tauri reject the command. Synced documents are now normalized to the full DTO before invoke.
- **Device-local file paths leaked into replicated payloads** — `filePath` portability is now a single shared check (`isPortableFilePath`) used by both publish and seed paths, so only URL-backed content replicates.
- **fileManifest rows never left the outbox** — its domain lacked a registered delta-log publisher, so `drainSyncOutboxBatch` left every row "pending" forever and peers never discovered files to download. A publisher is now registered for it.
- **Pending delta-log inbox wasn't replayed** — messages received before the router was ready were dropped; the inbox is now replayed on boot so cold-start converges.
- **Delta-log router and progressive scheduler hardening** — additional replay/queue robustness, checkpoint settle improvements, and bounded progressive-pull scheduling to keep cold-start memory bounded.

## [1.99.0] - 2026-08-03

### Added

- **Delta-log sync transport (live, opt-out)** — the new zero-knowledge sync engine is now enabled by default (`VITE_SYNC_DELTA_LOG=true`). It drives each room through a cutover state machine (drain → seed → dual → verified → cutover → quiesced → retired), seeds the local library to the delta-log server, and pulls/converges across devices. Validated end-to-end on a real two-device room (mac + Android): 1401 rows pushed and converged, both devices at cursor head.
- **Boot-time cutover orchestrator** — `runCutoverOrchestrator` builds the delta-log config, registers the room (TOFU), starts the pull loop + WebSocket notifications + presence heartbeat, and advances the room one phase per boot up to `verified`. Triggered at boot and on room join/create.
- **Per-domain seed readers** — read every SQLite row for each synced domain carrying its existing HLC verbatim, so seeding is idempotent and order-independent under last-writer-wins.
- **File-manifest SQLite projection** (migration 069) — `FileManifest` now hydrates from a durable SQLite cache and keeps it in sync, so the manifest survives a restart without the Yjs document.
- **Delta-log presence wiring** — `reportPresenceViaDeltaLog` / `refreshOnlineDevicesFromDeltaLog` are now called from the orchestrator's presence tick, bridging the device roster into the existing peer-discovery read path.

### Fixed & Improved

- **CORS preflight blocked the delta-log API** — the server only allowed `Content-Type`, rejecting the `X-Sync-*` auth headers every signed request carries; fixed and deployed server-side.
- **"New room" did nothing on desktop** — `SyncSettings` used the native `confirm()` (a no-op in WKWebView); switched to the in-app modal.
- **Orchestrator silently no-op'd** — empty sync URL with no default fallback; now falls back to `wss://sync.readsync.org`.
- **Startup lag when sync enabled** — the seed (1400+ rows) ran on the boot critical path (~19s stall); now fire-and-forget, startup is back to <1s.
- **Drain gate never satisfied** — it polled the *global* scheduler to idle, but the scheduler is shared with replicators that never stop; relaxed to a bounded settle period gated on dead-letters only.
- **Orchestrator behavior invisible in logs** — webview `console.*` doesn't surface in Rust stdout; routed through `@tauri-apps/plugin-log`.
- **Missing i18n keys** — all 21 `syncSettings.deltaLog.*` labels rendered as raw key strings; added to the English locale.
- **Migration panel didn't scale on mobile** — the domain table overflowed and the device roster wrapped badly; rebuilt with responsive Tailwind breakpoints (card grid on phone, table on desktop).

## [1.98.0] - 2026-08-03

### Added

- **Delta-log sync transport (feature-flagged)** — A new encrypted, cursor-addressed delta-log sync path is introduced behind the `deltaLogSync` / `deltaLogDualWrite` feature flags (off by default). Each entity ships as an AES-GCM blob plus a small plaintext envelope keyed by `key_tag = HMAC(roomIndexKey, domain || entityKey)`, so the server deduplicates to the newest row per key without ever decrypting — collapsing server storage and client cold-start from O(accumulated history) to O(live rows). Cold start is now paged and resumable (`sync_checkpoints` cursor) instead of materializing the whole document into the WebView heap at once.
- **Authenticated sync-log server** — The new `yjs-sync/file-service/syncLog/` service adds an ops table with push/pull/head/cursor endpoints, WebSocket seq notifications, and minimum-device-cursor garbage collection that deletes append rows and tombstones only once every registered device has read past them — removing the 30-day frame-TTL cliff that silently desynced any device offline longer than that. Every request is authenticated with an HMAC under the existing `manifestAuthKey`; the previous relay had no authentication at all.
- **Sync migration panel** — Sync Settings gains a migration status panel showing device check-in state and an explicit "finish migration" action, driven by a drain → seed → dual-run → verify → retire cutover state machine that seeds the delta log from SQLite (never from the Yjs document) and carries HLCs verbatim so seeding is idempotent.

### Fixed & Improved

- **Cold-start memory spike mitigation (Phase-0 stop-gap)** — Cross-device cold start previously spiked to roughly 20 GB of WebView heap because the stateless relay still sent `writeSyncStep1` with an empty state vector, causing y-websocket to encode the entire document on every connect, with every replayed query provoking another whole-document encode/seal/send. The relay no longer persists or sends `syncStep1` frames and the outbound encrypt path is bounded — cutting the spike while the delta-log migration proceeds. Independently revertible when Yjs is retired.

## [1.97.0] - 2026-08-02

### Added

- **DeepSeek LLM provider** — DeepSeek (`deepseek-chat`, `deepseek-reasoner`) is now a selectable Assistant chat provider, routed through the existing OpenAI-compatible request path (the same approach used for Gemini). DeepSeek's automatic prompt-cache hit/miss token counts are surfaced end-to-end, and cache hits are priced at the discounted cache-read rate in the model picker.
- **Configurable flashcard generation count** — Flashcard Studio's chat generation previously always produced ~7 cards regardless of context size, and the extract auto-generation path silently discarded its count option. A new "Flashcard generation target" setting (a fixed count or auto/density-based, scaling with the size of the selected context) is surfaced in both the Studio and AI settings, and the resolved target is threaded through the chat system prompt and the Rust extract-generation path.

### Fixed & Improved

- **Accurate deck totals and state breakdown in Review Home** — Deck rows previously read "0 due" whenever nothing was currently due, indistinguishable from an empty deck. Stats are now computed from the full learning-item set (total/due/new/learning/review) via a shared `computeDeckStats` helper so the deck list and deck-picker modal always agree, and an explicit "No cards yet" state is rendered for empty decks.
- **Live model refresh surfaces real errors instead of silently falling back** — A failed live model refresh used to silently fall back to a stale hardcoded model list. It now surfaces the real error instead of masking it with an outdated list.

## [1.96.1] - 2026-08-02

### Fixed & Improved

- **Release CI: Linux/Windows builds no longer fail on updater signing** — The release build for Linux (`.deb`) and Windows (`nsis`) targets requires signing update artifacts, but the workflow never passed `TAURI_SIGNING_PRIVATE_KEY`/`TAURI_SIGNING_PRIVATE_KEY_PASSWORD` through to the build step, so every release build for those platforms failed with "no private key" and only macOS ever completed. Non-release builds hit the same error because disabling the updater plugin (`plugins.updater.active`) doesn't stop Tauri from demanding a signing key — that's gated by the separate `bundle.createUpdaterArtifacts` flag, which is now also disabled for fast/PR builds.
- **Linux ffmpeg sidecar download hardened** — `download-sidecars.js` now rejects implausibly small downloads (an error page served with a 200 status) and falls through to a GitHub-hosted mirror instead of handing `tar` a corrupt archive, matching the existing Windows fallback logic. ARM64 Linux builds also gained a fallback mirror.

## [1.96.0] - 2026-08-02

### Added

- **Compact View sort shortcuts** — The Compact View sidebar gains **Extracts** and **Flashcards** quick-sort buttons, visually distinct from the Signals filters above them (a sort icon and no count badge, so "sort by extract count" can't be confused with "filter to only docs with extracts"). Both feed the shared sort state, so switching to List or Grid view keeps the same ordering.

### Fixed & Improved

- **Documents-tab performance on large libraries** — Opening the Documents tab no longer triggers a full per-document sync pass on every activation. Document publishing now skips the write when a document's clock hasn't advanced since the last publish, and file registration keeps a per-session cache so already-registered documents aren't reprocessed on every tab switch; the manifest lookup is also indexed once per pass instead of scanning per document, and the remaining work is batched with idle yields so a large first-time pass no longer blocks scrolling. The legacy list-mode card rows and Compact View table rows are now virtualized (only rows near the viewport are mounted), so libraries of hundreds of documents scroll and sort without the per-row rendering cost that previously dominated.
- **Extract count signals stay correct** — The Compact View "Has extracts" filter and the EXTRACTS column now read a server-persisted count instead of an in-memory value that was clobbered on every reload/collection switch. Creating or deleting an extract updates the document's `extract_count` in the same transaction, and a one-shot migration backfills the correct count for existing documents.
- **Alt+P priority popup seeds the real priority** — The priority popup now seeds from a document's actual current priority, including an explicit value of **0** (the Lowest preset). Previously a document deliberately set to priority 0 was indistinguishable from one never touched, so the popup reseeded to the neutral midpoint (50) instead of 0. A new `priority_explicitly_set` flag, flipped on every priority commit, distinguishes "user set this" from "never touched" without altering the existing priority columns.

## [1.95.1] - 2026-08-02

### Fixed & Improved

- **Assistant PDF context fallback** — The Assistant threw "Document context is unavailable for this request." on PDFs that Document Q&A read without issue, because it read its document text from a viewer-supplied context prop that is frequently empty for PDFs (the live page-window text hasn't been emitted yet, or stored/OCR/extracted text came up empty) and aborted before calling the LLM. The Assistant now falls back to the same authoritative text source Document Q&A uses (stored document content, then the Rust text extractor) before throwing, so a PDF whose text can be extracted is sent to the LLM instead of erroring.

## [1.95.0] - 2026-08-02

### Added

- **Document priority system** — Documents get an explicit priority that drives real reading-queue ordering. A continuous-slider popup (opened from the document card or reader) replaces the old stepped control and supports mass-setting priority across a selection, and a right-click **Set Priority** entry is added to all three documents layouts (grid, list, table). Queue ordering now reflects priority instead of being purely chronological.
- **Bulk Suspend action** — A **Suspend** bulk action is added to Documents and Collections so you can take items out of the reading/review rotation without deleting them, with selection cleared via Escape. The bulk action joins the existing selection toolbar and respects the same permissions as individual suspend.
- **Inline rename in the Image Registry** — Renaming an image asset is now inline and file-manager-style: click the pencil or double-click the name, the base name (not the extension) is pre-selected so typing doesn't clobber the file type, Enter commits, Escape cancels, and blur commits. Replaces the modal prompt; cards and extracts are unaffected since they reference assets by id.
- **Broader vision-model recognition in Flashcard Studio** — The image-occlusion generator's model detection now recognizes gpt-5, o1/o3, gemma-3, grok, llama-3.1/4, phi, pixtral, mistral, and a dedicated **gemini** provider branch. Because aggregators like OpenRouter can point at any current or future vision model, an unrecognized model now only downgrades the button to a soft amber warning with a descriptive message instead of hard-disabling it, and a new "no model configured" state covers providers with no model set.

### Fixed & Improved

- **Multi-GB cold-start RAM spike from sync** — The y-indexeddb-backed sync layer no longer spikes to multiple gigabytes of RSS on cold start. Loading is streamed instead of materializing the whole index up front, so the app opens at a normal memory footprint on machines that previously saw the spike.
- **Default View preference honored after a restored session** — Settings ▸ Default View only took effect on a true cold boot; because `restoreSession` defaults to true and a session is saved after the first tab opens, on every subsequent launch the restored-session branch ran and defaultView was silently ignored. The preference is now applied on every launch — `restoreSession` decides which tabs exist, `defaultView` decides which one is focused — and `addTab`'s single-instance reuse means a restored session's tabs are refocused rather than duplicated or discarded. A regression test seeds a restored Documents tab and asserts both that it survives and that the configured default (Analytics) becomes the active pane.
- **Priority toolbar and shortcut** — The reader toolbar's priority control routes to the new continuous-slider popup, and its shortcut is rebound off Shift+P (which collided with another binding) to its own dedicated combination.
- **Collections robustness** — A missing default-collection row is seeded on startup instead of leaving the app without one, the bulk Suspend action is wired into Collections, and collection switching is hardened against races that could leave the wrong collection active.
- **Reading Queue respects Customize toggles** — The Customize Queue `itemTypes` toggles (documents/extracts/flashcards) are now honored by the reading queue itself, not just the schedule view, so disabled item types no longer appear in the queue.
- **Documents grid extract counts** — AI-created extracts now sync into the Documents grid's count, and the grid's "Highlights" label is renamed to **Extracts** to match the rest of the app.
- **NotebookLM login on the Gemini rebrand** — `notebooklm-py` is pinned to 0.8.0rc1, which carries the Gemini rebrand login fix, restoring authentication.

## [1.94.0] - 2026-07-31

### Added

- **Native on-device TTS for Android** — A new `android-tts` Tauri plugin runs sherpa-onnx inference natively (KittenTTS and Kokoro-82M), streaming PCM straight into `AudioTrack` so a local voice is finally available on mobile, where Pocket TTS's desktop-only sidecar can't run. The plugin ships with a system-TTS fallback, a model registry and asset manager that download/verify model weights, a playback service, and a `AndroidTtsModelManager` UI for installing and switching models. The pivot to native (rather than in-webview WASM ONNX) follows a feasibility spike that measured real-time factors of 1.26–2.22 — audio slower than playback — and a ~123 s WASM `bad_alloc` crash; native inference sidesteps both.
- **OpenRouter TTS + multi-provider voice catalog** — TTS providers grow from 4 to 8 with a new adapter registry replacing the old `TTSProvider` string-union branching. The **OpenRouter** provider reuses the AI key you already have and discovers its live speech-model catalog (19 models, ~12 vendors — Fish Audio, MiniMax, Deepgram Aura-2, Gemini TTS, Grok, MAI-Voice-2, Qwen, Kokoro, Orpheus, Sesame, Zonos, Voxtral) with pricing and voices, cached with TTL plus an offline snapshot. New direct providers **ElevenLabs**, **OpenAI** (incl. `instructions` tone control), and a generic **OpenAI-compatible** endpoint round out the set. Selection moves from flat dropdowns to a searchable, filterable **Voice & Model Browser** with click-to-audition previews, favorites, recents, cost/voice-count badges, and custom voice IDs. Per-provider settings (schema v2 → v3, migrated) and a model-aware cache key (fixing a collision where two models sharing a voice name served each other's audio) ship alongside.

### Fixed & Improved

- **AI Flashcard Studio mobile controls** — The Studio's controls are consolidated into a context chip bar plus bottom sheets, replacing the cramped desktop-first layout on phones. Context, deck, and document selection move into dedicated mobile components (`ContextControlPanel`, `DeckSelector`, `DocumentSelector`, `StudioContextChipBar`, `StudioSheets`) so the workspace stays usable on narrow screens, with shared selection logic factored out and unit-tested.

## [1.93.0] - 2026-07-31

### Added

- **Contextual command-palette actions** — The command palette (Ctrl/Cmd+K) now detects the active view and surfaces a prioritized set of *actions* that operate on it — Add Bookmark, Jump to Page, or Next/Prev Chapter in the document/audiobook viewers, and mark-as-read or open-source actions in RSS and Podcast. Selecting an action dispatches a typed event that the active view routes to its existing handler, so no behavior is duplicated in the palette. In-context actions rank above global commands to win query ties, and an empty query lists every action available in the current view.
- **Document Q&A sessions** — Document Q&A conversations are now persisted as distinct, resumable sessions. Start a clean chat for a new document or topic without losing past conversations, then resume, rename, or delete earlier ones from a Chat History sidebar. Each session captures the messages, the focus document, and the web-search toggle, with the most recent 50 conversations retained locally.
- **Flashcard Studio sessions** — AI Flashcard Studio workspaces are now persisted as distinct, resumable sessions mirroring the Q&A model. Each session groups the chat, generated draft cards, context selection, and selected document/deck/provider so you can start a fresh context window for a new section without losing past work, and resume earlier sessions later. The most recent 50 sessions are kept locally.
- **Collapsible section-mention cards** — Section mentions attached in the Assistant render as collapsible cards with an expandable content preview and token-tier badge, instead of an opaque pill. A remove control lets you drop a section from context without re-opening the picker.

### Fixed & Improved

- **RSS sidebar layout on desktop** — The sidebar's header toolbar (Newsletter, Add Feed, Import, Scroll/Select Mode, Refresh, Options) no longer overflows the fixed `lg:w-72` column and spills into the adjacent panes, and the feed list now scrolls vertically so all feeds stay reachable. The column gains `min-w-0` and the toolbar wraps within its bounds, restoring the flexbox clamp behavior the three-pane layout relies on.
- **Section-mention removal from the input** — Removing a selected section mention in the Assistant now also drops any trailing separator it introduced from the message input, leaving a clean composer instead of an orphaned `@`.
- **Stable contextual-action keyboard selection** — The global-search keyboard test that covers contextual-action results now waits for the result row to be committed and selected before driving Enter, removing the same effect-timing race already fixed for section results.

## [1.92.0] - 2026-07-30

### Added

- **Managed Nougat setup** — OCR settings can now install or repair an isolated Python 3.10 environment with the official `nougat-ocr` package, select the managed executable automatically, and report live setup progress and actionable diagnostics.
- **Images on ordinary extracts** — The extract dialog now exposes images captured from the current article plus the complete Image Registry. Selected images are stored locally and embedded with the extract instead of relying on fragile remote hotlinks.

### Fixed & Improved

- **Structured, persistent web imports** — Long imported articles retain headings, lists, tables, figures, and readable typography, and active HTML readers recover cleanly when returning from another tab, workspace, or macOS desktop instead of becoming blank or reporting no readable content.
- **Review Queue sessions start correctly** — Starting an Optimal Session from Review Queue now opens the flashcard study flow using that queue, while session state updates no longer make the active article disappear.
- **Reading Queue and Schedule agree** — “Due All” now includes documents, extracts, and flashcards scheduled anywhere within the current day, matching the Schedule view; expanded queue rows also retain their measured layout instead of clipping or overlapping.
- **Card deletion and Undo work from documents** — Learning-item deletion now calls registered native delete and exact-restore commands, produces one confirmation notification, and patches active review state without reloading or losing session progress.
- **Nougat PDF output compatibility** — Managed Nougat constrains `pypdfium2` below its incompatible 5.0 release, detects runtimes that need repair, handles temporary working directories in production builds, and preserves useful diagnostics when an `.mmd` result is not produced.
- **Protected article images work with Image Registry and occlusion** — Remote images are ingested through the native app to avoid WebView CORS failures. Browser-like referrer headers handle ordinary hotlink protection, with a rendered-pixel capture fallback for hosts that return 403 or present a browser challenge.
- **PDF reader headers adapt to narrow panes** — Document and PDF toolbar groups wrap or scroll according to reader-pane width, preventing page, priority, view-mode, and zoom controls from overlapping in split or constrained layouts.
- **Large-reader responsiveness** — Article hydration, queue virtualization, and tab reactivation avoid unnecessary reloads and measurements, improving startup and navigation responsiveness for large imported pages and queues.

## [1.91.1] - 2026-07-29

### Fixed & Improved

- **Windows frontend build now succeeds** — The `build`/`dev` npm scripts used the Unix-only `NODE_OPTIONS=… vite` syntax, which Windows `cmd.exe` rejected with `'NODE_OPTIONS' is not recognized`, failing every Windows CI job at the "Build frontend" step. Scripts now set the flag via `cross-env`, so the same command works on Windows, macOS, and Linux.
- **iOS build validation passes** — The `incrementum-folder-import` Tauri plugin's Swift package was named `tauri-plugin-incrementum-folder-import` while the Rust crate (and thus the linker directive swift-rs emits) expected `incrementum-folder-import`, so iOS builds failed with `could not find native static library`. The Swift package/product/target name now matches the crate name, resolving the link.
- **Stable global-search keyboard test** — The "activates highlighted section with Enter" test flaked in CI because it dispatched Enter before the keydown listener's effect had re-bound with the populated results. The test now waits for the result row to be committed and asserts the selection before driving Enter, removing the race.

## [1.91.0] - 2026-07-28

### Added

- **Image-occlusion cards from the browser extension** — Right-click any image on a web page and choose "Create image occlusion card" to draw occlusion regions and save the card directly into your Incrementum collection. A new `/ai/image-occlusion` route renders and persists the card on the Rust side, and the extension hosts an inline editor for drawing regions.
- **Selectable flashcard formats** — AI flashcard generation now lets you choose which card formats to produce (question/answer, cloze, or both). The extension options page exposes the choice and a per-selection card count, and the prompt builder + generator honor the selected types end-to-end.
- **OCR executable picker** — Settings ▸ Documents ▸ OCR now has a Nougat executable field with a file browser. Left blank, Incrementum searches PATH plus common user, Homebrew, pyenv, and Python bin directories, fixing "Nougat not found" on macOS where GUI apps don't inherit the shell PATH. Error messages now point to the setting and show the resolved path.
- **Native AI provider sync** — The active LLM provider from the desktop registry is now pushed to the Rust-side AI service on startup and whenever it changes, so the browser extension's HTTP AI routes see exactly the same provider as the Assistant.
- **Persisted AI preferences** — AI provider/model preferences are loaded from and saved to `ai_config.json` on the Rust side; masked API keys sent back from the settings UI are never allowed to overwrite real keychain secrets.
- **Tab-reactivation recovery for HTML articles** — A new `useTabReactivation` hook detects when a reader tab transitions from inactive back to active and reloads the article iframe, recovering HTML backing stores that WebKit discards while a tab is hidden under display:none.

### Fixed & Improved

- **Card delete no longer reloads the review queue** — Deleting a card from a review session or the learning-cards list now patches the session in place (preserving progress, rating counts, and session id) and removes flicker. The cards list also routes delete through the undoable-operations path.
- **Lazy-loaded images import correctly** — `processHtmlContent` now resolves `data-src` and common lazy-load attributes to absolute URLs, strips unreliable srcset candidates, and forces eager loading, fixing broken images in imported Wikipedia-style and other lazy-loaded articles.
- **Faster, more reliable web imports** — When the browser extension already supplies article text, the import no longer blocks on a second preview-metadata fetch, eliminating a major source of "Failed to fetch"/"Network failed" reports on long articles. The first captured image is used as the import cover when available.
- **Test coverage and extension build hygiene** — Adds a shared, dependency-free helper module for the extension service worker with Node tests, a `test:browser-extension` npm script, plus React and util regression tests for card delete and HTML image import. `.gitignore` now tracks only the extension's source/test files instead of ignoring the whole directory.

## [1.90.4] - 2026-07-27

### Added

- **AI Assistant context menu and mention breadcrumbs** — Added a right-click context menu to the Assistant panel for quick access to copying chat history, clearing history, and extracting/asking about selected text. Mention tags in the Assistant now display breadcrumb paths for sections.

### Fixed & Improved

- **External EPUB streaming** — EPUB files residing outside standard app storage directories (e.g. imported directly from user Documents or Downloads) are now lazily mirrored into app cache storage so the loopback HTTP server streams them smoothly without HTTP 403 authorization failures.
- **Section context resolution resilience** — Added a transparent retry mechanism when resolving AI Assistant section context right after opening a document or section, absorbing transient TOC/text offset discrepancies and eliminating "stale section" warnings.

## [1.90.3] - 2026-07-26

### Fixed & Improved

- **Large EPUBs now open** — Files above ~20–30 MB (confirmed: 26 MB and 84 MB repros) previously failed to render because the whole file was shipped across Tauri IPC and decompressed eagerly in the webview. EPUBs now stream from a backend loopback HTTP server with full byte-range support, mirroring how audiobooks already stream; epubjs/JSZip fetch only the central directory and spine entries they need. Also adds a defensive 256 MiB desktop backstop on `read_document_file` so any future caller that bypasses streaming fails loudly instead of hanging the webview.

## [1.90.2] - 2026-07-24

### Fixed & Improved

- **Bounded sync startup work** — Sync boot now uses cooperative scheduling, ordered concurrency, and explicit byte budgets so background reconciliation remains responsive.
- **Sync diagnostics** — Phase duration, record, byte, and outcome telemetry is available in Settings and mirrored to the native desktop log.
- **Safer file-transfer caching** — Lazy disk-backed loaders and a byte-capped LRU preserve peer seeding while keeping resident file data bounded.
- **More stable queue virtualization** — Keyed height caches, bounded measurement passes, and prefix-sum offsets improve large queue scrolling and reordering.
- **Startup hygiene and database warnings** — Orphaned transcription temporary files are swept on launch, and preserved database conflict artifacts produce a dismissible warning.
- **Expanded regression coverage** — File-transfer, scheduler, sync boot, and virtual-list tests cover the new bounded-runtime paths.

## [1.90.1] - 2026-07-24

### Fixed & Improved

- **Release builds no longer blocked by broken CI tests** — The v1.90.0 release's required builds failed because three tests were out of sync with the codebase: the onboarding placement regression test used a hardcoded local path that didn't resolve on CI, the settings-store persistence test expected the old schema version (4 instead of 5), and the EPUB viewer test's mock didn't implement the event-listener cleanup API used by the scroll-snap fix. All three are corrected.
- **More resilient mobile & AppImage release builds** — The Android build's `npm ci` now retries through transient `onnxruntime-node` postinstall timeouts (ETIMEDOUT reaching api.nuget.org), and the AppImage release job frees ~10–15 GB of unused preinstalled toolchains before building to avoid "No space left on device" mid-compile. These were the flakes that stopped the v1.90.0 APK and AppImage from publishing despite successful local builds.

## [1.90.0] - 2026-07-23

### Performance

- **Binary IPC for file reads** — PDF byte ranges and whole-document reads now cross the Rust↔WebView bridge as raw bytes (`ArrayBuffer`) instead of JSON number arrays / base64 strings. Each 512 KB PDF page-fetch previously serialized to ~1.8 MB of JSON text and re-parsed in the webview — the dominant cost of PDF paging on Android; whole-file reads paid a 33% base64 inflation plus an `atob` pass on desktop. Text consumers switched from `atob` to `TextDecoder`, which also fixes mojibake for non-ASCII characters in imported HTML. The Android 16 MiB inline-read guard is preserved.
- **Queue mutations apply locally instead of full reloads** — postpone/suspend/delete now patch the affected item in place instead of re-transferring the entire queue after every action (8 full-reload call sites removed; queue views reconcile with a fresh listing when refocused). This is the dominant queue win, and it removes flicker on every action. Also fixes a latent bug where smart-postponing a *document* was routed to the learning-item lookup and failed with NotFound.
- **Smaller, better-split startup bundle** — The entry chunk drops from 1,444 KB to 1,308 KB: the full 65-theme registry was being merged into the startup bundle by a static+dynamic dual import in `ThemeContext` (the intended lazy load was silently defeated); fallback themes now live in their own module. Settings went from one 961 KB chunk to a 43 KB shell with 17 per-section lazy chunks (the 511 KB handbook only loads if opened). The duplicated PDF.js worker build is gone (~1.06 MB saved; one worker asset serves the worker-port, workerSrc-fallback, and PWA paths). A `check-bundle-budget` script wired into `build:check` fails the build on size regressions.
- **Mobile queue is virtualized** — The mobile queue list previously mounted a DOM row for every item; above 20 items it now windows rows through the same virtual list as the desktop queue (preserving swipe gestures, pull-to-refresh, and the scroll-restore contract), keeping large queues smooth on Android.
- **Blocking work off the async runtime** — Document file reads use async I/O and CPU-bound PDF text extraction runs on the blocking thread pool in all four extraction paths (three ran synchronously on tokio workers), so a large import or extraction no longer stalls unrelated IPC commands. Whole-store zustand subscriptions in the queue/review/settings hot paths were converted to selectors, trimming unnecessary re-renders.

### Fixed & Improved

- **EPUB reader no longer snaps back while scrolling** — After jumping to a chapter via the table of contents, scrolling would yank the view back to the section start on every mobile viewport resize (address bar show/hide, keyboard). epub.js re-displays the current location CFI on resize; the viewer now suppresses that re-display while you're actively scrolling and corrects the layout with your live position once you stop.
- **"Cannot read properties of undefined (reading 'concat')" on marking an EPUB read** — Rating an EPUB document as read on mobile tore down the reader while epub.js was still generating page locations, and a queued step then read a destroyed array. The viewer now waits for location generation to settle before destroying the book, so the teardown is clean.
- **Queue loads on app open without tapping the Queue tab** — On a cold start where the Queue tab wasn't the foreground tab, the queue never loaded until you manually switched to it (stuck on "Loading…"). The queue is now hydrated at boot regardless of which tab is visible.

## [Unreleased]

### Performance

- **Binary IPC for file reads** — PDF byte ranges and whole-document reads now cross the Rust↔WebView bridge as raw bytes (`ArrayBuffer`) instead of JSON number arrays / base64 strings. Each 512 KB PDF page-fetch previously serialized to ~1.8 MB of JSON text and re-parsed in the webview — the dominant cost of PDF paging on Android; whole-file reads paid a 33% base64 inflation plus an `atob` pass on desktop. Text consumers switched from `atob` to `TextDecoder`, which also fixes mojibake for non-ASCII characters in imported HTML. The Android 16 MiB inline-read guard is preserved.
- **Queue mutations apply locally instead of full reloads** — postpone/suspend/delete now patch the affected item in place instead of re-transferring the entire queue after every action (8 full-reload call sites removed; queue views reconcile with a fresh listing when refocused). This is the dominant queue win, and it removes flicker on every action. Also fixes a latent bug where smart-postponing a *document* was routed to the learning-item lookup and failed with NotFound. (A payload-slimming option for queue listings exists behind an opt-in flag but is intentionally off by default — the shared queue state also feeds semantic search, the knowledge graph, and schedule titles, which need full card content.)
- **Smaller, better-split startup bundle** — The entry chunk drops from 1,444 KB to 1,308 KB: the full 65-theme registry was being merged into the startup bundle by a static+dynamic dual import in `ThemeContext` (the intended lazy load was silently defeated); fallback themes now live in their own module. Settings went from one 961 KB chunk to a 43 KB shell with 17 per-section lazy chunks (the 511 KB handbook only loads if opened). The duplicated PDF.js worker build is gone (~1.06 MB saved; one worker asset serves the worker-port, workerSrc-fallback, and PWA paths). A `check-bundle-budget` script wired into `build:check` fails the build on size regressions.
- **Mobile queue is virtualized** — The mobile queue list previously mounted a DOM row for every item; above 20 items it now windows rows through the same virtual list as the desktop queue (preserving swipe gestures, pull-to-refresh, and the scroll-restore contract), keeping large queues smooth on Android.
- **Blocking work off the async runtime** — Document file reads use async I/O and CPU-bound PDF text extraction runs on the blocking thread pool in all four extraction paths (three ran synchronously on tokio workers), so a large import or extraction no longer stalls unrelated IPC commands. Whole-store zustand subscriptions in the queue/review/settings hot paths were converted to selectors, trimming unnecessary re-renders.

## [1.89.2] - 2026-07-23

### Fixed & Improved

- **Removed global left-swipe navigation on mobile** — The app-wide left-swipe gesture was intercepting swipes meant for in-content interactions, making swipeable surfaces feel stuck or janky. The global handler (and its `useEdgeSwipeForward` / `useSwipeBetweenTabs` siblings) is gone; page-local swipe handlers now own their gestures uncontested, and edge-swipe back is scoped to its own hook.
- **Mobile Queue extracts scroll correctly** — The Queue's extract list was unscrollable on touch devices because the extracts view wasn't claiming the scroll container it needed. `QueueExtractsView` now sizes itself to fill the viewport and scrolls independently of the surrounding Queue chrome.
- **Re-enabled animated themes** — Animated themes were inadvertently disabled, leaving the theme picker static. They're active again, with the backdrop animation and per-theme motion restored while the static-theme fallback is unaffected.

## [1.89.1] - 2026-07-21

### Fixed & Improved

- **YouTube mobile playback & embed host reset** — The YouTube viewer reset effect now preserves the platform-aware host selection (`youtube.com` on native mobile, Tauri, and Linux) instead of hardcoding `youtube-nocookie.com`, preventing blank player loading in mobile WebViews.
- **On-device YouTube transcript gating & status parsing** — Fixed PO-token gating false positives in the Rust InnerTube caption fetcher and corrected status discriminant checks in `youtubeTranscriptBrowser.ts`, allowing mobile devices to resolve native InnerTube captions directly without falling back to datacenter IP fetches.
- **Scroll queue tab data isolation** — Fixed scroll position updates in `QueueScrollPage` to target only the active tab's pane and preserve existing tab metadata, preventing tab data clobbering and blank document viewer restores.

## [1.89.0] - 2026-07-21

### Added

- **Kindle `My Clippings.txt` imports from anywhere** — Drag & drop, the main Import button, folder import, and clipboard paste now detect a `My Clippings.txt` and route it to the dedicated Kindle parser, opening the same preview/dedup dialog as Settings → Import/Export. Previously these paths stored the file as an unreadable `.txt` blob that flashed in the Queue and hit the "preview not available" wall. Detection is filename + content sniff (so plain `.txt` files are untouched), and a shared Rust detector covers every backend entry point; an "Import as plain text" fallback is offered when a misnamed file fails validation. The dead, conflicting `commands/file_drop.rs` classifier was removed.
- **Per-word karaoke transcript highlighting** — YouTube transcripts now highlight the active word during playback, matching the existing podcast/audiobook behavior. Both YouTube caption sources (InnerTube `json3` `tOffsetMs` and yt-dlp auto-sub VTT inline cues) are normalized into per-word timings via a shared `youtube/captions.rs` parser with a strict ordinal invariant (a wrong highlight degrades to plain text rather than highlighting the wrong word). The active-word lookup and karaoke renderer are extracted into shared `wordTimings.ts` / `KaraokeText.tsx` so podcasts, audiobooks, and YouTube share one implementation. A small CSP relaxation (`script-src-elem 'unsafe-inline'` for YouTube origins) lets the IFrame API script tag load.
- **SM-20 Algorithm Arena test coverage** — The arena review path gains new parity tests (lapse family dispatch, interval bounds, post-lapse stability) and `d_index`/`r_index` are re-exported as the more descriptive `difficulty_to_index` / `r_index` for preview callers. No production behavior change.

### Fixed & Improved

- **Kindle documents now preview correctly** — Kindle clippings documents were stored with `fileType: "other"` and only rendered when the viewer's content-based markdown coercion fired, which it doesn't for docs loaded via the library list endpoint (content is stripped to keep the payload small) — so they showed as "other" and hit the "preview not available" wall. The import now sets `fileType: "markdown"` (matching the actual body: blockquoted highlights + bold notes), migration `064_kindle_clippings_docs_are_markdown` repairs existing Kindle docs in-place on first launch, and the viewer's `inferFileType` recognizes `kindle://` paths as a safety net so there's no flash of "preview not available" during hydrate.
- **Tour coach mark fits narrow phone viewports** — The onboarding coach-mark placement only checked whether a side fit on its primary axis; a wide coach mark attached top/bottom to a small bottom-nav button on a phone would still overflow the left/right edge and get rejected, falling through to the clamped overlap fallback. A side is now accepted whenever it fits on its primary axis and then shifted along the cross axis into the viewport, keeping the preferred vertical side for bottom-nav anchors on mobile. Adds a placement regression test simulating a narrow phone viewport.
- **`cargo fmt` applied across the backend** — The Rust crate had drifted from `cargo fmt`; ~25 files of pure reformatting (no semantic change) are landed so future diffs are reviewable.

## [1.88.1] - 2026-07-20

### Fixed & Improved

- **SM-20 scheduler decoded-formula sync** — Three formulas that had drifted from the canonical sm20 Python package (verified against live-captured sm20.exe vectors) are now byte-accurate with the binary. M5's "forgot" branch now uses the *new* difficulty `D_new` as the `^-0.11` power base instead of the stale prior value (S=500 produced 4.57 instead of the correct 9.02); M1's `GetUsedInterval` now floors at 1 and honors the `previous_interval != 0` guard, matching `FUN_00a62080`; and the post-lapse trigger now fires on a *subsequent* lapse (`lapse_ordinal != 0 && post_lapse_family == 1`) instead of the inverted first-repetition heuristic. Two binary marker fields are added to `SM20State` with `#[serde(default)]` for backward compatibility. Four new parity tests pin the divergence (317 lib tests pass).
- **SM-20 post-lapse timing, growth guard, and rounding** — A full line-by-line audit against the decompiled binary corrected the scheduler's post-lapse curve, added a previously-missing minimum-growth guard, and fixed ties-to-even rounding. The post-lapse curve now shortens the lapsed review's *own* interval instead of clamping the following pass to ≤11 days; the new growth guard floors pass-review intervals under the binary's `max(1.7·used^-0.1, 1.1)` / 1.1 / none thresholds (constants byte-extracted from sm20.exe); and `delphi_round` and the model/ensemble round paths now use ties-to-even (`FUN_0040c5d0`) rather than half-away-from-zero, with the `LOG2_09` literal corrected by 1 ulp. New tests cover the rounding tie cases, the guard, marker semantics, and three end-to-end intervals against the Python reference.

## [1.88.0] - 2026-07-19

### Added

- **Kindle Clippings import on Android** — Importing a `My Clippings.txt` file from the Kindle clippings dialog now works on mobile. The Tauri file dialog returns unreadable `content://` URIs on Android, so the picked file's bytes are now streamed over IPC through new `*_bytes` Rust commands (shared decode/parse path with the desktop file-reader). Desktop import is unchanged.

### Fixed & Improved

- **Review tab actions reachable on mobile** — On phones, the Review home's secondary action menu (containing **Import Deck**, View Decks, Create Flashcards, Deck Manager, and Review Preview) was hidden by a `display: none` rule with no mobile override, making deck import impossible from the mobile UI. These actions now route through `AdaptiveContentHeader`'s mobile-aware overflow (⋮) button, so they render as a tappable 44×44 control on every form factor.
- **Audiobooks tab no longer shows "Document not found"** — Tapping an audiobook in the mobile Audiobooks tab opened a viewer that immediately rendered "Document not found," even though the same book played fine from the Queue. `DocumentViewer`'s hydration effect no longer skips loading when the new tab isn't yet active, a failed/skipped hydration is now retried (instead of being a terminal state), `loadDocuments()` merges rather than clobbers the shared documents array (so concurrent collection-scoped fetches can't drop a just-opened audiobook), and `AudiobooksTab.handleOpenBook` now passes the same `paneId` argument as `QueueTab.handleOpenDocument`.
- **Audiobook chapter navigation on mobile** — Chapter picking is now reachable on phones via an adaptive bottom sheet (and a tappable "now playing" chapter chip) instead of the desktop-only left sidebar; chapter controls stay consistent across mobile and desktop.
- **Knowledge Universe centers on every viewport** — The galaxy home view assumed the world origin `{0,0,0}` was its visual center, which left the cluster layout bunched in a corner on tablets and landscape phones. The home center and framing bounds are now derived from the measured layout and recomputed on resize/orientation change, with the selected-node detail panel framing the unobscured canvas area without applying a stale offset after the panel closes. New deterministic layout/camera tests cover asymmetric datasets across portrait, landscape, tablet, and desktop aspect ratios.

## [1.87.0] - 2026-07-18

### Added

- **Knowledge Universe** — Replaced the 2D Knowledge Sphere with a stunning, high-performance 3D deterministic galaxy layout powered by Three.js. It features cluster-based category starbursts, smooth camera transitions, dynamic search warp animations, keyboard navigation, and a robust WebGL failure fallback to the classic 2D sphere.

  ![Knowledge Universe](https://raw.githubusercontent.com/melpomenex/Incrementum/main/openspec/changes/knowledge-universe/knowledge-universe.png)

- **Browser Extension Improvements** — Enhanced options page, popup logic, theme synchronization, and highlight exporting options in the browser extension helper.

### Fixed & Improved

- **Yjs Sync Performance** — Optimized Yjs sync startup replay, database transactions, clock caching, and replication telemetry to significantly reduce startup overhead and synchronization latency.

## [1.86.1] - 2026-07-16

### Fixed & Improved

- **Browser-saved pages keep their text after restart** — Pages imported through the browser extension ("Save Current Tab") were readable immediately but could lose their article text after Incrementum restarted, appearing empty or as a bare extract and breaking document Q&A. Extracted article text is now durably stored on the document row, the page-import vs. user-extract distinction is preserved across persistence and startup restoration, and background readability enrichment is non-destructive so failed, empty, or stale enrichment can no longer overwrite valid extension-provided text. Previously imported documents with recoverable text in metadata are also rehydrated. (Issue #39.)
- **Continue Reading shows a trustworthy recency** — Cards previously displayed nonsensical values like `2947w ago` because a backend timestamp with no stable user-facing meaning was formatted directly, vulnerable to Unix-seconds vs. JavaScript-milliseconds mismatches. Recency now reflects time since the document was imported/added to the library, with timestamps normalized to JavaScript milliseconds at the API boundary across both native and browser backends; ordering by most-recently-modified is unchanged, and a safe fallback covers legacy or invalid import timestamps (full timestamp retained for hover/accessibility).
- **Review queue is flashcards-only again** — The Review tab silently interleaved reading items (documents) into the spaced-repetition flow, auto-revealing an "answer" and rating the document, which broke the one-card-at-a-time mental model and inflated review counts. Reading items are now excluded from the Review session entirely; they remain reviewable where they belong in the Optimal Queue / Queue tab. The dead document-card code path is removed.

## [1.86.0] - 2026-07-16

### Added

- **Queue nav remembers your last position** — Clicking the "Queue" entry (sidebar, mobile bottom-nav, and dashboard quick-action) now reactivates whichever queue-related tab you were most recently viewing — the plain list *or* Scroll Mode — instead of always landing on the list. If you were reading inside Scroll Mode and navigated away, tapping "Queue" drops you back on that document at its live position, so you no longer have to notice and re-open Scroll Mode manually. First-time navigation is unchanged: when no queue tab exists yet, it still opens the list.
- **Audiobooks on mobile** — The Audiobooks destination is now reachable from the mobile More menu, so the shelf isn't stranded on desktop-only nav.

### Fixed & Improved

- **Faster, calmer startup** — Duplicate eager database reads at launch are replaced with a versioned, collection-scoped snapshot that returns bounded document, queue, and progress projections; hidden-tab work, content hydration, and file registration are deferred, and file uploads are skipped when Yjs sync is disabled. On the Boox Palma 2, median cold activity launch dropped from 268 ms to 247 ms (~8%), and the 30+ second storm of large EPUB reads and disabled-sync upload attempts that previously blocked useful startup work is gone. Also fixes an unstable startup selector fallback that caused React error #185 on the Palma.
- **Schedule titles, dates, and pane stability** — Scheduled learning items now show parent-document or bounded prompt context instead of blank titles, progress timestamps are normalized to milliseconds before rendering relative dates, and split-pane normalization and active-tab synchronization are referentially stable (fixes the React maximum-update-depth crash). Includes localized labels across de/en/es/fr/ja/zh.
- **EPUB chrome in embedded readers** — The EPUB top toolbar and floating controls now render in embedded mobile readers (standalone back action stays hidden for embedded contexts), so controls aren't missing when an EPUB is opened inside another surface.
- **Audiobook shelf no longer lists podcasts** — Podcast-tagged audio documents are now classified outside the Audiobooks shelf, while plain audio and explicitly tagged audiobooks are preserved.
- **Stale-tab resilience** — The "most recently active" queue-tab resolution now skips closed or missing tabs gracefully instead of erroring, with unit tests covering the MRU ordering and the undefined fallback.

## [1.85.0] - 2026-07-15

### Added

- **Dedicated Audiobooks section** — A new top-level Audiobooks tab surfaces a visual bookshelf of every imported audiobook, filterable by status (Not Started, In Progress, Finished, DNF) and sortable by metadata. Playback gains a sleep timer (presets, shake-to-extend, end-of-chapter), a fine-grained 0.5x–3.0x speed slider, volume boost, silence skipping, timestamped bookmarks, and Web Media Session sync for lock-screen / hardware-key control. Multi-part books show cumulative progress with clean track transitions, and a stats strip summarizes daily/weekly listening and completed titles.
- **Ordered, browseable Reading Queue** — Queue items now render in a stable priority order with a visible ordinal position for each entry, and the list scrolls inside the Reading Queue surface so the full queue can be browsed without losing surrounding controls. A long-press on any item opens an action sheet (open/resume, start review, postpone, suspend, dismiss, enter bulk selection), while ordinary tap still opens or starts the item without the long-press triggering it accidentally.
- **Unified feedback orchestration** — A single policy-driven pathway (`src/lib/feedback/`) now connects app events to inline UI, toasts, sounds, haptics, badge, and OS notifications, with per-event channel defaults, quiet-hours, focus suppression, deduplication, and cooldowns honored across Tauri desktop, desktop browser, mobile browser, and installed PWA. The toast container is mounted once at the app root so in-app toasts render again on every surface, the daily review-reminder scheduler is now wired up (in-app toast when focused, OS notification when hidden), and the installed-PWA badge and periodic-sync reminder path are repaired so due-card counts actually drive badges and background reminders.

### Fixed & Improved

- **Focus-timer notifications** — Focus-timer phase completion now routes through the notification service (with quiet-hours and permission recovery) instead of firing raw `new Notification(...)` calls that bypassed the Tauri path.
- **Dead PWA reminder plumbing** — The service-worker `periodicsync` handler previously read a `due-card-count` IndexedDB key that no app code ever wrote, so installed-PWA reminders always saw zero due cards; the key is now written when queue stats load.
- **Call-site feedback consistency** — Review completion (incl. streak milestones), destructive queue/card actions with undo, and document import success/failure now go through the orchestrator instead of each call site reading `localStorage` and deciding channels independently.

## [1.84.0] - 2026-07-15

### Added

- **Algorithm Arena scheduler for SM-20** — Binds five spaced-repetition models (SM-2, SM-15, SM-19, SM-20 proper (M4), and FSRS) in a dynamically weighted ensemble. Weights adapt dynamically based on log-loss performance using the Hedge algorithm.
- **R-Metric performance metrics** — Tracks the performance improvement of the Algorithm Arena blend relative to SM-19 alone, showing your data's progress directly in the settings panel and review inspector.
- **Local weight optimizers** — Fits the FSRS model parameters and the 35-parameter SM-20 proper (M4) kernel directly to your local review log. The SM-20 optimizer utilizes coordinate descent with a cross-validation gate to safeguard against overfitting.
- **Pure SM-20 Scheduling Mode** — Added a toggle under settings to schedule reviews using the optimized M4 model alone (bypassing the Arena blend), while keeping Arena scoring running in the background for comparison.

### Fixed & Improved

- **Active indicators in review transparency** — The review inspector now clearly highlights when you are running in Pure SM-20 mode vs the Algorithm Arena blend.
- **Mock browser-side scheduler parity** — Updated the Web/PWA offline scheduler to support the pure M4 scheduling option for full feature parity with the native Tauri runtime.

## [1.83.0] - 2026-07-14

### Added

- **6-state rating joystick for SM-18 / SM-20** — On touch devices, the classic 4-direction swipe-to-rate is replaced by a drag-anchored "stick shift" joystick that exposes all six native grades (0–5). Press and drag anywhere on the card: up-row zones give pass grades (Hard / Good / Easy), down-row zones give fail grades (Blackout / Wrong / Almost). The knob follows your thumb, each zone lights up in its grade color, and a haptic tick fires whenever you cross into a new zone. Release in a zone to rate; release in the dead-center to cancel. The native grade now flows end-to-end so SM-18/SM-20 no longer squeeze six grades into four buttons. FSRS / SM-2 and desktop are unchanged (4-axis swipe + tappable grid + keyboard 0–5).

### Fixed & Improved

- **SM-20 preview inversion on imported .apkg cards** — Imported Anki decks land with a zeroed FSRS memory state (`difficulty = 0.0`), which mapped to an out-of-distribution edge bucket of the M3 matrix and collapsed the pass-branch interval below the fail-branch — so the transparency panel showed an inverted preview (fail > pass) and cards scheduled incorrectly. The fallback path now coerces degenerate difficulties to the SM-20 default (0.3). A regression test guards this.
- **Native-grade detection widened to SM-18** — SM-18 shares SM-20's 0–5 grade scale (pass ≥ 3), so the native 6-grade UI now activates for both algorithms instead of SM-20 alone.
- **Stale SM-20 optimizer import removed** — A leftover dynamic import in the learning settings screen (already unused) was removed, fixing a Vercel build failure path.

## [1.82.0] - 2026-07-14

### Added

- **True SM-20 5-model ensemble** — Reverse-engineered and implemented the actual SM-20 scheduling algorithm from `sm20.exe`. SM-20 is not a single formula but a weighted ensemble of five independent prediction models blended on every review: M1 (legacy SM-15 scheduler, 6%), M2 (classic SM-15/16 scheduler with A/U-factor optimizer, 14%), M3 (SM-15 raw Bayesian matrix scheduler, 45%), M4 (35-parameter FSRS mixture kernel, 25%), and M5 (analytic stability formula, 10%). M2 and M3 learn automatically on every review and persist across sessions. Every formula was decoded from Ghidra decompilation, verified against raw assembly, and validated against the running binary via Frida injection (20/20 ensemble match, 200 dispersal trials, 34+60 M2 chained reviews, 9/9 M3 live vectors, 40/40 M1 vectors — all exact).

### Fixed & Improved

- **Removed the V4 diagnostic optimizer** — The previous V4 recall fit was a diagnostic-only approximation that never fed into scheduling. It has been replaced by the real ensemble, which handles learning internally via M2's optimizer and M3's matrices.
- **SM-20 rating mapping** — Reviews now map to the SM-20 0–5 grade scale (Again→0, Hard→2, Good→3, Easy→5), matching the binary's expected input.
- **Collection-wide state persistence** — M2's optimizer state and M3's matrix state are stored in new database tables and loaded/saved per review, so learning accumulates across sessions.
- **Browser/PWA backend** — The TypeScript SM-20 implementation mirrors the Rust ensemble (M4+M5+M1 computed fresh; M2/M3 fall back to M4 in offline mode).

## [1.81.0] - 2026-07-14

### Fixed & Improved

- **Corrected the reverse-engineered SM-20 V4 interpretation** — Raw `sm20.exe` assembly and UI strings establish that V4 is an “Approximation of recall,” fitted from empirical pass/total counts. Incrementum no longer treats that probability surface as an interval or stability-increase multiplier and no longer feeds it through the unrelated V2 Bayesian interval matrices. Existing matrix data is retained for rollback but is inactive.
- **Local SM-20 recall optimizer** — SM-20 reviews now accumulate compact retrievability/difficulty pass statistics and can fit the executable's four-coefficient V4 recall surface entirely on the user's device with bounded deterministic coordinate search. The profile is explicitly diagnostic-only until the separate recall-to-interval path has reference parity; no cloud API is needed and fitting cannot silently change schedules.
- **Dead FSRS-family branch removed from the SM-20 module** — The embedded 3-expert FSRS mixture model was gated behind a flag (`algorithm_branch == 1`) that only test code ever set, so it was unreachable. It has been removed. FSRS scheduling itself is unaffected — it's the separate `fsrs` algorithm (the default), which was never entangled with SM-20.

## [1.80.0] - 2026-07-13

### Added

- **Unified selection drawer across all text documents** — The premium floating selection drawer previously available only in EPUB now appears consistently in HTML, Markdown, RSS, and other text-based documents. Select any text to get instant extract creation, character counts, and dictionary lookup from the same glassmorphic drawer, with click-outside dismissal that works correctly through HTML/OCR-HTML viewer iframes. The basic RSS selection button in Queue Scroll Mode has been replaced with this full drawer.
- **Progressive Sync Lanes** — Cross-device sync is now non-blocking and budgeted. The local database opens and the app shell renders immediately, without waiting for Yjs persistence, encryption setup, WebSocket connection, migration, or remote projection. A new Progressive Sync Lanes coordinator reconciles small user-visible state first (learning items, review events, reading positions, RSS state) while bulk and library state follows opportunistically within explicit CPU, memory, I/O, and network budgets. Work is sliced into interruptible batches that yield to user input and animation frames, pause under memory/thermal pressure, and resume from durable checkpoints. A new status indicator surfaces progress, and a degraded-mode circuit breaker quarantines slow or corrupt sync so the app stays fully usable offline.
- **Sync coverage registry** — Every persisted user-facing domain now declares an explicit sync policy (conflict semantics, deletion behavior, priority lane, payload limits, and whether bytes, intent, metadata, or no state should replicate), with reconciliation and audit tooling that detects uncovered mutation paths and projection drift.

### Fixed & Improved

- **No more cross-origin crashes on mobile** — All iframe document and window property accesses in the document viewer are now wrapped in try-catch, eliminating the recurring crash on mobile when the embedded viewer hits a cross-origin boundary.

## [1.79.0] - 2026-07-13

### Added

- **RSS Reading Lists — scroll your feeds by group** — Open Scroll Mode scoped to a single folder or category with one tap on its section divider, build an ad-hoc mix of feeds with the new sidebar Select mode and scroll that selection immediately, or save any folder, category, or selection as a named **Reading List** (e.g. "Morning Coffee") to relaunch later. Saved lists persist across restart and reinstall via a new backend table, surface in a dedicated sidebar panel with per-list unread counts, and launch into either Scroll Mode or the combined article list. The active scope shows as a badge in the Scroll Mode header so you always know which feeds you're reading.
- **Discover Sites: bulk subscribe & subscribe-to-all** — Tick any number of recommended feeds and subscribe (or dismiss) them all from a floating bulk-actions bar, or subscribe to every available feed in a category with one click.
- **Undo any training action** — Every thumbs-up/down (quick-train in Scroll Mode, the context menu, or the site-by-site walkthrough) now shows a toast with an **Undo** button so you can instantly reverse a mis-tap.

### Fixed & Improved

- **Scroll Mode header no longer clips off-screen on mobile** — The top control bar in Scroll Mode was pushing the right-side action buttons (Info, Open original) past the right edge of the phone screen, stopping at the favorite star. The bar is now responsive: tighter gaps/padding on mobile, with the keyboard-only jump-to-index and mark-all-read controls hidden on phone widths (they return on desktop). All five action buttons are now visible, ending with Open original.
- **Discover Sites redesign** — New Grid / Compact List layout toggle, a "Hide Subscribed" filter to focus on what's new, and tighter category badges and readiness indicators that give you more room to browse.
- **Consistent training feedback everywhere** — Every "Train Intelligence" action now gives the same multi-layer confirmation — distinct like/dislike sound, haptic vibration on supported devices, a button pulse, and a toast — instead of some entry points silently firing. Manage Training also gets a friendly empty state, save confirmation toasts, and animated group expand/collapse.
- **Semantic Graph removed from the RSS sidebar** — The always-visible "Semantic Graph Analysis" card ate ~110px of vertical space every time you opened the RSS tab. It's gone from the sidebar; the full-screen graph is still one tap away via the RSS options menu and dashboard tile.
- **Manage Training "Save" button reads "Save"** instead of the raw "FloppyDisk" icon label.
- **Review rating interval previews visible again on phones** — The "next review in Xd" hint on rating buttons was hidden on mobile and now shows.
- **Full translation coverage** for all new and previously-hardcoded strings across English, Spanish, German, French, Japanese, and Chinese.

## [1.78.0] - 2026-07-12

### Added

- **Mobile PDF reading overhaul** — PDFs on native mobile now load through a native, range-capable document source instead of a fragile WebView fetch, eliminating the recurring `Failed to fetch` error before a page can render. Text PDFs convert to responsive, single-column semantic reflow that preserves headings, paragraphs, lists, tables, figures, links, and reading order, with a stable mapping back to source pages and coordinates so annotations, citations, extracts, and "view original page" stay trustworthy. Scanned or text-poor PDFs get a graceful OCR fallback with progress, cancellation, language selection, and partial-page availability instead of a blocking conversion. Mobile reader controls cover mode switching (reflow, fit-to-width, crop-to-content, fixed-layout, landscape, original page), typography, table of contents, page/progress navigation, search, selection, highlights, and extracts, and actionable recovery states replace raw fetch errors for missing, corrupt, encrypted, and unsupported files.
- **Transcript follows playback with a comfort offset** — The YouTube, local-video, and audiobook transcript panel now keeps the active line about 28% from the top of the panel (18% on compact mobile) so upcoming lines stay visible and your eye leads the audio, instead of snapping only once the active line has drifted off-screen. Auto-follow pauses when you scroll manually and resumes when playback catches up or you seek.

### Fixed & Improved

- **Extract review header no longer overlaps the action buttons** — In scroll-mode review, the type/state badges and document-title header were absolutely positioned over the centered content column, so they drew on top of the Create Flashcard / Cloze / Q&A buttons whenever the extract was short enough to center near the top. The header is now in normal document flow above the actions, reserving its own vertical space while keeping the gradient background, centered column, and all existing behavior.

## [1.77.0] - 2026-07-12

### Added

- **Document-native Vim reading for EPUB and PDF** — Vim mode now tracks the caret against stable EPUB CFI and PDF page/text positions instead of on-screen DOM, so motions and selections survive reflow, zoom, pagination, virtualization, and chapter/page transitions. Navigate continuously across sections and pages (`h/j/k/l`, `w/b/e`, `{`/`}`, `gg`/`G`, counts), make cross-boundary visual selections (`v`/`V`), and act on them with a single key — extract (`Enter`), edit (`E`), copy (`y`), highlight by color (`H`), or create a card (`F`). A compact Reading Rail shows mode, location, pending commands, selection actions, color preview, feedback, and contextual help (`?`).
- **Flashcard Studio reachable above the mobile bottom nav** — The AI Flashcard Studio modal now layers above the mobile bottom navigation, and its footer accounts for the nav height, so the Send / Save Selected button is fully visible and tappable on phone and tablet. Desktop layout is unchanged.
- **Volume-rocker scrolling in review sessions** — Hardware volume buttons now navigate or scroll review content per the existing "Volume Rocker Scroll" setting: `page` moves between cards, `scroll` smoothly scrolls the current card or Extract, and `none` leaves system volume behavior intact.
- **Editable numeric settings inputs** — Numeric settings fields now support clearing and deleting digits with validation applied on blur, instead of clamping on every keystroke.

### Fixed & Improved

- **Image saving with local assets** — Added local-asset protocol fallbacks so saving images that reference local file assets no longer silently fails in the Image Registry.
- **Linux window state** — Restored window title, size, and settings persistence in `tauri.linux.conf.json`.
- **Consistent algorithm labels** — Standardized algorithm labels across settings, deck stats, and all six locales to match the existing FSRS label style.

## [1.76.0] - 2026-07-12

### Added

- **Deliberate-tap overlay activation in Queue Scroll Mode** — The overlay now requires a stationary tap on non-interactive content to show or hide, so ordinary touch scrolling, swipes, and minor tap jitter no longer reveal rating orbs or controls. A cancellable mobile long press temporarily surfaces the rating controls when you actually want them.
- **Content-only volume-key scrolling** — Hardware volume-key input in Queue Scroll Mode is now limited to document movement and never toggles overlay visibility, preserving both hidden and visible overlay states at scrollable positions and content boundaries.
- **Relocated EPUB controls in Queue Scroll Mode** — Embedded EPUBs no longer show the mobile bottom toolbar; progress, page navigation, table of contents, and reading-settings actions move into the top bar, while standalone EPUB reader chrome is preserved.

### Fixed & Improved

- **Faster RSS feed loading** — Feeds are now fetched with a single IPC call that retrieves the most recent articles across all feeds and groups them in memory, replacing N concurrent per-feed queries.

## [1.75.0] - 2026-07-11

### Added

- **Google Gemini AI provider** — Added Gemini as a configurable provider across desktop, Android, and browser builds, with chat, streaming, model discovery, connection testing, and Gemini 3.5 Flash/Pro defaults through Google AI's OpenAI-compatible API.

### Fixed & Improved

- **Fresh-install dashboard import** — The dashboard import action now opens and mounts the library before invoking the native file picker, restoring document import on clean Windows and Android installations.
- **Android PDF loading** — PDF.js now retains a bundled fallback worker source when Android WebViews reject the preferred module worker, preventing the `GlobalWorkerOptions.workerSrc` load failure.

## [1.74.0] - 2026-07-11

### Added

- **Android volume-rocker page navigation** — On Android, the volume keys now drive page turns or scrolling inside the EPUB and document readers when a reader mode is enabled, while leaving normal system-volume behavior untouched everywhere else. `MainActivity` forwards `KEYCODE_VOLUME_*` into the WebView as `VolumeUp`/`VolumeDown` keyboard events and only suppresses the system volume change when the reader synchronously calls `preventDefault()`; otherwise it reproduces Android's default volume UI.
- **E-ink page-key support** — The reader navigation handler now also treats `PageUp`/`PageDown` as page-turn keys, so e-ink devices whose firmware remaps the physical page-turn buttons to those keys work out of the box. "Page" mode turns pages once per press (repeats suppressed); "Scroll" mode takes advantage of key repeat for continuous smooth scrolling.

### Fixed & Improved

- **Unified volume-rocker handling** — Extracted the duplicated volume-key logic from `DocumentViewer` and `EPUBViewer` into a single shared `handleVolumeRockerNavigation` utility (with unit tests covering key mapping, repeat handling, and the disabled/no-op path), and promoted `volumeRockerScroll` to a typed `VolumeRockerMode` so both viewers stay in sync.

## [1.73.1] - 2026-07-11

### Fixed & Improved

- **Windows release build restored** — The v1.73.0 Windows installer failed because the sidecar binaries were gitignored (to fix repo bloat / Vercel clone timeouts), leaving the `bin/*.dll` resource glob empty. A 0-byte placeholder is now seeded so the `nsis` bundle builds cleanly.
- **Arch Linux release build restored** — The v1.73.0 Arch package failed with `cmake: command not found` because the Arch job's package list didn't include `cmake`, which is required to build the whisper.cpp sidecar. Added `cmake` to the install step.
- **CI Regression Gate unblocked** — `cargo test`/`cargo check` failed with `resource path 'bin/whisper-...' doesn't exist` after the sidecars were gitignored. `build.rs` now seeds a 0-byte `whisper-<target>` placeholder (extending the existing `sherpa-onnx` pattern) so Tauri's `externalBin` check passes; the runtime already detects empty sidecars and reports a clear "not available" error.
- **OPML import no longer silently fails** — Importing an `.opml` file could appear to do nothing at all: an unhandled rejection in the file-read handler swallowed any error, and the XML parser silently returned zero feeds on malformed input (e.g. a bare `&` in a title). The import handler now wraps every step with clear, translated feedback, and the parser falls back to a tolerant regex pass that recovers every `<outline xmlUrl="...">` entry when strict XML parsing fails.

## [1.73.0] - 2026-07-11

### Added

- **Interactive chat flashcard artifacts** — Flashcards created through assistant tools now appear as a shared, compact, accessible card collection in chat across Document Q&A and Assistant windows, showing useful front/back or cloze information, creation state, source context, and card count. Each generated card can be opened and acted on individually with keyboard and pointer interaction, with clear pending, saved, and failed states.
- **Focused document section context** — Selecting a heading with `#` now resolves to the section's actual content range from the document's canonical extracted text and carries only that focused source context (within the model budget) into LLM and card-creation requests, preserving section identity and source metadata through autocomplete selection, request construction, conversation history, and flashcard tool execution.

### Fixed & Improved

- **Reliable section-range resolution** — Resolves `#` mentions against the active document's authoritative text and sends only the selected section range, failing explicitly with a clear context-unavailable message instead of silently falling back to the document beginning when the heading is title-only, empty, stale, or mismatched.
- **Flashcard Studio EPUB null safety** — Flashcard Studio context state is now null-safe for EPUBs and other documents whose content, table of contents, chapters, search results, or restored local state may be absent or stale, preventing crashes when opening context management.
- **Consistent card-creation across surfaces** — Aligned prompting, tool parsing/execution, feedback, and recovery behavior between Document Q&A and Assistant windows so requests create inspectable cards rather than duplicated prose or opaque JSON.
- **Leaner per-platform Tauri bundles** — Split bundle resources into per-platform configs (Linux `.so`, macOS `.dylib`, Windows `.dll`) so each platform bundle only ships the native libraries it needs.
- **Regression test coverage** — Added tests for section-range resolution, EPUB null handling, tool-result normalization, and interactive card rendering.

## [1.72.0] - 2026-07-10

### Added

- **Settings return navigation** — Every Settings section now has a persistent, accessible return control that takes you back to the app location you came from, with a meaningful destination label (and a safe "Back to app" fallback). On mobile it follows a layered hierarchy: section → Settings menu → prior app location.
- **Mobile edge-swipe-back & native back** — Edge-swipe and system back now follow the same navigation hierarchy as the in-app return control, including the Settings flow, while preserving vertical scrolling and controls that own horizontal gestures. Unsaved-change protection is enforced across button, gesture, and system-back exits.
- **Backend-ready gate for mobile webviews** — Native mobile webviews that issue IPC during startup now block on a `wait_for_backend_ready` gate until database migrations and managed services are ready, preventing early-command failures on cold launch.

### Fixed & Improved

- **Document Q&A section context integrity** — Selecting a heading with `#` now resolves to the section's actual body text before the LLM request, reconciling PDF/EPUB outline nodes with extracted-text headings (including duplicate titles) and expanding parent sections to their full descendant range. Title-only, empty, stale, or mismatched references now recover from the current document text, or block the request with a clear context-unavailable message instead of silently sending just the heading label. Focused-section content is assembled once and delivered consistently to both the user prompt and the structured `chatWithContext` payload, with honest truncation reporting.
- **Readable reader highlights** — Replaced the saturated, opaque default yellow in the PDF and EPUB readers with a softer, translucent treatment that preserves text contrast across every supported extract color and in both light and dark reading contexts. Persisted extract color values and the default-color behavior are unchanged; only reader rendering is affected.
- **Localized navigation strings** — Added the new settings-navigation strings across all supported locales (de, en, es, fr, ja, zh).

## [1.71.0] - 2026-07-10

### Added

- **Unified responsive app-shell** — Exposes central presentation context (`phone | tablet | compact-desktop | desktop`) and insets/visual-viewport handling to adapt components responsively.
- **Adaptive layout primitives** — Implemented standard `AdaptiveContentHeader`, `ResponsiveDialogSheet`, `AdaptiveInspector`, and `SafeScrollContainer` primitives.
- **Continue Reading widget** — Renders the top 3 most recently read, in-progress documents directly on the Dashboard.

### Fixed & Improved

- **Dashboard, Queue, Documents, Review, Search, and Settings adaptive passes** — Reflowed layouts, metrics cards, side toolbars, grids, filters, and forms to adapt elegantly without horizontal scrollbars or clipping.
- **Tauri compact desktop chrome** — Restricts draggable window header areas to non-interactive regions, adjusts platform Native decoration spacings, and resolves theme boot background flashes.
- **Test suite validation** — Fixed Tauri mock exports inside documents dashboard tests, verified shell gestures, navigation stack, and viewport transitions.

## [1.70.0] - 2026-07-10

### Added

- **Hierarchical # Section Mentions with Tree UX** — Typing `#` in Document Q&A or Assistant now shows a tree of chapters > headings > subheadings with breadcrumbs, page numbers, 80-char previews, fuzzy search (title ×2 + breadcrumb), keyboard nav (↑↓/Tab expand/Enter/Esc), virtualization for 500+ headings, and greeting header "Sections in this document (N)". Selected chips show breadcrumb chain + token estimate and clear action. Focused context includes surrounding paragraphs with `[Previous context]/[Focused]/[Next]` labels, 70% token budget truncation, and token saving ~70% vs full document.

### Fixed & Improved

- **Fixed `yjs_file_upload decode failed: error decoding response body`** — Rust `YjsFileMeta` now uses `rename_all="camelCase"` + snake_case aliases + defaults to handle server camelCase (`sizeBytes`, `createdAt`, `contentType`, `encMetadata`); reads raw bytes then `serde_json::from_slice` with 500-char body preview on failure; background file-service upload queue capped at 3 retries, degraded from `warn` to `debug`, and skips duplicates.
- **Fixed Assistant crash `content.charCodeAt is not a function`** — `useDocumentSections` now normalizes `Uint8Array`/`number[]` content via `normalizeContent` and accepts `any[]` outline types, preventing crash when Assistant context is binary.
- **Performance sweep** — Vite `manualChunks` splits `three-vendor`, `transformers-vendor`, `ocr-vendor`, `charts-vendor`, `katex-vendor`, `yjs-vendor`, `sql-vendor`, `markdown-vendor`, `zip-vendor`, `tiktoken-vendor` (main bundle 2.3MB → 1.32MB); `markdown.ts` LRU caches 64 docs/1024 inline + `escapeHtmlFast` 923× speedup; `wordHighlighter` cached IndexedText; `queueStore` single-pass filter + memoized Sets + `parallelWithLimit(6)` for postponeAll; `documentStore` cached module promises + throttled progress 120ms + batched flags; `rss.ts` concurrency 6; `PDFViewer` virtualization enabled threshold 40 window 6; `QueueScrollPage` `documentsMap` + O(n) `applyVarietyMixing`; `RSSReader` virtualized with `@tanstack/react-virtual`; `imageCompression` offloaded to Web Worker `OffscreenCanvas` + `toBlob`; `ocr` pooled workers per lang + batch concurrency 2; `ThemeBackdrop` rain/lightning DOM divs → canvas `flashAlpha` fillRect.

## [1.69.0] - 2026-07-09

### Added & Improved

- **Relocatable Glassmorphic Rating Orbs** — Re-introduced rating actions as beautiful colored glass orbs in the queue Scroll Mode. Added custom drag/touch listener logic that dynamically snaps the orb container to any viewport edge (Left, Right, Top, or Bottom). Added a manual snap directional pad picker.
- **Mobile Bottom Bar Simplification** — Simplified the bottom navigation bar on mobile screen layouts to focus on document navigation and progress tracking, letting the floating rating orbs float freely without interface duplication.
- **Review Home Header Swap** — Repositioned the primary `Start Review` / `Continue Reading` buttons to the left of the `ActionMenu` breadcrumb button, ensuring the options dropdown expands leftwards toward the center of the viewport and never spills off-screen.
- **Mobile Header Wrapping** — Added flex-wrap and responsive justification styles to the toggles container in review sessions, preventing card navigation buttons (next/previous arrows) from rendering off-screen on narrow devices.
- **macOS Startup Dashboard Loading Hangs Resolved** — Fixed a blank window or freeze on startup caused by the `tauri-plugin-window-state` attempting to restore a corrupted, empty, or invalid state file. The application now auto-validates the window state on startup and deletes it if corrupted. Added a native application menu item "Clear Window State" on macOS and CLI flags (`--clear-window-state` / `--reset-window-state` / `-c`) to allow manual clearance.
- **OPML Feed Import Protocol Regression Fixed** — Resolved an issue where RSS feeds using the `feed://` or `feed:` protocols were silently skipped during OPML imports. Traversal of XML elements (`<body>` and `<outline>`) is now case-insensitive, allowing mixed-case tags from different feed reader exports to parse successfully.

## [1.68.1] - 2026-07-09

### Fixed & Improved

- **macOS startup dashboard loading hangs resolved** — Fixed a blank window or freeze on startup caused by the `tauri-plugin-window-state` attempting to restore a corrupted, empty, or invalid state file. The application now auto-validates the window state on startup and deletes it if corrupted. Added a native application menu item "Clear Window State" on macOS and CLI flags (`--clear-window-state` / `--reset-window-state` / `-c`) to allow manual clearance.
- **OPML feed import protocol regression fixed** — Resolved an issue where RSS feeds using the `feed://` or `feed:` protocols were silently skipped during OPML imports. Traversal of XML elements (`<body>` and `<outline>`) is now case-insensitive, allowing mixed-case tags from different feed reader exports to parse successfully.

## [1.68.0] - 2026-07-09

### Added

- **Brave Search API key configuration in Settings** — A new "Brave Search API Key" section in Settings → AI Providers lets you paste your Brave Search key (with Save + Test Connection) so Document Q&A can run live web searches for grounded answers. The key is stored in the OS keychain, never displayed back, and the live settings page now surfaces the real backend error on a failed test instead of a generic "Connection failed". The legacy (unreachable) AI settings page that previously held this field has been superseded.

### Fixed & Improved

- **Eliminated full-table scans on the two hottest paths** — Every single review submission was loading the entire `learning_items` table and `.find()`-ing one row (the code literally said "This is inefficient but works for now"); each "postpone" action did the same again from the frontend over IPC. Both now use a real `WHERE id = ? LIMIT 1` primary-key lookup, so per-card cost is O(1) instead of O(N) regardless of library size.
- **The library grid no longer ships every document's full extracted text across IPC** — `list_documents` ran `SELECT *` including each document's `content` TEXT column (hundreds of KB to multiple MB per PDF/EPUB), fetched from ~38 call sites on load, navigation, and every collection switch. A new `list_documents_summary` query projects only the columns the grid needs (nulled-out `content`/`content_hash`/`metadata`), cutting the dominant heap/IPC amplification felt app-wide.
- **Vector / semantic search is no longer a brute-force scan + full sort on the main thread** — `find_similar` loaded every embedding, decoded each, computed cosine similarity for all N on a single tokio worker, then sorted all results before truncating to top-k. It now keeps a bounded heap (O(N log k)) inside `spawn_blocking`, and access-count updates are batched into a single transaction instead of one UPDATE per embedding row.
- **LLM token streaming no longer fires one IPC event + one React re-render per token** — Each streamed delta emitted a separate Tauri event, JSON serialization, store update, and re-render (a 2000-token response was ~2000 round-trips). The backend now coalesces deltas (flush at ~40ms / 256 chars / on completion) and the frontend debounces via `requestAnimationFrame`, eliminating the visible "typing jank" during AI responses.
- **Transcription progress/segment flooding fixed** — The engine fired progress callbacks many times per second (each a full store `set()` + re-render) and spawned a separate task per segment (2 DB queries + an emit each, thousands racing on the connection pool). Progress emits are now throttled (Δ≥1% and ≥50ms) and segments are persisted via a single channel-draining consumer doing batched multi-row INSERTs in one transaction.
- **Fixed O(N²) loops in the engaging scheduler and Anki importer** — The scheduler re-summed the entire already-scored list every iteration; the importer did a linear `.find()` over all notes for every card. Both now use incremental accumulators / a `HashMap` lookup, dropping to O(N) / O(cards+notes) with identical output. Anki's `batch_insert_review_log` was also upgraded from N single-row INSERTs to chunked multi-row INSERTs in a single transaction.
- **Halved peak memory on PDF/OCR import** — PDF text extraction cloned the entire 50–200 MB buffer for a blocking task while the original stayed resident; OCR materialized every page's image up front and held ~4× the image size transiently via base64 round-trips. The buffer is now `Arc`-shared, page images are extracted lazily (one at a time), and base64 is built in a single pre-sized buffer.
- **Blocking subprocess / runtime calls moved off async workers** — `yt-dlp` downloads ran `std::process::Command::output()` directly inside `async fn`s (pinning a tokio worker for minutes), and the MCP server created a brand-new tokio `Runtime` per tool call (risking a nested-runtime panic). Subprocess calls are now wrapped in `spawn_blocking`, and the MCP server reuses a single lazily-initialized runtime.
- **Cloud sync and RSS refresh are no longer strictly sequential** — Uploads/downloads awaited one at a time, and RSS discovery fetched each domain's feed in series (no `join_all` existed anywhere in the backend). Both now run with bounded concurrency (cap 8 via semaphore / `buffer_unordered`), and a new `bulk_create_rss_articles` backend command replaces the frontend's per-article `Promise.all` invoke fan-out (one IPC round-trip instead of N, with a graceful fallback for older backends). The RSS auto-refresh interval also pauses when the tab is hidden.
- **Initial bundle is meaningfully smaller / first paint faster** — All six i18n locale dictionaries (~29k lines total) and the full 5000-line built-in theme catalog were statically imported and evaluated at startup even though only one is used. Locales are now lazy-loaded (code-split per locale, English as the synchronous fallback) and the theme catalog loads on demand. Also removed the `vite.config.ts` `manualChunks` rule that was folding `React.lazy` tab chunks back into the main bundle, defeating code-splitting.
- **Fixed Brave Search always failing ("Connection failed")** — The backend sent `Accept-Encoding: gzip` but `reqwest` is built without the `gzip` feature, so Brave's compressed response was passed to `.json()` as binary garbage and parsing always failed. Removed the header so Brave returns plain JSON.

## [1.67.2] - 2026-07-08

### Added

- **Adjust a document's queue priority directly from the scroll overlay** — A new priority control in the scroll/queue overlay (desktop top bar, thumb-reachable on mobile) lets you bump the current item's scheduling weight without leaving the reading flow. Five presets (Lowest → Highest) map onto the queue's priority slider and save inline with failure feedback, replacing the round-trip through deck/settings to reprioritize.

### Fixed & Improved

- **Fixed a memory leak / unbounded memory spikes during background file sync** — Every imported or re-registered file was kicking off a fire-and-forget upload (`void (async () => { ... })()` per file), each holding a full base64 copy of the file plus its `Blob`/`File` instance in memory at once. On large libraries (hundreds of files syncing at startup or after a bulk import) these ran with no concurrency limit and no dedupe, so memory climbed steadily and could OOM-kill the WebView. Uploads are now funneled through a sequential `enqueueBackgroundUpload` queue that processes one task at a time and skips duplicates by `fileId`, flattening the memory high-water mark. The Rust queue builder was also factored into a shared `get_due_queue_items_from_repo` helper used by both the HTTP and internal call sites.

## [1.67.1] - 2026-07-08

### Added

- **App logs now reach `adb logcat` on Android release builds** — Wired up `tauri-plugin-log` with a Logcat target (auto-routed via `android_logger`) so the Rust side's `tracing` output and the frontend's `console.log/warn/error` are visible in `adb logcat` without a debug build. Previously these were invisible on release builds, making mobile diagnosis effectively blind. The `tracing` crate's `log` feature bridges the app's ~100 `tracing::*` macro calls into the logger, and a console-logcat bridge forwards JS console output on native mobile only (no-op on desktop).

### Fixed & Improved

- **Major mobile CPU/heating reduction** — The app no longer sustains ~127% CPU (a full core continuously) while idle in the foreground. The dominant cause was `ThemeBackdrop` running a full-screen canvas animation at 30fps forever with no idle pause; the RenderThread, WebView renderer, and main JS thread were all essentially busy with this one component. The animation now pauses after 10s of no interaction (resuming on touch/scroll), and is skipped entirely on native mobile builds. Background-tab timers that ran while their tab was inactive-but-mounted (RSS feed refresh, browser-tab selection poll, ObsidianSphere auto-rotate) are now gated to the active, visible tab. On-device measurement: idle CPU dropped from ~127% to ~7%, and SoC core temperatures fell ~13°C.
- **Queue no longer over-fetches on mobile** — The mobile queue view was firing 2–3 overlapping queue loads on every mount (two `useEffect`s plus `setQueueFilterMode`'s internal reload), with no store-level dedupe, marshalling the full ~1086-item due pile across IPC on each call — about 30 times per minute. Concurrent identical loads are now coalesced into a single IPC round-trip, the mobile view's effects are collapsed into one active-tab-gated load, and the desktop view's effect no longer re-runs on stable Zustand action references. Measured: 30 calls/min → 4 on mount, then silent while idle.
- **EPUB scrolling is smooth on mobile** — epub.js's continuous-scrolled manager fires `relocated` on every section boundary crossed during scrolling, and the handler ran expensive work on every fire: extracting and concatenating `body.textContent` of all mounted iframes, recomputing progress, resolving chapter labels, and triggering React re-renders mid-scroll. The text extraction and UI updates are now debounced to run once after scrolling settles (350ms / 250ms), while the spine-boundary guard and reading-position save remain immediate. The sustained main-thread + render-thread load during a long scroll is eliminated.

## [1.67.0] - 2026-07-08

### Added

- **Mobile context menus now open as native Android-style bottom sheets** — On phones, right-click / long-press menus (card, deck, and the generic context menu) render as thumb-reachable bottom sheets with a full-screen scrim, instead of desktop-style floating menus. The scrim absorbs the first dismissive tap, so tapping anywhere outside the sheet reliably closes it — fixing the long-standing "menu won't go away" bug where the legacy floating menus swallowed the first tap-away. Submenus that were hover flyouts on desktop (e.g. "Move to Deck", "Set Priority") become drill-in panels with a back button, since hover doesn't exist on touch.

### Fixed & Improved

- **Fixed "Failed to load PDF" on older Android WebViews (e.g. Boox Palma)** — The PDF.js worker is now bootstrapped via `GlobalWorkerOptions.workerPort` (a self-built Worker) rather than a `workerSrc` URL string. Vite rewrites the `new URL(..., import.meta.url)` form into a relative asset reference that resolves correctly under Tauri's custom protocol, and passing a Worker instance skips the throwing `workerSrc` getter that PDF.js's fake-worker fallback was hitting. The new worker entry also installs the `Promise.try` / `Uint8Array.toHex` polyfills PDF.js v5 needs on older WebViews, so the worker no longer throws on its first message.

## [1.66.2] - 2026-07-07

### Fixed & Improved

- **Fixed barcode scanner failing to initialize on mobile (APK)** — Updated Content Security Policy configurations to allow `blob:` sources for Web Workers, permitting the scanner's background engine to load successfully.
- **Fixed scanner camera stopping on scan errors** — Modified camera video rendering logic to remain mounted during scan validation errors, allowing users to re-scan codes continuously.

## [1.66.1] - 2026-07-07

### Fixed & Improved

- **Fixed PDF text selection disappearing on mouse release** — Introduced a transition guard to ignore transient collapsed selection events while committing selection state, ensuring selected text remains highlighted.
- **Fixed vertical offset in PDF text selection** — Restored absolute positioning for the PDF canvas element and applied layout resets on text layer spans, aligning invisible selectable zones exactly with the rendered PDF text.

## [1.66.0] - 2026-07-07

### Added

- **PDF rendering now uses pdf.js's `PDFPageView`** — The PDF viewer's hand-rolled canvas + text-layer DOM has been replaced with pdf.js's official `PDFPageView` component, which owns the page DOM, the `.textLayer`, and the `--scale-factor`/`--user-unit` CSS variables itself. This removes ~280 lines of defensive mount/cancel/`parentNode-is-null` glue code and fixes a whole class of text-selection bugs at the source: pdf.js now sets the DOM it expects, so spans are sized correctly and selection behaves the same as in Firefox's own pdf.js viewer. The persistent highlight layer is overlaid above the page (clicks pass through to the text layer), and OCR overlays, virtualization, search/TTS highlighting, and vim caret movement all continue to work against the pdf.js-managed text layer.

### Fixed & Improved

- **App no longer freezes on launch with a macOS keychain password prompt** — The OS keychain was accessed unconditionally on startup (sync room key, AI API keys, OAuth tokens), which on macOS triggered the system keychain unlock dialog and blocked the window indefinitely for users who never set a keychain password. Keychain access is now opt-in across all three storage backends (a single `INCREMENTUM_USE_KEYCHAIN=1` env var gates it) and defaults to the existing encrypted-on-disk fallback, so the app never prompts for a password unless explicitly enabled.
- **Faster database startup on large libraries** — The startup `PRAGMA integrity_check` (which scans the whole database) is now `PRAGMA quick_check`, which verifies the same structural integrity needed to detect corruption but skips the expensive table-vs-index cross-verification. On a ~100MB library this cut the pre-window blocking time from over a second to a fraction.
- **PDF text selection persists on release and no longer flickers** — The native-selection handler was mirroring the browser selection into React state on every `selectionchange` event during a drag, causing continuous re-renders (flicker) and clearing the selection on WKWebView's transient post-mouseup collapsed events (disappears on release). Selection state is now committed to React exactly once on mouseup, after the browser has finalized the range — the native highlight handles the visual during the drag.

## [1.65.1] - 2026-07-06

### Added

- **Automatic, non-optional end-to-end encryption for sync rooms** — Real-time cloud synchronization is now secure by default. Upon starting or joining a room, the app auto-provisions a secure 32-byte secret key and derives the cryptographic keys, storing them securely (e.g. in the OS keychain). The websocket provider now operates in encrypted-only mode, eliminating the unencrypted fallback path.
- **Cross-device synchronization for flashcards** — Flashcard actions (creations, edits, suspends, deletes, and Anki imports) now synchronize reliably across all devices in a room using Yjs sync and tombstone markers, ensuring consistent deck state.

### Fixed & Improved

- **Fixed deleted documents automatically reappearing** — Library document deletions now set Yjs tombstone markers, meaning deleted files and metadata entries are correctly removed across all devices and will not reappear after page refresh or software restart.

## [1.65.0] - 2026-07-06

### Added

- **Cross-device sync for podcast transcripts, positions, and queue states** — Podcast data now replicates across devices alongside your other reading state. Episode playback positions, played state, and queue download intent were already syncing, but transcripts (status, text, error, transcribed-at, and per-segment word timings) were never published and never arrived on the receiving device. Saving a transcript or its segments now publishes the full episode row, and incoming transcript changes are observed and applied locally — so an episode transcribed on desktop shows up fully transcribed (and seekable by segment) on your phone.

### Fixed & Improved

- **macOS About / Hide / Quit menu items now behave as native** — The About, Hide, and Quit entries in the macOS app menu were built as plain `MenuItem`s with custom IDs, so they rendered with the right labels but never invoked the OS behavior — and a guard short-circuited their events, leaving them effectively inert. They are now `PredefinedMenuItem`s (about/hide/quit), which Tauri routes to the OS-native handlers, so About opens the standard about panel, Cmd+H hides the app, and Cmd+Q quits — and the bypass guard that masked the broken custom handlers is removed.
- **Sync no longer fails to start on mobile, and room keys persist across restarts on desktop** — `secureStorage` called the Tauri keyring commands on every platform gated only on `isTauri()`, but on native mobile those Rust commands try to reach a platform keychain that isn't available, throwing on every room-key get/set/clear and breaking the mobile sync boot chain. Keyring access is now gated on `isTauri() && !isNativeMobile()` so mobile falls through to its in-memory/IndexedDB path. On desktop, the `keyring` crate is now built with the `apple-native`, `windows-native`, and `sync-secret-service` features, so the room key/secret is written to the real OS keychain and survives app restarts instead of being lost.

## [1.64.2] - 2026-07-05

### Fixed & Improved

- **All EPUB highlight colors now render, not just yellow** — epub.js renders highlights as SVG `<rect>` elements filled by the SVG `fill` attribute, not DOM spans styled by CSS. The persisted-highlight render call passed the chosen color as `{ "background-color": <rgba> }`, which is a no-op on SVG, so epub.js's default `fill="yellow"` always won — every highlight rendered yellow regardless of the color you picked (green/blue/pink/purple were silently dropped). The color is now passed as the SVG `fill` attribute (with `fill-opacity: 1` so the rgba's own alpha is the only alpha applied, instead of compounding with epub.js's default `0.3`). A stray `!important` yellow background rule that masked the issue is also removed.
- **Floating popovers are no longer see-through on scenic themes** — The queue "Details" popover (and the analytics workload-day popover) used `bg-background`, which the seven scenic themes (`solar-sanctuary`, `serene-meadow`, `rainy-library`, `cyber-drive`, `stardust-void`, `biolume-abyss`, `cozy-windowpane`) force to `transparent !important` for non-app-shell elements — leaving the popover nearly fully transparent and its text unreadable. They now use `bg-popover`, the token every other working popover in the app uses and which the scenic themes don't override. Three recharts tooltips that referenced non-existent `hsl(var(--popover))` / `hsl(var(--border))` tokens (this codebase uses Tailwind v4 `--color-popover` / `--color-border`) are also fixed, reconnecting the chart tooltips to the active theme.
- **Review rating keyboard shortcuts (1–4) work again** — Pressing 1/2/3/4 to rate a card during review silently did nothing. The keydown handler is registered on `window` and gated on `containerRef.contains(e.target)`, but the auto-focused "Show Answer" button unmounts when the answer is revealed, so the browser resets focus to `<body>` — and `<body>` is not inside the container, so the handler bailed out before reaching the rating block. Mouse clicks still worked because their target was the in-container button. The guard now lets `document.body` / `document.documentElement` through (the legitimate fallbacks when nothing is focused) while still bailing when focus is genuinely inside another surface. Fixed in both `ReviewSession` and `ZenReviewMode`, which shared the same guard.

## [1.64.1] - 2026-07-04

### Fixed & Improved

- **Enabling encryption no longer crashes with a CSP violation** — Clicking "Enable encryption" ran Argon2id key derivation via `hash-wasm`, which compiles WebAssembly at runtime. The production Content Security Policy's `script-src` omitted `'wasm-unsafe-eval'`, so WASM instantiation was blocked and the entire enable-encryption flow threw. The CSP now permits `'wasm-unsafe-eval'` — the narrow modern directive that allows only WebAssembly compilation (it does not enable `eval()`).
- **QR scanner camera works on first open** — The first time you opened the QR scanner it failed with "play() request was interrupted by pause()" and you had to close and reopen it; subsequent opens worked until app restart. The scanner effect's dependencies included `t` (a function with a new identity every render), so React re-ran the effect mid-mount, racing teardown against the in-flight camera startup and tearing down a video element that `play()` was still resolving against. Callbacks are now held in refs and the scanner is created exactly once on mount, with a cancellation guard so a close-during-startup cleans up cleanly instead of leaving a ghost.
- **Sync settings now fully translated** — The encryption panel, status labels, file-sync section, and all toast/confirm messages in Settings → Sync were hardcoded English (including some keys that already existed in the dictionaries but were never wired to the component). Added 44 keys and translated everything across German, Spanish, Chinese, French, and Japanese.

## [1.64.0] - 2026-07-04

### Added

- **End-to-end encryption for synced files** — Uploaded documents (PDFs, EPUBs) are now AES-GCM-encrypted on your device before they ever reach the sync server, under the same room key that already encrypts your reading state. The server stores only ciphertext plus an opaque encrypted-metadata blob; filenames and content types no longer leak. Enable a room key in Settings → Sync → "Enable encryption" to turn it on; devices that scan your QR join encrypted automatically. The crypto reuses the existing Argon2id → HKDF sub-key derivation (`fileKey`), so no new key management — one secret protects state and files.
- **End-to-end encryption UI is now visible** — The "Enable encryption" panel in Settings → Sync is no longer hidden behind a feature flag. Rooms without a key are labelled "TLS only — not end-to-end encrypted" with a clear upgrade path, and enabling encryption on the current room now takes effect immediately (no app restart).

### Fixed & Improved

- **Sync server is now zero-knowledge** — The relay no longer applies plaintext sync frames to a server-side document: type-0 frames are refused outright, awareness is forwarded opaquely without being stored, and LevelDB persistence is disabled. A misconfigured or legacy client cannot push plaintext into the relay even if it tries. The hardened posture is pinned by a new `testPlaintextSyncRefused` integration test.
- **Encrypted async sync no longer depends on the server holding plaintext** — With LevelDB disabled, the encrypted frame-log (a rolling ciphertext-only record per room) becomes the sole server-side persistence layer, which was its original design. Devices that join after the writer went offline receive the encrypted backlog on connect; the relay still cannot decrypt any of it.
- **Word highlighter refactor** — The TTS word-highlighting logic is reworked with a dedicated test suite, and dead state/props (`highlightOn`, `ttsChunkText`, `ttsQuery`, `onChunkStart`) are removed from `ReaderTTSControls` and `DocumentViewer`.

## [1.63.1] - 2026-07-04

### Fixed & Improved

- **Synced flashcards now arrive correctly on the receiving device** — The Rust `ItemType` / `ItemState` enums had no `#[serde(rename_all)]`, so serde expected PascalCase variant names (`Flashcard`) while the sync publisher and local SQLite used lowercase (`flashcard`). Every `upsert_synced_learning_item` call from cross-device replication failed with `unknown variant`. Both enums now use `#[serde(rename_all = "lowercase")]`, matching the wire format the publisher sends and the format already used throughout the SQLite layer.
- **Mobile sync subsystems now actually initialize** — The previous mobile gate (`shouldAutoStartHeavySync = !isNativeMobile()`) blocked the entire Yjs sync boot chain on native mobile to avoid a boot-time OOM, but the reintroduction as an explicit user action never landed — so flashcards, documents, RSS, and podcasts never replicated to or from the phone. The boot chain is now extracted into an idempotent `startSyncSubsystems()` that desktop runs eagerly at launch and mobile defers past first paint via `requestIdleCallback` (with a `setTimeout` fallback). The SyncSettings real-time-sync toggle and room-join flow also start the chain immediately on a first-time enable, so turning sync on brings up the replication observers before the provider connects.
- **Review answers no longer truncated off-screen on mobile** — The "Show Answer" view used `flex items-center` inside a bounded scroll container, which is a classic flexbox centering gotcha: when the answer exceeded the viewport height, vertical centering pushed the top of the content above the scroll origin where it was unreachable. Mobile now uses `flex-none overflow-visible` + `justify-start` so long answers flow naturally and scroll from the top, while desktop retains the centered layout.
- **Pre-existing test failures fixed** — `SyncSettings.join.test.tsx` crashed on render because its mocked settings store omitted the `yjs` field; `fileTransfer.manager.test.ts` read the inbound transfer record synchronously after a now-async file-service probe that hadn't settled. Both are fixed, bringing the full suite green (886 passing, 1 skipped).

## [1.63.0] - 2026-07-02

### Added
- **Mobile streaming for audiobooks, podcasts, and PDFs** — Large audio files and PDFs now play through a local streaming media server that honours HTTP Range requests, so only the bytes needed for the current position are fetched instead of buffering the whole file into memory. Audiobooks and podcasts resolve a streaming URL on native mobile, and PDFs are handed to pdf.js as a streaming URL. This prevents the Android WebView from running out of memory on large media (a 142 MB podcast previously forced a ~189 MB allocation and crashed at launch).
- **Compact mobile layouts for video, transcript, and scroll queue** — YouTube/video, transcript, and the optimal-queue scroll overlay now render denser touch layouts on native mobile, including a dedicated mobile bottom action bar for queue controls.

### Fixed & Improved
- **Library no longer lags when syncing a populated room** — Every incoming document row from sync used to trigger its own full library reload — a SQLite read, a re-render of every library component, and a re-hash/re-publish sweep of local files — once per row. On a cold boot with a populated sync room, a burst of N documents produced N sequential reloads: the dominant cause of startup lag. Reloads are now coalesced into a single refresh once the sync burst settles, so a large library mirrors across devices without freezing the app.
- **Hard backstop against reading huge files into memory on mobile** — A Rust-level guard now refuses to inline files larger than 16 MiB into the JS thread on Android, so callers fall back to their streaming paths instead of crashing the WebView with an `OutOfMemoryError`.
- **Audio and video files no longer enter P2P file sync** — Podcast episodes, audiobooks, and other large media are skipped by the file-sync registration and hashing paths, so they're never base64-encoded into the JS thread or uploaded through the peer-to-peer transfer layer.

## [1.62.1] - 2026-07-02

### Fixed & Improved
- **Scroll-mode menu no longer gets stuck hidden** — In the optimal queue, the top-layer controls (settings icon, item details, Read button, Dismiss button) would auto-hide and become impossible to bring back after you pressed play on a YouTube video or navigated to another item. The auto-hide effect was deregistering its own mouse/touch/keyboard listeners the moment the controls hid, leaving no way to re-show them (only the `h`/`?` key worked). The listeners now stay attached for the lifetime of the page and any movement, touch, or keystroke brings the menu straight back — which also recovers from the YouTube `<iframe>` swallowing pointer events over the video.

## [1.62.0] - 2026-07-02

### Added
- **Cross-device sync for flashcards, RSS, and podcasts** — Your review state, RSS subscriptions and read history, and podcast subscriptions and playback position now replicate across devices. Review flashcards on your desktop and pick up exactly where you left off on your phone (or any other device), with correct due dates, reps, lapses, and review history. Read an RSS article on one device and it's marked read on the others; subscribe to a feed or podcast and it appears everywhere. Sync runs encrypted end-to-end and works even when devices are offline — a write on one device is delivered to another when it next connects.

### Fixed & Improved
- **Review history merges correctly across devices** — Reviewing the same card on two devices no longer double-counts or drops a review. Each review event is keyed by a deterministic id (`sha1(cardId | timestamp | deviceId)`), so the same event arriving twice (e.g. on reconnect) collapses to one entry, while two genuinely distinct reviews both count. SRS state (due date, stability, difficulty, interval) resolves by last-writer-wins on a monotonic sync clock.
- **RSS no longer re-surfaces read articles after reinstall** — Read/starred state previously lived only in per-device SQLite with no replication, so a fresh install lost all of it. Article read and queued state now carries per-field transition clocks (`read_at`, `queued_at`) so concurrent toggles on two devices resolve deterministically, and subscriptions propagate (and unsubscribe) via tombstones so a removed feed doesn't reappear.
- **Podcast position and played state sync** — Playback position, played status, and subscriptions now travel between devices. Position updates are debounced per-episode to avoid bloating the sync document, and each device downloads the audio itself (honoring its own Wi-Fi/storage settings) rather than replicating large audio bytes — download *intent* syncs, so a download requested on one device is honored on the others.
- **Async sync reliability (relay-side)** — The sync relay now durably stores recent encrypted sync frames, so a device that joins a room after the writer went offline receives the backlog instead of finding an empty room. This is the foundation that makes "review on desktop now, open the phone an hour later" actually work in practice.
- **Custom YouTube transcript server** — A self-hosted transcript API server can now be configured as an alternative transcript source, with a dedicated integration tab and credentials stored in settings.

## [1.61.0] - 2026-07-02

### Added
- **Custom Sync Endpoint Configuration** — Users can now configure their own self-hosted sync server WebSocket URL in settings (e.g. for local, VPS, or Tailscale setups).

### Fixed & Improved
- **Real-Time Sync is now Opt-In** — Real-time Yjs CRDT synchronization is disabled by default to reduce network connections and database pool contention until explicitly enabled.

## [1.60.0] - 2026-07-02

### Added
- **Real-time sync toggle** — A new "Real-time sync" switch in Settings → Sync lets you disable Yjs CRDT WebSocket sync when you only use one device, reducing network connections and database contention. Offline IndexedDB persistence still works when sync is off. Defaults to on (existing behavior).
- **New tab labels** — Knowledge Network, Audiobook Sync, and the empty-state prompts (No tabs open / Open Dashboard / Open Documents) are now localized across all six languages (de/en/es/fr/ja/zh).

### Fixed & Improved
- **Desktop notifications work again on macOS** — The `tauri-plugin-notification` plugin had been commented out (deferred from an old Windows-crash debug), so macOS never showed the system permission dialog and all notification commands were silent stubs. The plugin is now registered, permission check/request use the real plugin API, and send commands route through the plugin builder. Frontend return types (`{ granted: boolean }`) already matched, so no frontend changes were needed.
- **AnkiConnect integration no longer returns the wrong shape** — All five AnkiConnect API functions (`testAnkiConnection`, `getAnkiDecks`, `getAnkiModels`, `createAnkiNote`, `createAnkiNotes`) returned the raw `{ result, error }` wrapper instead of extracting `data.result`, causing `ankiDecks.map is not a function` and `createAnkiNote` always returning `0`. They now return `data.result` (with `?? 0` / `|| []` fallbacks) and surface AnkiConnect errors via console.
- **No more "pool timed out" errors when bulk-deleting cards** — The SQLite connection pool was capped at 5 connections with a 30s acquire timeout, which could be exhausted when a bulk delete (e.g. removing an imported collection) ran alongside Yjs/localStorage/file sync. The pool is now sized at 20 connections with a 60s timeout, and pool-init failures give a clearer "check if another process has the DB locked" message.
- **Type safety of the new sync settings** — Added the `yjs` field to the store's local `SyncSettings` interface (which shadowed the one in `types/settings.ts`), fixing a `tsc` break that landed with the sync toggle. `tsc --noEmit` is clean again.

## [1.59.1] - 2026-07-01

### Fixed & Improved
- **Windows build now produces an installer** — The v1.59.0 Windows release failed because the Pocket TTS / NotebookLM sidecars were never provisioned (the bundle-runtime flags were only set on the Tauri build step, but the sidecar download runs earlier via the `prebuild` hook). These flags now apply to the whole job, so the Windows NSIS installer builds and publishes correctly again.
- **Linux aarch64 (arm64) release builds correctly** — The sidecar provisioning script always detected the target as `x86_64` even on the arm64 runner, so it skipped building `aarch64-unknown-linux-gnu` sidecars and the Tauri bundle failed. Target-triple detection now derives the architecture from the host (`arm64` → `aarch64-unknown-linux-gnu`), and the vestigial Linux FFmpeg download fetches the matching-arch static build instead of a wrong-arch binary.

## [1.59.0] - 2026-06-30

### Added
- **Cross-device sync for YouTube, web, and arXiv content** — Videos, web articles, and papers imported on one device now appear in the library on every other device in the sync room. YouTube videos are playable directly on the receiving device (the watch URL travels with the doc), and Twitter/X video imports transfer their downloaded MP4 via the file-sync layer so they can be played offline on other devices.

### Fixed & Improved
- **Reading position now syncs across devices** — Resolved the core cross-device sync bug where books transferred but the reading position (page, scroll, EPUB CFI, video/audio timestamp) never reached other devices. Position changes now propagate live and asynchronously, with last-writer-wins conflict resolution.
- **Synced YouTube videos play correctly** — Fixed a regression where a YouTube video that synced to another device would fail to play (the watch URL was being blanked on the receiver by a partial republish). The receiver now preserves the content URL, and partial field updates no longer null out `filePath`/`category`.
- **No more duplicate documents on re-import** — Re-importing the same YouTube URL (or re-syncing) no longer creates a duplicate library entry on every device; imports now dedupe by video id.
- **YouTube metadata fetch** — Corrected the backend command name so YouTube imports use the full yt-dlp metadata path instead of silently falling back to the sparse oEmbed lookup.
- **Faster, quieter sync startup** — URL-backed documents (YouTube links, web articles) are no longer pointlessly hashed at sync initialization, eliminating a recurring `hash_document_file: Invalid path` error on every boot.

## [1.58.6] - 2026-06-30

### Fixed & Improved
- **Boot-time sync registration** — Fixed a bug where documents present in the local database on app startup were not registered with the file transfer manager. This caused devices to not advertise their files in their presence, making other peers (like mobile devices) get stuck waiting with `"Waiting for device with this file to come online"`.

## [1.58.5] - 2026-06-29

### Fixed & Improved
- **Cross-device file sync** — Fixed a bug where `fileId` was not persisted in the database, preventing peers from downloading document file contents (EPUBs/PDFs).
- **Self-download loop** — Fixed sync hook to correctly identify local/imported files on the owner device as synced instead of offering a download button.
- **Fallback download button** — Rendered the download control on the viewer fallback screen to enable downloading missing files from peers.
- **TypeScript & Test fixes** — Corrected local store mock path in Yjs replication tests and resolved Document interface shadowing type error in `EPUBViewer.tsx`.

## [1.58.4] - 2026-06-29

### Fixed
- **EPUB/PDF download affordance for synced files** — opening a synced document whose file hasn't transferred yet no longer shows a dead-end "source not loaded" error. Both the EPUB and PDF viewers now offer a download button in the error state, so you can pull the file from another device and re-open it.
- **Floating extract button dismissal** — the extract button that appears when you highlight text (bottom-right) now closes when you click elsewhere or press Escape. Previously it could only be dismissed by clicking the button itself.

## [1.58.3] - 2026-06-29

### Fixed
- **Documents now replicate across devices** — fixed the root cause of imported documents not appearing on other devices. The document library is backed by per-device SQLite, not localStorage, so the existing state-sync bridge never carried document rows. A new document-replication layer mirrors document rows through the sync room into each device's SQLite (with dateModified conflict resolution), so importing on one device makes the document appear in the other's library. Paired with file sync, the document shows an "available to download" badge and pulls its file on demand.

## [1.58.2] - 2026-06-29

### Fixed & Improved
- **File sync reliability** — fixed two bugs that prevented imported files from ever registering or transferring across devices, even though state sync worked. (1) A failed file-sync initialization cached its failure permanently for the session, so the manifest never came up after one transient error. (2) Registration eagerly loaded every imported file's full content into memory, which could crash on large libraries. Files now register via lazy loaders that read bytes only when a peer requests them.
- **Synced-files diagnostics panel** — Settings → Sync now shows the file-sync manifest contents directly. Use it to confirm whether your imported files are actually registered for sync (the key diagnostic when files aren't transferring).

## [1.58.1] - 2026-06-29

### Added
- **Cross-device file sync** — PDFs, EPUBs, and audio files now transfer between devices over the same sync room as your reading state. Import a file on desktop, and it appears on your phone with a download button (or auto-downloads per your setting). Files flow through the existing sync relay using a new binary transfer protocol; received files are cached and survive app restarts.
- **File sync status indicators** — the document library and reader now show per-file sync state (available to download, downloading with progress, waiting for the source device to come online). Tap to download from another device.
- **Auto-download modes** — the Settings → Sync → "Auto-download files" dropdown (Always / WiFi only / Manual) now actually controls behavior. "Manual" waits for an explicit tap; the others pull files when a device with them is online.

### Fixed & Improved
- **State sync now runs on mobile + desktop** — the localStorage-to-Yjs bridge that moves your library, settings, collections, and highlights across devices was gated to PWA-only, so Tauri apps connected to the sync room but never exchanged any data. Now enabled on all profiles.
- **Scan-to-join button now renders on mobile** — the QR-vs-Scan detection used `display-mode: standalone`, which Tauri's WebView never reports, so native Android/iOS showed a useless QR image instead of the camera scan button. Replaced with native-platform detection.
- **File transfer protocol correctness** — rewired from JSON text frames (which the relay forwards as binary and the receiver silently dropped) to a binary frame format that actually reaches peers. Chunk payloads are raw bytes, ~33% smaller than the prior base64 encoding.

## [1.58.0] - 2026-06-29

### Added
- **Scan-to-join sync on mobile** — scan a desktop's sync QR code on Android to join its sync room immediately, with no manual "Join" tap and no app reload. Joining now switches the running sync in-process via a new `rejoinRoom` path. Added Android camera permission and a WebView permission bridge so `getUserMedia` resolves correctly.
- **Mobile sync enabled at startup** — the Yjs sync provider now initializes on the Tauri (Android/iOS) profile at launch, not just on PWA. Previously mobile sync only started lazily if a file-sync hook mounted.

### Fixed & Improved
- **Removed the confusing legacy API-key sync setup** — deleted the duplicate `api/sync` + `sync.rs` path (the endpoint + API-key REST sync) so there is now exactly one sync system: the room-based Yjs connection broker. Sync settings no longer shows an API key field, endpoint field, or sync log/status tabs from the removed system.
- **In-process room switching** — `rejoinRoom` tears down and rebuilds the sync provider against a new room without a page reload, eliminating the old "reload to connect" step after joining a room or toggling encryption.
- **IndexedDB guard for mobile WebViews** — sync degrades gracefully to in-memory-only on WebViews without IndexedDB rather than failing to start.
- **Rewrote the Sync section of the user handbook** in all six supported languages (English, German, Spanish, French, Chinese, Japanese) to document the room-based sync system, replacing outdated references to cloud-provider sync and legacy sync options.
- **Deprecated the legacy REST sync server routes** (`/sync`, `/files`) with `Deprecation`/`Sunset` headers ahead of their planned removal.

## [1.57.4] - 2026-06-29

### Fixed & Improved
- **Full settings-menu localization (incl. the keyboard shortcuts menu)** — The keyboard shortcuts settings menu and its Vim Reading section rendered in English for every non-English locale because the keys were missing or wired to hardcoded strings. Added the missing keys (the Extract Text shortcut, the Vim Reading category, and the Vim Reading section labels), wired the hardcoded strings in the settings component to i18n, and translated the full shortcuts menu plus ~540 other previously-missing UI strings across zh/es/de/fr/ja — the settings dialog no longer falls back to English. Also translated the new system-TTS voice picker added in v1.57.3, and fixed a `calendar.november` typo in French that had left November rendering in English.

### Tooling
- Added a local **cut-release** skill (`.agents/skills/`) documenting this repo's release workflow, and gitignore rules for browser-extension build artifacts so they no longer leak into release commits.

## [1.57.3] - 2026-06-28

### Fixed & Improved
- **Reclaimed wasted space at the top of documents on mobile** — The status-bar fix from v1.57.2 was applying the top safe-area inset three times (once at the app shell, again on the mobile content wrapper, and a third time on the EPUB reader itself), compounding into a large empty band — roughly a fifth of the screen — sitting above every document. The inset is now applied exactly once (at the app shell), so documents start right below the status bar and use the full screen, while full-screen overlays (podcast player, flashcard studio) still clear the status bar and home indicator correctly.
- **Fixed Phosphor icon names showing as literal text in the UI** — Across many screens, the internal name of a Phosphor icon had been written into user-facing strings instead of the actual word, so the app displayed things like "MagnifyingGlass Anna's Archive", "Pencil question", "FloppyDisk edits", "Manual Pencil", "Feed Gear", and "Download Gear". These are now corrected to read "Search", "Edit", "Save", "Manual Edit", "Feed Settings", and "Download Settings" throughout — search bars, edit/save button tooltips, podcast feed and download labels, and the AI assistant's "add an API key in Settings" messages.

## [1.57.2] - 2026-06-28

### Fixed & Improved
- **No more lost data on Android app updates** — Installing an APK update previously wiped the app's private storage, taking your `incrementum.db` (all documents, extracts, flashcards, podcasts, queue, and FSRS history) with it. The in-app updater now **automatically backs up your database to the public Downloads folder before installing any APK update**, so it survives the reinstall. On the next launch after an update, if a fresh database is detected alongside an auto-backup, you're prompted to restore it. You can also manually restore a `.db` file from Settings → Import/Export (the file picker now accepts `.db`, and the app relaunches after restoring). This closes the loop end-to-end: backup-before-update → detect-on-startup → one-tap restore.

## [1.57.1] - 2026-06-28

### Added
- **Podcast word-synced transcripts on mobile (Android)** — Listen to a podcast while the transcript highlights each word in sync with playback, karaoke-style, and take extracts straight from the streaming transcript. Local transcription (Whisper/sidecar + FFmpeg) can't run on Android, so this uses Groq cloud transcription with **word-level timestamps** — finer-grained than desktop Whisper's segment-level output. Tap the transcript (T) icon in the player, tap "Transcribe with Groq," and the transcript streams in and follows the audio as you listen.
- **Chunked transcription for full episodes** — Groq's free tier caps at 25 MB per file, but full podcast episodes are typically 40-100 MB. A new ffmpeg-free, on-device splitter breaks the audio into <25 MB chunks at MP3 frame boundaries, transcribes each chunk via Groq, and combines the offsets — so full-length episodes transcribe correctly on mobile instead of hanging at 10%.
- **Downloaded episodes auto-queue** — A downloaded podcast episode now appears in your reading queue automatically (no manual "Add to Reading Queue" step). It imports as a high-priority, immediately-due document so it surfaces at the top of your review queue.
- **Mobile podcast playback controls** — The mobile podcast player now has a top bar with a back chevron + title + details toggle, speed control in 0.5× intervals up to 3×, and a streaming transcript sheet. Desktop-only controls (volume slider, fullscreen, chapters sidebar) are hidden on mobile.
- **Long-press context menus** — Long-press (touch-hold) on a podcast episode or a document now opens its context menu at your finger — the same menu as right-click on desktop. Covers play, mark played, add to queue, download, copy URL, open show notes (podcasts) and open/read-along/etc. (documents).

### Fixed & Improved
- **Podcast transcription silently failed on full episodes** — The previous chunked path read each ~18 MB chunk file into the frontend and serialized it over the Tauri IPC as JSON, which was enormously slow and effectively hung for full episodes. The entire flow (download → split → Groq upload → combine) now runs in Rust, so only the resulting segment text + timings (kilobytes) cross the IPC boundary. Transcription completes reliably and much faster.
- **Transcription hung at 10% with no error** — The Groq request had no timeout and no handling for the 25 MB limit (HTTP 413). It now aborts after 120 s and surfaces `FILE_TOO_LARGE` / `RATE_LIMITED` errors instead of hanging silently.
- **Podcast transcript didn't appear in the reading queue** — When a downloaded episode was auto-imported as a document, the queue rendered it through the document viewer, which didn't pass the podcast episode id — so the transcript panel showed an empty "Transcribe" state even though a transcript existed. The episode id is now stashed in the document metadata and recovered by the viewer, so the transcript loads and highlights in sync.
- **Tapping a transcript segment gave no feedback** — The active-segment highlight only updated on the next audio `timeupdate` (which lags while the position buffers), so a tap looked like it did nothing. Tapping now instantly highlights the segment (tinted background + ring + slight zoom) and seeks the audio.
- **Podcast transcript didn't auto-advance / auto-scroll with playback** — The active-segment detection used the audiobook transcript sources, never the podcast segments, so for a podcast the highlight never moved and the transcript didn't scroll as you listened. It now drives off the podcast transcript segments and stays centered on the spoken word.
- **Help hint covered the podcast controls** — The "Rate or use Alt+Arrows…" hint stayed visible permanently on mobile and obscured the player controls. It now auto-hides after a few seconds.
- **T-icon transcribe did nothing on mobile** — The transcript panel's "Start transcription" button called the local-sidecar command (no ffmpeg on Android). It now routes to Groq on mobile.
- **Podcast player drew under the Android status bar** — The mobile full-screen player started at the very top of the screen, obscuring content under the status bar / notch. Real `safe-area-inset` utilities were added and applied so the player clears the status bar and home indicator.
- **Podcast audio downloads failed with "Read-only file system" (Android)** — The download path used `dirs::data_dir()`, which resolves to a read-only system path on Android. It now uses the app's private writable storage via Tauri's `app_data_dir()`.
- **CI-built Android APK wouldn't install ("something went wrong")** — Release APKs were signed with an ephemeral self-signed key (regenerated each build), so they couldn't be installed over a locally-built install (signature mismatch). CI now signs with the project's release keystore via configured secrets, so release APKs match and install/update cleanly. Also fixed the Windows release build, which failed because a bash `for`-loop ran under PowerShell (now forced to `shell: bash`).

## [1.57.0] - 2026-06-27

### Added
- **Podcast word-synced transcripts on mobile (Android)** — Listen to a podcast while the transcript highlights each word in sync with playback, karaoke-style, and take extracts straight from the streaming transcript. Local transcription (Whisper/sidecar + FFmpeg) can't run on Android, so this uses Groq cloud transcription with **word-level timestamps** — finer-grained than desktop Whisper's segment-level output. Tap the transcript (T) icon in the player, tap "Transcribe with Groq," and the transcript streams in and follows the audio as you listen.
- **Chunked transcription for full episodes** — Groq's free tier caps at 25 MB per file, but full podcast episodes are typically 40-100 MB. A new ffmpeg-free, on-device splitter breaks the audio into <25 MB chunks at MP3 frame boundaries, transcribes each chunk via Groq, and combines the offsets — so full-length episodes transcribe correctly on mobile instead of hanging at 10%.
- **Downloaded episodes auto-queue** — A downloaded podcast episode now appears in your reading queue automatically (no manual "Add to Reading Queue" step). It imports as a high-priority, immediately-due document so it surfaces at the top of your review queue.
- **Mobile podcast playback controls** — The mobile podcast player now has a top bar with a back chevron + title + details toggle, speed control in 0.5× intervals up to 3×, and a streaming transcript sheet. Desktop-only controls (volume slider, fullscreen, chapters sidebar) are hidden on mobile.
- **Long-press context menus** — Long-press (touch-hold) on a podcast episode or a document now opens its context menu at your finger — the same menu as right-click on desktop. Covers play, mark played, add to queue, download, copy URL, open show notes (podcasts) and open/read-along/etc. (documents).

### Fixed & Improved
- **Podcast transcription silently failed on full episodes** — The previous chunked path read each ~18 MB chunk file into the frontend and serialized it over the Tauri IPC as JSON, which was enormously slow and effectively hung for full episodes. The entire flow (download → split → Groq upload → combine) now runs in Rust, so only the resulting segment text + timings (kilobytes) cross the IPC boundary. Transcription completes reliably and much faster.
- **Transcription hung at 10% with no error** — The Groq request had no timeout and no handling for the 25 MB limit (HTTP 413). It now aborts after 120 s and surfaces `FILE_TOO_LARGE` / `RATE_LIMITED` errors instead of hanging silently.
- **Podcast transcript didn't appear in the reading queue** — When a downloaded episode was auto-imported as a document, the queue rendered it through the document viewer, which didn't pass the podcast episode id — so the transcript panel showed an empty "Transcribe" state even though a transcript existed. The episode id is now stashed in the document metadata and recovered by the viewer, so the transcript loads and highlights in sync.
- **Tapping a transcript segment gave no feedback** — The active-segment highlight only updated on the next audio `timeupdate` (which lags while the position buffers), so a tap looked like it did nothing. Tapping now instantly highlights the segment (tinted background + ring + slight zoom) and seeks the audio.
- **Podcast transcript didn't auto-advance / auto-scroll with playback** — The active-segment detection used the audiobook transcript sources, never the podcast segments, so for a podcast the highlight never moved and the transcript didn't scroll as you listened. It now drives off the podcast transcript segments and stays centered on the spoken word.
- **Help hint covered the podcast controls** — The "Rate or use Alt+Arrows…" hint stayed visible permanently on mobile and obscured the player controls. It now auto-hides after a few seconds.
- **T-icon transcribe did nothing on mobile** — The transcript panel's "Start transcription" button called the local-sidecar command (no ffmpeg on Android). It now routes to Groq on mobile.
- **Podcast player drew under the Android status bar** — The mobile full-screen player started at the very top of the screen, obscuring content under the status bar / notch. Real `safe-area-inset` utilities were added and applied so the player clears the status bar and home indicator.
- **Podcast audio downloads failed with "Read-only file system" (Android)** — The download path used `dirs::data_dir()`, which resolves to a read-only system path on Android. It now uses the app's private writable storage via Tauri's `app_data_dir()`.

## [1.56.2] - 2026-06-26

### Fixed & Improved
- **In-app auto-update did nothing on Android** — When the in-app updater downloaded the new `.apk` and triggered the system installer, the install silently failed on Android 10+ and many device variants: the system package installer is blocked from reading another app's private internal storage (`/data/user/0/...`) even through a FileProvider URI, so the install intent had nothing it could open. The updater now copies the downloaded `.apk` into the app's external cache directory first and serves the FileProvider URI from there — a location the system installer can read — so the "Install unknown apps" flow actually launches and completes. Added the external-cache path to the FileProvider `file_paths.xml` config so the URI is granted.
- **EPUB Table of Contents and reading-settings buttons were unreachable on mobile** — The TOC and "Aa" (font/settings) buttons lived in the scroll overlay top bar, where they were easy to miss and stacked awkwardly alongside the item title. They now live directly inside the EPUB viewer's own chrome bar, marked as chrome controls so they stay tappable, with extra bottom clearance so they clear the mobile rating/navigation bar.
- **Details popover position and TOC drawer overlay blocking (mobile)** — The queue item details popover could render in the wrong position, and the EPUB TOC drawer's overlay intercepted taps meant for the controls beneath it. Both are corrected so touch targets and layering behave on mobile.
- **Mobile scroll-mode top bar simplified** — The item-title pill is now shown on desktop only, giving the mobile top bar a cleaner layout; the EPUB-specific overlay buttons were removed in favor of the in-viewer controls above.

## [1.56.1] - 2026-06-26

### Fixed & Improved
- **Rating buttons unreachable on Android / mobile scroll mode** — On some Android devices the mobile platform flag wasn't detected reliably, causing the bottom action bar (with the Again/Hard/Good/Easy rating buttons, Previous/Next, and Dismiss) to render in the wrong layout — or not at all — so you couldn't rate or advance a queue item. Scroll-mode controls now detect touch capability at runtime and render the correct thumb-reachable bar, regardless of how the platform is reported.
- **Scroll-mode controls auto-hid on touch devices** — The mouse-idle auto-hide logic was suppressing the controls overlay on touch devices (which never emit mouse-move events), leaving rating/navigation hidden. Auto-hide is now disabled on mobile and touch devices so controls stay visible.
- **Controls clipped by notches / system gesture bars on mobile** — Rating buttons, navigation carets, the progress bar, and the top exit bar were getting clipped or pushed under the device's status bar, notch, and home-indicator/gesture areas. All overlay controls now respect `safe-area-inset` so they stay clear of system UI on edge-to-edge screens.

## [1.56.0] - 2026-06-26

### Added
- **System TTS — free, local, on-device text-to-speech** — A new first-class TTS provider alongside fal.ai, Groq, and Pocket. System TTS uses your device's built-in speech engine (Android Speech, macOS `say`, Windows SAPI, browser Web Speech) — no API key, no network, no cost — with live word-by-word highlighting and auto-scroll synced to the spoken word. Perfect for hands-free reading on mobile where Pocket TTS isn't available. Select it in Settings → TTS → Provider. The device's installed voices are enumerated automatically; if none are available the option explains why.
- **Mobile folder import** — You can now import a whole folder of documents (recursively, including subfolders) on Android. Picks a folder via the native system folder picker (Storage Access Framework), walks the tree, and stages every supported file (PDF, EPUB, Markdown, HTML, audio, video) into the same library as desktop imports. Previously folder import was desktop-only.
- **In-app APK self-update (Android)** — The Android app can now update itself. When a new release ships an `.apk` asset, the updater downloads it in-app (with a progress bar) and triggers the system installer — no need to sideload from GitHub. Uses a new native `install_apk` plugin command and the `REQUEST_INSTALL_PACKAGES` permission.
- **Mobile queue controls for YouTube & documents** — Rating buttons, Previous/Next navigation, and a Dismiss action are now available when viewing a queue item (e.g. a YouTube video) on mobile, via a bottom action bar. The desktop side-orb and arrow controls remain desktop-only.
- **Draggable video/transcript split on mobile YouTube** — In the mobile YouTube viewer, drag the handle between the video and transcript to resize the split (persisted per device), so you can give the transcript more room when reading along.

### Fixed & Improved
- **Mobile folder import did nothing after picking a folder** — The native folder-picker result callback was missing the `@ActivityCallback` annotation Tauri requires, so the picker closed silently and the import never ran. Now annotated correctly; the staged-file walk and import execute as intended.
- **Mobile folder import crashed with "lateinit property startActivityForResultLauncher has not been initialized"** — The generated `TauriActivity` wires every plugin lifecycle hook except `onActivityCreate`, which is what registers the activity-result launchers. `MainActivity` now calls `PluginManager.onActivityCreate(this)` before `super.onCreate()`, so plugins that use the folder/file pickers initialize their launchers correctly.
- **Audiobooks / audio files were unselectable in the mobile file picker** — The picker's `accept` filter listed only document MIME types, and Android's Storage Access Framework matches against MIME (not extensions), so `.m4b`/`.mp3`/`.m4a` audiobook files were greyed out. The filter now includes all audio and video types the backend supports.
- **Floating "Create Extract" button stayed on screen after creating an extract (mobile)** — After creating a highlight (especially in EPUB/OCR-HTML), the annotation's DOM mutation re-fired the viewer's selection callback and resurrected the selection, leaving the extract button visible — and a second tap created a duplicate extract. A short post-creation guard now suppresses selection re-population so the button dismisses immediately.
- **Anki `.apkg` decks were greyed out in the mobile file picker** — Same MIME-matching issue: `.apkg`/`.colpkg` (ZIP+SQLite packages) had no MIME in the filter. Added archive MIME types so Anki decks are selectable and import correctly on mobile.
- **YouTube imports hung on "Loading Document..." on mobile** — Mobile YouTube import was routing to the IndexedDB browser backend while the app reads from the Rust/SQLite store, so the document never appeared. Now creates the document directly via the Rust backend on mobile.
- **YouTube transcripts failed on mobile (relative-URL + relay errors)** — Transcript requests defaulted to a relative base URL that's invalid under the `tauri://` origin on mobile, and the `readsync.org` relay was serving stale/empty cached responses. The mobile base now defaults to the hosted API, and the relay always sets a success flag.
- **Transient `npm ci` network failures broke the Linux x86_64 `.deb` release** — The release workflow's `npm ci` step died on intermittent IPv6 `ENETUNREACH`/`ETIMEDOUT` errors to the npm registry (a GitHub-runner network flake, not a code bug), failing the `.deb` build while every other platform succeeded. `npm ci` now retries up to 3 times with backoff to ride out transient registry connectivity failures.
- **Plugin build artifacts removed from version control** — The in-repo folder-import plugin's Gradle/Kotlin build outputs (`android/build/`) were accidentally tracked, causing perpetual binary churn in every release commit. They are now gitignored and untracked; the `gen/android` build outputs were already ignored.

## [1.55.3] - 2026-06-24

### Added
- side-by-side thumbnail rendering on all screens in RSS Scroll Mode.

### Fixed & Improved
- Optimized the RSS Scroll Mode view on mobile devices to reclaim significant vertical screen real estate.
- Reduced title font sizes (`text-base` to `text-lg` instead of `text-2xl` on mobile) and adjusted line-height to fit headlines in fewer lines.
- Compacted padding on mobile action buttons (`Show cover image`, `View Full Content`), categories list, feed indicator, and footer buttons.
- Re-adjusted header padding to prevent overlay collision with absolute top navigation controls.

## [1.55.2] - 2026-06-23

### Added
- Signed Android release APK build pipeline (`setup-android-toolchain.sh` and `build-android-apk.sh`).
- Keystore and signing configuration for release builds.

### Fixed & Improved
- Fixed bottom navigation bar overlapping the left vertical sidebar on mobile/tablet devices by conditionally hiding desktop toolbars when the mobile shell is active.
- Reduced bottom navigation height on mobile and tablets from 72px to 56px to optimize vertical screen real estate.
- Centered EPUB reader text inside the viewport on mobile and tablet devices.

## [1.55.1] - 2026-06-23

### Fixed & Improved
- **Full settings-menu localization (incl. Japanese Kanji)** — The settings menu had several screens with hardcoded English strings and missing translation keys. The **Embeddings & RAG** screen (provider picker, retrieval tuning, library index status, re-index actions, error messages) is now fully translated, as is the **Podcast Queue** section and the **Default View** startup selector. Several strings in the General and Data sections (app version, check-for-updates, auto-save interval, backup-on-exit, max backups, the auto-save footer) are now localized too. Added ~57 keys across all six locales (English, Chinese, Spanish, German, French, Japanese); the **Embeddings & RAG** tab label and the new podcast/embeddings strings were previously missing from every language, including Japanese, which now has full Kanji coverage.

## [1.55.0] - 2026-06-21

### Added
- **Whole-library RAG chat** — Ask questions across your entire collection and get answers grounded in your actual documents, with citations back to the sources. Index your library once (Settings → Embeddings & RAG → Index Collection), then switch the assistant to "Library" scope (globe icon) or select "🌐 Whole Library (RAG)" in Document Q&A to chat with everything at once. Answers cite the retrieved passages by `[1] [2] [3]` marker. Supports cloud embedding providers (OpenAI, Cohere, OpenRouter) or fully local via Ollama — your choice. Chunking, content-hash staleness (only re-embeds changed chunks), and token-aware splitting handle long/dense documents automatically.
- **Source context on review cards** — Every flashcard now shows where it came from. A collapsible "From: *Document title*" panel appears on review cards; expand it to see the source extract snippet. Toggle it off in settings if you prefer the pure Anki-style view. Closes the "atomic card with no context" gap RemNote is known for.
- **Audio read-aloud review mode** — Hands-free review via TTS. Enable the speaker toggle in the review header and the app reads the question, flips the card, reads the answer, and auto-advances — perfect for commute, cooking, or exercise. Configurable auto-flip delay and default rating; uses your existing TTS provider (fal/groq/pocket or Web Speech).
- **Extract priority inheritance** — Incremental reading priority inheritance. Extracts now inherit their parent document's priority and surface in the reading queue in priority order, so a high-priority article's extracts rank ahead of a low-priority one's. Reprioritizing a document cascades to its extracts (unless you've manually overridden one).
- **Extract Forget / Dismiss / Done lifecycle** — Complete the incremental-reading workflow. Forget resets an extract's memory state and returns it to the new queue; Dismiss removes it from review without deleting (restorable); Done graduates it ~5 years out as mastered. Available as buttons on each extract in scroll-mode review.
- **Easy Days, Load Balancing, and Advance** — The FSRS Helper add-on's most-loved features, built in natively. Easy Days shifts reviews off chosen weekdays (weekend/vacation mode). Load Balancing redistributes your due pile across the next N days to flatten peaks. Advance pulls future-due items forward to today ("do now" cramming). All preserve FSRS memory state — they only shift due dates.
- **Review forecast simulator** — A what-if planner on the Analytics page: drag the "new cards/day" slider and see your projected daily review load over the next 30–180 days, stacked against your real baseline. Spot pile-ups before they form and back off your add rate in advance.

### Fixed & Improved
- **Refreshed FEATURES_IMPLEMENTED.md** — The feature-status doc was badly out of date (still said "17 themes" and marked ~6 shipped features as "Planned"). Now reflects v1.55 reality: 170+ themes, cloud sync (Dropbox/Drive/OneDrive), Anki export, cross-device Yjs sync, heatmaps, OCR providers, MCP server, and all the new features above. Updated to June 2026.
- **Removed dead mock-data analytics panel** — The legacy `LearningAnalytics` component shipped with hardcoded fake numbers ("45 cards reviewed today") and a `TODO: Implement actual API call`. Deleted; the real analytics live in `AnalyticsPage` + `analyticsStore`.
- **Replaced placeholder retention estimate** — `compare_algorithms` returned a hardcoded `0.85` retention. Now computes a real state-weighted retention estimate from item states (Review/Learning/Relearning/New).
- **Wired the backup scheduler to a real provider** — The automatic backup scheduler tick had a dangling `// TODO: Get provider from somewhere` and just logged instead of backing up. It now attaches the first authenticated cloud provider at init and performs real backups (or logs a clean skip when none is configured). Scheduler config is also loaded from settings instead of always-defaulted.
- **Better embedding error messages** — OpenRouter/OpenAI embedding failures used to surface as an opaque "Missing data in response". They now include the actual response body (truncated) so you can see the real cause (e.g. token-limit rejections, model-not-found).
- **Resilient RAG indexing** — A single oversized or un-embeddable chunk no longer aborts indexing for the whole document or collection. Oversized chunks are split on sentence boundaries; batches that fail fall back to one-by-one embedding with per-chunk skip-and-log. Collection indexing continues past per-document failures and reports how many documents lack extractable text content (e.g. scanned PDFs without OCR).

## [1.54.0] - 2026-06-20

### Added
- **Import videos from X / Twitter links** — Paste an `x.com` or `twitter.com` post URL and the app fetches the tweet's media (using X's own API, no external tools), downloads the best-quality MP4, and creates a video document you can watch, transcribe, and chat with just like any other video. Reach it from the command palette ("Import X / Twitter Video") or by pasting a tweet link directly. Once imported, the video is auto-transcribed with your configured engine (local Whisper, Groq, or Parakeet/SenseVoice) so you can chat with the transcript right away.

### Fixed & Improved
- **Video transcription failed for Parakeet / SenseVoice models** — Selecting a Parakeet or SenseVoice transcription model (the NVIDIA/sherpa-onnx family) and then transcribing any video — a local import or the new Twitter import — failed with `whisper_init_from_file_with_params_no_state ... invalid model data (bad magic)`. The video transcription path was handing the ONNX model to whisper.cpp instead of routing it through the sherpa-onnx sidecar like the audiobook, podcast, and auto-queue paths already did. Video transcription now uses the same model-family dispatch, so Parakeet and SenseVoice work for videos too.
- **Faster bulk document deletion** — Deleting many selected documents at once now runs as a single batched backend call instead of one delete per document, and reports partial failures (some deleted, some not) rather than failing the whole batch silently. The browser/web mode is supported as well.
- **Podcast transcription in the audiobook player** — Podcasts opened in the audiobook viewer can now be transcribed in place (they previously used a separate pipeline that the player couldn't trigger), so the transcript-following and chat-with-transcript flows work for podcast episodes too.

## [1.53.1] - 2026-06-19

### Fixed & Improved
- **NotebookLM "CLI Not Found" caused by a stale managed runtime** — The app maintains a private Python venv for the NotebookLM integration, and would prefer it over a system-installed `notebooklm` CLI. The existence check only verified that the venv's `python3` and the `notebooklm` package directory were present — so a venv whose `python3` symlink pointed at a since-removed or incompatible system Python (e.g. an old CommandLineTools python3.9 after an upgrade) passed the check but threw `ImportError` on every invocation, shadowing a perfectly working system install and surfacing to the user as "CLI Not Found". The resolver now actually runs `<python> -c "import notebooklm.notebooklm_cli"` (5s timeout) before trusting the managed runtime; on failure it logs a warning and falls through to the system CLI instead of reporting the integration as missing. This also unblocks the release pipeline's update-manifest generation, which had been gated behind a now-passing build.
- **Arch Linux (pacman) release build was always failing** — The packaging step tried to copy a `src-tauri/incrementum.desktop` file that was never tracked in the repository, and the failure was hidden by a `|| true`. This caused `makepkg` to fail at the `source=()` validation ("incrementum.desktop was not found"), which in turn failed the release-readiness gate and **silently skipped generation of the update manifest (`latest.json`)** — meaning no platform could auto-update, since the updater had no manifest to consult. The XDG desktop entry is now generated inline from the app metadata (it was never meant to be a committed file; Tauri generates it during normal bundling, but the Arch job builds with `--no-bundle`), and the silent `|| true` that masked the original failure has been removed so packaging problems surface immediately.

## [1.53.0] - 2026-06-19

### Added
- **Seamless in-app auto-updates** — Incrementum can now update itself in place. When a new version is available, you get a notification on startup and a "Check for Updates" action in Settings → General. Clicking **Update Now** downloads the new build, verifies its cryptographic signature, swaps the app in place, and relaunches — no browser, no manual installer, no re-downloading from GitHub. A progress bar tracks the download, and a manual-download fallback is offered if the in-place install ever fails. On Windows and Linux (AppImage) this works fully automatically today.
- **Background update checks** — On launch, the app quietly checks for a new version (respecting your "skip this version" choice) and surfaces a non-intrusive notification rather than interrupting you.

### Fixed & Improved
- **Release pipeline now signs every build** — All release artifacts are cryptographically signed (minisign/ed25519) and a signed `latest.json` update manifest is published with each release. This is what enables the in-app updater to verify updates are authentic before installing them. Also fixed several latent bugs in the release workflow's manifest generation: it had been emitting empty signatures, unrecognized platform keys, and incorrect artifact URLs, all of which would have silently broken updates.
- **AppImage signing after repack** — The Linux AppImage is repacked after the initial build (to bundle the NotebookLM runtime and GStreamer plugins), so the original build-time signature no longer matched the final artifact. The release pipeline now re-signs the exact bytes users download.

### Known Limitations
- **macOS auto-updates are not yet fully automatic.** Because the macOS build is not signed with an Apple Developer ID or notarized, Gatekeeper will prompt on the *first* install (System Settings → Privacy & Security → "Open Anyway") on macOS Sequoia and later. Existing installs generally update silently, but a fully clean experience on macOS requires Apple Developer ID signing, which is planned. Windows and Linux AppImage updates work seamlessly today. (`.deb`/`.rpm`/Arch packages cannot self-update on any platform — they remain manual downloads.)
- **Updates re-download the full bundle.** Because the app bundles large native AI libraries (speech models, ONNX Runtime, GGML), each update is a full re-download (hundreds of MB) — there is no delta/patching.

## [1.52.1] - 2026-06-18

### Fixed & Improved
- **Model download broken in the packaged app (v1.52.0 regression)** — In the bundled `.app`/`.exe`/AppImage, Tauri places `externalBin` sidecars next to the main executable (e.g. `Contents/MacOS/sherpa-onnx`) with no target-triple suffix, but the install-check was looking for them under `Resources/bin/<name>-<triple>`. As a result `is_model_installed` returned the wrong value for every model in the released build, so the Audio Transcription settings page showed the wrong button (or appeared to do nothing when clicked). `sidecar_path` now probes all three layouts Tauri uses — dev `bin/<name>-<triple>`, resource `bin/<name>-<triple>`, and the bundled `<exe_dir>/<name>` — so install status and the download/transcribe flow are correct in both dev and packaged builds on macOS, Linux, and Windows.

## [1.52.0] - 2026-06-18

### Added
- **Local Speech-to-Text: Parakeet & SenseVoice** — Replaced the aging Whisper-only local STT stack with two state-of-the-art models, both running on-device via the bundled `sherpa-onnx` sidecar (no Python, no cloud, no account):
  - **NVIDIA Parakeet TDT-CTC 110M** (English) — top-10 Open ASR Leaderboard accuracy at ~50× real-time on CPU. The best English local option available, clearly ahead of Whisper-large-v3.
  - **Alibaba SenseVoice Small** (Chinese / English / Japanese / Korean / Cantonese) — non-autoregressive, fast, with built-in punctuation. The recommended pick for the app's Chinese-language users; one model covers both `zh` and `en` competently.
  - Both are user-installed (explicit Download, like the existing Whisper models) and run through a single shared sidecar binary. The existing Whisper (Distil/base/small) models remain as a multilingual fallback.
- **Language picker** — The transcription language dropdown now leads with Chinese (Mandarin), Chinese (Cantonese), Japanese, and Korean, and the selected language flows through to SenseVoice (`--sense-voice-language`).

### Fixed & Improved
- **Local STT was completely broken on macOS** — The `whisper` sidecar is dynamically linked but only carried a production-only rpath, so in dev (and in some bundle layouts) dyld failed to load `libwhisper.dylib` and every local model silently failed with a bare "transcription failed". `build.rs` now adds the dev rpath (`@executable_path`) alongside the production one and re-signs the sidecar; verified transcribing on Metal with zero environment variables.
- **`build.rs` infinite rebuild loop** — The sidecar re-sign step ran unconditionally on every build, changing binary mtimes and tripping Tauri's dev file-watcher into a rebuild loop. Now idempotent: it only re-signs/re-rpaths when the rpaths or signature are actually missing.
- **Long-audio transcription no longer hangs** — sherpa-onnx processed entire multi-hour files in one encoder pass (unbounded memory, no progress, looked like a freeze at 33%). Long audio is now chunked into 30s windows with per-chunk progress, matching the legacy pattern.
- **Actionable sidecar errors** — A missing or 0-byte placeholder sidecar now returns a clear message ("sidecar not available on this platform") instead of a confusing bare failure.
- **`is_model_installed` honesty** — A model whose engine binary is missing/a placeholder is no longer advertised as "installed".
- **Cross-platform sidecar resolution** — Fixed sidecar path lookup to use the full Rust target triple (was using arch-only, which broke the Windows filename match) and corrected the sherpa-onnx Linux aarch64 and Windows asset names in the download script.
- **"MagnifyingGlass" rendered as text** — A botched find-and-replace from the icon-library swap had replaced the word "Search" with the icon component name "MagnifyingGlass" inside ~35 user-facing string literals (placeholders, error messages) across ~20 components. Reverted the strings; the 169 real icon-component usages are untouched.
- **Missing `@phosphor-icons/react` dependency** — The package was declared but never installed, blanking the whole app window in dev. Installed via `pnpm`; the lockfile is now in sync.

## [1.51.0] - 2026-06-17

### Added
- **Phosphor Icon System** — Migrated the entire icon library from `lucide-react` to `@phosphor-icons/react`, giving the design system access to six weight variants per icon (Thin, Light, Regular, Bold, Fill, Duotone) for richer active/selected and emphasis states. All ~260 icons across the app now render consistently at the `regular` weight.
- **Copy Story Link (RSS)** — Every RSS story now has a "Copy Link" button (in both the scroll feed and the focused reading view) that copies a clean article URL to the clipboard. Tracking parameters (`utm_*`, `fbclid`, `gclid`, `mc_cid`, YouTube `si`, and ~30 more) are automatically stripped, so the shared link is canonical and free of feed/marketing cruft. A toast confirms success.

### Fixed & Improved
- **Tab & Dashboard Icons** — Navigation tabs and dashboard quick-actions previously rendered inconsistent emoji glyphs (📚 🎴 📄 📊 ⚙️) depending on how the tab was opened. Tabs now derive their icon from their type via a single centralized Phosphor registry, so every navigation path — keyboard shortcuts, vimium commands, dashboard, mobile, session restore — shows a consistent, professional glyph.
- **Knowledge Graph RSS Label** — The RSS node-type label in the Knowledge Graph was leaking the raw i18n key `graph.rss`; the key is now defined in all six locales and resolves to "RSS".
- **macOS Shortcut Matching** — A keyboard-shortcut combo configured for the "primary modifier" (Cmd on macOS, Ctrl elsewhere) no longer incorrectly matches bare Ctrl on macOS.
- **Test Suite (42 fixes)** — Repaired the full test suite to green:
  - Restored a working `localStorage`/`sessionStorage` in the test environment (Node 25's native Web Storage global was shadowing jsdom's).
  - Fixed broken store mocks in `ReviewQueueView`, `LibraryDashboard`, and `DocumentsView` tests.
  - Aligned stale assertions with current component behavior (smart-sections, relative-time formatting, duplicate renders).
  - All 782 tests pass.

## [1.50.2] - 2026-06-14

### Added
- **Vim Text Objects & Operator-Pending Verbs** — Select and act on text with canonical vim motions: `aw`/`iw` (word), `as`/`is` (sentence), `ap`/`ip` (paragraph), plus `d`/`c`/`y` operators (`daw`, `cip`, `yy`, `dd`).
- **WORD vs word Motions** — Lowercase `w`/`b`/`e` now stop on punctuation; uppercase `W`/`B`/`E` skip to the next whitespace-delimited WORD.
- **Vimium `:` Command-Bar Capture** — Create extracts and flashcards without leaving the keyboard: `:extract`, `:flashcard`, `:cloze`, `:qa`, `:mchoice`, `:extract2card`, `:highlight [color]`, `:deck <name>`.
- **Extract → Flashcard Chain** — After any instant extract, press `gf` to open Flashcard Studio seeded from that extract.
- **Configurable Default Card Type** — Choose whether vim's `F` key and `:flashcard` seed Q&A, Cloze, or Multiple-choice (Settings → Keyboard Shortcuts → Vim Reading).

### Fixed & Improved
- **Vim Selection Context** — Vim-triggered captures now carry a full `SelectionContext` (page numbers, offsets) read from the live DOM selection instead of stale React state.
- **Visual-Mode Caret Visibility** — The caret overlay now survives React re-renders triggered by `selectionchange`, re-appends via `requestAnimationFrame`, and renders above the PDF text layer (z-index 9000).
- **Post-Action Cursor Reset** — After any capture action, the cursor returns to the selection start and the mode resets to normal.

## [1.50.2] - 2026-06-14

### Added
- **Vim Text Objects & Operator-Pending Verbs** — Select and act on text with canonical vim motions: `aw`/`iw` (word), `as`/`is` (sentence), `ap`/`ip` (paragraph), plus `d`/`c`/`y` operators (`daw`, `cip`, `yy`, `dd`).
- **WORD vs word Motions** — Lowercase `w`/`b`/`e` now stop on punctuation; uppercase `W`/`B`/`E` skip to the next whitespace-delimited WORD.
- **Vimium `:` Command-Bar Capture** — Create extracts and flashcards without leaving the keyboard: `:extract`, `:flashcard`, `:cloze`, `:qa`, `:mchoice`, `:extract2card`, `:highlight [color]`, `:deck <name>`.
- **Extract → Flashcard Chain** — After any instant extract, press `gf` to open Flashcard Studio seeded from that extract.
- **Configurable Default Card Type** — Choose whether vim's `F` key and `:flashcard` seed Q&A, Cloze, or Multiple-choice (Settings → Keyboard Shortcuts → Vim Reading).

### Fixed & Improved
- **Vim Selection Context** — Vim-triggered captures now carry a full `SelectionContext` (page numbers, offsets) read from the live DOM selection instead of stale React state.
- **Visual-Mode Caret Visibility** — The caret overlay now survives React re-renders triggered by `selectionchange`, re-appends via `requestAnimationFrame`, and renders above the PDF text layer (z-index 9000).
- **Post-Action Cursor Reset** — After any capture action, the cursor returns to the selection start and the mode resets to normal.

## [1.50.1] - 2026-06-13

### Fixed
- **Release Build** — Re-cut release after v1.50.0's `npm ci` failed because the lockfile did not contain entries for three dependencies that had been added to `package.json`. The three deps (`@noble/ciphers`, `@noble/hashes`, `hash-wasm`) belong to in-progress sync-encryption work and have been removed from this release's `package.json` so the lockfile and manifest stay in sync. No user-facing behavior changes since v1.50.0.

## [1.50.0] - 2026-06-13

### Added
- **Right-Click Tab Split Menu** — Added Split Right / Left / Down / Up items to the tab context menu so a tab can be split into a new pane without dragging.

### Fixed
- **Cross-Pane Drag-to-Split** — Dragging a tab onto another pane's edge now correctly moves it into a new sibling pane. The `moveTabToSplit` store action was already implemented but never wired through the React tree, so cross-pane edge drops previously called `splitPane` on the wrong pane and silently no-op'd.

## [1.49.0] - 2026-06-10

### Added
- **10 Stunning New Themes** — Added 10 brand-new user interface themes (5 dark and 5 light variants).
- **Start Optimal Session Command** — Added a new "Start Optimal Session" command to the command palette.
- **Paste Extract Command** — Added a new "Paste Extract" command to the command palette.
- **Keyboard Shortcut Propagation** — Keyboard shortcuts are now propagated directly to command palette search results.
- **Auto-Reset Playback & Tab History** — Introduced auto-resetting playback for ended/near-ended media alongside active tab history tracking.
- **RSS i18n Translation Keys** — Added i18n translation keys for the RSS dashboard, discover panel, and help overlays.

### Fixed & Improved
- **Podcast Playback Issue** — Resolved a `NotSupportedError` when attempting to play podcast audio within macOS WKWebView.
- **Document Viewer Guard** — Guarded `Node.contains` against non-Node event targets to prevent crashes in the Document Viewer.
- **RSS Performance & Navigation** — Optimized search/interaction performance and resolved arrow key navigation issues in the RSS view.
- **RSS & Web Browser Translations** — Updated translations for RSS features and web browser tab improvements.

## [1.48.0] - 2026-06-10

### Added
- **Premium RSS Dashboard** — Introduced a feature-rich, high-fidelity RSS dashboard that populates the empty workspace when no feed or folder is active.
- **Vim & Keyboard Navigation for RSS** — Added advanced keyboard shortcuts (`Shift+J` / `Shift+K`) for shifting active feeds, standard arrow key navigation, contextual command palette search integrations, and an interactive RSS keyboard shortcut help modal.
- **Close Action in RSS Reader** — Added an explicit close button inside the reader layout, allowing easy navigation back to the RSS Dashboard view.

### Fixed
- **Liquid Glass Theme HTML Readability & Centering** — Fixed text readability and centering issues for converted PDFs, HTML documents, and EPUBs in the Liquid Glass theme. Resolved by forcing absolute layout positioning of the reader container, resolving semi-transparent background colors to opaque versions for readable contrast inside the iframe, and fixing the horizontal viewport body centering constraint.
- **RSS Layout & Badge Optimizations** — Fine-tuned feed selection highlights, unread badge formatting to prevent overflow overlaps, and patched transparency backgrounds in Discover Sites, Manage Training, and Newsletter Directory modals.

## [1.47.12] - 2026-06-09

### Fixed
- **Liquid Glass Theme HTML Readability & Centering** — Fixed text readability and centering issues for converted PDFs, HTML documents, and EPUBs in the Liquid Glass theme. Resolved by forcing absolute layout positioning of the reader container, resolving semi-transparent background colors to opaque versions for readable contrast inside the iframe, and fixing the horizontal viewport body centering constraint.

## [1.47.11] - 2026-06-08

### Fixed
- **PDF Blank Page Rendering** — Fixed regression where PDFs displayed as blank pages in Tauri WebView. Resolved by fallback to main-thread rendering via clearing `workerSrc`, polyfilling the missing `Map.prototype.getOrInsertComputed` API in the main thread global Map context, and clamping rendering range window updates to chunk boundaries to prevent canvas render cancel-storms.

## [1.47.10] - 2026-06-07

### Fixed
- **Assistant Context in Scroll Mode** — Fixed a bug in Optimal Queue / Scroll Mode where the Assistant panel lacked full document text, live PDF page text layers, and prompt-time scroll/selection resolution.

## [1.47.9] - 2026-06-07

### Added
- **Hover to Save Images to Registry** — Elegantly hover over any image in EPUB, HTML, Markdown, or RSS content and save directly to your image library with a pristine, micro-animated glassmorphic overlay button.
- **Direct Image Pasting & Context Interception** — Focus the Image Registry and press Cmd+V (Mac) or Ctrl+V (Windows/Linux) to paste images directly. Pasting images in the Images tab now correctly ingests them to the Image Registry instead of importing them as documents. Adds fallback toast instructions if programmatic paste is blocked by permissions.

### Fixed
- **Standalone Document Rating Orbs** — Rating buttons and queue action "orbs" are now hidden when reading standalone files opened outside the queue, avoiding user confusion.

## [1.47.8] - 2026-06-06

### Fixed
- **Fluid TTS word-highlight auto-scrolling** — Refactored the word highlighting scroll engine to perform dynamic, layout-independent relative top calculations. The scroller now throttles scroll actions to line changes or viewport drift to prevent stuttering/jerking, and monitors mouse, wheel, keyboard, and touch events to pause auto-scrolling for 2 seconds when user manual scroll interaction is detected.

## [1.47.7] - 2026-06-04

### Added
- **YouTube video transcripts in Document Q&A** — Automatically pulls and caches transcripts and chapter headings on video import (both direct imports and playlist auto-imports). Transcripts are formatted with markdown chapter headers (`Chapter X: Title`) to integrate seamlessly with chapter-aware Q&A, and legacy imported videos auto-extract transcripts on-demand when queried.
- **Copy Response button in Document Q&A** — Added a quick copy response button to AI messages in Document Q&A, complete with a smooth hover fade-in and a checkmark status indicator upon successful copy.
- **Query history recall in Document Q&A** — Added up/down arrow key history recall inside the Q&A text input, allowing users to quickly cycle through previous queries.

## [1.47.6] - 2026-06-03

### Fixed
- **Restored IPC on Linux production builds** — Pinned `tauri = "=2.11.0"` to work around a regression introduced in Tauri 2.11.1's fix for [GHSA-7gmj-67g7-phm9](https://github.com/tauri-apps/tauri/security/advisories/GHSA-7gmj-67g7-phm9) (origin confusion in IPC). The stricter `is_local_url()` check in 2.11.1+ classifies `http://localhost` (used by `tauri-plugin-localhost` for WebKitGTK compatibility) as a remote origin and rejects all custom `#[tauri::command]` invocations with "Command X not allowed by ACL". Since Incrementum only loads its own bundled frontend assets with no remote content, the CVE's attack vector does not apply.

## [1.47.5] - 2026-06-02

### Fixed
- **Restored native title bar on Linux (.deb)** — Window decorations (minimize, maximize, close) are now visible on Linux installations again. The title text in the title bar is also restored.

## [1.48.0] - 2026-06-02

### Added
- **Vim reading mode** — Press Escape in any text document (EPUB, PDF, Markdown, HTML) to activate a Vim-like modal reading experience. Navigate word-by-word (h/l/w/b/e), line-by-line (j/k), jump to line boundaries (0/$), document boundaries (gg/G), and paragraphs ({/}). Press v for visual selection, V for visual line selection, then act on the selection: Enter to extract, y to yank (copy), H to highlight, F to create a flashcard. All keybindings are customizable in Settings > Keyboard Shortcuts > Vim Reading. Press Escape again to deactivate.

## [1.47.4] - 2026-06-01

### Fixed
- **FFmpeg detection on Windows** — FFmpeg binary lookup was using Unix-only PATH separator (`:`) and missing the `.exe` extension on Windows. Now uses `;` separator and `ffmpeg.exe` on Windows platforms.

### Added
- **Keyboard-driven shortcuts** — Premium keyboard-driven shortcuts for faster navigation and interaction
- **Escape to close importers** — Press Escape to dismiss import dialogs
- **Respect preferred transcription model in auto-queue** — Auto-queue now honors the user's preferred transcription model setting instead of always defaulting

## [1.47.1] - 2026-05-31

### Fixed
- **Moonshine build resilience** — Native Moonshine sidecar build is now non-fatal; if compilation fails (e.g. onnxruntime hash mismatch on aarch64), the build continues without the binary. Browser-native Moonshine and Groq transcription remain fully functional.
- **Dynamic onnxruntime hash verification** — Before building moonshine.cpp, the script now downloads each onnxruntime tarball and computes the real SHA256 hash, patching the cmake config to match. This prevents failures when upstream re-releases tarballs with different hashes.

## [1.47.0] - 2026-05-31

### Added
- **Moonshine STT transcription** — Browser-native speech-to-text using the Moonshine model via @huggingface/transformers
- **Native Moonshine sidecar** — Cross-platform Rust sidecar with onnxruntime for high-performance local transcription on desktop
- **Scroll-position AI context** — AI assistant now receives scroll-position-aware context slicing for more relevant responses
- **Moonshine wrapper & sidecar binaries** — Linux x86_64 moonshine binary and shell wrapper for seamless sidecar invocation
- **libonnxruntime library** — Bundled ONNX runtime shared library for Linux sidecar transcription

### Changed
- **Transcription engine** — Major refactor to support both browser-native Moonshine and Groq cloud transcription with unified job queue
- **Auto-queue transcription** — Enhanced auto-queue with Moonshine-first strategy, fallback to Groq, and improved job tracking
- **Model manager** — Expanded to handle both local (Moonshine) and remote (Groq) transcription models with download progress
- **Audiobook import dialog** — Streamlined import flow with improved transcription option handling
- **Audio transcription settings** — Redesigned settings UI with Moonshine/Groq configuration options
- **Browser extension** — Updated manifest and rebuilt extension package

## [1.46.0] - 2026-05-29

### Added
- **RSS full content reader** — Premium-mode article reader with dynamic theme matching, declutter filtering, and settings customization
- **RSS semantic study & graph** — Advanced semantic study integration with cluster search, graph-based study queue, and thematic stacking
- **RSS scroll mode enhancements** — Complete article content support in scroll mode and optimal queue
- **Assistant model switcher redesign** — Premium breathing status pill with popover selector for quick model switching
- **RSS study store** — Dedicated store for managing RSS-based study items

### Changed
- **Semantic graph panel** — Enhanced Obsidian graph view with stacking fixes and improved cluster search
- **RSS reader components** — Expanded full content view and scroll mode with rich article rendering

## [1.45.0] - 2026-05-29

### Added
- **RSS semantic graph integration** — Unread RSS articles now feed into the semantic similarity graph and thematic scroll mode queues via embedding-based similarity
- **Lexical fallback for RSS items** — Graph builder supports RSS items in lexical fallback path when embeddings are unavailable

### Fixed
- **16 failing Rust tests** — Corrected stale test assertions in FSRS/Precision algorithms, Adaptive, Anki cloze unicode, ReviewRating mapping, database PRAGMA types, FK constraints, and migration table names
- **Cloze unicode indexing** — Fixed off-by-one char index for CJK cloze text and added bounds check to prevent panic on out-of-range indices
- **NotebookLM cookie profiles** — Support standard cookie profiles and auto-connect on Linux
- **Merge conflict cleanup** — Resolved stray conflict markers causing module import failures

### Changed
- **Code quality sweep** — Removed dead code, unused imports, and unreachable branches across 200+ files in Rust, TypeScript, Python, and browser extension
- **Accessibility improvements** — Added role, aria-label, and keyboard event handlers to interactive elements across viewer, media, and extract components
- **Default algorithm type** — Unknown algorithm strings now default to Fsrs instead of SM2

## [1.44.0] - 2026-05-28

### Added
- **Premium themes with animated backdrops** — 12 new themes (6 animated, 6 non-animated, light/dark variants) including 'cozy-windowpane' with canvas rain, water bead refraction, amber bokeh, and 3D frames
- **Theme backdrop system** — New `ThemeBackdrop` component supporting animated canvas backdrops with wiggle/pause physics and static droplet absorption
- **Scroll-to-zoom gestures** — PDF viewer now supports pinch-to-zoom and scroll-wheel zoom
- **Compact expandable header** — RSS feed header with configurable cover image and collapsible layout
- **Local podcast playback in queue** — Downloaded podcast episodes can now play in AudiobookViewer using local files instead of streaming
- **Configurable RSS cover image** — Cover images for RSS feeds are now user-configurable

### Changed
- **PDF text selection** — Switched from custom overlay to native browser text selection for more reliable highlighting
- **Tab rendering optimization** — Inactive tabs now freeze updates; background canvas and 3D loops are paused when not visible

### Fixed
- **Podcast player hang** — Bypassed AudioContext for Tauri asset protocol, preventing playback freezes
- **PDF scrolling glitches** — Resolved scroll jitter and whitespace click interference in text layer
- **PDF zoom controls** — Improved zoom button layout and behavior
- **OCR robustness** — Individual page failures no longer crash the entire OCR pipeline; placeholder pages preserve correct sequencing
- **AudioPlayer TypeScript error** — Fixed type error in AudioPlayer component
- **Devtools in release** — Enabled devtools access in release builds

## [1.43.1] - 2026-05-27

### Fixed
- **PDF layout and window overlap** — Resolved layout bugs in PDF split-panes, selection popups, and OCR text preview overlapping
- **Whisper model hashes** — Updated placeholder hashes and sizes for Whisper model downloads
- **Whisper download notifications** — Added toast notifications for Whisper model download progress
- **Git LFS metadata fetching** — Fetches LFS metadata dynamically at download time to prevent hash update failures

## [1.43.0] - 2026-05-25

### Added
- **Embedding-based semantic engine** — Semantic graph now uses vector embeddings (OpenAI, Cohere, OpenRouter, Ollama) instead of lexical similarity, with cosine similarity replacing the O(N²) frontend Jaccard computation
- **Queue item embeddings persistence** — New SQLite table with content-hash invalidation for cached embeddings
- **Embedding progress indicator** — SemanticGraphPanel now shows embedding generation progress with batch tracking
- **Embed queue items command** — Tauri command to batch-generate and persist embeddings for queue items
- **Compute semantic graph command** — Tauri command to build similarity graph from stored embeddings

### Changed
- **Semantic graph engine** — Replaced hardcoded TCS_LEXICON similarity scoring with hybrid orchestrator (embedding-first, lexical fallback)
- **Custom subset handling** — Moved customSubset to queueStore so both scroll and optimal review sessions respect it

## [1.42.0] - 2026-05-25

### Added
- **Dismiss buttons in scroll mode** — Flashcards and extracts now have dismiss actions that remove items from the review queue without deleting them
- **Kindle highlights to flashcards** — Scroll mode now converts Kindle highlights into flashcard candidates automatically

### Fixed
- **Dismissed items regeneration** — Prevents dismissed flashcards and extracts from being regenerated back into scrollItems
- **Flashcard button contrast** — Improved Create Flashcard button visibility on light themes
- **Podcast queue auto-loading** — Subscribed podcast episodes no longer auto-load into scroll queue, keeping only explicitly inserted ones
- **Queue progress tracking** — Progress counter and bar now dynamically increment as reviews are completed in scroll mode
- **Podcast auto-transcription** — Respects `autoProcessOnImport` setting when transcribing podcast episodes
- **HTML reader scroll position** — Fixed scroll position tracking across page reloads with percentage-based restoration
- **HTML reader styling** — Fixed initial styling and margin cutoff issue in HTML document reader
- **Podcast categorization and thumbnails** — Fixed podcast feed categorization and missing thumbnail display
- **Duplicate rating controls** — Fixed non-functional and duplicate rating controls in scroll mode

## [1.41.2] - 2026-05-24

### Fixed
- **macOS WebView module loading** — Changed dynamic imports to static imports to prevent code-split loading failures in packaged macOS WebView
- **DOMPurify bundling** — Pre-bundled DOMPurify via `optimizeDeps.include` to solve macOS module script resolution failure
- **Global shortcuts in packaged builds** — Restored native global shortcut and command palette event bridge that was broken in desktop packaging

## [1.41.1] - 2026-05-24

### Fixed
- **Linux/Windows release build failure** — `open_devtools()` call gated behind `#[cfg(feature = "devtools")]` so it's stripped from release builds where the `devtools` feature is not compiled in

## [1.41.0] - 2026-05-24

### Added
- **AI long-term memory** — Persistent MEMORY.md context that personalizes AI chat interactions with facts, preferences, and standing decisions extracted from conversations
- **AI memory settings UI** — Toggle memory on/off, view and edit MEMORY.md directly from both Tauri and PWA AI settings panels with token usage warning
- **RSS settings panel** — Full RSS configuration page with article retention, queue session rules, feed inclusion/exclusion controls, and smart queue tuning
- **Mark all feed articles read** — Bulk mark-as-read for RSS feeds with instant UI update and confirmation dialog
- **RSS article cleanup** — Background database pruning of old articles based on configurable retention period
- **Mark RSS feed read (Tauri)** — Native SQLite `mark_rss_feed_read` command for efficient bulk read marking

### Changed
- **DevTools gated behind feature flag** — `devtools` Cargo feature now opt-in via `INCREMENTUM_OPEN_DEVTOOLS` env var; dev profile enables automatically, release builds excluded for smaller binary
- **LLM base URL security** — Non-Ollama providers now validate that user-supplied base URLs don't point to private/internal addresses
- **Database connection pool reduced** — Max connections lowered from 20 to 5, appropriate for single-user desktop app
- **Global shortcut delivery** — Switched from `window.eval()` to `app.emit_to()` for more reliable keyboard shortcut dispatch, removed duplicate delivery paths
- **RSS mark-all-read** — Now works in both "all" and "unread" view modes with confirmation dialog and instant state updates
- **OpenRouter error sanitization** — Removed verbose error response body logging, replaced with generic failure message to prevent token/key leakage
- **DevTools CSP tightened** — Removed `unsafe-eval` from dev CSP to match production security posture
- **Assistant markdown sanitized** — AI responses now pass through DOMPurify with explicit tag/attribute allowlists before rendering
- **Migration debug logging removed** — Stripped verbose `eprintln!` calls from SQL statement splitter

### Fixed
- **Circular import crash in queueStore** — Added guard for `useCollectionStore` being undefined due to circular store imports (queueStore ↔ collectionStore ↔ documentStore)
- **Test mocks missing zustand store API** — LibraryDashboard and DocumentsView test mocks now include `.getState()` and `.subscribe()` on mocked stores
- **EPUB TTS word highlighting scroll** — Word-level highlighting now correctly scrolls the parent document container when reading inside EPUB iframes, using offset calculations across iframe boundaries
- **Word highlight layer cleanup** — Highlighter dependency array now includes `enabled` state to properly clear highlights when TTS is toggled off

## [1.40.0] - 2026-05-23

### Added
- **SponsorBlock integration** — Auto-skip sponsored segments in YouTube videos, local video player, and audiobook player with glassmorphic skip notification overlay and undo support
- **SponsorBlock pre-cut downloads** — YouTube and podcast downloads with SponsorBlock segments automatically cut via ffmpeg, with cut metadata saved for playback notifications
- **TTS word highlighting** — EPUB and PDF word-level highlighting during text-to-speech playback with auto-scroll to highlighted chunk
- **Podcast feed rename** — Rename subscribed podcast feeds from the feed header UI
- **EPUB iframe TTS bridge** — TTS controls now read from EPUB iframe content for accurate text and highlighting

### Changed
- **Podcast search switched to iTunes API** — Replaced RSS.com PodcastIndex with keyless iTunes Search API for more reliable podcast discovery
- **Podcast RSS parser rewritten** — Case-insensitive tag matching, proper handling of uppercase/custom feeds, standard RSS `<image>` support, separated self-closing element handling
- **Podcast manager UI redesigned** — Glassmorphic cover art backdrop glow, larger artwork, hover animations, improved feed and episode list styling
- **YouTube SponsorBlock notifications** — Replaced toast notifications with premium floating overlay with undo button and seek-aware tracking reset
- **TTS playback resumption** — When resuming paused TTS, auto-detects visible text and starts from current scroll position instead of last chunk
- **TTS audio leak fixes** — Proper cleanup of audio elements and playback tracking on unmount, voice change, and stop
- **Word highlighter iframe support** — Highlighter now operates on the correct document context for iframe-based readers (EPUB)
- **Document viewer TTS gating** — TTS controls only render when the document tab is active

## [1.39.2] - 2026-05-22

### Fixed
- **Window decorations on Windows** — Restored system window decorations for Windows and macOS by setting `decorations: true` in config; Linux still disables decorations at runtime for tiling WM compatibility

## [1.39.1] - 2026-05-21

### Fixed
- **Command palette imports** — Fixed broken imports in command palette module
- **Linux window decorations** — Disabled system window decorations on Linux for cleaner frameless UI
- **Linux native Edit menu** — Removed unwanted native Edit menu on Windows and Linux

### Changed
- **Knowledge graph performance** — Optimized rendering and physics simulation for both 2D and 3D graph modes, reducing frame drops with large graphs
- **SplitDocumentDialog** — New split document viewer component with pane management
- **Web article import** — Enhanced WebArticleImportDialog with direct PDF import support
- **EPUB viewer** — Improved EPUB rendering and navigation controls
- **PDF viewer** — Enhanced PDF viewer with new interaction features

## [1.39.0] - 2026-05-20

### Added
- **Session restore** — Persist and restore full workspace state across app restarts including open tabs, split pane layout, active documents, sidebar state, and active collection
- **Session restore setting** — New toggle in Settings > General to enable/disable session restore (on by default)
- **i18n** — Session restore labels added to all locale files (en, de, es, fr, ja, zh)

## [1.38.0] - 2026-05-16

### Added
- **Collection switching** — Switch between collections to segment your workflow via the new `CollectionSwitcher` component
- **Collection archive** — New collection archive/restore commands for managing collections
- **Collection database migrations** — New migrations (007, 008) for collections schema including default collection support
- **Linux WebKitGTK docs** — Documented known limitations for Linux WebKitGTK builds

### Changed
- **Collection API refactored** — Simplified collection types, store, and API layer with cleaner separation of concerns
- **Handbooks and docs updated** — Locale handbooks, HANDBOOK.md, and PROJECT_SUMMARY refreshed

### Fixed
- **PDF text layer TypeScript error** — Cast textLayerBuilder render to handle pdfjs-dist version differences across Node 22 (CI) and Node 25 (local)
- **KaTeX unknown command test** — Updated assertion to match actual KaTeX rendering behavior for unsupported LaTeX commands
- **Review showing previous collection cards** — Review sessions no longer show cards from the wrong collection after switching
- **YouTube iframe origin mismatch on Linux** — Omitted the origin parameter in production builds to fix playback issues
- **Helmet CSP conflict with Tauri** — Disabled Helmet CSP since Tauri already handles it via tauri.conf.json
- **FlashcardStudio modal dismiss** — Clicking outside the modal now closes it properly

## [1.37.0] - 2026-05-10

### Added
- **Extract auto-generate flashcard button** — Extract cards in scroll mode now show a prominent ✨ Create Flashcard button that auto-generates cloze cards via FlashcardStudio
- **FlashcardStudio seed auto-generation** — When opened with an extract ID seed, the studio auto-triggers card generation on mount

### Fixed
- **Extracts now appear in the Optimal Session queue** — Extracts and flashcards were pooled together and capped by the flashcard percentage, causing extracts to always be crowded out. Extracts now have their own independent budget (up to 20 per session) and are always included
- **FlashcardStudio 'Document context unavailable' error** — Chat-based generation now falls back to 'general' context type when document content isn't loaded, instead of throwing

### Security
- **Cross-user data isolation** — Hardened API routes against cross-user data access, XSS injection, SSRF, auth bypass, and weak crypto usage

## [1.36.0] - 2026-05-10

### Added
- **Browser extension theme-aware saves** — Save Link now fetches content server-side via Readability; saved articles render with your active theme instead of source inline styles
- **Browser extension v1.2.0** — Rebuilt signed .xpi with structural CSS capture and theme-aware rendering
- **OpenSpec proposals** — Added design specs for PDF text selection, Anna's Archive downloader, EPUB context menu, text viewer context menu, and theme-aware browser saves

### Changed
- **RichContentRenderer theme-aware** — Reads CSS custom properties from parent document instead of hardcoded light-theme colors
- **DocumentViewer CSS reset** — Strips cosmetic inline styles so theme tokens cascade correctly
- **Whisper model verification** — Downloaded models now verified with SHA-256 hashes
- **Browser sync auth** — All browser sync server routes now require API key authentication
- **MCP command allowlist** — Runtime enforcement with shell metacharacter rejection; removes YouTube/Google from Tauri remote capabilities

### Fixed
- **SQL injection vulnerabilities** — 13 SQL injection sites in RSS commands replaced from string interpolation to parameterized queries
- **XSS in podcast descriptions** — Episode and feed descriptions sanitized with DOMPurify instead of raw dangerouslySetInnerHTML
- **RSS content sanitization** — All 7 RSS content rendering sites (QueueScrollPage, RSSScrollMode, RSSReader, StoryView, RSSFullContentView, SiteBySiteTraining, SearchResults) and HighlightRenderer now use DOMPurify
- **PDF.js text selection** — Enabled embedded fonts for accurate text layer selection
- **Remote scope tightening** — Removed YouTube/Google domains from Tauri remote capabilities

## [1.35.0] - 2026-05-08

### Added
- **Podcast episode download** — Download episodes locally with progress tracking, playback from local file, and delete management
- **Podcast feed search** — Search feeds by title, author, or description with HTML stripping support
- **Episode search & sort** — Filter episodes by text, sort by newest/oldest/duration/title
- **Inline transcript chat** — Chat with AI about a podcast transcript directly from a slide-out panel
- **Downloaded episode indicator** — Visual status for downloaded/download-in-progress episodes
- **Player width persistence** — Podcast player resize width saved to localStorage

### Changed
- **AudiobookViewer local playback** — Non-m4b audio files (mp3, etc.) now play directly via `convertFileSrc` without transcoding
- **Episode position restore** — Simplified seek-on-load logic to always use the retry mechanism
- **Feed description rendering** — HTML descriptions rendered properly in feed header and episode list
- **Unsubscribe confirmation** — Replaced browser `confirm()` with custom `ConfirmDialog` component

### Fixed
- **ACL permissions** — Added `dialog:allow-ask` and `dialog:allow-message` to Tauri capabilities

## [1.34.0] - 2026-05-08

### Added
- **Podcast queue integration** — Insert individual podcast episodes directly into the review queue via a new Tauri command and frontend API
- **Podcast playback position persistence** — Robust save/resume of playback position for podcast episodes, surviving app restarts
- **Schedule dashboard** — New `ScheduleDashboard` component with summary views and improved layout
- **Schedule toolbar** — New `ScheduleToolbar` with filtering and view controls for the schedule page

### Changed
- **AudiobookViewer refactor** — Major cleanup and improvement of the audiobook viewer component with better state management
- **DocumentViewer** — Enhanced viewer with additional controls and improved UX
- **Schedule view restructured** — Cleaner component hierarchy with dashboard, toolbar, and view separation
- **Queue scroll page** — Minor improvements to the scroll queue flow

### Fixed
- **ExtractScrollItem** — Minor rendering fix for extract scroll items in review mode

## [1.33.1] - 2026-05-07

### Fixed
- **Podcast player controls clipped** — Increased player height so playback controls are fully visible
- **AudiobookViewer container sizing** — Viewer now properly fills its container in the podcast player

### Changed
- **Schedule view performance** — Optimized rendering for large datasets to reduce jank

## [1.33.0] - 2026-05-07

### Added
- **Whisper transcription for podcast episodes** — Transcribe any podcast episode using local Whisper models (base, small, medium, large). Download audio, run transcription in the background with progress events, and store the full transcript text. Cancellation support for in-progress jobs.
- **Auto-transcribe after feed refresh** — When a feed has `auto_transcribe = true`, up to 3 untranscribed episodes are automatically queued for background transcription after each feed refresh. Non-blocking: the refresh response returns immediately.
- **Transcript → Extract generation** — Completed transcripts automatically create a Document record (with `podcast`/`transcript` tags) and 3-5 Extract records split at sentence boundaries, making podcast content reviewable in the incremental reading system.
- **Auto-transcribe feed settings** — Per-feed toggle to automatically transcribe new episodes, with optional language override.
- **Whisper model management** — Download, install, and select Whisper models through the transcription engine's ModelManager.

### Changed
- **Refactored transcription into shared helper** — `run_transcription_job` extracted from the Tauri command so both manual and auto-transcribe paths share identical logic.
- **`refresh_podcast_feed` signature** — Now accepts `AppHandle` and transcription tokens to support auto-transcribe background spawning.

## [1.32.0] - 2026-05-07

### Added
- **Podcast subscription & playback** — Subscribe to podcast feeds via URL with server-side RSS parsing (iTunes namespace). SQLite persistence for feeds and episodes. Full PodcastManager UI with sidebar, episode list, and discovery.
- **Inline podcast player** — Stream episodes directly through AudiobookViewer with play/pause, seek, and speed controls. Playback position persists across sessions.
- **Podcast queue integration** — Optionally include unplayed podcast episodes in the scroll reading queue with configurable settings (max items, unread-only filter).
- **localStorage migration** — Existing podcast subscriptions automatically migrated from localStorage to SQLite on first launch.
- **Browser sync endpoints** — 8 HTTP routes for podcast CRUD in PWA mode.
- **Feed refresh error handling** — Graceful error toasts, per-feed retry button, and warning indicators for failed refreshes.

### Fixed
- **Schedule view crash on Windows/macOS** — `toFixed()` called on null stability/difficulty values in schedule items. Changed guards from `!== undefined` to `!= null`.
- **DeckManager stability display** — Added null fallback for stability value to prevent crash.

## [1.31.0] - 2026-05-07

### Added
- **RSS relevance scoring** — Client-side scorer ranks RSS queue items using classifier signals (author/tag/title/feed likes & dislikes), tag frequency, and recency. Higher-relevance articles surface first in scroll mode. Feed-scoped classifiers get double weight.
- **Relevance indicator** — Colored dot on RSS articles in scroll queue: green (high), gray (neutral), red (low relevance).
- **AI keychain storage** — AIKeyStore with OS keychain integration and AES-256-GCM encrypted file fallback for API key persistence
- **Scroll overlay controls** — New `ScrollOverlayControls` and `ScrollQueueSettings` components for queue scroll mode
- **CI regression gate** — Automated security tests covering SQLi, path traversal, and SSRF prevention
- **Database integrity check** — Startup validation of SQLite database integrity
- **OpenSpec proposals** — Comprehensive audit remediation, recommendation engine, audiobook queue freeze fix, and session filter fixes

### Fixed
- **Audiobook queue freeze** — Blocking 8-second `probeMediaSource()` call skipped for audio files, preventing UI freeze in scroll mode
- **Session customization filters not applied** — Customize Session modal filters (tags, categories, priority, suspended) now correctly affect the visible queue list, not just preview cards
- **API key exposure** — AI config endpoint now redacts keys, showing only the last 4 characters
- **AuthStore thread safety** — Wrapped provider fields in `Arc` for safe cloning across threads
- **WAL/synchronous PRAGMAs** — Moved to `SqliteConnectOptions` so every pool connection inherits them

### Changed
- **Code splitting** — Lazy-loaded page components (LoginModal, WelcomeScreen, etc.) with `React.lazy` + `Suspense` for smaller initial bundle
- **Vite chunking** — Configured manual chunks for better cache performance
- **Font loading** — Improved with self-hosted fallbacks and `font-display: swap`
- **Removed redundant `loadDocuments()` call** from App bootstrap

## [1.30.2] - 2026-05-06

### Fixed
- **RSS feed images blocked by CSP** — Broadened `img-src` directive to allow all HTTPS images, fixing image loading failures in RSS scroll mode for news sources like NBC, Reuters, etc.
- **PWA Card Review mobile UX** — Improved touch interaction and layout for card review on mobile PWA.
- **RSS summaries in scroll mode** — Fixed summary text rendering in scroll review for RSS feed items.
- **Vercel deployment** — Updated `pnpm-lock.yaml` to include `react-markdown@^10.1.0`, resolving frozen lockfile install failure.

### Changed
- **Removed "resumed" from position indicator** — Cleaned up reading position display.
- **Updated HANDBOOK** documentation.

## [1.30.1] - 2026-05-05

### Added
- **Deck context menu** in View Decks modal — right-click, three-dot button, or long-press on any deck to access Study Now, Rename, Duplicate, Export (.apkg/.csv), Suspend/Unsuspend All, and Delete

### Changed
- Deck items in View Decks modal now render as `div` elements to support nested context menu trigger button

## [1.30.0] - 2026-05-05

### Added
- **Audiobook-EPUB sync** — Split-view player with synced audio playback and EPUB scrolling. Text highlighting follows current transcript position, and clicking EPUB text seeks the audio player.
- **Document pairing** — Automatic and manual pairing of audiobook and EPUB files from the documents library.
- **Transcript-EPUB alignment** — Worker-based alignment engine that maps audiobook transcript segments to EPUB chapter positions for synchronized navigation.
- **Alignment caching** — Persistent alignment results cached per document pair to avoid re-computation.
- **Resizable split panes** — Draggable divider component for the audiobook-EPUB sync view.
- **Schedule item audiobook actions** — Quick audiobook playback controls directly from schedule item rows.
- **Audiobook import improvements** — Enhanced import dialog with pairing flow.

## [1.29.7] - 2026-05-05

### Fixed
- **Command palette freeze on Linux AppImage** — Removed blocking sequential work from palette open (document extraction loop, full extract DB load). Replaced `Infinity` scan caps with bounded limits (500/500/3). Moved YouTube transcript fetching from sequential await-in-loop to concurrent `Promise.allSettled`.
- **Firefox browser extension install failure** — Removed Chrome-only permissions (`printingMetrics`, `tabCapture`), added Firefox-compatible `browser_specific_settings` with gecko ID and `data_collection_permissions`, added `background.scripts` fallback, and signed the extension via AMO for permanent install.

## [1.29.6] - 2026-05-04

### Fixed
- **Study Now button in document flashcard view now works** — Clicking "Study Now" in the Learning Cards view (accessible from queue items or document viewer) now loads all cards for that document into the review queue and opens a Review tab with the session started.

## [1.29.5] - 2026-05-04

### Fixed
- **Raw `{{cN::text}}` cloze syntax now renders in review views** — AI-generated cloze cards using `{{c1::answer}}` markers now display properly as blanks/hints in ReviewCard, FlashcardScrollItem, and GeneratedCardsPopover, instead of showing raw syntax as plain text.
- **Duplicate decks from parenthetical author names** — `addDeck()` now deduplicates by name (case-insensitive), and auto-deck tags strip parenthetical author info (e.g. `Mengele (Author)` → `deck:Mengele`).
- **Cards not appearing under their deck** — When `create_deck` and card calls appear in the same batch, cards now get tagged with the plain deck name so `matchesDeckTags` finds them.
- **Unfenced nested JSON breaking tool call parser** — Brace/bracket depth matching replaces greedy regex, correctly parsing `{{"tool_calls":[...]}}`.
- **Assistant only emitting deck creation, no cards** — Rewrote system prompt tool instructions, fixed conversation history ordering, added deck-without-cards warning, and added fallback for unfenced JSON card arrays.
- **Flashcard tooling fixes** — General flashcard creation and handling improvements.
- **EPUB rendition crash on unmount** — Guarded rendition calls against destroyed iframes.
- **Devtools feature** — Enabled for `open_devtools()` on desktop.

## [1.29.4] - 2026-05-04

### Added
- **Compact table view for Schedule** — Spreadsheet-dense table with columns for #, title, type, priority, interval, reps, lapses, due date, difficulty, stability, retrievability, progress, and estimated time. Color-coded cells for quick scanning.
- **Card/table view toggle** — Switch between the original card layout and the new table view. Defaults to table on desktop; mobile stays on card view.
- **Right-click context menu on schedule items** — Full context menu with open/study, suspend/unsuspend, postpone (1–30 days), dismiss, and delete actions.
- **Schedule view** — New Schedule tab showing upcoming items grouped by date with workload forecast timeline, summary stats, and spread functionality to redistribute overloaded days.
- **Extract/Learning item type preferences** — Customize Queue modal now persists per-item-type settings.
- **Cross-platform battery optimization** — Battery-aware behavior for queue processing and background tasks.
- **Algorithm stats in queue items** — Stability, difficulty, interval, retrievability, reps, and lapses now displayed in enriched queue item rows.

### Fixed
- **NaN dates in schedule view** — Queue items with missing or invalid due dates now handled gracefully instead of rendering NaN.
- **dateModified stamp on document/extract updates** — Conditional timestamp update to avoid unnecessary modification dates.
- **DB pool exhaustion from cover resolution** — Permanent Set for tracking resolved covers prevents repeated DB lookups.
- **Grid view document cycling loop** — Fixed infinite loop when cycling through documents in grid view.
- **updateDocument overwriting dateModified** — No longer blindly resets the modification timestamp.

## [1.29.3] - 2026-05-04

### Fixed
- **Text selection broken in Scroll Mode on Windows** — Nested `overflow-auto` on the document content wrapper and MarkdownViewer created competing scroll containers. On WebView2 (Windows), the outer container captured mouse-drag selection gestures as scroll events, making text selection impossible. Now uses `overflow-hidden` on the wrapper for markdown, HTML, and EPUB viewers that manage their own scrolling.

## [1.29.2] - 2026-05-03

### Fixed
- **Escape closing queue tab when FlashcardStudioModal is open** — Escape now passes through to the modal/popup handler instead of closing the queue scroll tab.

## [1.29.1] - 2026-05-03

### Fixed
- **Kindle Clippings import creating flashcards** — Clippings now only create extracts, not flashcards/learning items.
- **Text selection vanishing in Queue document viewer** — Search highlight effect was unconditionally resetting innerHTML on every re-render, destroying the browser's text selection before right-click could fire.
- **PDF.js parentNode null error on Windows** — Moved unhandled rejection handler to module scope so it's active before any async PDF.js work begins.

## [1.29.0] - 2026-05-03

### Added
- **Kindle Clippings Import** — Parse `My Clippings.txt` with content-hash deduplication. Uses Tauri native file dialog for import, creates learning items for review queue, and stores clippings as markdown content for preview. Includes a backfill command for existing Kindle imports.
- **Right-click "Create Flashcard" in MarkdownViewer** — Select text in any markdown document, right-click → "Create Flashcard..." → opens FlashcardStudioModal pre-seeded with your selection.
- **Right-click context menu in scroll review** — Extract text in scroll review mode now supports right-click to create flashcards, cloze deletions, or Q&A cards.
- **Web article imports in DocumentViewer** — Imported web articles now open in the standard DocumentViewer queue reader instead of the split article editor view.
- **PWA assistant mobile UX improvements** — Better assistant experience on mobile/PWA.

### Fixed
- **Highlight flash on re-render** — Rewrote `applyAnchoredTextHighlights` to be incremental. No more full-DOM-swap flash when highlights re-render.
- **FlashcardStudioModal duplicate save error** — `handleSaveSelected` would throw when trying to create a card that already existed in the DB (duplicate detection). Now treats duplicates as successful saves.
- **Right-click context menu click handling** — Improved click detection for right-click context menus.
- **Mobile document toolbar overflow** — Fixed toolbar items overflowing on mobile viewports.

## [1.28.2] - 2026-05-02

### Fixed
- **PDF files failing to load on Windows with `a.toHex is not a function`** — pdfjs-dist v5.4+ calls `Uint8Array.prototype.toHex()` when computing PDF fingerprints (MD5 → hex string). This API was added in Chromium 130 / V8 13.0 (late 2024). Windows machines with an older Edge WebView2 runtime don't have this method, causing all PDF imports to crash. Added a lightweight polyfill (`uint8ArrayCompat.ts`) that installs before any PDF code runs, matching the existing `promiseCompat.ts` pattern for WebView2 compatibility.

## [1.28.1] - 2026-05-01

### Fixed
- **YouTube embeds failing with "browser can't play this video"** — `https://img.youtube.com` was missing from the CSP `img-src` directive, causing thumbnail fetches to fail. YouTube treats this as a broken embed context and refuses to initialize the player.
- **SponsorBlock segments not loading** — `https://sponsor.ajay.app` was missing from the CSP `connect-src` directive.

## [1.28.0] - 2026-05-01

### Added
- **In-app update checker** — App silently checks GitHub Releases for new versions on startup and shows a toast notification when an update is available. Settings → General now includes a "Check for Updates" button next to the App Version display. Clicking opens a dialog with release notes and a link to download. Users can skip specific versions to suppress repeat notifications.

## [1.27.2] - 2026-05-02

### Fixed
- **YouTube playback on Linux AppImage** — Videos embedded via `youtube-nocookie.com` showed "Your browser can't play this video" because the AppImage wasn't bundling GStreamer media plugins (`bundleMediaFramework: false`). Enabled media framework bundling and defaulted to `youtube.com` embed host on Linux to avoid stricter CORS handling by the nocookie domain.
- **Assistant crash on video documents** — Calling the LLM assistant on YouTube videos threw `value?.replace is not a function` when non-string values reached `normalizeWhitespace()`. Now coerces any value to string before processing.
- **Anki import creating dummy documents** — Importing `.apkg` files no longer creates empty placeholder documents for notes without media.
- **URL import failing on preview fetch errors** — Web URL imports now proceed even when the initial preview/thumbnail fetch fails, using backend fetch as a fallback.
- **Command palette result navigation** — Keyboard navigation through search results now works correctly across all document types (PDF, EPUB, audiobook, general). Results scroll into view when selected.
- **Command palette scroll** — Fixed scroll behavior in the command palette dropdown to prevent content clipping.
- **Escape key closing scroll mode unexpectedly** — Escape now properly delegates to `closeTab` logic instead of unconditionally closing scroll mode.
- **`ease_factor.toFixed` crash** — Guarded `.toFixed()` calls on potentially undefined ease factor values.
- **PWA `getCollections` crash** — Guarded the Tauri-specific `getCollections` call with an `__TAURI__` check so it doesn't throw in PWA/browser mode.

### Changed
- **Removed Reading Speed & ETA from Analytics** — The reading speed and estimated time of arrival section has been removed from the Analytics tab.
- **Updated README** — Refreshed documentation.

## [1.27.1] - 2026-05-01

### Fixed
- **macOS and Windows command palette shortcut** — `Cmd+K` on macOS and `Ctrl+K` on Windows now open the command palette reliably in Tauri builds. The native accelerator path now dispatches the palette-open event directly into the webview, macOS registers the shortcut in the Edit menu so WKWebView cannot swallow it, and Windows keeps a real native Edit menu visible so WebView2 preserves the accelerator table.
- **Tauri startup/runtime regressions found during shortcut verification** — fixed the desktop `greet` command registration, made browser sync auto-start handle an occupied port without a false running state, and made queue preview truncation Unicode-safe to avoid panics on curly quotes and other multibyte characters.

## [1.27.0] - 2026-04-30

### Added
- **Assistant image attachments** — Paste, drag-and-drop, or click to attach up to 4 images per message in the assistant chat. Images are compressed client-side (max 1280px, 5MB limit) and sent as multimodal messages to LLM providers that support vision. Heuristic detection for OpenAI, Anthropic, OpenRouter, and Ollama models. When vision isn't supported, images are stripped from the API call with a warning.
- **Horizontal scroll on document card rows** — Vertical mouse wheel events on horizontal document card grids now map to horizontal scrolling, matching native scroll behavior.

### Fixed
- **Flashcard Studio empty cloze cards** — Cloze cards generated from extracts rendered as blank because `cloze_text` was never set by the Rust backend. Frontend now converts `[answer]` format to `{{c1::answer}}` cloze syntax.
- **Flashcard Studio save button** — Save no longer tries to re-create already-persisted cards, preventing duplicate creation errors.
- **WebKitGTK crashes from console overrides** — PDFViewer's glyph warning suppression via `Object.defineProperty(console.warn/error)` crashed on WebKitGTK. Removed the overrides entirely.
- **Tab bar horizontal scroll on WebKitGTK** — Wheel events now correctly map to horizontal scrolling on the tab bar for Linux AppImage builds.
- **PDF text layer crash on scroll** — Yield to macrotask queue after cancelling textLayerBuilder to prevent stale DOM mutations.

## [1.26.10] - 2026-04-30

### Changed
- **PDF OCR auto-extract** — OCR region selection now instantly creates an extract without opening the edit modal. A toast with an "Edit" button lets users review/modify the extract afterward. Error/retry flow unchanged.

## [1.26.8] - 2026-04-29

### Fixed
- **Interface font family not applying** — changing the font in Settings → Appearance → Typography had no effect because Tailwind v4 uses `--font-sans` for the default body text, but only `--font-family` was being set (and nothing referenced it). Fixed by mapping `--font-sans` to `var(--font-family)` in the `@theme` block and adding `font-family: var(--font-family)` to the base `html, body` rule.
- **Google Fonts never loaded** — the settings dropdown offered 30+ Google Fonts (Inter, Merriweather, Poppins, etc.) but no font files were ever fetched. Added a `loadGoogleFont()` utility that dynamically injects a `<link>` for the selected font, called from both `ThemeContext` (on theme change) and `SettingsPage` (on font change). System fonts (system-ui, serif, sans-serif, monospace) are skipped.

## [1.26.7] - 2026-04-29

### Fixed
- **PDF.js text layer crash on scroll** — `renderPage()` was clearing text layer DOM (`innerHTML = ""`) without first cancelling in-flight pdfjs `TextLayer.render()` calls. This caused `this.#container.parentNode is null` crashes (and black screens) when scrolling large PDFs, because pdfjs's internal `#processItems` was still asynchronously building DOM nodes inside the now-emptied container. Fixed by cancelling pending text layer renders and tracking deferred `setTimeout` IDs so stale builds can be cancelled before their page is re-rendered.

## [1.26.6] - 2026-04-29

### Fixed
- **CSP blocking PDF.js blob styles** — added `blob:` to the `style-src` Content Security Policy directive so PDF.js can inject annotation layer and text layer styles via blob URLs without being blocked.

## [1.26.5] - 2026-04-29

### Fixed
- **PDF.js "parentNode is null" promise rejections** — wrapped all `renderPage()` calls in try/catch to swallow DOM-detachment errors that occur when PDF pages are mid-render during unmount, view mode switch, or resize. These were logged as unhandled promise rejections in the console but were harmless functionally.

## [1.26.4] - 2026-04-29

### Fixed
- **React #185 crash on toast notifications** — `useToast()` hook and `Toast` container component were calling `useToastStore()` without selectors, causing the entire store object (including progress animation updates at 20Hz) to trigger re-renders in every subscribing component. Fixed by using individual selectors (`(s) => s.addToast`, etc.) so components only re-render when their specific slice changes. This was causing "Maximum update depth exceeded" crashes in DocumentViewer (4600+ lines, 51 effects) when toasts were shown during PDF-to-HTML conversion.

## [1.26.3] - 2026-04-29

### Added
- **Card context menu** — right-click (or long-press on mobile, or the ⋯ button) on any card in Deck Manager to open a context menu with common actions:
  - Edit, Preview, Suspend/Unsuspend, Delete (with confirmation)
  - Move to Deck… (sub-menu listing all decks)
  - Set Priority (sub-menu with 1-5 stars, placeholder for future schema)
  - Duplicate, Copy Question, Copy Answer

### Fixed
- **IndexedDB connection resilience** — added `withRetry()` wrapper to all database operations. When the browser silently closes the IDB connection (tab backgrounding, memory pressure), operations now auto-reconnect and retry instead of cascading `InvalidStateError` failures. Also handles `AbortError` from aborted transactions.
- **IndexedDB backing store detection** — `openDatabase()` now logs a clear message when the backing store is corrupted, advising the user to clear site data.
- **Service Worker error handling** — wrapped all `navigator.serviceWorker` API calls in try/catch (PWA init, OfflineIndicator, visibility handlers) to prevent unhandled `InvalidStateError` rejections that caused black screens on mobile after tab backgrounding.
- **APKG import performance** — bulk Anki imports now use `bulkPutLearningItems()` instead of 432 individual IDB transactions (144 cards × 3 ops each), preventing the backing store from being overwhelmed on mobile devices.

## [1.26.2] - 2026-04-29

### Added
- **Resizable Deck Manager panels** — all three columns (deck tree, card table, card preview/stats) are now resizable by dragging the divider between them. Works with mouse and touch. Widths persist to `localStorage` across sessions. Min/max constraints prevent collapsing panels too far.

- **Global paste-to-import** — Ctrl/Cmd+V anywhere in the app (when not focused on an input) now intercepts clipboard content:
  - Text → opens a "New Card from Clipboard" editor modal
  - Files (PDF, images, EPUB, TXT, MD, HTML, JSON, APKG) → import confirmation with one-tap import to library
  - Extension-based fallback for files with generic MIME types from Tauri

- **Global drag-and-drop import** — files can now be dropped on any page, not just the Library tab. Drops are routed to the document import pipeline automatically. (Bundle preview still only works on the Library page.)

### Changed
- **Deck Manager responsive columns** — column visibility now uses CSS breakpoints instead of JS-only state, fixing mismatched layouts between the shell and Deck Manager on tablets:
  - Type column hidden below `xl` (1280px)
  - Difficulty hidden below `md` (768px)
  - Stability and Last Review hidden below `xl` (1280px)
  - Tags hidden below `lg` (1024px)
  - Left sidebar narrowed to 170px at `md`, full 220px at `lg`
  - Right panel starts at 260px at `lg`, expands to 750px at `xl`

### Fixed
- **Center column overflow on tablets** — card table headers no longer draw over the right panel. Added `overflow-hidden` on the center column container.

## [1.26.1] - 2026-04-29

### Added
- **Right-click context menus on queue items** — right-click any item in the Review Queue for quick actions:
  - Learning items: Study Now, Suspend, Postpone (+1 / +3 / +7 days), Compress Intervals, Reschedule Intelligently, Delete
  - Documents: Open, Dismiss, Delete
  - Uses the same `menuRef.contains()` pattern as library cards to prevent click-race bugs.

- **"Study Now" and "New Card" buttons in Deck Stats panel** — the quick action buttons in the Deck Manager's Stats view now actually work. "Study Now" selects the current deck and starts a review session; "New Card" creates an empty card tagged with the deck's filters and opens the preview panel for editing.

- **`crypto.randomUUID()` polyfill for non-secure contexts** — fixes errors when running over HTTP/Tailscale (not localhost/HTTPS), where `crypto.randomUUID` is unavailable. Polyfill uses `Math.random`-based RFC 4122 v4 UUID generation.

### Changed
- **Command palette feels snappier** — several optimizations to reduce perceived input lag:
  - Reduced animation durations from 200–300ms to 120ms
  - Removed expensive `backdrop-filter: blur()` from CSS keyframes (major cause of frame drops in Tauri WebView)
  - Removed `backdrop-blur-sm` from overlay backdrop
  - Removed staggered animation delays on search result rows (waterfall effect)
  - Switched focus from `setTimeout` to `requestAnimationFrame` for instant input readiness

### Fixed
- **PDF.js scroll performance** — several tuning passes to make scrolling large documents smoother:
  - Capped canvas render scale at 2× DPR (PDF.js rasterizes vector glyphs at render time, so 2× is sufficient even on 3×/4× displays)
  - Added 16 megapixel canvas cap (4096×4096) with proportional downscale for large/zoomed pages
  - Added CSS `contain` hints on page containers and scroll container to limit layout recalculation
  - Deferred text layer rendering for non-current pages by 300ms (text layer creates hundreds of `<span>` elements per page)
  - Disabled WebGL canvas rendering to avoid GPU overhead
  - Removed `transition-transform` from page containers that caused unnecessary paint on scroll

- **Tesseract.js OCR DataCloneError in PWA/browser mode** — Vite's `optimizeDeps` was transforming tesseract.js's `spawnWorker` function, making the `logger` callback non-cloneable via `postMessage`. Fixed by:
  - Excluding `tesseract.js` from Vite's optimize deps
  - Pointing worker to CDN URL directly to bypass broken blob-URL spawn path
  - Setting `workerBlobURL: false` and `logger: undefined` instead of a function

- **Vite dev server binds to all interfaces** — changed default host from `127.0.0.1` to `0.0.0.0` so the dev server is reachable over Tailscale/LAN without setting `TAURI_DEV_HOST`.

## [1.26.0] - 2026-04-29

### Added
- **Library dashboard redesign** — the Library tab grid view has been completely redesigned as a polished dashboard with:
  - Stats bar showing Total Items, In Progress, Unprocessed, Highlights, and Ready to Review counts
  - Filter chips as horizontal rounded pills (All, PDF, Epub, etc.) replacing the old dropdown
  - "Continue Where You Left Off" horizontal scrollable row for documents with progress
  - "Recently Added" horizontal scrollable row for the 12 most recent documents
  - Redesigned LibraryCards (280–320px) with cover thumbnails, type badge overlays, progress bars, timestamps, highlights/cards counts, and tag pills
  - Type-tinted gradient fallback backgrounds for cards without covers (red for PDF, blue for EPUB, etc.)
  - Scroll arrows on each horizontal section, hover effects with lift and shadow

- **Right-click context menus on library cards** — right-click any document card for quick actions: Open, Add/Remove from Favorites, Add Tag (via prompt), Transcribe (audio/video only), Archive/Unarchive, Delete. Menu properly closes on outside click.

- **Card Preview Panel** — new right panel in Deck Manager showing selected card details with three tabs:
  - Preview tab renders question/answer with full LaTeX support
  - Edit tab with save/cancel for inline card editing
  - History tab showing review stats, FSRS memory state, and scheduling info
  - Tags section always visible at the bottom

- **Deck right-click context menu** — right-click any deck in the sidebar for Study, Rename (inline), Duplicate, Export as JSON, Suspend All, Unsuspend All, or Delete

- **Anki review history (revlog) import** — when importing Anki `.apkg` packages, the app now extracts review log entries and stores them in a new `review_log` table. FSRS scheduling state (stability, difficulty) is also imported from Anki card data.

- **Export decks as `.apkg`** — export any deck back to Anki-compatible `.apkg` format from the deck context menu. Preserves FSRS state in card data and round-trips original Anki revlog IDs for lossless re-import.

- **Test coverage** — 35 new tests for LaTeX entity decoding (`ankiLatexEntities.test.ts`, 25 tests) and CardPreviewPanel (`CardPreviewPanel.test.tsx`, 10 tests).

### Changed
- **Deck Manager now responsive on mobile** — three-column layout adapts for phones and tablets:
  - Left sidebar replaced with deck picker dropdown
  - Right panel replaced with full-screen card preview overlay
  - Card table simplified to question + inline state badge on mobile
  - Action buttons show icons only on mobile
  - Filter chips and sort buttons wrap on small screens
  - First deck auto-selected on mobile when cards load

- **DeckManager text sizes normalized** — all UI text brought to consistent sizes (labels text-xs, content text-sm, headers text-base) for better readability

### Fixed
- **LaTeX rendering from Anki decks** — Anki stores HTML entities (`&nbsp;`, `&lt;`, `&gt;`, `&amp;`) and structural HTML tags (`<div>`, `<span>`, etc.) inside math delimiters. These are now properly decoded and stripped before passing to KaTeX, fixing math rendering in imported Anki decks.

## [1.25.9] - 2026-04-28

### Fixed
- **LaTeX rendering from Anki decks** — Anki stores HTML entities (`&nbsp;`, `&lt;`, `&gt;`, `&amp;`) and structural HTML tags (`<div>`, `<span>`, etc.) inside math delimiters (`$...$`, `$$...$$`). These are now properly decoded and stripped before passing to KaTeX, fixing math rendering failures in imported Anki decks. Tested against a 144-card differential equations deck — 58 previously broken cards now render correctly.

### Added
- **Cmd+K diagnostic logging** — added tracing at each step of the macOS Cmd+K accelerator chain (Rust `on_menu_event` → `emit_to` → JS `listen` handler → command palette dispatch) to help diagnose why Cmd+K sometimes fails to open the command palette on macOS.

## [1.25.8] - 2026-04-28

### Fixed
- **PDF-to-HTML viewer styling** — completely overhauled the injected iframe styles for converted PDFs. Page cards now have proper shadows, rounded corners, and hover effects. Typography improved with better heading weights, letter-spacing, list/paragraph spacing, and code block styling. All colors respect the active app theme. Removed the overly aggressive universal selector that was stripping all element backgrounds.
- **Cmd+K command palette on macOS** — moved Cmd+K and Cmd+P menu accelerators into the native app submenu (alongside About/Hide/Quit) so they fire reliably when the window is focused, instead of relying on a separate "Commands" submenu that WKWebView could swallow before the event reached the accelerator.

## [1.25.7] - 2026-04-28

### Fixed
- **PDF "Convert to HTML" crash on Linux** — fixed `TypeError: Null is not an object (evaluating 'this.#e.parentNode')` that occurred when switching from PDF to HTML view. Added unmount cleanup that cancels all in-flight pdf.js render tasks and text layer builders, and an `isConnected` guard after async text layer rendering to prevent DOM operations on detached containers.

## [1.25.6] - 2026-04-28

### Fixed

- **Deck manager font scaling** — bumped all text sizes to match app defaults (stat pills text-sm, header text-base, deck tree text-sm, chips/sort/columns text-xs, card rows text-xs with proper padding)
- **Card list scrollbar** — card list container changed from overflow-hidden to overflow-y-auto so scrollbar appears and cards are scrollable
- **Card row sizing** — increased row padding, checkbox size, difficulty bar width, and icon sizes for better readability

## [1.25.5] - 2026-04-28

### Changed

- **Deck Manager redesign** — complete rewrite to a dense, information-rich three-column layout inspired by Anki's deck browser:
  - **Left sidebar**: compact deck tree with card counts and due counts per deck
  - **Center**: inline stats row (Total, Due Today, New, Learning, Mature, Retention), filter chips with live counts (All, New, Learning, Review, Suspended, Leeches), action buttons, sort controls, and dense card table with columns for checkbox, question preview, type badge, due date, difficulty bar, stability, tags, last review, and actions
  - **Right sidebar**: deck details, stats breakdown with maturity bar, today's forecast, algorithm-specific metrics, top tags, and quick actions
  - All existing functionality preserved: search, sort, filter, bulk operations, inline card editing

- **Algorithm-aware metrics** — the right sidebar metrics section now dynamically detects which spaced repetition algorithms are used by cards in the deck and shows tailored metrics for each:
  - **FSRS-6**: retention, avg difficulty, avg stability, target retention
  - **Adaptive / Precision**: retention, avg difficulty, avg stability
  - **Classic**: retention, avg difficulty, avg ease factor, avg interval
  - Mixed-algorithm decks show a separate panel per algorithm with card counts

## [1.25.4] - 2026-04-27

### Fixed

- **Web browser tab: extract dialog hidden behind native webview** — the "Create Extract" modal now properly appears on top of the website content in the in-app browser. On Tauri, the native webview widget is temporarily hidden while the dialog is open. On web, the dialog is rendered via a React portal to break out of iframe stacking contexts.
- **Web browser tab: iframe/webview persists when switching tabs** — the native webview (Tauri) or website iframe (web) no longer stays visible when switching to a different tab. An IntersectionObserver detects tab visibility changes and hides/shows the webview accordingly.
- **Web browser tab: configurable extract shortcut now works in webview** — the user's configured extract-text shortcut (set in Settings → Keyboard Shortcuts) now works inside the in-app browser's native webview. Previously only the hardcoded Ctrl+Shift+E was recognized inside the webview. The shortcut is pushed to the injected bridge script and updates live when settings change.

## [1.25.3] - 2026-04-27

### Fixed

- **Transcription "No such file or directory" on macOS** — three fixes:
  1. The app now finds ffmpeg installed via Homebrew (`/opt/homebrew/bin` or `/usr/local/bin`). macOS GUI apps don't inherit the shell PATH, so ffmpeg was invisible.
  2. Audio files are copied to app-managed storage at import time to prevent sandbox permission errors.
  3. The whisper shared libraries (`libwhisper*.dylib`, `libggml*.dylib`) are now included in the macOS app bundle so the sidecar binary can find them at runtime.
- **Transcription queue entries cannot be removed** — the transcription queue now supports clearing entries. New "Clear Failed", "Clear Completed", and "Clear All Finished" buttons appear above the queue when relevant entries exist. Individual entries can also be removed with a per-row remove button. Previously, failed and completed entries accumulated indefinitely with no way to clean them up.

## [1.25.2] - 2026-04-27

### Added

- **Deck Manager view** — new full-screen deck browser accessible from ReviewHome. Browse all decks in a sidebar, expand one to see its cards in a virtualized list with compact stat-dense rows (color-coded state badges, difficulty bars, due dates, intervals, review counts, leech indicators). Inline card editor expands below any card row for quick question/answer/tag edits without modals. Per-deck stats sidebar shows retention rate, maturity breakdown, 7-day workload forecast sparkline, leech detection, and FSRS memory health. Sort cards by due date, state, difficulty, interval, reviews, or lapses. Filter by card state and due status. Bulk operations: select cards to suspend, unsuspend, delete, or retag. Search across cards by question text or tags. Card type-aware editing: basic/QA inline, cloze with highlighted ranges, complex types link to Flashcard Studio.

### Fixed

- **YouTube IFrame API blocked by CSP** — the YouTube inline player no longer fails to initialize due to a Content Security Policy violation. Added `http://www.youtube.com` to the `script-src` and `script-src-elem` directives to allow the IFrame Player API to load over HTTP.

## [1.25.1] - 2026-04-26

### Fixed

- **AppImage core dump on non-Ubuntu systems** — the AppImage no longer crashes at startup on Arch Linux and other distributions with newer GStreamer versions. The root cause was a broken `.desktop` symlink (absolute path to CI runner) that crashed `AppRun` in `__getdelim`, combined with a missing `libgstgl-1.0.so.0` library that caused a symbol lookup error when the system's GStreamer 1.28 clashed with the bundled 1.24.
- **Absolute symlinks in portable Python runtimes** — the NotebookLM and Pocket TTS portable Python runtimes no longer contain absolute symlinks pointing to CI runner system paths. Symlinks like `_sysconfigdata__linux_x86_64-linux-gnu.py` and `sitecustomize.py` are now dereferenced at build time.
- **AppImage GStreamer plugin discovery** — the AppImage now sets `GST_PLUGIN_PATH` at runtime so GStreamer loads bundled plugins instead of system ones, preventing version-mismatch crashes.
- **Duplicate rating orbs in scroll mode** — rating orbs no longer appear alongside the scroll mode document viewer, removing visual clutter.

## [1.25.0] - 2026-04-26

### Added

- **Auto-transcription for media documents** — audio and video files are now automatically transcribed in the background when imported. Transcripts are saved to the document and become searchable and extractable via the existing text extraction flow.
- **Transcription queue management** — new queue section in Audio Transcription settings shows all pending, active, and completed transcription jobs with real-time progress bars. Jobs can be cancelled, retried, or prioritized. A "Transcribe All" button enqueues any existing untranscribed media documents.
- **Real-time transcription progress** — document cards show a live progress percentage (e.g. "47%") during transcription. The settings queue displays a filling progress bar with percentage label, so users know exactly when a transcription is done and it's safe to close the app.
- **Idle-time backfill scanner** — when auto-transcription is enabled, a background scanner discovers untranscribed media documents during idle periods and enqueues them at low priority.
- **Persistent transcription queue** — transcription jobs survive app restarts. Interrupted processing jobs are automatically resumed on next launch.
- **Per-provider advanced settings** — each LLM provider now has configurable temperature (0.0–2.0), max tokens (1–128000), and system prompt fields in provider settings.
- **AI global controls** — new Auto-Generation, Summarization, and Context Window sub-sections in AI settings. Auto-generation controls include enable toggle, cards-per-extract (1–20), quality threshold (0.0–1.0), and optional approval workflow. Summarization controls include auto-summarize toggle, summary length (short/medium/long), and toggle to include summary in card content. Context window controls include max-tokens-per-request, include-related-cards toggle, and document-snippet-length input.
- **Auto-extract workflows** — extracts created via toast or inline actions now automatically generate flashcards and summaries based on global AI settings, with pending cards held for manual approval when enabled.
- **Global settings wired to chat** — context-from-related-cards and document-snippet-length settings are passed through to all chat completion requests (Assistant tab, PWA Assistant, Document QA, Flashcard Studio).
- **Scroll mode view toggle** — new document/extracts/cards view switcher in scroll mode. A floating toolbar with FileText, List, and Brain icons lets you switch between the document reader, an extracts list for the current document, and a learning cards list. View resets to document when scrolling to the next item. The assistant panel is now always visible (toggle button removed).
- **Extract dialog in scroll mode** — a lightbulb toolbar button in scroll mode opens the full Create Extract dialog, with a toast and "View extract" action on completion.
- **Linux command palette shortcuts via menu accelerators** — packaged Linux builds now register Ctrl+K and Ctrl+P as menu accelerators (same as Windows/macOS), fixing shortcut delivery in AppImage and other packaged artifacts. The menu bar is hidden on Linux to match Windows behavior. Native shortcut dispatch now guards against firing when an editable field is focused.
- **Vulkan GPU acceleration for local transcription** — whisper.cpp now uses Vulkan GPU backends on Linux when available (NVIDIA, AMD, Intel). Auto-detects `libggml-vulkan.so` in the sidecar directory and enables GPU automatically — no configuration needed. The transcription settings queue shows a green "GPU" badge when GPU mode is active. Falls back to CPU when no GPU is present.
- **FTS5 full-text search** — the search page now uses SQLite FTS5 for fast, relevance-ranked search across all document content including auto-generated transcripts and extracts. Results include highlighted excerpts with match context. FTS5 index is maintained automatically via triggers; a reindex command is available in case of drift.
- **Transcript phase indicators** — document cards and the settings queue now show "Preparing audio..." during the ffmpeg conversion phase before whisper starts, preventing the progress bar from appearing stuck at 0% for large files.

### Fixed

- **Pocket TTS error reporting and PATH discovery** — the TTS settings page now shows actionable install instructions (`uv tool install pocket-tts`) when pocket_tts is not found. The Linux sidecar wrapper enhances PATH to find user-local `uv tool` and `pip --user` installations, validates the module is importable before execution, and fixes a duplicate `generate` subcommand argument that caused synthesis failures.

## [1.24.2] - 2026-04-26

### Added

- **Toast-based instant extracts** — clicking the lightbulb button or selecting text now creates an extract immediately with a success toast. The toast includes an "Edit" action to open the full extract dialog. Shift+click still opens the dialog directly. Applies to PDF, HTML, OCR HTML, and RSS scroll mode. Mobile extract button also creates instantly.
- **Shift+click highlight opens dialog** — shift+clicking a highlight color dot in the selection popup opens the highlight with the full extract dialog instead of creating it silently.
- **Ctrl+E keyboard shortcut for extract text** — new customizable `Ctrl/Cmd+E` shortcut creates an extract from the current text selection. Works across PDF, HTML, EPUB, and YouTube viewers.
- **Keyboard shortcut dispatch for all actions** — shortcut handlers now dispatch events for navigation, review ratings, document search, zoom, fullscreen, sidebar toggle, flashcard studio, undo/redo, and more. All shortcuts defined in the shortcut store are now wired to real behavior.
- **Keyboard shortcuts help driven by shortcut store** — the shortcuts help overlay now reads shortcuts dynamically from the customizable shortcut store instead of using a hardcoded list, so rebindings are reflected immediately.
- **Shortcut store persistence with migration** — added version-based merge migration so newly added shortcuts (like `edit.extract-text`) appear for users with existing persisted shortcut preferences.
- **Additional Tauri-registered shortcuts** — registered `Ctrl/Cmd+B`, `F`, `S`, `E`, `[`, `]`, `Shift+F`, and `Shift+S` with the OS-level shortcut system so they aren't swallowed by the webview on all platforms.

### Fixed

- **Page lost when toggling PDF ↔ HTML** — switching between PDF and converted HTML (OCR) view now preserves the current page number in both directions. Previously the viewer reset to page 1 on each toggle.
- **Scroll position not saved for HTML documents** — scroll progress is now persisted for HTML documents (same as PDFs), so reopening a document restores the last position. Includes debounced scroll capture from the HTML iframe and position restoration on load.
- **Iframe text selection unreliable** — added a mouseup fallback handler for HTML/OCR-HTML iframes so the extract button appears even when the `selectionchange` listener misses iframe selections due to load race conditions.
- **EditableContentPalette selection in extract view** — text selection inside the extract palette's preview pane (including HTML content in iframes) now propagates back to the parent viewer, allowing re-extraction from the palette.
- **EPUB extract shortcut** — the `Ctrl/Cmd+E` shortcut now works inside EPUB iframe content by injecting the hotkey listener into the epubjs content window.

## [1.24.1] - 2026-04-25

### Fixed

- **Yellow line on extract cards** — removed the thin highlight color bar that appeared across extract cards in the document viewer.
- **Highlight rendering in themed HTML view** — extract highlights now render correctly without being stripped by the theme's background override. Removed the inset box-shadow artifact from highlight marks.

## [1.24.0] - 2026-04-25

### Added

- **PDF-to-HTML converter** — new "Convert to HTML" button in the PDF toolbar converts the full PDF to structured HTML preserving page boundaries, headings, paragraphs, tables, and images. Users can toggle between native PDF and converted HTML views. Supports both text-layer PDFs and image-only PDFs via OCR fallback.
- **HTML viewer reading controls** — font size increase/decrease (A-/A+), line height slider, and font family selection (serif/sans-serif/monospace) for the converted HTML view, matching the EPUB reader experience.
- **Keyboard shortcuts for HTML viewer** — Ctrl+/- for font size, Ctrl+0 to reset, Ctrl+scroll to zoom.
- **Persistent HTML viewer settings** — font size, line height, and font family preferences are saved across sessions.
- **Themed HTML viewer** — the converted HTML view inherits the app's active theme (dark, light, or custom), dynamically updating colors, backgrounds, code blocks, and page separators.
- **Extract creation for OCR HTML** — text selection in the PDF-to-HTML view now triggers the floating extract button and works with the lightbulb toolbar icon, with iframe selection preserved across focus changes.
- **Page tracking for OCR HTML** — scroll position in the converted HTML view updates the page number indicator at the top to match the currently visible page section.

### Fixed

- **Convert-to-HTML button produced unusable output** — rewrote the conversion pipeline to produce structured, styled HTML with page containers and reading-order blocks instead of a plain text dump.
- **Extracts broken in OCR HTML view** — text selection was silently cleared because the PDF-specific selection guard intercepted iframe selections.
- **Theme not applied to converted PDFs** — OCR HTML content now overrides its built-in light/dark styles with the app's active theme colors.

## [1.23.6] - 2026-04-24

### Fixed

- **Cross-platform command palette shortcuts** — restored an early capture-phase `Ctrl/Cmd+K` and `Ctrl/Cmd+P` bridge while keeping the native Tauri shortcut path and customizable shortcut store dispatch, so the command palette opens reliably across Linux AppImage, Windows, macOS, and reader/search surfaces.
- **Custom shortcut matching** — hardened primary-modifier matching for shortcuts displayed as `Ctrl` on Linux/Windows and `Cmd` on macOS, and added regression coverage for platform-specific command palette matching and shortcut conflict detection.

## [1.23.5] - 2026-04-24

### Fixed

- **macOS command palette accelerator reliability** — moved the native `Cmd+K` and `Cmd+P` accelerators into a dedicated macOS Commands submenu and made the shared shortcut matcher accept either primary modifier, avoiding platform-detection misses while keeping editable-field safeguards.

## [1.23.4] - 2026-04-24

### Fixed

- **Command palette hotkey regression** — restored reliable command palette activation with `Ctrl+K` on Linux and Windows and `Cmd+K` on macOS by routing app-shell, native shortcut, search, and reader-surface handlers through the shared `command-palette-open` event.
- **Reader-focused command palette shortcuts** — document and EPUB viewer shortcut bridges now use the same cross-platform matcher as the app shell, including `Ctrl/Cmd+P` as the existing alternate palette shortcut and editable-field safeguards.

## [1.23.3] - 2026-04-24

### Fixed

- **Windows PDF loading retry crash** — PDF.js now receives a freshly copied `Uint8Array` for each load attempt, including the `disableWorker` fallback. This prevents Windows 11 WebView2 from reusing a buffer that PDF.js detached during the first worker transfer and fixes `Failed to execute 'structuredClone' on 'Window': ArrayBuffer at index 0 is already detached` when opening PDFs.

## [1.23.2] - 2026-04-23

### Fixed

- **Windows menu bar clutter** — the native menu bar (showing keyboard shortcuts) is now hidden on Windows; all shortcuts still work via the registered accelerators and global-shortcut plugin.
- **Pocket TTS "Argument list too long"** — long text passed to the Pocket TTS sidecar exceeded OS ARG_MAX limits, especially inside AppImages; text is now written to a temp file and read by the wrapper script to avoid shell argument limits.
- **PWA maskable icon background** — maskable icons had transparent backgrounds causing Android to fill with a default purple; regenerated with solid dark background matching the manifest's `background_color`.

## [1.23.1] - 2026-04-23

### Added

- **Unified `DocumentSearchState` type** — shared interface for search state across all document viewers, replacing the local-only `ViewerSearchState` in `DocumentViewer`.
- **HTML text-quote highlighting on initial jump** — command-palette hits for HTML documents now search the iframe DOM for the exact text quote, wrap it in a visible highlight, and scroll to it (previously only reused existing search marks).
- **EPUB DOM-based fallback for command-palette highlights** — when `book.search()` returns no results for an initial-jump highlight query, the EPUB viewer now falls back to `searchVisibleContents()` to find and highlight the match in rendered content.

### Changed

- **EPUB initial-jump resolution** — `applySearchHighlights()` now uses the DOM-based visible-content search as a fallback when `book.search()` fails, and has a 3-second timeout to avoid hanging on slow EPUBs.
- **PDF highlight page window** — PDF initial-jump highlights now search a ±3 page window around the estimated page instead of only the exact estimated page, making navigation resilient to page-estimation errors.
- **HTML initial-jump timing** — increased retry delay from 150ms to 300ms alongside the existing `onLoad` handler for more reliable iframe content resolution.

### Fixed

- **EPUB command-palette hits with empty CFI** — opening an EPUB from a command-palette sub-hit now resolves the match even when the CFI is empty, by searching rendered content for the text quote at the specified match index.
- **PDF page-estimation misses** — PDF highlights that missed the correct page due to linear percentage estimation now work because the viewer searches adjacent pages.
- **HTML command-palette hits with no prior search marks** — HTML viewer now independently locates and highlights the text quote instead of depending on pre-existing search marks from the in-document search flow.
- **Command-palette sub-hit navigation** — clicking a secondary match under a search result now opens the chosen occurrence instead of falling back to the document’s primary match or top position.
- **EPUB visible-word search misses** — searching from the document viewer on an EPUB now finds words that are plainly visible on screen even when the book-wide EPUB search API fails to return them.
- **PDF in-document search** — PDF search now scans extracted page text, highlights active matches in the text layer, moves across pages correctly, and reports when a PDF has no searchable text layer instead of silently failing.
- **HTML and markdown result jumps** — document search hits for rendered text surfaces now preserve text quotes and scroll targets so opening a match lands closer to the exact selected occurrence.
- **Chrome-installed PWA icon caching** — versioned manifest/icon links, sprout-specific manifest entries, and updated service-worker icon references now force Chrome and related install surfaces to pick up the new sprout icon instead of stale launcher artwork.
- **Linux desktop launcher icon** — the local `incrementum.desktop` entry now points directly at the regenerated sprout-based desktop icon so the application launcher no longer resolves an older themed icon.

## [1.23.0] - 2026-04-23

### Added

- **Extract-to-document navigation** — extracts created from the queue scroll page now carry source context, so jumping back to the source document lands on the exact extract. The extracts list highlights the focused extract and offers a "back to source" button.
- **Text highlight persistence** — anchored text highlights can be rendered inside extract cards and the document viewer using character-offset positions, with a new `textHighlights` utility that walks text nodes, wraps ranges in `<mark>` elements, and avoids re-highlighting already-wrapped content.
- **Extract color highlighting** — extracts now display their highlight color inline, and a unified `highlightColors` utility normalizes named colors (yellow, green, blue, pink, purple) across PDF, EPUB, and text surfaces.
- **Source-aware extract creation from queue** — creating an extract in queue scroll mode records the document, queue type, and source kind, enabling round-trip navigation between queue items and their extracts.
- **Image registry library** — new library page for browsing, searching, and filtering uploaded images with grid and list views, accessible from the command palette and main navigation.
- **AI image occlusion flashcards** — flashcard studio now supports an image occlusion mode that sends uploaded images to a vision-capable model to auto-generate cloze-deletion flashcards, with model-agnostic prompt messaging.

### Changed

- **Document viewer refactored for extract navigation** — `DocumentViewer` accepts `focusedExtractId`, `extractSourceContext`, and `extractPostCreateBehavior` props, enabling external callers (queue, extracts list) to drive extract-focused workflows without embedding application logic in the viewer.
- **Local video player media source abstraction** — the video and audio player now resolves local media through a new `localMediaSources` module that classifies errors (access denied, unsupported format, decode failure) and supports multi-source fallback, replacing the previous single-string `src` prop.

### Fixed

- **Queue performance** — the queue command now batch-fetches all document titles in a single query instead of issuing per-item lookups, reducing N+1 database round-trips when the queue contains many items with extracts.
- **Source context lost after extract creation** — creating extracts from the queue previously discarded the source navigation context; the full document/queue/scroll state is now preserved so the "return to source" flow works correctly.
- **Toast notification on segment action** — clicking the segment button now shows a toast confirming the action was triggered.

## [1.22.1] - 2026-04-22

### Fixed

- **Windows PDF loading crash** — PDF.js `structuredClone` failed on Windows 11 WebView2 with "ArrayBuffer at index 0 is already detached" because the `Uint8Array` passed to `pdfjsLib.getDocument()` could share a detached backing buffer. Fixed by ensuring a fully independent `ArrayBuffer` copy at both the base64 decode stage and the PDF.js data source construction.

## [1.22.0] - 2026-04-21

### Added

- **Automatic document segmentation on import** — the existing Rust segmentation engine is now wired into the document import flow, so imported documents can automatically be split into extracts using the user’s configured segmentation method, target length, and overlap settings.
- **Manual "Segment" action for documents** — documents with no extracts now expose a one-click segmentation action in the Documents view, making it easy to create extracts later for items imported without auto-processing.
- **Tauri-level global shortcut registration** — critical navigation shortcuts are now registered at the native layer with `tauri-plugin-global-shortcut`, preventing webview-level interception on Linux and making the documented shortcuts reliable across platforms.

### Fixed

- **Cross-platform keyboard shortcuts** — consolidated overlapping shortcut handlers, fixed primary-modifier matching on Linux/macOS, and restored reliable behavior for the handbook shortcuts such as Queue, Review, Dashboard, Command Palette, Import, Settings, and shortcut help.
- **Document import segmentation gap** — the existing `autoProcessOnImport` setting now actually triggers segmentation after import instead of being stored but ignored.
- **Segmentation settings propagation** — frontend segmentation calls now pass the selected segmentation method, target length, and overlap through to the backend instead of always using default smart segmentation.
- **RSS reader runtime crash** — restored the missing `Eye` icon/API imports in the RSS feed settings flow so the RSS reader no longer crashes at runtime with `ReferenceError: Eye is not defined`.
- **RSS feed refresh SQL escaping** — replaced interpolated `UPDATE rss_feeds` statements in the Tauri and browser-sync HTTP RSS update paths with bound SQL parameters, fixing feed refresh failures caused by apostrophes or other quoted text in feed metadata.
- **Windows PDF import crash** — added a startup compatibility shim for `Promise.try` and `Promise.withResolvers` so PDF import and PDF.js loading no longer fail on older Windows 11 WebView2 runtimes with `TypeError: Promise.try is not a function`.
- **Local `llama.cpp` model support** — local OpenAI-compatible endpoints on `localhost` can now be added without a fake API key, custom model IDs can be entered manually, and model discovery now reads `/v1/models` so local models such as `Qwopus3.5-27B-v3.5` can be selected reliably.
- **Dynamic OpenAI and Anthropic model discovery** — provider settings now prefer each vendor’s live `/v1/models` endpoint instead of relying on stale hard-coded model lists, with fallbacks only when live discovery is unavailable.
- **Duplicate GitHub release notes** — release workflows now publish changelog-backed notes once instead of regenerating and appending autogenerated release notes from multiple asset-upload steps.
- **Linux Tauri build stability** — restored the `lld` linker preference for the Linux Tauri workspace and raised the wrapper stack limit to avoid the `rustc` crashes that were leaving corrupt zero-byte build artifacts behind.

### Changed

- **Application icon refresh** — replaced the app, PWA, and browser-extension icon set with the new branded artwork across packaged Tauri assets, browser extension icons, Apple touch icons, and web manifest images.
- **OCR local-provider guidance** — refreshed the OCR settings copy and handbook instructions to document `llama.cpp` alongside vLLM for local multimodal OCR, with clearer endpoint/model setup guidance.
- **User handbook accuracy** — updated the handbook to reflect the current theme/font counts, available OCR providers, local OCR setup options, and the now-working auto-segmentation flow.

## [1.21.11] - 2026-04-21

### Added

- **Ollama model discovery** — the LLM provider settings now live-fetch installed models from a running local Ollama instance (`/api/tags`) instead of using a hardcoded list. Model names include size and family (e.g., "llama3.2 (llama, 2.0 GB)"), and a clear error message is shown when Ollama is unreachable or has no models installed.
- **Assistant input history** — pressing Up/Down arrow keys on the first/last line of the assistant input field cycles through previously sent messages in the current conversation.
- **Assistant context resolution** — PDF assistant context is now resolved lazily per-prompt using a `resolveForPrompt` callback, so the assistant picks up OCR text, page-window content, and on-demand text extraction as they become available rather than relying on a single stale content snapshot.
- **Document dismiss in review queue** — the item details popover in the review queue now refreshes the queue when a document is dismissed, preventing stale items from lingering.
- **Document dismiss in scroll queue** — dismissing a document from the scroll queue popover now advances to the next item and reloads the queue.
- **Confirm dialog for single document deletion** — deleting a document from the documents list now uses the styled confirm dialog instead of a bare `window.confirm()`.
- **Edit AI provider configurations** — provider cards in LLM settings now have an edit button that opens the form pre-populated with existing values, so API keys, models, and base URLs can be updated without deleting and re-adding the provider.

### Fixed

- **Ollama assistant API key check** — the assistant panel and PWA assistant button no longer require an API key when using Ollama, matching the existing backend behavior that skips auth for local models.
- **Dismissed documents appearing in queue** — dismissed documents are now excluded from both the main reading queue and the due-documents view, with unit tests covering both paths.
- **Browser-backend context window** — the browser-sync LLM backend now respects the caller’s `contextWindowTokens` setting instead of always defaulting to 2000.
- **Audiobook chapter timebase parsing** — the ffmetadata chapter parser now correctly handles fractional timebase values (e.g., `1/1000`) and extracts chapter start/end times in seconds, with duration parsed from ffmpeg’s stderr output.
- **M4B audiobook playback** — desktop audiobook playback now prepares `.m4b` files through an ffmpeg-backed conversion path so audiobook files that previously failed with `NotSupportedError` can play reliably in the viewer.
- **Audiobook chapter extraction** — replaced the placeholder audiobook chapter parser with ffmpeg metadata parsing so embedded chapter titles and timings populate the existing chapter sidebar UI for supported audiobook files.
- **Audiobook viewer import/runtime binding** — corrected the audiobook viewer’s API import path so the new playback-preparation flow loads cleanly at runtime.
- **Ollama chat/stream response parsing** — fixed Ollama non-streaming and streaming calls deserializing responses into Ollama-native structs instead of the OpenAI-compatible format returned by the `/chat/completions` endpoint. The non-streaming path now uses `OpenAIResponse` and the streaming path now parses SSE `data:` lines with `OpenAIStreamChunk`.

## [1.21.10] - 2026-04-20

### Changed

- **Cloud backup upgrade** — expanded the cloud backup flow across Dropbox, Google Drive, and OneDrive with stronger backend orchestration, auth/token persistence, scheduler wiring, and settings/restore UI updates.

### Fixed

- **Browser/PWA document commands** — corrected browser-backend document/dashboard handlers that were throwing `ReferenceError: docs is not defined` in PWA mode.
- **PWA update reliability** — hardened service-worker activation and cache invalidation so new deployments replace stale hashed assets more aggressively.
- **Runtime hook crash** — restored missing `useCallback` imports in RSS scroll and NotebookLM login flows, eliminating the misleading React crash that surfaced during document viewing.

## [1.21.9] - 2026-04-20

### Changed

- **App security hardening** — tightened RSS/OPML feed URL normalization and related feed-discovery handling to reduce malformed input edge cases and make feed imports safer.
- **NotebookLM and backend maintenance** — cleaned up NotebookLM runtime/provider code paths and simplified several backend command implementations for more predictable behavior.
- **RSS and browser-sync reliability cleanup** — refined RSS folder/feed update flows and related browser/backend integration paths to reduce brittle handling.

### Fixed

- **Linting and code-quality errors** — cleared a broad pass of TypeScript, ESLint, Clippy, and Rust style issues across the frontend and Tauri backend.
- **RSS scoring and folder update edge cases** — fixed a few small correctness issues in RSS classifier matching and repository/state reuse during folder updates.
- **Unused code and noisy warnings** — removed unused imports, variables, and redundant patterns that were generating avoidable warnings.

### Performance

- **Selection and excerpt processing efficiency** — tightened several PDF/document selection helpers and simplified excerpt chunk sizing logic to reduce unnecessary work in reading and extraction flows.

## [1.21.8] - 2026-04-19

### Added

- **PDF OCR region select** — users can select a region on any PDF page (including scanned/image-only pages with no text layer) and OCR it into an extract. Activated via the Scan toolbar button or Ctrl+Shift+O, the user draws a rectangle over the desired area, the selected region is sent to the local Tesseract OCR backend, and the recognized text is presented in an editable preview panel before opening the Extract Modal.
- **Rich article capture from browser extension** — the extension now sends styled HTML (with computed CSS inlined) and up to 24 extracted images per page to the backend, with a server-side readability fallback that enriches content if the extension's extraction yields less text.
- **ArXiv HTML import** — papers can now be imported as HTML from `arxiv.org/html/` instead of PDF only, with a PDF/HTML toggle in both the import dialog and the ArXiv browser detail panel.
- **Expanded ArXiv category taxonomy** — complete category tree (~150 categories across 16 domains) with hierarchical collapsible browsing, replacing the previous hand-picked flat list.
- **Cloze creation from source excerpt** — the cloze editor now shows the source extract text in a selectable panel; users can highlight text and click "Cloze selection" or press Ctrl+B to create cloze deletions directly from the excerpt.
- **Split-pane article editor** — scroll mode article editor now shows an HTML article preview on the left and the text editor + extracted images panel on the right, with Ctrl+E to create extracts from selected text.
- **Toggleable EPUB table of contents** — desktop TOC sidebar can now be collapsed/hidden via a close button, with a floating "Table of Contents" button to re-open it.
- **Browser extension save notifications** — a toast notification appears when the browser extension saves a page, and the document list refreshes automatically.
- **Working "Open Data Folder" button** — the data folder button in Settings now actually opens the app data directory and displays the path.

### Changed

- **Browser extension title handling** — saved pages now prefer the destination page's actual title over the link text.
- **Dashboard tab navigation** — clicking a dashboard quick-action button (e.g., Settings) now always navigates to the target tab, even if it is already open. Previously it would do nothing if the tab existed.
- **Article HTML styling** — `processHtmlContent()` now preserves more of the source page's visual style instead of overriding fonts and hiding elements.
- **Interface sound pack refresh** — replaced the previous UI feedback assets for `success`, `error`, `click`, `streak`, `review-complete`, and `milestone` with newly added `.wav` sound files, moved them into `public/sounds/`, and rewired the shared sound service to use the new assets.

### Fixed

- **Linux/Wayland webview positioning** — skips unreliable `window.outerWidth/outerHeight` offset detection on Linux, uses `getBoundingClientRect()` on the container element, and adds a `window.resize` listener as a fallback for Wayland compositors.
- **Webview crash guard** — `.on()` call on embedded Webview is now guarded with a `typeof` check to prevent crashes in Tauri v2 versions where the method may not exist.
- **Mobile crash on `.contains()`** — guarded all `.contains()` DOM calls with `instanceof Node` checks.
- **Stale PWA assets on mobile** — bumped service worker cache version to v5.
- **Web article detection in QueueScroll** — uses `metadata.source === "browser_extension"` instead of unreliable URL prefix matching.
- **Existing browser-imported documents get enriched** — when a duplicate URL is re-saved, the server updates the existing document if it is missing text or HTML content.

## [1.21.6] - 2026-04-16

### Fixed

- **Cloze creation context** — the original extract passage is now shown above the cloze editor so users can see which word to cloze.

## [1.21.5] - 2026-04-16

### Fixed

- **Animated theme performance on Windows** — replaced per-frame canvas self-draw brightness gain (16MB+ pixel R/W per frame) with a GPU-accelerated CSS `filter: brightness()`, eliminating the main source of lag on Windows WebView2.

## [1.21.4] - 2026-04-16

### Fixed

- **Animated themes on Windows** — theme backdrop animations were silently suppressed by the Windows `prefers-reduced-motion` accessibility setting. Animated themes are now always shown when explicitly selected by the user.
- **Console window on Windows** — a terminal window no longer appears alongside the app on Windows.
- **Popover theming** — popover foreground and background colors now follow the active theme instead of falling back to defaults.

## [1.21.3] - 2026-04-16

### Fixed

- **Animated themes on Windows** — improved canvas backdrop rendering reliability on Windows WebView2 with proper `display: block` styling, robust brightness gain compositing via `ctx.save()`/`restore()`, and a diagnostic warning when `prefers-reduced-motion` suppresses animations at the OS level.
- **Popover theming** — popover foreground and background colors now follow the active theme instead of falling back to defaults.

## [1.21.1] - 2026-04-16

### Added

- **SM-20 FSRS-family algorithm branch** — implemented the 3-expert mixture model (power-law, shifted power-decay, exponential forgetting) with 35 tunable parameters discovered in the SM-20 binary via Ghidra decompilation.

### Fixed

- **SM-20 Expert 2 exponent** — corrected `fsrs_expert2` to use `log2(0.9) ≈ -0.152` instead of `0.9^2 = 0.81`, matching the actual binary computation `FUN_0040c140(0.9) / FUN_0040c140(2.0)`. The old exponent caused unbounded growth instead of a proper forgetting curve.

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.21.0] - 2026-04-14

### Added

- **NewsBlur-style RSS expansion** — shipped a major RSS reader upgrade with site discovery, classifier/training primitives, related stories, shared stories, read stories, annotations, tag-aware saved stories, keyboard shortcut overlays, expanded feed statistics, and richer story/list layouts across the RSS tab and scroll mode.
- **Discover Sites browser** — added a full-screen discovery experience with curated/feedspot-seeded sources, recommendation sections, category browsing, subscription actions, and generated curated feed imports for politics, science, AI, security, programming, travel, food, and related categories.
- **Newsletter discovery and previews** — added Substack/newsletter discovery APIs and preview flows, richer curated newsletter directory behavior, and newsletter subscription paths that integrate with the RSS reader.
- **Backend RSS feature surface** — added new Tauri/browser-sync commands, migrations, and API modules for folders, search, tags, annotations, site discovery, clustering, classifiers, and newsletter/substack integrations.

### Changed

- **RSS navigation and customization** — refreshed the RSS tab structure, feed settings, customization controls, browser backend support, and reader/sidebar interactions to support the expanded RSS feature set.
- **Curated feed data source** — merged the handwritten curated feed list with generated Feedspot imports, plus an importer/report pipeline to expand and maintain the discovery catalog.
- Updated app, package, Tauri, and Rust crate version metadata to `1.21.0`.

### Fixed

- **Discover Sites subscription refresh** — subscribing from Discover Sites now reloads the RSS reader state immediately so newly added feeds appear in the sidebar.
- **Stale NBC News feed URL** — normalized the old NBC feed endpoint to the current working RSS URL so existing subscriptions refresh correctly instead of failing XML parsing.
- **RSS sidebar organization interactions** — improved folder/feed movement interactions in the RSS sidebar and stabilized the related client-side state handling.

## [1.20.3] - 2026-04-14

### Added

- **Document category migration** — added database migration `038_remove_document_category_fk` to remove the unintended foreign key constraint from `documents.category`, preserving category as free-form text and recreating the relevant indexes after the table rebuild.

### Fixed

- **JSON deck registration from Documents imports** — importing study JSON decks from the Documents page now creates or reuses the matching study deck entry immediately, including drag-and-drop, JSON picker imports, and mixed local file imports.
- **Review algorithm transparency consistency** — the transparency panel now labels the next review using the active global algorithm while still reading stored algorithm state from the card data for reps, lapses, and retrievability details.

## [1.20.2] - 2026-04-14

### Added

- **Study JSON deck import** — import flat-map JSON deck files (`{question: card_object}`) from external tools with full scheduling data preservation (ease factor, interval, repetitions, due date, lapse count). Cards are deduplicated by SHA-256 hash of question text and tagged with `study-json-import`. Includes both a Rust backend (Tauri commands + 8 unit tests) and a browser-compatible implementation using SubtleCrypto.
- **Multi-deck selection** — deck filtering now supports selecting multiple decks simultaneously instead of a single deck. Toggle decks on/off from the deck picker, review queue filters by all selected decks, and deck pills reflect multi-select state.
- **JSON import in file picker** — new "JSON" tab in the enhanced file picker with drag-and-drop support for `.json` deck files on the Documents page.

### Changed

- "Import Anki" button generalized to "Import Deck" — now accepts both `.apkg` and `.json` files.
- Updated handbook and documentation to reference FSRS-6 as the default algorithm recommendation (renamed from FSRS-5).
- Handbook Table of Contents sidebar is now independently scrollable when entries exceed the viewport.

### Removed

- Cleaned up 5 obsolete documentation files (IMPLEMENTATION_STATUS, NEWSLETTER_IMPLEMENTATION_COMPLETE, UX_UI_IMPROVEMENTS, newsletter-directory-ui-ux-improvements, newsletter-improvements-summary).

## [1.20.1] - 2026-04-13

### Changed

- Refreshed app sound effects with a more tactile UI/notification set.
- Added notification-gated review completion and milestone sounds.
- Improved haptic feedback behavior by explicitly disabling vibration on unsupported PWA/browser platforms.

### Fixed

- Fixed multiple TypeScript errors across the app.
- Fixed Tauri sound playback reliability for short UI sounds.
- Updated notification sound preview/settings wiring to use the current sound map consistently.
- Updated app, package, Tauri, and Rust crate version metadata to `1.20.1`.

## [1.20.0] - 2026-04-12

### Added

- **Algorithm-aware postpone system** — replaces the naive "add N days" postpone with a priority-weighted postponement engine that considers item stability, difficulty, retrievability, and review count when computing interval increases.
  - **Single-item smart postpone** — right-click any item (learning item or document) in the queue and choose "Postpone" to get an algorithm-computed interval increase based on the item's current state. Well-established items (high stability, low difficulty) receive larger increases; struggling items are preserved with smaller increases.
  - **Postpone All** — toolbar button to batch-postpone all eligible items in the queue. Shows a confirmation dialog with the count of items to be postponed and a summary after completion (items postponed, average increase, items skipped).
  - **Auto-postpone** — opt-in toggle in learning settings that prompts you to postpone outstanding items when you open the queue with overdue reviews.
  - **Eligibility gates** — items that are already well-established (high priority, high stability, many repetitions, long elapsed time) are automatically skipped during postponement to preserve their learning schedule.
  - **Interval randomization** — optional noise distribution prevents all postponed items from clustering at the same future date.
  - **Simple mode** — alternative postpone mode using linear interpolation by priority, bypassing eligibility checks.
  - **Configurable settings** — full postpone settings panel in Learning Settings with controls for item/document increase percentages, min/max limits, caps, floors, eligibility thresholds, randomization, and auto-postpone toggle.
  - **Full i18n coverage** — all postpone UI strings translated across 6 locales (en, zh, es, de, fr, ja).
  - **22 unit tests** — comprehensive test coverage for the postpone engine covering priority computation, eligibility gates, simple mode, randomization, clamping, edge cases, and batch operations.

### Changed

- Updated app, package, Tauri, and Rust crate version metadata to `1.20.0`.
- `QueueContextMenu` now supports algorithm-aware postpone for both learning items and documents (previously learning-items only with fixed-day presets).

## [1.19.0] - 2026-04-11

### Added

- **Modern AI Summary Panel for RSS Scroll Mode** — complete UX overhaul of the AI summary feature in RSS reading.
  - **Theme-aware design** — replaced amber-on-black terminal aesthetic with modern CSS variable-based styling that matches the app's design system and supports light/dark modes.
  - **Smooth animations** — panel slides in/out with 300ms ease-out (enter) and 200ms ease-in (exit) transitions.
  - **Resizable & repositionable** — drag handle supports 240-600px width; position toggle between left/right side; mobile responsive bottom sheet variant (< 768px).
  - **Summary caching** — client-side cache with 7-day TTL, 100-entry LRU eviction, content hash validation, and localStorage persistence. Prevents redundant API calls when reopening panels.
  - **Generation controls** — collapsible settings for summary length (Brief: 100 tokens, Medium: 200 tokens, Detailed: 400 tokens) and focus area (Key Points, Actionable Items, Background Context).
  - **Stage-based loading** — progress indicator shows "Analyzing content...", "Extracting key points...", "Synthesizing summary..." stages.
  - **Keyboard shortcuts** — `S` to generate/toggle summary, `H` to hide when open.
  - **One-click actions** — copy to clipboard (with visual feedback), share via Web Share API (with desktop fallback), save as extract with tags ["ai-summary", "rss"].
  - **Inline badge** — subtle "AI Summary" indicator appears when cached summary exists but panel is closed; click to expand.
  - **Terminal mode preserved** — retro terminal aesthetic remains available as a toggle option for users who prefer it.
- **Knowledge Graph scale improvements** — the graph is now readable and navigable with hundreds of flashcards instead of collapsing into an unreadable hairball.
  - **Barnes-Hut force simulation** — replaced O(n²) repulsion with a quadtree-based O(n log n) approximation, keeping the physics simulation responsive at 500+ nodes.
  - **Hierarchical node clustering** — flashcards collapse under their parent extract, extracts under their parent document at low zoom. Click a cluster badge to expand it with an animated zoom-to-fit transition.
  - **Level-of-detail rendering** — three visual tiers based on zoom: colored dots at low zoom, labeled circles at medium zoom, full icons/glow/labels at high zoom.
  - **Minimap** — a 180×120px overview canvas in the bottom-left corner with a viewport rectangle and click-to-navigate. Toggleable via a toolbar button, visible by default when the graph has more than 50 nodes.
  - **Search-with-zoom** — typing in the search box auto-zooms the viewport to frame matching nodes after a 300ms debounce. A reset-view button appears during active search.
  - **Edge proximity blending** — overlapping edges render with reduced opacity to cut visual noise in dense regions.
- **Precision algorithm scheduling** — added SM-20 as a first-class algorithm option across desktop and browser-backed review flows, with native Rust and TypeScript implementations based on a 5-model ensemble with online weight learning.
- **Precision transparency** — review transparency, inspector, preview-interval, item-detail, and zen-review surfaces now understand Precision state and display stability, difficulty, retrievability, repetitions, lapses, and forget-curve behavior when Precision is active.

### Changed

- **Knowledge Graph controls are now wired** — layout algorithm selector (Force/Circular/Hierarchical/Grid), node size slider, and link distance slider in the filter sidebar all apply to the graph in real time.
- Expanded internationalization coverage across review, queue, keyboard shortcut, graph, mobile, document, settings, and shared UI surfaces. This pass removes additional hardcoded English strings, broadens locale-key usage across `en`, `zh`, `es`, `de`, `fr`, and `ja`, and keeps the release aligned with the current i18n audit work.
- Updated app, package, Tauri, and Rust crate version metadata to `1.19.0`.

### Fixed

- **QuadTree infinite recursion** — the Barnes-Hut quadtree now uses a leaf-body model with a depth limit (40) to prevent infinite subdivision when nodes share the same position.
- Restored native Rust test/build health by updating the stale `Extract` test helper in `src-tauri/src/generator/mod.rs` to include the current `progressive_summaries` field.

## [1.18.7] - 2026-04-10

### Added

- **Progressive disclosure for extract review** — extracts with progressive disclosure enabled now gradually reveal content across multiple review sessions. AI-generated summaries are shown at early levels, then progressively more of the original text, and finally the full content at the max level. Good/Easy ratings advance the disclosure level by one.
- **Ctrl+B shortcut in Cloze Creator** — select text in the cloze creation popup and press Ctrl+B (or Cmd+B) to wrap it in `{{ }}` blanks. A "Wrap as blank" button is also available.
- **Range-based cloze rendering in ReviewCard and ZenReviewMode** — cloze cards created with character ranges (from the Cloze Creator) now render correctly in all review modes, not just scroll mode.

### Fixed

- **cloze_ranges never persisted** — the `cloze_ranges` column existed in the schema but was omitted from the INSERT statement and all four read methods. Range-based cloze data was silently lost after creation.
- **update_extract SQL missing disclosure fields** — `progressive_disclosure_level`, `max_disclosure_level`, and the new `progressive_summaries` column were not in the UPDATE statement, so edits to these fields were silently lost.
- **createExtract/updateExtract API dropped maxDisclosureLevel** — the TypeScript API layer accepted the parameter but never passed it to the Tauri backend.

## [1.18.6] - 2026-04-10

### Changed

- Expanded Chinese localization coverage across the remaining queue, review, import, analytics, settings, mobile navigation, and shared dialog surfaces. This pass removes additional hardcoded English strings from screen-level and shared UI components, adds the missing locale keys to both `en` and `zh`, and keeps locale parity at 100% (`missing 0`, `extra 0`).

### Fixed

- **macOS SQLite linkage fix** — documented the earlier macOS desktop fix where the system SQLite was missing symbols required by `sqlx`. The workaround added explicit macOS build-time linkage to Homebrew SQLite (`/opt/homebrew/opt/sqlite` on Apple Silicon, `/usr/local/opt/sqlite` on Intel) and preferred the static `libsqlite3.a` when present, preventing the startup/build failures caused by relying on the incomplete system SQLite.
- **Screenshot overlay runtime stability** — the screenshot overlay now lazy-loads Tauri window and event APIs instead of importing them eagerly at module load time. This avoids initializing Tauri-only bindings in the wrong runtime and prevents the overlay from crashing when opened outside the expected desktop context.

## [1.18.5] - 2026-04-09

### Added

- **Adaptive algorithm transparency** — review UI now adapts to the active algorithm. When Adaptive is selected, the transparency panel, inspector, and zen-mode overlay show Adaptive-specific stats (stability, difficulty on 0-1 scale, retrievability via `R = 0.9^(t/S)`, reps, lapses) with correct formulas and labels, matching the existing FSRS-6 transparency experience.

### Changed

- Review backends (Tauri and browser) now respect the algorithm setting passed from the frontend during review submission instead of always reading the stale `algorithm_type` stored on the card. The effective algorithm is also persisted back to the card for correct display.
- FSRS-specific settings (retention slider, personal optimizer, scoped overrides) are hidden in Learning Settings when a non-FSRS algorithm is selected.
- Item details popover scheduling section header now shows "FSRS-6" or "Adaptive" based on the active algorithm.

### Fixed

- Algorithm selection in settings had no effect on actual review scheduling — backends ignored the passed `algorithm` parameter and always dispatched to FSRS-6. All three backends (Tauri, browser, MCP) now correctly route to the user's chosen algorithm.
- Cards created before the algorithm selector was added were permanently stuck on FSRS-6 even after switching to Adaptive — the `algorithm_type` field was never updated.

### Added

- **Comprehensive LaTeX engine upgrade** for flashcard rendering with KaTeX.
  - Enabled mhchem extension for chemistry notation (`\ce{}`, `\pu{}`) — renders chemical formulas, equations, and physical units natively.
  - Auto-detection of display-mode-only environments (`gather`, `split`, `multline`, `flalign`, `alignat`, `align`, `tag`) — inline expressions containing these now automatically render as centered block math.
  - Custom macro pre-processor supporting `\newcommand`, `\renewcommand`, and `\DeclareMathOperator` — macros are scoped per card field and expanded before rendering.
  - Live LaTeX preview in the Flashcard Studio editor — rendered math updates as users type with a 300ms debounce, using the same rendering pipeline as review surfaces.
  - Fallback UX improvements — KaTeX rendering errors now show a red-tinted fallback with the raw source and a tooltip describing the error, distinct from the existing yellow non-error fallback.
  - Expanded test coverage: 35 new tests for mhchem, display-mode detection, macro expansion, delimiter parsing, and fallback behavior.
- **Image Occlusion card type** — hide parts of images (diagrams, charts) during review by defining rectangular regions that reveal on answer. Supports multiple labeled regions per card, image selection from the asset registry, and localized study prompts.
- **Multiple Choice card type** — create question cards with multiple answer options, a single correct answer, and optional explanation. Options render as selectable buttons with green/red color-coding after reveal. Supports 2+ options with validation at creation time.
- **Interaction metadata system** — both card types store their specialized data (options, correct answer, regions, image asset) in a structured JSON `interaction_metadata` field, enabling frontend-specific rendering while keeping the backend type system clean.

### Changed

- Broadened LaTeX hint detection in the Anki normalization pipeline to recognize macro definitions (`\newcommand`, `\DeclareMathOperator`), chemistry commands (`\ce`, `\pu`), and a wider range of LaTeX commands for bare-text detection.
- Escaped dollar signs (`\$`) are now properly handled during delimiter tokenization — they are preserved as literal characters and not treated as math delimiters.

### Fixed

- Display-mode-only environments (e.g., `gather`, `split`) no longer silently degrade when used inside inline delimiters — they auto-upgrade to block display mode with proper centered rendering.

## [1.18.3] - 2026-04-09

### Changed

- Migrated the app's configurable UI/theme font loading to an offline-first model by bundling local font assets and removing the runtime Google Fonts dependency.
- Aligned scheduling terminology and defaults across the app with FSRS-6, including updated labels and canonical 21-parameter profile handling for existing personalized weights.

### Fixed

- Fixed browser/PWA Anki package (`.apkg`) imports so imported learning items stay linked to the correct created deck documents and preserve tags needed by downstream review/deck flows.

## [1.18.0] - 2026-04-09

### Changed

- Bumped app, package, Tauri, and Rust crate version metadata to `1.18.0`.

## [1.17.0] - 2026-04-08

### Added

- Imported the full legacy `index.html` theme catalog into the app, including more than a hundred built-in themes and lightweight animated backdrop variants for the legacy animated themes.
- Added theme backdrop rendering infrastructure so animated themes can show motion without relying on expensive full-screen effects.

### Changed

- Browser-imported web content now opens in an editable article workspace instead of being treated as a mostly static HTML snapshot.
- Browser extension captures and AI summaries now queue locally when the desktop app is offline and sync automatically when the app becomes reachable again.

### Fixed

- Browser extension extract flows now cache offline, sync on reconnect, and show clearer toast/status feedback.
- Browser extension AI summary saves now persist the generated summary itself as an extract through the same online/offline sync path.
- Browser extension shortcut registration, extension icons, and popup/runtime invalidation handling were cleaned up.
- Theme animation visibility was reworked so animated themes render motion through a lightweight backdrop layer instead of collapsing into static solid-color shells.

## [1.16.0] - 2026-04-07

### Added

- **Shared sound service** - Consolidated three separate AudioContext implementations (notification beep, focus timer, haptic feedback) into a single shared `soundService.ts` with singleton AudioContext management, eliminating duplicate code and resource leaks
- **Notification sound picker** - Users can now choose from multiple notification sounds (default tone, bell, chime, ding, complete) with a volume slider and preview button in Settings > Notifications
- **Bundled audio files** - Added 4 synthesized audio files (bell, chime, ding, complete) in `public/sounds/` for richer notification sounds beyond the basic oscillator beep
- **Background reminders** - Periodic Background Sync API integration for PWA: the service worker wakes up periodically to check for due review cards and shows local notifications, with no server or database required
- **PWA icon generation** - Script to generate all required PWA icon sizes from the source SVG

### Changed

- `useHapticFeedback` now reads sound toggle from `notifications.soundEnabled` instead of the non-existent `appearance.soundEnabled` field, so haptic sounds actually respect the notification settings toggle
- Focus timer uses the shared sound service instead of creating its own AudioContext on each timer completion
- Notification service delegates sound playback to the shared sound service

### Fixed

- **PWA installability** - Generated all 8 missing PNG icon files referenced by manifest.json (only `icon.svg` and `sprout.png` existed before, causing 404s and Lighthouse failures)
- **Manifest display mode** - Changed from `fullscreen` to `standalone` for proper Lighthouse compliance and better UX (users get standard navigation controls)
- **Maskable icons** - Split 192x192 and 512x512 icons into separate `any` and `maskable` entries for correct Lighthouse validation
- **Missing screenshots** - Removed screenshot references from manifest (files didn't exist, not required for installability)
- **Offline fallback status** - Service worker offline page now returns HTTP 200 instead of 503, matching Lighthouse requirements

## [1.14.2] - 2026-03-16

### Fixed

- **Vercel deployment fixes** - Resolved build failures on Vercel platform
  - Fixed `.vercelignore` to allow source files needed for the build
  - Fixed `index.html` to use relative paths for Vite build compatibility
  - Resolved Python function packaging issues with proper `pyproject.toml` configuration
- Minor import ordering cleanup in PWA module

## [1.14.0] - 2026-03-15

### Added

- **Pocket TTS Integration** - Local CPU-based text-to-speech for offline, privacy-focused audio playback
  - New "Pocket TTS" provider option alongside Fal.ai and Groq cloud TTS
  - 8 pre-built voices: alba, marius, javert, jean, fantine, cosette, eponine, azelma
  - Bundled as a Tauri sidecar binary for seamless desktop integration
  - Low-latency synthesis (~200ms to first audio) running entirely on CPU
  - Automatic text chunking optimized for streaming long documents
  - Voice selection UI in Settings > Text To Speech
  - Integrated TTS controls in document viewers (PDF, EPUB, Markdown)

### Changed

- Extended TTS settings schema to support Pocket TTS provider configuration
- Updated TTS hook and controls for streaming audio playback support

## [1.13.0] - 2026-03-01

### Added

- Next-gen SRS scheduling controls, including desired-retention targeting, scoped FSRS policies (global/deck/tag), one-step review undo, and non-mutating cram sessions.
- Advanced review interactions: typed answers with fuzzy grading, progressive hints, ordering/matching flows, conversational review, accessibility helpers, and clipboard quick-add capture.
- New analytics surfaces for workload forecasting and memory decay, including retention-aware heatmap overlays and a dedicated forgetting-curve panel.
- Content and integration expansion: podcast/audio import transcription, PDF highlight extraction, inline dictionary lookup, reference-import helpers, printable flashcard export, and plugin host lifecycle support.
- Wave 4 study tooling, including social/collaboration helpers, energy tracking, and reading-speed/ETA support.

### Changed

- Expanded Rust command/API plumbing, repository/migration schema, and frontend store/API wiring to support the new SRS platform capabilities end to end.
- Updated review, analytics, learning, and settings UI flows to expose new controls and telemetry-backed behavior in both desktop and browser-backed paths.

### Fixed

- Strengthened review interaction correctness and regression coverage across scope resolution, semantic grading, accessibility, reference import, collaboration helpers, and performance-sensitive paths.

## [1.12.11] - 2026-02-27

### Fixed

- Android Gradle `BuildTask` cargo resolution now prefers hosted toolcache cargo binaries (including `RUST_TOOLCHAIN`-pinned paths) before falling back to `~/.cargo/bin/cargo`, avoiding CI runner proxy layout issues during `rustBuildArm64Release`.

## [1.12.10] - 2026-02-27

### Fixed

- Android mobile CI now writes a stable `~/.cargo/bin/cargo` wrapper that delegates to the resolved real cargo binary, preventing Gradle `:app:rustBuildArm64Release` spawn failures on ephemeral runner cargo/rustup layouts.

## [1.12.9] - 2026-02-27

### Fixed

- Android mobile CI now exports `CARGO` as the discovered real cargo binary path (instead of forcing `~/.cargo/bin/cargo` symlink), preventing Gradle `rustBuildArm64Release` failures when spawning cargo.

## [1.12.8] - 2026-02-27

### Fixed

- Windows CI prebuild no longer hard-requires `notebooklm-<target>.exe` when NotebookLM runtime bundling is disabled, preventing `npm run build` failures in `build (windows-latest)` before Tauri packaging.

## [1.12.7] - 2026-02-27

### Fixed

- Mobile CI `prebuild` now correctly honors `SKIP_NOTEBOOKLM_SIDECAR=1`, so iOS/Android validation jobs can build frontend assets without failing on missing `notebooklm-<target>` sidecar binaries.

## [1.12.6] - 2026-02-27

### Fixed

- CI sidecar provisioning now always materializes a NotebookLM sidecar launcher when missing, preventing macOS/release bundle failures on missing `bin/notebooklm-<target>`.
- AppImage CI now bootstraps the bundled NotebookLM portable runtime when source runtime assets are incomplete before runtime injection/verification.
- Arch release packaging no longer forces `RUSTFLAGS=-Clink-arg=-lsqlite3`, avoiding linker failures (`DSO missing from command line`) in Arch container builds.

## [1.12.5] - 2026-02-27

### Fixed

- Fixed Android mobile CI Cargo bootstrap to prevent a self-referential `cargo` symlink (`Too many levels of symbolic links`) that stopped Android builds before compilation.

## [1.12.4] - 2026-02-27

### Fixed

- Hardened Android mobile CI cargo discovery to avoid brittle PATH/sudo assumptions on GitHub runners.

## [1.12.3] - 2026-02-27

### Fixed

- Android mobile CI now resolves `cargo` deterministically for Gradle Rust build tasks by hardening workflow symlink setup and using explicit cargo path fallbacks in Android `BuildTask.kt`.

## [1.12.1] - 2026-02-26

### Fixed

- Flashcard review math rendering now supports raw LaTeX without delimiters in imported card content.
- Linux `.deb` bundle verification now detects the whisper sidecar regardless of install path inside the package layout.
- AppImage CI repack flow now extracts and invokes `appimagetool` from the correct location in CI.
- Arch Linux CI/package build now links SQLite explicitly during Rust linking to avoid `sqlite3_*` unresolved symbol failures.
- Android mobile CI now ensures `cargo` is discoverable by Gradle/Tauri mobile build tasks.

## [1.12.0] - 2026-02-26

### Added

- NotebookLM sidecar/runtime packaging updates for desktop bundles, including external binary configuration and improved sidecar download/build flow.
- Regression coverage to ensure tab content state is preserved when switching between tabs.

### Changed

- Expanded NotebookLM backend artifact generation and provider handling to execute real generation flows and return richer artifact payloads.
- Updated AppImage build script usage in npm scripts to align local and CI packaging behavior.

### Fixed

- Fixed tab switching behavior that reset in-progress views (for example, Review sessions and nested Settings views) by keeping inactive tab content mounted instead of unmounting on every switch.
- Fixed NotebookLM integration UX and login/document entry points for better runtime behavior in packaged builds.
- Fixed release/build workflow regressions for `v1.12.0` by removing hard NotebookLM sidecar bundling requirements, skipping desktop sidecar builds on mobile targets, hardening AppImage runtime checks, and correcting Arch release toolchain dependencies.

## [1.11.0] - 2026-02-23

### Added

- NotebookLM integration workspace in Integrations with notebook management, source workflows, chat/research, and artifact generation surfaces.
- NotebookLM chat extraction flow to save assistant responses (including selected text) directly into Incrementum extracts with thread/context metadata.
- Saved-state affordances in NotebookLM chat (toast feedback + already-saved indicator) for extraction actions.
- In-app NotebookLM media artifact preview behavior for audio/video with loading states while generation is in progress.
- NotebookLM CLI sidecar/runtime bundling checks for desktop targets, with mobile-target bypass behavior and stricter sidecar presence validation.
- New NotebookLM rollout/integration docs:
  - `docs/notebooklm-integration.md`
  - `docs/notebooklm-document-qa-rollout.md`

### Changed

- Implemented CLI provider artifact generation in backend (`src-tauri/src/notebooklm.rs`) so audio/video/report/mind-map/data-table/flashcards/quiz flows produce usable payloads.
- Updated NotebookLM artifact handling to recover/parse structured payloads more robustly and avoid false “legacy format” messaging when recoverable content exists.
- NotebookLM browser sync persistence now stores richer extract metadata (selection context, analysis context, FSRS memory state mapping).
- NotebookLM-extracted document typing now prefers previewable markdown paths and upgrades legacy `other` notebook documents automatically.

### Fixed

- Fixed `CLI provider scaffold pending` failures in NotebookLM artifact generation by replacing scaffold behavior with real CLI command execution + download/parsing paths.
- Fixed NotebookLM audio/video preview UX to show player-ready media (or explicit generation progress) instead of forcing export-first flows.
- Fixed NotebookLM extract preview regression where notebook-backed extracts were saved as non-previewable `other` document types.
- Fixed NotebookLM markdown viewer empty-state regression by mirroring saved NotebookLM chat extracts into document markdown content.

## [1.10.9] - 2026-02-21

### Fixed

- Restored `Read Next` and `Random Item` toolbar actions so they reliably open queue items again.
- Added fallback queue selection logic so toolbar actions still work when active filters temporarily produce an empty `filteredItems` list.
- Added user-facing toast feedback for empty queue states and action failures, replacing silent no-op behavior.
- Added safe fallback opening for unhandled queue item variants with a `documentId` (for example, interspersed playlist queue items).

## [1.10.8] - 2026-02-21

### Fixed

- Resolved Review View startup/runtime crash in Vimium navigation caused by invalid hook return aliases (`_showHints` / `_findText`) in `VimiumNavigation`.
- Restored valid handler references so the app boots correctly in web/PWA builds and GitHub Actions release builds can complete.

## [1.10.7] - 2026-02-21

### Added

- Review deck browsing in Review View via a dedicated decks modal, including deck-level preview flow improvements.
- Image registry plumbing across Tauri + web API paths for richer media handling in review/content workflows.
- OpenSpec change package for image-registry work: `openspec/changes/add-image-registry/`.

### Changed

- Completed project linting setup migration to flat ESLint config (`eslint.config.js`) and normalized lint scripts/workflow.
- Broad frontend/backend cleanup pass across review, viewer, import, graph, RSS, queue, settings, sync, and assistant modules.
- Improved browser/PWA/Tauri compatibility and type-safety hardening in shared runtime utilities.

### Fixed

- Fixed multiple review UX edge cases in scroll/preview/feedback/rating flows.
- Fixed numerous document/media handling issues across PDF/EPUB/video/transcript and import pipelines.
- Resolved large sets of lint defects and removed stale suppressions; lint now runs clean with current configured rules.
- Updated release/version metadata to `1.10.7` across package and Tauri manifests.

## [1.10.4] - 2026-02-20

### Fixed

- Resolved Linux PDF freeze regression by restoring worker-first PDF loading in Tauri with safe fallback behavior.
- Prevented runtime panics when reading malformed non-UTF8 `content` values from SQLite rows by adding tolerant decoding fallbacks.
- Fixed Windows desktop import dialog failures (`Tauri dialog API not available`) by adding a direct invoke fallback for dialog open operations.
- Updated desktop app version metadata to `1.10.4` across manifests for release workflow validation.

## [1.10.3] - 2026-02-19

### Added

- Duration-aware long-form scheduling safety cap for videos/articles on positive ratings (`Good`/`Easy`):
  - `<25%` coverage of estimated content duration: cap next interval to `1 day`
  - `<50%` coverage: cap to `2 days`
  - `<75%` coverage: cap to `4 days`
  - Scheduler reason now appends a `Duration-aware cap` transparency note when applied
- User-facing documentation for long-form safety caps in:
  - `docs/USER_HANDBOOK.md`
  - `docs/FEATURES_IMPLEMENTED.md`
- Lightweight LaTeX expression rendering in markdown content paths:
  - Display delimiters: `$$...$$`, `\[...\]`
  - Inline delimiters: `$...$`, `\(...\)`
  - Inline/fenced code protections so code blocks are not math-rendered
- Math presentation styles for rendered expressions (`.math-expression`, fraction/sqrt formatting)
- OpenSpec change package for these updates:
  - `add-latex-rendering-and-duration-aware-scheduling`

### Changed

- Improved PDF loading strategy in Tauri/WebKitGTK environments:
  - Added source fallback behavior (`fileUrl`/`fileData`) and safer worker handling
  - Added large-document page virtualization windowing and spacer-based layout for better performance
- Improved EPUB loading flexibility with URL-or-buffer source support
- Document viewer loading flow now separates PDF/EPUB source handling more explicitly (including Tauri-specific paths)
- RSS Scroll Mode enhancements for filtered navigation:
  - Added favorites-only projection and index synchronization against visible items

### Fixed

- Restored ability to open external links via shell capability (`shell:allow-open`)
- Removed aggressive webview force-close behavior in tab content switching path to reduce tab-switch instability
- Aligned `src-tauri/Cargo.toml` version with `1.10.3` to satisfy tag/version validation in CI release workflows
- Mobile CI now also triggers on `v*` tag pushes so release tags run desktop and mobile validation together

## [1.10.2] - 2026-02-18

### Added

- New reusable transcription UI module (`TranscriptionButton`, queue actions, provider-key dialog, and shared service hook) for local video workflows
- GPU capability guidance in Audio Transcription settings, including platform-specific acceleration notes

### Changed

- Refactored video transcript generation flow to use the shared transcription queue service and centralized error/status handling
- Updated sidecar download/build pipeline to improve Whisper portability:
  - Build with static-linking flags across Linux/macOS/Windows paths
  - Copy discovered platform shared libraries (`.so`, `.dylib`, `.dll`) into sidecar bin output when present
  - Auto-configure Linux Whisper binary RPATH via `patchelf` when available
  - Enable Metal acceleration on Apple Silicon builds and keep CPU fallback on unsupported targets

### Fixed

- Improved local Whisper runtime failure messaging with explicit guidance when shared-library dependencies are missing
- Updated bundled Linux Whisper binary used by the desktop app

## [1.9.2] - 2026-02-17

### Added

- Assistant conversation persistence in the Assistant window:
  - Messages and unsent input are now restored after reloading or switching documents
  - Conversation storage is scoped by context (document, web page, video, general)

### Changed

- Release metadata alignment for desktop builds:
  - Updated app version to `1.9.2` across Tauri and package manifests so Settings shows the correct version

### Fixed

- Prevent duplicate context system messages when restoring persisted assistant conversations
- Correct release/version drift that previously caused builds to report/tag the wrong app version

## [1.9.1] - 2026-02-16

### Changed

- Prepared release pipeline alignment for the 1.9.x line

### Fixed

- Addressed packaging/version inconsistencies that caused 1.9.1 release metadata to remain on the prior 1.8.1 version in some artifacts

## [1.9.0] - 2026-02-15

### Added

- Document Minimap with scroll tracking and section highlights
- Inline extraction directly within DocumentViewer
- Focus Theme for distraction-free reading
- Zen Mode review interface with FSRS Inspector
- Modernized tab icons
- Markdown drag and drop support with image bundling
- Windows 95 theme
- Markdown bundle import with image path resolution

### Fixed

- Prevent ResizeObserver loop crash from minimap scroll updates
- Resolve circular dependency in FocusTheme
- Hide rating buttons popover when not in queue
- Fix URL import and PDF selection issues
- Improve extracts on mobile/PWA
- Fix rating popup when viewing PDFs

## [1.8.0] - 2026-02-12

### Added

- New review and analytics components, including progress rings, review heatmap, quick review widget, and review preview modal
- Smart productivity and guidance UX: interactive tutorial, FSRS explanation modal, break reminder, keyboard shortcuts panel, and shortcut tooltips
- New smart content helpers: AI tag suggestions, smart collections, and similar content recommendations
- Mobile/PWA improvements with install/offline indicators and touch-friendly interaction hooks

### Changed

- Refreshed app shell and review/document views with improved loading skeletons, empty states, and onboarding polish

### Fixed

- Improved sync resilience across local storage, file sync, and Yjs sync flows

## [1.7.5] - 2026-02-09

### Added

- **Continue Reading tab** - New dedicated tab for resuming recently read documents
  - Accessible via toolbar button (Ctrl+2) or middle-click on icon
  - Lists documents with progress for quick continuation

### Fixed

- **Tauri v2 compatibility fixes**
  - Fixed `beforeDevCommand` to properly run `npm run dev` instead of `true`
  - Fixed API parameter serialization: Tauri v2 expects camelCase for snake_case Rust parameters
  - Fixed `isWebMode()` check to use `isTauri()` helper instead of unreliable `window.__TAURI__`

- **YouTube viewer improvements**
  - Fixed video position restoration with unified position API (fallback to localStorage, then legacy fields)
  - Added error handling for missing H.264/MP4 codecs in WebKitGTK (Linux)
  - Added resume button in player controls to jump to saved position
  - Improved inline playback detection with clear fallback to browser option
  - Better SponsorBlock integration that doesn't override pending resume seeks

- **Browser/PWA backend improvements**
  - Time-based media (YouTube, audio, video) now correctly saves position as time type instead of page

## [1.7.4] - 2026-02-06

### Fixed

- **Anki import fixes for browser/PWA mode**
  - Fixed "Please update to the latest Anki version" error causing 0 cards to import
  - Fixed type mismatch when matching note IDs to card IDs (strict vs loose equality)
  - Added debug logging throughout Anki import flow for better troubleshooting
- **Cloze deletion display in browser/PWA mode**
  - Fixed Anki cloze format `{{c1::text}}` not being converted to internal format `[[c1::text]]`
  - Added cloze ranges calculation for proper blank rendering
  - Fixed ReviewCard component to handle both snake_case and camelCase item_type fields
  - Added optional chaining for safer item type handling

## [1.6.3] - 2026-02-06

### Fixed

- **Audiobook rating controls** - Changed to floating circular bubbles on right side
  - Circular buttons (12x12) stacked vertically on right edge
  - Color-coded: Red (Again), Orange (Hard), Blue (Good), Green (Easy)
  - Single letter labels: A, H, G, E
  - Hover scale effect and colored shadows
  - Positioned fixed at vertical center of screen

## [1.6.2] - 2026-02-06

### Fixed

- **Audiobook rating controls** - Moved from bottom popup to side panel
  - Removed HoverRatingControls popup for audiobooks (was blocking play button)
  - Added new side-positioned rating controls (top-right, vertical layout)
  - Compact design with Again/Hard/Good/Easy buttons
  - Matches the pattern used in Scroll Mode

## [1.6.1] - 2026-02-06

### Fixed

- **Linux .deb package ffmpeg conflict** - The .deb package was bundling ffmpeg which conflicted with system ffmpeg installations
  - Removed ffmpeg from bundled external binaries
  - Added ffmpeg as a package dependency for Linux .deb
  - Created new `utils::ffmpeg` helper module that uses system ffmpeg from PATH
  - Updated all ffmpeg call sites to use the new helper

### Added

- New `utils` module with ffmpeg helper for cross-platform ffmpeg execution
- Better error handling for missing document files in backup/export
- Error coercion utilities in tauri.ts

## [1.6.0] - 2026-02-06

### Added

- **Complete App State Backup & Restore System**
  - Export all application state to `.incrementum` backup files
  - Export includes: settings, documents (metadata), extracts, learning items, collections, and optional document files
  - Import with progress tracking and validation
  - Selective import options (choose what to restore)
  - Duplicate handling strategies (skip, replace, merge)
  - Full UI dialog for backup/restore with export preview
  - Cross-platform support (Tauri desktop and browser)
- **Drag & Drop Upload Component** - New reusable component for file uploads
- **Tab System Improvements** - Enhanced SplitPaneContainer, TabBar, and Tabs components

### Fixed

- Priority control visibility in dark mode - replaced transparent backgrounds with solid colors, improved text contrast

## [1.5.0] - 2026-02-06

### Added

- Fullscreen support for mobile PWA
- Floating voice document assistant button with microphone permission preflight
- Speech recognition started within user gesture for better browser compatibility
- Mobile-friendly Documents tab header for PWA

### Changed

- Mobile menus repositioned to top right next to title for better accessibility

### Fixed

- Cmd/Ctrl+K hotkeys now work while viewing items

## [1.4.0] - 2026-02-06

### Fixed

- Persistent PDF reading position: restore to the same page + within-page offset across tab switches and app restarts
- Prevent PDF scroll "snap back" by avoiding auto-scroll on scroll-driven page updates and canceling restore retries once the user scrolls

### Changed

- Reader-position persistence now prefers stable, user-namespaced document identity keys (content hash / PDF fingerprint) and flushes debounced writes on unload

## [1.3.0]

### Added

- Toolbar position settings - move toolbar to top, left, or right side of the screen
- Obsidian two-way sync (sync from Obsidian into Incrementum)
- Obsidian delete command for notes by Incrementum ID
- Groq cloud transcription support with automatic file chunking
- Web article import via URL
- TikTok-style scroll mode for document queue
- FSRS-first document scheduling system
- RSS feed tab with NewsBlur-inspired UX and queue integration
- Comprehensive delete functionality for learning items and flashcards
- Floating extract button for web browser text selection
- 6 new colorful themes
- App version display in settings
- Proper sprout logo icons for all platforms

### Changed

- Obsidian export now reuses existing files by matching `incrementum-id`
- Obsidian sync exports all documents and extracts
- Obsidian settings UI includes a "Sync From Obsidian" action

### Fixed

- Tauri Obsidian integration now accepts camelCase config fields (`vaultPath`, `notesFolder`, etc.)
- LocalVideoPlayer seeking and duplicate panels
- Windows startup crash and build errors
- NotReadableError from corrupted IndexedDB blobs
- Foreign key constraint on extracts.category
- YouTube iframe API loading on Windows (CSP fix)
- Database locking issues
- YouTube import foreign key constraint error
- Transcription variable error in TranscriptView
- RSS Feed button not opening RSS tab
- Frontend loading with Tauri v2 API usage

## [1.2.0] - 2026-02-04

### Added

- Local video transcription using Whisper
  - Generate transcripts for local video files using Whisper models
  - Selectable transcription models and languages
  - Real-time progress updates via Tauri events
  - Automatic transcript saving to database
- YouTube-style transcript toggle and layout controls for local videos
- Preferred Whisper model selection for auto-transcribe and quick actions
- Playback-aware background transcription queue to reduce stutter during video playback
- YouTube chapter fetching
  - Fetch chapters directly from YouTube videos
  - Auto-fetch chapters on YouTube video import
  - Parse chapters from video description (timestamp format)
  - Improved chapter parsing with duration and end time handling
- Video extracts feature for YouTube videos
  - Create extracts from specific time ranges in YouTube videos
  - Loop playback for extract regions
  - Resizable video features panel in YouTube viewer
  - Video extracts list with editing and deletion
- Audiobook improvements
  - Fallback audio loading for unsupported formats
  - Auto-load transcript for current chapter
  - Better error handling and user feedback
  - New audiobook command module with metadata parsing
- AI context window configuration
  - Configurable max tokens setting for document content sent to AI
  - Range: 1000-32000 tokens (default: 4000)
- New audiobook commands (Tauri only)
  - `parse_audiobook_metadata`: Extract metadata from audiobook files
  - `scan_directory_for_audiobooks`: Scan directories for audiobook files
  - `generate_audiobook_transcript`: Generate transcripts using Whisper
- Video transcription commands (Tauri only)
  - `generate_video_transcript`: Generate transcripts for local videos
  - `get_youtube_chapters`: Fetch chapters from YouTube videos
- GLM OCR provider with runtime setup and expanded OCR settings
- Semantic transcript search support (embeddings + backend commands)
- Improved error messages and user feedback
  - Better error handling in transcription engine
  - Informative toasts for transcription status
- Database migration for video transcript storage
- Video features panel integration in LocalVideoPlayer
- PWA swipe gestures for mobile items
  - Horizontal swipe actions with visual feedback and undo toasts
  - RSS Scroll Mode: swipe right to mark as read (green), swipe left to favorite (yellow)
  - Mobile Queue: swipe right to suspend, swipe left to postpone by 1 day
  - Vertical swipe navigation (TikTok-style) for browsing between items
  - Progressive background fill animation based on swipe distance
  - Snap-back animation for cancelled swipes
  - Haptic feedback support on compatible devices
  - 3-second undo toast with progress bar for all swipe actions
  - Velocity threshold (0.3 px/ms) to prevent accidental swipes
  - Touch target sizes meet WCAG 2.1 AAA standards (44px minimum)
  - Content scroll priority - gestures only trigger when content boundaries are reached
  - Reduced motion support for accessibility
- New reusable swipe gesture hook (`useSwipeGestures.ts`)
  - Touch event handlers with configurable threshold and velocity
  - Support for horizontal and vertical swipe detection
  - Snap-back animation using cubic-bezier easing
- New SwipeableItem component for mobile touch interactions
  - Configurable left/right actions with custom icons, colors, and labels
  - Predefined action templates (markRead, favorite, archive, delete)
- YouTube playlist support (models, API commands, and UI components)
- YouTube cookies option for accessing restricted transcripts
- Reading progress indicator to Documents Inspector
- Lemon slice theme
- Drag-to-split pane layout for tabs
- Tap-to-collapse EPUB chrome with floating buttons on mobile
- PWA fullscreen support

### Changed

- Updated to FSRS v6 (fsrs v5.2) and latest stable Rust

### Fixed

- Scroll mode split screen scaling
- YouTube transcript handling and parsing
- OCR HTML extraction for full PDFs
- Mobile EPUB toolbar hiding - now allows scrolling when toolbars are hidden
- PWA rating buttons position
- Tab drop detection - prevents collapsing the last pane
- Tab dragging after file drop fix
- Tab scaling in narrow split panes
- File drop glitches when dragging tabs
- Audio position tracking
- FLAC file import
- Review queue search functionality

### Performance

- Documents now open immediately after upload
- YouTube URL imports now maintain timestamps

## [1.0.0] - 2026

### Added

- Initial release of Incrementum
- Multi-format document import (PDF, EPUB, Markdown, HTML, TXT, JSON)
- URL scraping and content extraction
- Screenshot capture
- Arxiv research paper import
- Anki package (.apkg) import
- JSON flashcard deck import
- FSRS spaced repetition algorithm
- Classic alternative algorithm
- Multiple card types (Flashcards, Cloze, Q&A, Basic)
- Full keyboard shortcuts (Space, 1-4)
- Session statistics tracking
- Virtual scrolling for 10,000+ cards
- Advanced queue filtering (type, state, tags, category)
- Smart sorting (due date, priority, difficulty)
- Bulk operations (suspend, delete, postpone)
- Export to CSV/JSON
- Dashboard with cards due, total learned, retention rate
- Memory statistics (mature, young, new card breakdown)
- FSRS metrics (stability and difficulty tracking)
- Activity charts (30-day review history)
- Study streaks tracking
- Goals progress monitoring
- Category breakdown performance
- 17 built-in themes (6 dark, 11 light)
- Live theme preview
- Custom theme creation & editing
- Import/export themes
- Cloud sync integrations (Dropbox, Google Drive, OneDrive)
- Browser extension support
- RSS reader integration
- YouTube video import with transcripts
- Podcast support with transcripts
- Backup & restore functionality
- OCR support for text extraction from images

[Unreleased]: https://github.com/melpomenex/incrementum-tauri/compare/v1.21.12...HEAD
[1.21.12]: https://github.com/melpomenex/incrementum-tauri/compare/v1.21.11...v1.21.12
[1.21.11]: https://github.com/melpomenex/incrementum-tauri/compare/v1.21.10...v1.21.11
[1.21.10]: https://github.com/melpomenex/incrementum-tauri/compare/v1.21.9...v1.21.10
[1.19.0]: https://github.com/melpomenex/incrementum-tauri/compare/v1.18.7...v1.19.0
[1.18.7]: https://github.com/melpomenex/incrementum-tauri/compare/v1.18.6...v1.18.7
[1.18.6]: https://github.com/melpomenex/incrementum-tauri/compare/v1.18.5...v1.18.6
[1.18.5]: https://github.com/melpomenex/incrementum-tauri/compare/v1.18.4...v1.18.5
[1.18.4]: https://github.com/melpomenex/incrementum-tauri/compare/v1.18.3...v1.18.4
[1.18.3]: https://github.com/melpomenex/incrementum-tauri/compare/v1.18.0...v1.18.3
[1.2.0]: https://github.com/melpomenex/incrementum-tauri/compare/v1.0.0...v1.2.0
[1.0.0]: https://github.com/melpomenex/incrementum-tauri/releases/tag/v1.0.0
