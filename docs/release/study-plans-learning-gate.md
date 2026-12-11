# Study Plans visual tutoring and mixed review: release gate

This is the release gate for the Study Plans tutoring work, not a declaration of
parity with LearnHarness or qualification of the rest of Plethora.

## Product scope

The in-plan path checks supported prerequisites, asks for a prediction and
reasoning, explains the idea, and tests unassisted transfer. It recommends a
fresh practice round, the next supported prerequisite, or returning to the
lesson. Actual check evidence schedules device-local review in Plan Home and the
plan editor. Later, an explicit review session brings back different due ideas
with fresh, open-response scenarios that do not disclose the target topic before
submission. A supported delayed answer widens the interval; a gap or uncertain
result comes back sooner. None of this writes formal grades or marks a topic
complete. It does not invoke a provider in the background or synchronize these
device-local schedules. Exact normalized repeats and verbatim cues are rejected;
semantic novelty and judgment quality still depend on the model.

The plan graph supports explicit prerequisite discovery for the current topic.
It suggests links between existing topics, using current linked excerpts for
library-backed plans. For privacy and relevance, candidates in those plans
must be backed only by the eligible documents in that request. A learner can
review, keep or remove each link; accepted links augment the original graph and
starting-point routes on this device. An edited plan revision or stale source
invalidates the affected link. No curriculum mutation or sync is involved.
Cloud graph suggestions ask once for their separate topic-shortlist disclosure.
Starting-point checks and mixed review reuse the same tutoring approval for a
matching model configuration, endpoint, and request budget.

## Close before announcing support

| Gate | Acceptance evidence |
| --- | --- |
| Learning flow | Repeat the golden path on a draft and published plan: wrong rationale, repaired reasoning, new variation, and an uncued review after time advances. Record a mixed two-concept run, retry and resume. |
| Adaptive graph | Suggest and keep a supported link; check the graph and start-point route after reopen, then remove it and repeat. Reject cycles, duplicate links and stale or private sources. |
| Source and privacy | Start with eligible fixture sources; change or delete a source, mark it local-only or AI-excluded, and revoke remote permission. Verify no denied request leaves the device. Keep formal grades and existing learner progress intact. |
| Model qualification | Run a fixed, synthetic math/physics and prose set using one supported local and one configured remote route. Verify admissible quotes, unhinted scenarios, reasonable feedback, output-limit errors, offline, cold start, cancellation, and retry. Do not qualify providers or model modes that were not run. |
| Packaging and upgrades | Test the release artifact from an older install with an existing library (back up first), including restart after an interrupted lesson/review, persistence of drafts and schedules, and rollback. Smoke launch/quit on the desktop targets being released. |
| Physical mobile | On Android and iOS, check system Back/Escape-equivalent, focus, real keyboard, reduced-height landscape, rotation, large text, safe areas, resume from background, and source drawer dismissal. A phone-sized browser pass is not a native-device qualification. |
| Accessibility, performance, locales | Check keyboard and screen-reader navigation and focus, editor/queue responsiveness with a large library, and handbook and translated review labels. Run focused tests and compare the complete release suite against its known baseline at the release commit. |

Also consult the existing cross-feature [AI readiness blockers](../ai-learning-readiness/release-blockers.md)
and the Study Plans end-to-end OpenSpec gate. This checklist does not make those
other checks pass.

## Remaining parity, not required to ship this scope

The newer in-plan flow supports goal-to-existing-topic matching, a guided
detour for a source-backed misconception, and private learner-curated claim
and reasoning notes. Learners can explicitly reuse notes in later lessons or,
after opting in, from another plan that authorizes the same verified source.
They can start independent open-answer practice from a selected graph topic.
Optional confidence informs feedback but does not set grades. Step questions
have separate on-device histories and never receive hidden answer keys.

Standalone teaching can now draft a short ordered route from a free-form goal,
including optional pasted material. Learners preview it, revise unfinished
steps without discarding completed work, and compare their practice with a
reference answer. Pasted passages are checked for literal quotes, not verified
against the library; standalone practice uses self-checks, not formal grading.
None of this mutates an existing Study Plan.

An opt-in local reasoning graph grows from successful, source-backed checks,
using the recorded premise and supporting proposition. Links trace back to
verified evidence. This is not autonomous semantic graph discovery, inference
of new facts, or syncing; cross-plan reuse is separately controlled and
requires compatible current sources.

Linux composer dictation uses PipeWire and the bundled local Whisper runtime
with a compatible installed model. Check capability in the packaged app,
transcription on synthetic audio, and an actual microphone on an end-user
system before claiming device coverage. Do not substitute a cloud service
when local capture or the requested model is unavailable.

## Current checkout evidence (2026-12-11)

- Delayed review and adaptive evidence unit cases, lesson components, and
  Settings handbook rendering: 33 tests passed. Strict OpenSpec, TypeScript,
  and the canonical docs validator passed.
- Final browser suite: 10 checks for delayed scheduling and resumption,
  interleaving without disclosure, same-provider approval with changed source
  privacy, one bounded correction, published lesson entry, and dialog focus
  and Back ordering. Earlier full adaptive browser coverage also passed at
  320/360/390 px, including simulated keyboard and touch rotation.
- Direct local smoke using LFM3-VL on synthetic mechanics and economics:
  both problems returned literal supporting quotes without verbatim topic
  cues; the grader distinguished a supported explanation from a misconception
  and selected valid submitted evidence in both cases. This is a narrow local
  provider spot check, not full model qualification.
- No physical Android device was attached. No paid/remote live calls were
  made. Full release-commit suite, production distributions, and migration/
  restore on a realistic backed-up library remain unqualified.
- Local package smoke: opened a previous synthetic draft on packed WebKitGTK,
  generated and graded a due mixed-review item through mock Ollama streaming,
  and quit cleanly. The same bundle also launched and quit in isolated Wayland.
  The local AppImage is for testing, not the optimized distribution build.
- Extra UI finding: the existing draft editor header can let the title collide
  with the action row at a desktop width when all draft actions are present.
  This was outside the Mixed review dialog; verify and fix it before claiming
  the full editor layout is clean.

### Adaptive graph follow-up
- 33 focused graph, adaptation, and review unit tests; 15 in-app handbook
  tests; 22 focused browser checks. TypeScript and strict OpenSpec passed.
- A browser regression uses the exact `meta/muse-ember-1.1:free` model ID
  with a mock OpenRouter transport: approval once in a lesson, reload, then
  generate and grade mixed review without a second disclosure. A failed
  durable write now leaves the approval usable until quit and tells the learner
  it could not be saved.
- Linux test AppImage built, launched in isolation, and installed with a
  rollback. From the native bundle, a synthetic plan generated a suggestion
  with a loopback mock, kept it, showed it as the next starting-point check,
  and quit cleanly. No live remote model calls, physical mobile, or
  cross-device sync testing.

### Tutoring workflow follow-up
- The interrupted Linux build finished and the checksum-verified AppImage was
  installed locally with a rollback copy. The smoke test opened a matched
  lesson from a private goal, answered a step-scoped question using a loopback
  mock, and quit cleanly without opening the user's library.
- All nine resumed browser acceptance checks passed for private goal entry,
  grounded detours and bypass, independent practice and source changes,
  and side-question isolation. Focused reasoning-memory tests exercised
  verified source reuse and explicit model approval.
- No physical mobile, real microphone, live remote provider, cross-device
  sync, or production release qualification is implied by this test build.

### Final tutoring expansion
- 52 focused unit and handbook tests and two browser acceptance checks passed.
  The latter cover accepting and revising a free-form route without losing
  completed work, and opt-in graph growth from a supported check, including
  removal and zero extra model calls for capture.
- The final AppImage built successfully, launched in an isolated profile, and
  was installed locally with its previous binary preserved for rollback.
- Bundled CPU Whisper transcribed a synthetic WAV with the installed English
  model and no network. Native UI automation opened the package but did not
  complete its dictation capability check. A real microphone recording
  through the packaged app remains unverified.
