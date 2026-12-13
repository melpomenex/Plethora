# What deserves the next reading opportunity?

## Baseline at 5da18935

Read with the [writer inventory](persistence-audit.md) and [reader and evidence inventory](reader-audit.md). Those tables identify the integration and exclusion points for the tasks, including browser gaps, secondary writers, automation, imports and non-live code. Inspection establishes reachability by source, not observed runtime frequency.

* DocumentViewer:6003 and QueueScrollPage:4278 call src/api/algorithm.ts:231–241. Native commands/algorithm.rs:375–490 instantiates EngagingScheduler afresh. Despite FSRS-6 comments, algorithms/engaging_scheduler.rs:136,161–280 uses create_fsrs7, fractional elapsed days, retention 0.9 and no input fast trace. Random serendipity scales by [0.3,0.8), novelty below three reviews by 1−0.2×novelty, Good/Easy below five by 1−0.15×variety. Clamp product to [0.25,2], floor at three hours before day rounding, minimum one day except Again. The engagement modifier even feeds the signed consecutive field. Separate scoring, history and smart-start methods are not proof that every queue uses them.
* Native rate_document at :261–366 uses incremental_scheduler.rs:42–64,113–167, grade-specific starting times, consecutive bonuses/penalties, cap and rounding. Both commands can cap long-content Good/Easy at 1/2/4 days below 25/50/75% estimated duration (:56–92), then apply document modifier and update memory, repetitions and activity. Neither uses the browser priority multiplier. MCP tools.rs:1182–1266 goes directly through document_scheduler.rs:57–151, FSRS-7 fractional prediction with optional fast stability and rounded 1–3650 day defaults. Extract review shares this module. Do not delete it. scheduleDocuments at src/api/algorithm.ts:253 is a wrapper without a matching registered schedule_documents command at this revision.
* Browser backend:3585–3655 aliases both ratings, applies FSRS-7, modifier, Hard ceiling (30/21/14/7 at thresholds 40/60/80), slider multiplier (1.5/1.2/1/.75/.5 through 20/40/60/80/above) and non-Again one-day floor, then elapsed milliseconds. The actual code at :639–681 matters more than the comments. A high slider can already help order, so shortening dates privileges it twice and still cannot distinguish a favorite from today's intention.
* models/document.rs:36–60 carries slider, flags and optional instant. src/api/queue.ts:120–195,337 exposes multiple paths. commands/queue.rs:126–179,439–484,605–687,955–1127,1254 includes population signals, due evidence, weighted selection, UTC day boundary logic, deterministic document-only sorting and playlist mixing. Browser backend:2933–3221 branches on ordering mode. QueueScrollPage:1849–1940,1972–2241 composes against quotas and applies combined order or strict order. Native algorithms/queue_selector.rs:119–172 buckets due, new and future, then compares score, date and typed identity. Browser get_due_documents_only at :3026–3079 filters dismissal and collection only in strict mode, excludes the last five viewed unless over 24 hours overdue and sorts by slider then date on the ordinary path. Native commands/algorithm.rs:213–248 additionally logs a grade and a positional delta after the schedule commit. Neither difference is acceptable as a source of v2 activity. Replacing just the first sort leaves downstream truncation and mixing free to erase fairness. Use src/utils/queueManualOrder.ts:6–20 for importance readback, preserve priority-vector diagnostics separately.

## External evidence and limits

The versioned comparison is to desktop SuperMemo. It does not extrapolate features to every product carrying that name.

* The [SuperMemo 17 glossary](https://www.super-memory.org/archive/help17/g.htm) distinguishes the A-Factor of a memory item from the multiplier for a topic's next interval. The [17 reading guide](https://www.super-memory.org/archive/help17/read.htm) describes returning to partial articles via read points, extracting independently and letting the normal learning cycle schedule further reading. At a constant factor of two, a three-day interval would grow to six in the simple model. This illustrative arithmetic omits overrides and rounding. The [FAQ](https://www.super-memory.org/help/faq/read.htm) describes using length to suggest an import factor. Plethora lacks a reason to make a long book progressively less available.
* [17 element parameters](https://www.super-memory.org/archive/help17/elparam.htm) expose dates, intervals and a relative priority position (smaller percentile is stronger). [16 priority queue](https://www.super-memory.org/archive/help16/priority.htm) discusses displacement of older interests, priority bias and randomization. Relative standing can shift as material enters. The reviewed material does not establish a universal time-based aging rate or guaranteed service for every topic. Task deadline functions are insufficient evidence of automatic topic deadlines.
* In the [17 guide, scheduling and overload sections](https://www.super-memory.org/archive/help17/read.htm), changing the date usually adjusts the interval without recording a repetition. Executing one leaves history and sets the interval. At the Next repetition stage even the reschedule command can complete it. Subset operations, adjustable topic mix, randomized order and next-day auto-postponement of outstanding work protect important material at scale. Done can discard the text while preserving extracts or delete a childless article. Plethora retains sources, separates date changes from evidence, never silently shifts the backlog and supplies a deterministic service bound. SuperMemo offers richer deliberate pacing, collection triage and expert tuning. No human comparison establishes superior learning, usability or throughput.
* [Altmann and Trafton](https://gregtrafton.com/papers/task_interruption.pdf) found task resumption benefits from cues. [Leroy and Glomb](https://pubsonline.informs.org/doi/10.1287/orsc.2017.1184) studied attention residue and plans to resume unfinished work. These support testing a visible return point, voluntary stopping and no forced mid-page switches. Neither establishes a next-day optimum. A [reading diary study](https://journals.sagepub.com/doi/10.1080/1086296X.2010.503552) reports variation by day and mixed activities. Model irregular use and avoid treating app-open time as reading.
* [Interleaved weighted round robin](https://www.jstage.jst.go.jp/article/transcom/advpub_2021ITI0001/_article/-char/en) motivates spacing service opportunities instead of long bursts. Here the unit is one offer of arbitrary duration, pools overlap and proofs below use only ticket order. Aging by wait time could rescue low priorities but would need a rate, reorder on clock ticks and reward repeatedly skipped old dates. Pure lotteries offer variety without a finite worst case. Bounded previews limit visible work without dropping the unserved tail. Undo, progressive disclosure and language around eligibility are design hypotheses to test.

## Experiments

From experiments/ run `python3 compare.py > /tmp/reading.csv && cmp results.csv /tmp/reading.csv`, `python3 fair_check.py`, and the parity commands below. Standard library only. [All rows](experiments/results.csv) include negative results. [Source](experiments/compare.py) uses seed 731 reset per trial, 90 days starting day zero, one session per active day, distinct offers within it and equal unit capacity. No learning model.

Policy | Behavior
---|---
A | Tomorrow then descending priority with FIFO tickets within ties
B | Same selector, 1,2,4,7,7… after successful passes using an ideal intent oracle
C | Same selector, productive pass resets, three deliberate date-free deferrals wait 1,2,4 days. Skip never advances backoff
old | A with every fourth turn oldest date then ID, durable counter
D | A with every fourth turn oldest admission or presentation ticket
E0 | Resume/Fair/Priority with ordinary next-day skips
E4 | Resume/Priority/Fair/Priority with seven-day loss of boost after Skip
E | Resume/Fair/Priority with that bounded loss of boost

Each row uses the same reader rule. Document 0 is urgent at 100, others drawn uniformly from 10,30,50,70,90 unless saturated. First four need 20 passes each, others three. IDs 6 mod 13 always skip, then IDs 3 mod 11 defer three times before each pass. E treats deliberate date-free deferral as Continue later. Skips wait until tomorrow in all runs. E and E4 keep Fair access while temporarily withholding Priority and Resume. Repeated skips restart the window. A single extra intentional date with read-ahead every odd day in ahead keeps pushing document 0 four days out until complete. That simplified pass models protection of a future gate. Cases and capacities (documents/offers per day) are one 1/1, books 10/3, student 100/6, research 10k/20, casual 100/3 missing roughly 60% of days, active 1k/60, break 1k/8 absent days 8–35, skips 100/5 skipping all high too, inflow 100/8 adding 30 daily, saturated 1k/4 all high, ahead and devices 100/4, scale 100k/10. Devices alternate durable cursors with merged state and inject a simultaneous cached duplicate every fifth day. The 18 extra views are recorded separately with one logical response. This stress assumption illustrates unavoidable duplicates, not a network simulation.

Metric | Interpretation
---|---
gap90, finish0, finished | nearest-rank p90 days between observed automatic offers on already-started first four, zero-based finish day of urgent work and total completions. Missing pairs or censored finish use a dash. Gaps omit never-returned work
high90, low90, unseen | p90 days to first offer (high ≥70), unseen censored at day 90 minus birth, plus raw never offered count. These are lower bounds under censoring
repeatSkips, overrides, nonTomorrow | skipped offers after first encounter, explicit deferrals plus manual date edits as intervention proxy, and non-final automatic waits deviating from tomorrow excluding skips. No inference about perceived predictability or actual corrections
churn, recovery, duplicates | mean replacements in top ten Priority candidates after +1 to rotating candidate, unique offers on first day back and injected extra views. Churn excludes other lanes and natural eligibility changes

Policy | Student finished / unseen | Student high / low p90 | Skips repeat | Research finished / unseen | Saturated finished
---|---:|---:|---:|---:|---:
A | 34 / 60 | 23 / 90 | 431 | 1 / 8219 | 0
B | 32 / 60 | 15 / 90 | 431 | 0 / 8214 | 0
C | 34 / 60 | 23 / 90 | 431 | 1 / 8219 | 0
old | 34 / 43 | 36 / 90 | 430 | 1 / 8621 | 0
D | 38 / 0 | 34 / 41 | 327 | 1 / 8219 | 0
E0 | 83 / 0 | 32 / 36 | 197 | 147 / 8812 | 23
E4 | 91 / 0 | 26 / 41 | 232 | 88 / 8663 | 13
E | 91 / 0 | 31 / 35 | 194 | 147 / 8812 | 23

B frees early discovery slots but left the lone book at 15 passes while every other policy finished on day 19. C reduced date-free deferrals in books (51 to 27) at the price of 18 unexpected waits. The old-date policy repeated 402 skips in research. D cures that monopoly but offers little continuity among equal-priority imports. E spends discovery capacity following through. The week without a boost improved student completions over E0 with minimal extra state. Permanent demotion could bury a skipped paper for decades. One week is a provisional, understandable ceiling, not a fitted optimum. E4 buys faster high-priority discovery but loses ground on neglected work and repeated skips. E favors both continued work and deterministic access over maximizing distinct exposures. Even E has 8,812 unseen papers, worse student high latency than A, 83 vs 9 student interventions due partly to reaching more deferrers, and only 58 vs A's 99 completions under inflow. Casual E finished 10 vs A's 15. All offered eight after the break with no debt surge. These are conditional trade-offs, not universal dominance.

The deliberately simple full-sort Python harness ran 90 days at 100k in [8.284 seconds for E](experiments/timings.txt) including input generation and perturbation. It measures neither mobile latency nor storage. The [bound checks](experiments/fair_check.py) verified 40 small worst-case allocations and reproduced zero fair service in 300 synchronized modulo-counter activations. These supplement the proof.

```sh
rustc -O lanes.rs -o /tmp/reading-lanes
/tmp/reading-lanes > /tmp/native-orders
node lanes.mjs > /tmp/web-orders
cmp /tmp/native-orders /tmp/web-orders
```

Two independent synthetic selectors agreed on 10,000 integer snapshots (SHA-256 318ba967c0d2aadc591f7c12449377c18c8d537332140acfe673ce486ca637ee). They exercise only pool selection, with unique tickets, gate ≤5 and resume ties resolved by ticket. Full application parity remains a release test.
