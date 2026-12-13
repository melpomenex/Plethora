## Context

[Source audit and experiments](investigation.md), [reader audit](reader-audit.md) and [persistence audit](persistence-audit.md) underpin this decision. The three independent reviews challenged the initial four-turn design on short sessions, permanent skip demotion and concurrent phase merging. The resulting default is **Resume → Fair → Priority (RFP)** with next-day continuation. The numbered rules here and [verification contract](verification.md) define the algorithms referenced by the deltas.

## Goals / Non-Goals

Schedule attention to an unfinished whole document. Preserve first-class reading of sources, extraction, topic interleaving, manual control and independent graded entities. Never derive grades, comprehension, urgency, effort or learning from the act of stopping. No card algorithm, review parameters, extract schedule, AI dependency, user-configured fairness weight or new deadline subsystem. The unit of fairness is a document offer. A chapter with its own document ID is a unit. A chapter anchor alone is not.

## Decisions

### 1. Calendar and state

Two pure reducers (Rust and TypeScript) consume identical normalized inputs. Inject now as UTC integer epoch milliseconds, current device IANA zone, calendar conversion table/version, monotonic active timer, versioned rows and scope. No ambient clock, locale collation or random number in the reducer. Validate Gregorian YYYY-MM-DD (0001–9999), checked addition and target ≥ local today. Reject impossible input and overflow without advancing. For new dates store chosen date, action zone and resolved instant G at first valid local instant of that day. Earlier instant on folds, first valid instant after a midnight gap, reject explicitly picked wholly missing dates, advance relative results to next existing day. Today is already eligible. Compare instants inclusive. Travel, replay and timezone updates never reinterpret G. Show actual local availability and original zone/date when they differ. Use original precision for legacy instants (ceil fractional milliseconds for comparisons). An instant later today is waiting, never overdue. Show day labels by local calendar difference, never divide elapsed time by 24 hours. Re-evaluate on foreground, clock/zone correction, change receipt and earliest boundary. Detect backward jumps against last observed wall time, display clock warning and recompute from supplied clock. Offline a wrong clock can give wrong availability.

Version 2 per canonical (owner, document ID, generation) has independent registers for done, archived, dismissed, dedicated suspension, participation, priority, intent and position. Honor deletion and existing hard source exclusions. Park explicitly via archive, preserve low-priority library categorization as a filter only. Intent contains nullable gate G, provenance, optional pending resume token, nullable skip-through boundary S (exclusive), priority-return boundary Q (exclusive). Store ticket T, consumption receipts, content revision and evidence separately. Time comparisons treat null as minus infinity. Transient state includes UI origin, current typed ID, operation in flight, loader revision, preview and seen IDs. Persist phase and recoverable active session locally. No derived score.

```text
waiting --clock reaches max(G,S)--> available --automatic display--> available, new T
available --Continue / Skip / future Pick--> waiting
available --Pick Today--> available (already seen in this session)
any live --Done / archive / dismiss / suspend / opt out--> excluded
excluded --clear corresponding reason--> recompute all gates
manual open / close / scroll / extract / media end --> unchanged intent
```

### 2. Actions

The following is complete for document rotation. Apply only to live targets. Validate identity, expected register heads and action before issuing a new local write. On a genuine schedule action checkpoint the current format anchor and outstanding observed ranges if attached to a reader. A menu edit outside a reader leaves position untouched. No schedule action manufactures elapsed time.

```text
tomorrow = start(localDay(now)+1)
arm(g,source) = (G=g, source=source, resume=operationKey, S=null, Q=null)
Continue:
  require active membership (filters need not match)
  if G > now: arm(G, existing provenance)     # even later today
  else: arm(tomorrow, Continue)
Pick(date): arm(start(date), Manual)
Skip:
  require active membership
  keep G and provenance, clear resume, S=tomorrow, Q=start(localDay(now)+7)
Done: done=true
Restore reading: done=false
Archive, Dismiss, Suspend, Remove from queue: set corresponding exclusion
Unarchive, Undismiss, Unsuspend, Add to queue: clear only corresponding exclusion
Priority(p): set explicit integer p in [0,100]
Open, natural end, pause, tab switch, lock, crash, navigation: no decision
Undo(receipt): apply section 5
```

Continue while an explicit future gate exists preserves that exact gate and its manual precedence. Choosing a date explicitly replaces it, including Today. Skip suppresses through the local day across restarts, then restores Fair access, with normal priority seven calendar days from the skip, earlier if explicitly rearmed. Another Skip restarts both boundaries. No stacking. An unanswered display never resets Q. During demotion the fallback can still offer it first if all candidates are demoted. Explain that exception in the skip help. Date editing while inactive leaves exclusions intact. Done and restoration preserve intent, including an unconsumed token and any future gate. Restoration after an expired gate permits selection immediately if otherwise allowed. No automatic reactivation on opening, even at 0% position.

Postpone menu opens Pick. Fixed +N shifts from the later of local today and the local date of G. Advance −N from G clamps to today, absent G uses today. Absolute picker shortcuts are from today. Spread across N future days assigns today + 1 + (index mod N) in canonical ID order, N positive, after displaying the exact per-row plan. All are explicit Pick operations with checked dates. Smart and automatic recovery skip document targets, preserving other algorithms. Postpone All requires a separately confirmed fixed document shift, otherwise exclude and count them. No untyped fallback, implicit parent shift, Forget reset or stale automatic plan. Bulk is one dispatch, deduplicated per typed canonical ID, each row atomic, with its own failure or undo receipt. Restore from legacy Forget snapshots only in migration.

### 3. Offer selection

For new dedicated schedule APIs key everything by owner and typed generation. Require documentary source kind, current permission and live membership before activation. A lifecycle toggle explicitly names the affected flag. Treat an old suspended-as-dismissed record as one dismissal reason with Undismiss available under its historical Unsuspend label. New Suspend has its own bit. Display all blocking reasons in details with individual restore actions. Past activity, estimated progress, low importance and missing memory are never reasons. Keep Done, Skipped and Needs review discoverable through library filters. Preserve existing default collection membership including unassigned legacy rows. Report Ready as eligible before sessionSeen, Available later as active waiting, and Needs review separately. In counts and forecasts use max(G,S), never a projected assignment to a slot. New Only requires no prior confirmed activation, manual reading activity or historical review record, and no scheduled gate. Selecting All can list waiting rows for manual access.

One phase per installation, owner and stable scope, initially R. Scope key is canonical serialized membership definition (sorted unique collection IDs or distinct all/default sentinel, saved queue identity and normalized filter predicates including search, source, tags and exclusions, with object keys and unordered sets sorted by unsigned UTF-8 bytes). Exclude page, sort, session ID, now and changing result IDs. Reuse across auto surfaces and restarts. Do not sync or silently evict these counters. Tickets are shared across scopes. Persist only local scoped keys under the owner's privacy boundary.

T is a globally comparable (logical clock, actor, sequence) tuple. Use unsigned 64-bit integers serialized as decimal strings and compared numerically with BigInt on web, actor and ID as unsigned UTF-8 bytes, canonical UUID spelling where applicable. Advance clock above every locally seen clock for admissions, actions and displays. Imported additions get fresh tickets in canonical ID order regardless of source dates. Never sort null tickets first after bootstrap. Priority p uses explicit clamped slider including zero, else positive slider, else positive legacy rating 1..5 mapped to 10/30/50/70/90, else 50. Round nonnegative legacy numerics half up before use, invalid fields missing. No propagation of grades, population drift or tag scores into p.

```text
eligible(d):
  return live and participating and !done and !archived and !dismissed
     and !suspended and allowedSource and matchesScope and !needsRepair
     and G <= now and S <= now and id not in sessionSeen
choose(rows,phase):
  F = eligible rows
  P = rows in F with Q <= now
  R = rows in P with winning token and no receipt consuming that token
  if phase==R and R nonempty: return min(R, (G,tokenKey,id))
  if phase!=F and P nonempty: return min(P, (-p,T,id))
  return min(F,(T,id)) or empty
on automatic document slot:
  snapshot = projection after membership filters, before limit or sampling
  proposal = choose(snapshot, localPhase)
  if empty: return no document, leave phase alone
  prepare content without side effects
  validate scope, winner, version, eligibility and phase before revealing
  if stale: discard and retry from fresh snapshot
  on foreground readable activation commit once by activation ID:
    T = fresh(); consume observed token if present, whatever the lane
    add typed ID to sessionSeen; phase = successor in R,F,P,R
    persist active ID and receipt; publish invalidation
```

TokenKey is the arming operation's tuple. Priority fallback never blocks a Fair-only pool. A token is a single invitation, never an exclusive reservation. Preview simulates these updates on a copy. No mutation for lists, initial hydration, failed loads, prefetch, manual opens, jumping back or reopening the current slot. Count activation when the foreground renderer reports usable content, prior to input. Use one local serialized activation lease per owner across tabs/windows with revision guard, release on success, error or owner loss. Keep staged content hidden until validation. If acknowledgement persistence fails freeze progression, retain pending activation ID for retry and show a recoverable error. A crash before durable acknowledgement can repeat a glimpse. A receipt is evidence of activation only. For a load failure mark unavailable locally for this session, provide Retry, continue with other rows and report failures separately. Never auto-dismiss a broken source.

Preserve outer composition, hard filters, per-type percentages, timeboxes, playlists and independent RSS, card, extract and video-extract positions. Every slot backed by a whole document, including a podcast wrapper, uses its canonical source identity and gate. Resolve duplicate wrappers once. Freeze typed non-document slots and current item, select automatic document IDs lazily from full matching pool, never feed winners through jitter, variety or recommender again. Exhausted document slots follow existing allowed type top-up, otherwise end. Never displace a visible card on refresh. Stop at the existing session limit or user stop, use a rolling preview of at most ten, never extend to clear debt. Seen spans the current run through restoration, ends on explicit new run or finish. Today permits a new run, never a loop. Manual list and strict-manual traversal preserve their order and do not spend turns. Filter their automatic next navigation by eligibility and seen. A deliberate tap, history, direct search, study plan link or Resume last open may bypass date, with date visible and unchanged. No auto-follow from a manual open into a blocked row.

**Bound.** In a stable scope with a continuously selectable target and k smaller (T,id) keys across the entire library, including hidden and future rows, each Fair turn selects it or moves a predecessor behind it. Fresh admissions cannot precede it. Non-Fair picks and other scopes can only remove predecessors under those assumptions. Within 3(k+1) committed automatic document slots on one device it is offered. For d fixed devices with serialized fully shared tickets, nᵢ turns give at least Σ floor(nᵢ/3) Fair turns, so 3k+2d+1 suffices. This holds even with infinite causally later inflow. There is no uniform bound for all future arrivals if capacity is exceeded. At 100k and ten slots/day the conservative one-device bound can be 30,000 days. No wall-time, completion or deadline guarantee. Restart proof after finite offline merges. Unbounded delayed older admissions, endless device or scope churn, zero quota, exclusion, broken sources, preempted activation and strict manual ordering can starve. Counting sessions of length one with a reset cursor would starve. Merging counters modulo three also failed in simulation.

**Cost.** Build compact metadata only, filter before heapify. Keep indexed heaps for future max(G,S), Q release, Fair, Priority and Resume, with ID handles. O(n) space and heap build per active scope, O(log n) update amortized, O(1) peek, O(b log n) speculative removals with reversible index journal for b≤10. On m boundary changes use the cheaper of O(m log n) and O(n) rebuild. Arbitrary filter changes can require O(n) plus predicate cost. Release inactive heap caches, retain durable cursor. No repeated full document hydration. Worker on web, background Rust projection on native. Rebuild on version gap.


### 4. Interaction and evidence

Use one host-owned strip in the viewer or Scroll shell, including embedded PDF/EPUB, phone and media mini-controls. Visible Continue later with “Available tomorrow · Change” (or preserved date), Skip for now, Done reading. No did-you-read step. Show Change even without a prior date. Pick Today, Tomorrow, +3, +7, Custom or existing Standard revisit (validated 1–365, default 7, combine equal choices). Preview exact result, commit on preset tap or custom confirmation. Confirm replacement of a later date via clearly labeled target, no extra modal. Report “Skipped today · Lower priority until [date]” with explanation that importance stays saved and Fair can offer it tomorrow. For repeated unwanted material expose Pick date and Suspend alongside Undo. Explain an automatic pick on demand as Continue where you left off, Waiting its turn or Your priority according to actual selected pool.

Keep the primary action reachable without long press. Allow responsive secondary menu, safe areas, 44 CSS px touch targets, semantic buttons, tab order, visible focus, Enter/Space activation, Escape cancel, polite status and accessible persistent Undo in recent actions. No interception of text selection, number grades, media keys, volume scrolling or assistive tech. Preserve priority popup and existing search target for Standard revisit. Show date and priority independently. No grade haptics, review celebrations or progress claims. Disable double activation. On commit announce receipt with Undo, advance exactly once in a session for Continue, Skip, Done or confirmed reader date. In standalone return to originating list or leave reader open if no origin. Inline library date edit stays put. Undo after advancement does not remove the current item or rewind attention. Offer manual Reopen. Maintain separate last-open resume with anchor even immediately after interruption.

Single evidence owner per session/source, using existing renderer positions and listening epochs. Checkpoint on settled navigation, every five seconds of active change, explicit action, pause, visibility loss and best-effort close. Crash restores last durable checkpoint. Validate owner epoch and monotonically increasing sample number to reject stale cleanup. Keep strongest anchor plus fallbacks. Show degraded resume and retain last good anchor if exact capture impossible. Retry failed writes before action acknowledgement. A content revision change preserves old evidence separately. Relocate by unique matching quote and context or explicit mapping, else prompt for a new location. Layout changes alone preserve revision.

* PDF page plus normalized viewport and rotation-independent page coordinates, reflow text anchor when available. EPUB spine/CFI plus quote. Article or transcript stable block and Unicode scalar range plus prefix/suffix and scroll fallback. For unmappable content report position only. Never convert a percentage to claimed coverage.
* Estimate visual time via monotonic ticks ≤5 s apart while visible, focused, unlocked and within 60 s of deliberate input (or existing configured idle timeout). Clip at timeout, stop on blur, discard longer unobserved gaps. Never backfill. Offer optional “Still reading” to restart sampling on a stationary proof, no required prompt. For exposure union only the intersection of visible regions across consecutive valid samples with ≥1 s settled visibility in the same revision. Exclude jumps, scrolling and unstable layouts. Partition PDF into fixed 100×100 normalized cells per page, count fully visible cells only. For text union mapped half-open source ranges. A long proof may be undercounted. This cannot affect scheduling.
* Media stores edition, part and millisecond offset with global fallback. Close segments at seek, stall, speed change, owner change, pause or end. Count confirmed continuous playing ticks including background audio, never a seek gap. Require matching part, positive delta and no discontinuity, observed advance ≤ rate × monotonic delta + 250 ms, with ticks ≤5 s apart. Credit up to min(observed advance, rate × elapsed) source ms rounded down, divide by rate for wall ms rounded down. Discard unverifiable gaps. Union played ranges per revision and part. Repeated ranges add observed time only. Two minutes at 2× yield up to four minutes of coverage.
* Dedupe events by owner/session/sequence, union overlapping UTC activity windows per document for total active time, retain modality breakdown and uncertainty for clock skew. Keep legacy aggregates as baseline, never sum overlapping wrapper and queue estimates. New coverage is measure(union after) minus measure(union before). Unknown denominator remains unknown. No automatic Done, promotion, grade or inferred comprehension.

### 5. Storage, conflicts and undo

Add indexed SQLite companion tables and IndexedDB stores at next schema versions for continuation projections, operation log, receipts, local scopes, pending dependencies, evidence ranges and migration checkpoints. Index owner/generation, activation ID, operation ID and release instant. Use one typed command family for reads, decisions, activations, evidence and undo. Keep scheduling out of full-document updates. Legacy next_reading_date is a read-only compatibility projection of G, never S. No whole-row rollback. Store original legacy data separately.

```text
submit(owner, typedId, generation, schema=2, requestId, expectedHeads, action, checkpoint):
  begin serialized local transaction
  if receipt exists: return stored result for identical canonical payload else reject reuse
  require owner, capability, live generation, supported action and observed field heads
  allocate unique (actor,sequence), Lamport key and causal context
  reduce; store operation, projection, position, evidence, receipt with before image
  enqueue permitted sync delta in same commit; include local cursor only in local tables
  commit then notify observers and navigate once by receipt ID
```

Use a stable random installation actor (new on clone/restore), gap-free persisted per-owner sequence for replicated operations and separate local IDs for private state. Use exact observed per-document operation sets encoded as actor sequence intervals, including holes, for causality. Each field receives its own writes. Merge by union of immutable operations, reject same ID with different bytes. Retain maxima for each register by removing a write only when another write to that field observed it. No wall-clock arbitration. Missing ancestors or parent wait durably, request snapshot on persistent gaps. Persist snapshots with causal summaries, consumed tokens, before images and idempotency records. Allow compaction only after replica acknowledgement or fenced retirement, preserving duplicate recognition, conflicts and undo data. Until then cost grows with events. Never replicate local paths or private content outside existing ownership rules.

Concurrent maxima resolve as follows, ties by greatest operation tuple. A flag excluding a row wins over clearing that flag. For intent classify by last command (Pick, Skip, Continue), with Continue inheriting Pick class only for a preserved manual date. Choose Pick class over Skip over ordinary Continue, later G within class, then later S, then tuple. Null boundaries sort first in ascending comparisons. A Continue preserving a manual gate retains manual class. A Skip concurrent with a winning date still imposes its S and Q by componentwise maximum over maximal Skip writes and suppresses the resume token. A later causal Pick supersedes these. Surface conflicts with both dates/actions and a new explicit resolution observing all heads. If all maximal writes are compensations, resolve using the restored classification and the compensation key. Priority and same-revision position choose greatest key, keep alternative position available, never choose furthest. Evidence unions. Deletion fences the generation. Ticket takes greatest admission/display key. A display consumes only the exact observed token, even if delivered late. Concurrent displays can both be real, move to max ticket, each local cursor advances once. Never recompute a remote decision using arrival time. The [causal experiment](experiments/causal_check.py) shows why discarding losing maxima can yield three winners across 12 permutations.

Undo is a replicated compensating write to only the touched decision fields. Require the target sole current head for each, matching generation, exact receipt and no unresolved competitors. Reject stale, already undone or conflicting targets visibly. Restore the before value (including null, source, flags, S and Q) without reversing real display consumption, phase, anchor, activity or later unrelated work. Preserve original token identity if still unconsumed. Retain pre-action head references. Undo concurrent with a real new decision loses on that field to the non-undo maximal write, disclose conflict. Concurrent identical compensations coalesce by value for display. Never undo a whole sync snapshot. For activation, history navigation and evidence there is no schedule inverse. Offer undo for each successful user mutation including bulk rows across restart and on upgraded synced replicas. Keep receipts for the lifetime of that generation.

### 6. Worked decisions

* A lunch break on page three of a textbook arms tomorrow even if no region settled. At phase R with no older pending return the book opens there. Another Continue tomorrow again targets the following day. An hour on one proof gives the same decision.
* An article skimmed for 30 seconds can be assigned Friday. Opening Wednesday and stopping preserves Friday. Today explicitly replaces it. Done removes the article, keeps the highlighted passage and independent extract, Restore clears only Done.
* A researcher imports 10,000 papers. With A waiting to resume at T=8, B low at T=1, C highest at T=6, R,F,P yield A,B,C when all are available and others rank later. Skipping B moves no date, its offer already moved its ticket. Tomorrow it can win Fair, never repeatedly take the oldest slot ahead of untouched papers.
* Twenty uninterrupted audiobook minutes at 1.5× cover at most thirty source minutes. Seek backward and replay five minutes without adding those ranges twice. A phone lock may continue playback, never the schedule.
* For an exam, Pick Today, raise priority and open directly from the study plan to ensure access. No guarantee of automatic delivery before an exam. After four weeks away keep dates and cursor, show up to ten suggestions, no backlog rewrite. Manual Resume remains available even if the last activation crashed.

## Risks / Trade-offs

- Low discovery under overload → scope filters, priority, manual access, Fair turns and monitoring of censored waits.
- An interruption consumes a scarce offer → persist last-open location separately and never require an activity threshold.
- Remote duplicate display and clock skew → explain conflicts, keep dates and merge evidence conservatively. Offline clients cannot honor unknown operations.
- Migration, metadata and history growth → staged projections, bounded previews and acknowledged snapshot compaction. No new cloud dependency. Validate actual latency independently.
- Calendar and seven-day choices lack user evidence → run the comparison in verification.md before general rollout.

## Migration Plan

1. Deploy readers and negotiated continuation-v2 capability to server, desktop, mobile and web before writes. Enforce owner epoch on push, pull, bootstrap, recovery, legacy routes and archives. Extend server allowlists, encrypted envelope, journal and Rust decoding together. Stop unsupported old clients with upgrade notice before accepting v2 writes. Preserve unsent data. Existing local-only web uses transactional IndexedDB and versioned export/import, no assumed web relay.
2. Snapshot raw rows, legacy outboxes and history with checksums. Drain compatible queued operations against pre-cutover revision. For mixed accounts obtain account epoch and canonical snapshot under a short write barrier before activation. Offline preactivation devices stay legacy locally until upgrade. Reconcile unsent independent card and non-schedule edits through upgraded adapters. Quarantine stale schedule/flag edits for explicit comparison, never replay legacy rows into migrated state. If server cannot fence writers, defer activation for that account. Local-only libraries can activate offline. Attach later via explicit reconciliation.
3. Stage deterministic chunks by generation with restart cursor and unique migration key. One canonical seed per account. Keep null new in-queue items eligible. Preserve valid RFC3339 instants, SQLite UTC timestamps and civil dates (snapshot zone, displayed in preview). Preserve all existing exclusions and explicit completion records. Never guess from 100%, elapsed time, grades, low priority or DNF. Ambiguous null with prior scheduling evidence, malformed dates or unknown lifecycle enter visible Needs review with counts, source access, repair date/Today and bulk preview. Preserve raw inputs. Corrupt cursors reset to R with warning, corrupt tickets re-admit at tail. Index initial tickets by canonical ID, clock zero and increasing sequence. No fabricated offers or tokens.
4. Verify counts, identity mapping, checksum of non-schedule data and before/after eligible diff. Show upgrade summary, deferred repairs, unchanged dates and new actions. Refuse unexplained mass releases. Atomically flip read generation after validation, rescan concurrent edits before flip. Keep legacy memory including fast stability, modifiers, intervals, streaks, grades and history inert and exportable. Create/import date and ticket together, retain explicit dates on segmentation, keep alias merges and duplicate imports idempotent. Direct versioned restore uses same generation and head set, imported copies get fresh identity.
5. Before activation discard staging on rollback. After activation disable new writes, preserve epoch, export the operation log and use a compatible read-only viewer or forward fix. Restore snapshot only in isolation with verified log replay and reconciliation before rejoining. A legacy downgrade cannot encode suppression, causal heads or Done and must never resume writing to the live library.

See [coordination and gates](verification.md) for conflicting proposals, regression cases and rollout criteria.
