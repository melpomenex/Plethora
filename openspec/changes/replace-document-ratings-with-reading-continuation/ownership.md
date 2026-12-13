# Requirement ownership at the continuation cutover

Compared the capability and requirement headings in the active proposals listed in [verification](verification.md) with the 14 deltas at 5da18935. Five direct matches required reconciliation. The rules below apply to the whole-document portion of each requirement. Retain graded entities, manual flows, storage constraints and diagnostics in their existing owners.

| Earlier proposal | Requirement | Effective owner and resolution |
|---|---|---|
| scope-rating-orbs-to-queue | document-rating / Document Review and Navigation | reading-continuation owns ungraded decisions. Origin controls advancement |
| audit-rating-and-training-ux | document-rating / Document Review and Navigation | reading-continuation owns accessible controls and visible dates |
| update-scroll-mode-reading | document-rating / Document Review and Navigation | reading-continuation owns the host action and one advance |
| surface-per-item-stats | document-rating / Tracking Reading Time | reading-evidence owns idle clipping and deduplication |
| add-selectable-strict-manual-queue-ordering | scroll-mode-queue-order / Scroll Mode Launch in Queue Order | reading-offer-order owns automatic slots. Strict manual retains ordering and spends no turn |

## Semantic overlaps across different headings

| Superseded whole-document behavior | Effective rule |
|---|---|
| fix-fsrs-queue-scheduling / FSRS-Based Queue Scheduling, Cross-Platform Queue Parity and Queue Performance at Scale | Eligibility precedes selection. Compare equal phase, scope, membership, seen IDs, tickets and time across clients. Index release time and paginate only after selection |
| fix-issue-6-scheduling-and-learning-workflows / memory-urgency-ranking and video-extract-review-lifecycle | No urgency score or parent review. Extract lifecycle remains independent |
| fix-reviewer-state-and-bulk-operations / Scroll Mode store reconciliation | Committed reading decisions drive refresh |
| fix-scheduling-and-item-identity-integrity / interval modifier and suspension | Inert legacy export. Dedicated suspension and dismissal are separate |
| add-latex-rendering-and-duration-aware-scheduling / Duration-aware safety cap | Coverage cannot cap a whole-document date |
| clarify-document-rotation-and-new-item-scheduling / Configured document revisit interval | Plain reading preserves dates. Standard revisit is an explicit Pick. Continue uses tomorrow unless already gated |
| FSRS-7 production, adaptive ranking, load management, review UX and composition proposals | Preserve quotas, independent scheduler behavior and filters. No subsequent ranking pass or automatic date adjustment for document winners |
| Priority, browse, playlist, source-jump, trail and session proposals | Explicit priority affects the Priority lane. Preserve source access, stable active identity and strict ordering |
| Reader, playback and learning activity proposals | Anchors, active time and observed coverage remain separate from intent |
| Sync and snapshot proposals | reading-continuation-storage requires per-owner admission and a local-only cursor. A different transport cannot waive the fence |

The detailed proposal list and retained responsibilities are in the coordination table. Recheck the overlap set before archive. In particular, a historic task description is never authorization to reintroduce document grades.
