## Context

Audit baseline is `bda822fa`. The existing runtime persists one session and reconciles canonical events. It currently accrues time from completion arguments, uses exact entity or dedupe-key matches, and exposes only planning budgets. Today launches Scroll Mode separately from the first planned activity. The review scheduler and reader and audio checkpoint owners already exist. The global audio rollout is disabled by default in this baseline, so guided playback supports both the legacy viewer element and the shared audio owner when enabled.

| Surface | Reuse | Gap and regression coverage |
| --- | --- | --- |
| Dashboard and Today | Start Learning, runner, Dashboard widgets and customization | Competing launcher, budget display and wrong first destination. Extend Today integration tests. |
| DAQE | Candidate scoring, privacy, focus profiles, manual ordering and plan packing | Estimated minutes only. Verify actual remaining allocation and stable ordering in runtime scenarios. |
| Review, Quick Review and Zen | Due API, collection/deck filters, FSRS and alternate scheduler, Arena, review sync and undo | Synthetic batch needs identity and progress. Gate Review at commit boundaries and run existing review suites. |
| Queue and Optimal Sessions | Scroll Mode, queue snapshots, queue ordering and typed eligibility | Stage ownership and availability. Run Scroll Mode queue regression suites. |
| Readers and extracts | Document wrapper, EPUB CFI, PDF page, HTML and Markdown scroll restoration, extraction pipeline | Flush position on boundary when supported. Exercise shared and format-specific checkpoint paths. |
| Video, podcast and audiobook | YouTube and existing document media surfaces, persistent audio owner and position stores | Track qualifying playback and guard against stale ownership before pausing. Run audio and video tests. |
| Focus Timer | Existing work and break phases | Respect intentional breaks and retain independent behavior. |
| Study Mode, Guided Reading, study plans and assessments | Canonical launcher, guided checkpoints, attempt runner and assessment timing | Exclude waiting, preserve assessment isolation, expose safe degradation where no automatic checkpoint exists. |
| Learning events and Insights | Canonical event bus, persistence, learner model and review bridge | Add block-specific reasons and progress without entering the mastery evidence path. |
| Settings and platforms | Existing session customization, locale fallbacks and shared desktop/mobile/PWA shell | Local recovery and renderer lifecycle. Register any new Settings controls and record platform test limits. |

## Goals / Non-Goals

Extend one authoritative session across the app shell while preserving the existing queue, document, media, and assessment owners. Scheduling, media decoding, Pomodoro, and mastery calculations continue through their existing services.

## Decisions

1. Put allocations and accumulated progress on the persisted session. A process-local monotonic clock samples the current activity and publishes a separate small view projection. Flush on meaningful transitions and periodically while engaged. The clock stops at visibility, navigation, idle, media pause and break boundaries.
2. Stage lifecycle is ready, opening, running, stopping, then ready or finished. Pause and interruption preserve in-progress work. The controller acquires its action guard before awaiting an adapter and validates identity before storing results or navigating. Strict deadlines cut off accounting precisely and a pending review transaction can settle after the cutoff.
3. Review snapshots remain eligibility-scoped and use the existing submit/undo path. Freeze presentation during transition. Track actual committed card IDs and use real queue exhaustion to close the block. Defer unanswered cards by leaving scheduler state untouched.
4. Apply stage filters through session-scoped Scroll Mode data without altering preferences. Reuse native reader checkpoints and use source identity and playback generation for media. A missing checkpoint capability requires an explicit fallback.
5. Use the existing DAQE order with explicit allocations over eligible pending stages and immutable past blocks. Reallocate from remaining active seconds at safe boundaries. Whole-session depletion wins when both deadlines coincide.
6. Present policy selection alongside existing customization and use unobtrusive global controls. Guided boundary status persists without repeated interruptions. Recovery never autoplays a source.
7. Preserve the existing local storage key. Older data receives advisory timing and is restored paused. Session summaries keep actual block outcomes. Event IDs for lifecycle are deterministic and remain separate from scheduler evidence. Block outcomes travel in the canonical session completion payload, which preserves the event schema and avoids classifying timed outcomes as mastery signals.

## Risks / Trade-offs

An abrupt process termination can lose time since the last checkpoint. The clock does not bridge unexplained sleep or offline intervals. Asynchronous surface mutations need independent ownership checks. Embedded players and restricted browser runtimes can lack a safe automatic checkpoint, which must be reported as a capability limitation. Native platform playback and lifecycle behavior require device QA in addition to shared integration tests.
