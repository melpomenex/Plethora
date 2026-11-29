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
