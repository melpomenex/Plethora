# Plethora User Handbook

**Your Complete Guide to Mastering Incremental Reading and Spaced Repetition**

---

## Table of Contents

1. [Introduction](#introduction)
2. [Getting Started](#getting-started)
3. [Document Management](#document-management)
4. [The Learning System](#the-learning-system)
5. [Deck Manager](#deck-manager)
6. [Review Process](#review-process)
7. [Queue Management](#queue-management)
8. [Language Learning](#language-learning)
9. [Study Plans & Guided Reading Trails](#study-plans--guided-reading-trails)
10. [Analytics & Progress Tracking](#analytics--progress-tracking)
11. [Sleep Tracking & Learning Insights](#sleep-tracking--learning-insights)
12. [Settings & Customization](#settings--customization)
   - [NotebookLM Integration](#notebooklm-integration)
   - [Health & Wearables Integration](#health--wearables-integration)
13. [Advanced Features](#advanced-features)
14. [Tips & Best Practices](#tips--best-practices)
15. [Troubleshooting](#troubleshooting)

---

## Introduction

### What is Plethora?

Plethora is a powerful learning application that combines two proven techniques:

**Incremental Reading** - Process large amounts of information in small, manageable chunks over time. Instead of reading articles cover-to-cover, you extract key points and gradually build understanding.

**Spaced Repetition** - Review material at scientifically-optimized intervals to maximize retention. FSRS-7 predicts when you're about to forget and schedules reviews just in time.

### Key Concepts

- **Documents**: Source materials (PDFs, EPUBs, articles, videos)
- **Extracts**: Key points or sections you've extracted from documents
- **Learning Items**: Flashcards or Q&A cards created from extracts
- **Queue**: Items scheduled for review, organized by priority
- **Reviews**: Sessions where you actively recall and rate your knowledge

---

## Getting Started

### First Launch

When you first launch Plethora, you'll see the **Dashboard** (**Today**) organized around seven primary learning destinations:

1. **Today** (`Dashboard`) - Your daily learning brief, personalized session launcher, active session runner, and continue-reading cards
2. **Library** (`Documents`) - Your documents, extracts, audiobooks, image registry, and imports
3. **Learn** (`Study Plans`) - Structured study plans, guided reading sessions, and language learning
4. **Review** (`Review`) - Spaced-repetition flashcards, reading queue, and scroll mode
5. **Discover** (`RSS`) - Smart feeds, podcasts, newsletters, and the built-in web browser
6. **Knowledge** (`Knowledge Sphere`) - Knowledge Atlas, 2D network graph, Ask, and NotebookLM
7. **Insights** (`Learning Insights`) - Learning insights, competency progress, and analytics

### Today Workspace & Personalized Learning Sessions

On the **Dashboard**, **Start learning** ranks a session locally and opens the first activity. Use **Customize session** to choose Balanced, Free Exploration, Memory Retention, Exam Prep, Deep Study, or Custom. The session budget covers the whole session. Each activity has its own allocation, which you can adjust from **Session options**. If one activity finishes early, the remaining plan can use the freed time.

- **Flexible** keeps suggested times advisory. Free Exploration uses Flexible by default and starts in your priority queue.
- **Guided** shows remaining time. At an activity boundary you can keep going, extend, pause, or move to the next activity.
- **Strict** saves progress and moves on at the activity boundary. When the overall budget runs out, Strict saves the current activity and shows the session summary.

A timed review block counts ratings you commit. At the boundary, an in-flight rating can finish and an unanswered card stays due. The next incremental block can contain reading, extracts, or media from the queue, as available. Reading and playback resume through the source's saved position. Start podcast or audiobook playback from the session's own player to count intentional background listening.

The session clock counts visible reading and review until the inactivity threshold, or active session-owned playback. Pauses, breaks, idle time, and system sleep gaps are excluded. Active learning time is also tracked across standalone learning surfaces—including document readers, video, podcast, and audiobook players (with 2× video playback coverage and background audio support), Focus Timer, and extract or flashcard creation—and attributed to unified learning events without double-counting reviews performed inside a guided session. Use the compact session controls on other tabs to pause, return, or inspect upcoming work.

Every guided session is checkpointed locally to SQLite as it runs, preserving the session's configuration snapshot (preset, profile, and timing policy) as it existed when the session started. If the app closes unexpectedly, the Dashboard detects the interrupted session and offers to resume it without double-counting previously recorded activity. When a session ends, the completion summary displays total active learning time, break duration, completed activity counts, cards reviewed, and per-activity outcomes (such as *Material completed*, *Activity time reached*, *Session time reached*, *Ended by learner*, or *Skipped*), along with **View session details** and **View analytics** actions. Dismissing the summary never deletes the session from your history.

Find default duration, inactivity and per-profile timing under **Settings → Learning → Guided learning sessions**. Use **Why am I seeing this?** on the Dashboard to inspect the local recommendation. Learning goals and AI providers are optional.

### Initial Setup

1. **Choose a Theme** - Navigate to Settings → Appearance → Theme
   - 147 built-in themes available (26 modern, 121 legacy)
   - Try "Modern Dark" or "Material You" for a modern look

2. **Configure Review Settings** - Settings → Learning → Algorithm
   - **Algorithm**: FSRS-7 (production scheduler)
   - **Desired Retention**: 90% (default) - targets how well you want to remember
   - **Learn Per Day**: 20-50 items recommended for beginners

3. **Set Up Categories** - Settings → Categories
   - Create categories for different subjects (e.g., "Programming", "Science", "Languages")
   - Categories help organize and filter your learning materials

### Your First Document

Let's import your first document:

1. Click **Documents** in the sidebar
2. Click the **Import** button (top-right)
3. Choose your import method:
   - **Local File**: Select a PDF, EPUB, or text file
   - **URL**: Paste any web URL
   - **Arxiv**: Paste a research paper ID or URL
4. Wait for processing
   - If auto-segmentation is enabled in Settings, the document will be automatically split into extracts after import

---

### Recent changes in the reader and on desktop

- **Read from the Queue.** With the new document scheduler active, the default reading shortcuts are **Alt+1** Continue later, **Alt+2** Skip for now, **Alt+3** Done reading, **Alt+4** Available now, and **Alt+5** Change date. Change them under **Settings → Shortcuts**. The **Schedule** view refreshes after a reading action; Skip does not create a scheduled appointment. Flashcard grades still use their own controls.
- **Listen with Kokoro.** On supported desktop builds, choose **Kokoro-82M (Local)** under **Settings → Text to Speech**. The v1.0 catalog has 54 voices. Preview a voice before selecting it, then start **Read aloud** in the reader. Plethora uses the saved voice when speech starts, not simply when you open a document.
- **Use the browser edition where it fits.** Browser and desktop features differ. Open a local file through the browser’s file picker if an installed-app file or share action isn’t available. For a web import the browser cannot retrieve, try importing a local copy instead. Don’t assume that experimental browser workflows or native tools are available in your build.

---

## Document Management

### Import Formats

| Format | Description | Use Case |
|--------|-------------|----------|
| **PDF** | Portable Document Format | Research papers, ebooks, documentation |
| **EPUB** | Electronic Publication | Books, articles with reflowable text |
| **Markdown** | `.md` files | Technical documentation, notes |
| **HTML** | Web pages | Articles, blog posts |
| **Anki (.apkg)** | Anki deck package | Migrate from Anki |
| Legacy learning apps | ZIP exports | Migrate from compatible incremental-learning collections |
| **JSON (.json)** | Flashcard deck files | Import decks with scheduling data |
| **URL** | Any web link | Online articles, blogs |
| **Arxiv** | Academic papers | Research literature |
| **Screenshot** | Screen capture | Quick captures from any app |

### Importing Documents

#### Method 1: Local Files

1. Click **Documents** → **Import**
2. Select **Local File**
3. Navigate to your file and select it
4. Plethora will:
   - Extract text content
   - Calculate reading time and word count
   - Extract metadata (title, author, etc.)
   - If auto-segmentation is enabled (Settings → Documents → Auto-process on import), automatically split the document into extracts

#### Method 2: URL Import

1. Copy any web URL
2. Click **Documents** → **Import** → **URL**
3. Paste the URL
4. Click **Import**
5. Plethora fetches and processes the content

**Supported Sites:**
- News articles (most major sites)
- Blog posts
- Documentation pages
- Medium, Substack, etc.

#### Method 3: Arxiv Papers

1. Find an Arxiv paper (e.g., `https://arxiv.org/abs/2301.07041`)
2. Copy the URL or paper ID (`2301.07041`)
3. Click **Documents** → **Import** → **Arxiv**
4. Paste the URL or ID
5. Plethora downloads:
   - Full PDF
   - Abstract
   - Authors
   - Publication date
   - References

#### Method 4: JSON Deck Import

Import flashcard decks from JSON files that include scheduling data (intervals, ease factors, review history).

**Importing via the File Picker:**

1. Click **Documents** → **Import** → **JSON**
2. Select your `.json` deck file
3. Plethora creates a deck document and imports all cards, preserving:
   - Scheduling (intervals, ease factors, due dates)
   - Review history (repetitions, lapses, retention rate)
   - Card states (new, reviewing, or suspended)

**Importing via Drag and Drop:**

Drag a `.json` file directly onto the app window. If the file matches the expected deck format, it's imported automatically.

**JSON Deck Format:**

The file should be a flat object mapping question text to card data:

```json
{
  "What is the powerhouse of the cell?": {
    "answer": "The mitochondria.",
    "subject": "Biology",
    "deck_name": "Cell Biology",
    "ease_factor": 2.6,
    "interval_days": 7,
    "repetitions": 3,
    "due_at": "2026-04-20T12:00:00Z"
  }
}
```

**Notes:**
- Each `.json` file creates one deck. The deck name comes from the `deck_name` field.
- Imported cards use the Plethora Classic algorithm by default. You can switch algorithms after import.
- Dropping the same file twice won't create duplicates — existing cards are skipped.
- Cards marked `known_pile: true` are imported as suspended.

#### Ingestion Airlock & Chapter/H2 Pre-Chunking

When staging incoming browser clips or long documents in **Needs Review**, click **Airlock Triage** to route material before it floods your active queue:
- **`[1]` Active Course High-Priority (`P10`)**: Queues immediately for urgent study.
- **`[2]` Evergreen Low-Priority (`P65`)**: Schedules into normal incremental intake.
- **`[3]` Reference Only Vault (`P95`, Archived)**: Stores for reference/search without entering your due SRS queue.
- **`[C]` Pre-Chunk by Chapter / H2 Headings**: Splits Markdown (`## ` / `# `) or HTML (`<h2>` / `<h1>`) documents into ordered child sections that inherit the chosen tier priority.

**Example:** Importing a 3-section Markdown article (`## Consensus Basics`, `## Leader Election`, `## Log Replication`) with **Pre-Chunk by Chapter / H2 Headings** enabled and pressing `1` creates 3 titled sections at Priority 10.

### Document Viewer

Once imported, open any document to access:

**Viewer Features:**
- **Page Navigation**: Scroll through pages/sections
- **Zoom**: Adjust text size
- **Full Screen**: Distraction-free reading
- **Search**: Find text within document
- **Table of Contents**: Jump to sections (if available)

**Annotation Tools:**
1. **Highlight Text**: Select text → Choose highlight color
   - Yellow: Important concepts
   - Green: Examples
   - Blue: Definitions
   - Red: Critical points
   - Purple: Related topics

2. **Create Extract**: Select text → Click "Extract" button
   - Extract appears in Extracts tab
   - Can be converted to flashcard later

3. **Add Note**: Select text → Click "Note" button
   - Attach your thoughts/notes
   - Notes appear with extracts

4. **Docked Split Q&A / Cloze Creator (`Ctrl/Cmd + Shift + Q`)**:
   - Opens Q&A or Cloze creation side-by-side with the reader instead of blocking the passage.
   - Use **Insert Selection into Question** or **Insert Selection into Answer** to pull highlighted text directly into the active field.

5. **Priority Inheritance Chip & Chained Cloze (`C`)**:
   - The selection bar displays the document's inherited priority (`P<N>`). Hold `Shift` and scroll over the chip (`Shift+Wheel`) to nudge priority ±5%.
   - After creating an inline extract, `ArrowUp` / `ArrowDown` adjusts its priority for 4 seconds.
   - Click **[C] Cloze** to generate a chained cloze card in one keystroke without leaving the reader.

6. **Selection-Anchored Socratic Margin (`Ctrl/Cmd + J`) & Graceful AI Fallbacks**:
   - Highlight a passage and press `Ctrl/Cmd + J` (or click **⌘J Socratic**) to open an inline AI thread anchored to your quote.
   - Click **Convert Explanation to Extract** or **Convert to Flashcard** to save any AI explanation in one click.
   - If your local or remote LLM is offline or times out, **Graceful AI Fallback** preserves your quote and prompt and offers **Fallback to Manual Extract** or **Retry with Smaller Context (50%)**.

7. **Table, Math & Code Breakout View**:
   - Hover or focus any wide `<table>`, `.katex-display` equation, or `<pre><code>` block (in Markdown, EPUB, or Extracts) and click **Breakout View** to open an isolated `0.5x–3.0x` pan-and-zoom modal (`+`, `-`, `0` to reset, `Esc` to close).

8. **Subway Minimap**:
   - Toggle **Subway Map** in the Extracts sidebar to view document sections and extracts color-coded by mastery state.

### Document Organization

**Categories:**
- Assign each document to a category
- Filter documents by category
- Categories inherit to extracts and cards

**Tags:**
- Add custom tags to documents
- Use tags for cross-category organization
- Examples: `#urgent`, `#research`, `#tutorial`

**Search:**
- Full-text search across all documents
- Filter by category, tags, date range
- Sort by title, date, word count

---

## The Learning System

### Understanding FSRS-7

**FSRS-7** (Free Spaced Repetition Scheduler, version 7) is Plethora's production flashcard scheduler. It extends earlier FSRS versions with a **dual-trace** memory model:

1. **Dual-trace memory state**: Each card tracks two stability traces — a **slow trace** (`stability`) for long-horizon retention and a **fast trace** (`stability_fast`) for short-horizon recall dynamics. **Retrievability** is computed from a mixture of both traces, not from a single stability value alone.
2. **Fractional elapsed time**: Same-day and partial-day gaps between reviews are modeled precisely (not rounded to whole days), so intervals after short gaps are more accurate.
3. **34-parameter model**: Uses the FSRS-7 weight vector; the personal optimizer can fit these to your review history when you have enough data.
4. **Four-button ratings**: Again / Hard / Good / Easy (ratings 1–4) with preview intervals for each choice.

**Key Metrics:**
- **Stability** (slow trace): Long-horizon memory strength (higher = more stable)
- **Stability (fast)** (fast trace): Short-horizon recall dynamics paired with the slow trace
- **Difficulty**: How hard the item is for you (1–10 scale)
- **Retrievability**: Current probability of recall (0–100%), derived from the dual-trace model

### Understanding SM-18

**SM-18** is the previous-generation scheduler in the family. It represents a significant evolution over SM-2, introducing memory stability modeling and a data-driven approach to interval calculation.

SM-18:

1. **Models Forgetting Exponentially**: Uses the formula `R = 0.9^(t/S)` to calculate retrievability — the probability that you'll remember an item at time `t` given its stability `S`
2. **Tracks Difficulty Independently**: Maintains a difficulty value `D ∈ [0, 1]` for each item, updated using a trailing-average formula that becomes more responsive with each repetition
3. **Uses a 3D SInc Matrix**: Looks up the Stability Increase factor from a 21×21×21 matrix indexed by binned difficulty, stability, and retrievability — this is the core of SM-18's intelligence
4. **Handles Lapses Gracefully**: On failure, reduces stability by a factor of 0.87 (divided further by accumulated lapses) and resets the repetition counter, but preserves the difficulty estimate
5. **Computes Intervals from Stability**: Derives the next review interval from the desired retention target: `interval = S × ln(1-FI) / ln(0.9)`

**Key Metrics:**
- **Stability (S)**: How long a memory persists before decaying (measured in days)
- **Difficulty (D)**: A value from 0 (easiest) to 1 (hardest), updated via trailing-average blending after each review
- **Retrievability (R)**: Current recall probability, calculated as `0.9^(elapsed/S)`
- **SInc**: The Stability Increase factor looked up from the 9,261-entry matrix — how much stability grows after each successful review
- **Lapses**: Count of failures, which penalize future stability on subsequent lapses

### Understanding SM-20 and the Algorithm Arena

Plethora's **SM-20** option is an **Algorithm Arena** — an independent ensemble implementation that runs **five** spaced-repetition algorithms in parallel on every flashcard and blends their predictions into one schedule (distinct from a pure single-kernel SM-20 mode). The five competitors, with the default blend weights they start at:

| Slot | Model | Default weight | Learns how? |
|------|-------|---------------:|-------------|
| 1 | **SM-2** | 6% | Fixed |
| 2 | **SM-15** | 14% | Continuously, on every review |
| 3 | **SM-19** | 45% | Continuously, on every review |
| 4 | **SM-20** (the 35-parameter "M4" forgetting-curve kernel) | 25% | On-demand, via the Optimize button |
| 5 | **FSRS** | 10% | On-demand, via the Optimize button |

**How the blend works.** Each model independently produces a stability estimate for the card; the Arena takes a weighted average and derives the next interval from that. The weights are not fixed — they **adapt to you**. Every time you review a card whose previous review was at least a day ago, the Arena scores each model's *previous* prediction against what actually happened (you remembered or forgot) and nudges the weights toward whichever models have been predicting you best. No model is ever fully eliminated, so a slow starter can recover.

**Two ways it learns:**

1. **Automatically, on every review** — the SM-15 optimizer and SM-19 matrices update immediately, and the blend weights shift. This starts with your very first review. You can watch it in Settings → Learning: the **Arena weights** panel shows each model's current percentage and, once you have enough scored reviews, an **R-Metric** (how much better the blended prediction does than SM-19 alone).
2. **On-demand, when you click Optimize** — two of the five competitors (the SM-20 kernel and FSRS) can be fitted to your personal review history. These fits are gated behind a minimum amount of data (roughly several hundred day-spaced reviews) and a held-out validation check: a fit is only accepted if it genuinely beats the shipped defaults on reviews the fit hasn't seen. Until then the Optimize buttons report "Not enough review history yet" and those two models keep using their default parameters.

**Why it may say it hasn't started training.** Only reviews spaced at least **a day apart** carry signal — first reviews and same-day re-reviews tell the Arena nothing (every model correctly predicts you'll remember), so they don't count toward the scored total. If you have only a handful of cards, expect the Arena weights to stay near their defaults and the R-Metric to stay hidden until those cards start coming back at day-scale intervals. This is expected, not a bug.

**Key Metrics:**
- **Stability (S)**: Each model's estimate of how long the memory persists (days); the Arena blends these.
- **Difficulty (D)**: Each model's item-difficulty estimate.
- **Arena weights**: The live blend percentages per model, shown in Learning settings.
- **R-Metric**: Relative improvement of the blend over SM-19 alone, computed over a decaying window of your reviews.

**How SM-20 (Algorithm Arena) differs from FSRS-7:**
- FSRS-7 is the single production scheduler and the only option shown in Learning settings.
- SM-20 (Algorithm Arena) is a legacy experimental ensemble that pits five algorithms against each other and lets your own data pick the blend (whereas Pure SM-20 Mode runs only the M4 kernel directly). It remains in the codebase for research but is hidden from the scheduler picker.

#### Choosing a Memory Horizon after an SM-20 review

Under **Settings → Learning → Algorithm Arena → After each rating**, choose how much scheduling detail you want:

- **Keep the flow (recommended)** commits Arena's weighted pick immediately and moves to the next card. This is the default.
- **Show the Arena** pauses after an eligible rating and opens the **Memory Horizon**, with your answer still visible while the five models show where they would place the next review.

The same compact choice appears below the six SM-20 rating controls, so the next rating can use a different mode without leaving the review. Both modes run and train the same five collection models; this setting changes only whether you make the final interval choice. The decision step remains limited to normal SM-20 flashcard reviews; document reading, cram mode, other algorithms, and **Pure SM-20 Mode** keep their existing direct scheduling flow.

- **Arena Pick** is selected by default. It is the weighted recommendation and is usually the best choice when you want the Arena to decide.
- **SM-2, SM-15, SM-19, SM-20, and FSRS** let you deliberately follow one model's exact proposal for this review. Choosing one does not give that model extra voting weight; future weights continue to learn only from prediction accuracy.
- **Custom** accepts an amount and unit or a position on the logarithmic time lens. The displayed bounds protect against invalid schedules, and the exact due date updates before you confirm.
- **Why this interval** expands the proposals, current weights, and the Arena range. The range is the earliest-to-latest interval proposed by the five models, not an uncertainty or confidence interval.

Nothing is committed until you press **Schedule for …**. If the preview becomes stale or a save fails, the card remains in place with your grade and selection preserved so you can retry safely. **Back to rating** discards the pending grade and lets you choose again.

Keyboard controls while the Memory Horizon is open:

| Key | Action |
|-----|--------|
| `←` / `→` | Explore proposals in time order |
| `1`–`5` | Select SM-2, SM-15, SM-19, SM-20, or FSRS |
| `A` | Select Arena Pick |
| `M` | Select Custom |
| `Enter` or `Space` | Confirm the displayed schedule |
| `Escape` | Return to rating |

In hands-free audio review, Plethora automatically confirms Arena Pick so playback can continue, even when **Show the Arena** is selected for visual reviews. The review remains recoverable if that automatic commit fails.

### Document Reading Schedule (Incremental Reading)

Reading Continuation schedules when a whole document becomes eligible to return to the reading queue. It is a calendar-and-priority policy, not a memory model. Your chosen learning scheduler still handles flashcards and independently rated extracts. There is no document recall grade, FSRS stability update, or flashcard training event when you stop reading.

If the upgrade button is available, open **Queue → Reading Queue** and choose **Upgrade document scheduling**. Confirm the local backup, then open a new reading session. Libraries that have not been upgraded may still show the old document ratings. Once upgraded, open **Queue → Schedule** to see saved reading dates. You do not need to restart after a reading decision.

#### What the reader actions do

- **Continue later**: Saves your place when the reader can capture it and creates a resume invitation. If the document already has a future reading date, keep it. Otherwise use the start of tomorrow in the current time zone. This is a calendar day, not 24 hours from the click, and repeated use does not automatically lengthen the interval.
- **Skip for now**: Leaves the saved date and priority unchanged. It clears the current resume invitation and prevents automatic queue suggestions until the start of tomorrow. Until the start of day seven after the action, the document is also deprioritized in priority-based suggestions. It can still appear sooner in the fairness lane. Skip does not add an appointment to the Schedule.
- **Change date**: Replaces the existing date, clears skip and deprioritization, and creates a resume invitation. Choose today, tomorrow, three or seven days ahead, or a custom date when offered. Today removes a future hold immediately. Past dates are not accepted.
- **Done reading** / **Restore reading**: Keep the document in your library, but exclude it from automatic reading offers. Restoring reading clears the done flag without erasing the existing date or resume state.

#### Eligibility, time zones, and priority

A document must be active, in scope, available, and past both its scheduled date and any temporary skip hold before it can be offered automatically. Done, archived, dismissed, suspended, or removed material is excluded. Having the highest priority does not move a future document into a due-only queue. Opening an item from your library is not the same as taking an automatic queue suggestion.

A scheduled date has three parts: the chosen calendar day, its time zone, and the exact instant at which the item becomes eligible. The scheduler uses the first valid instant on that civil day, including across daylight-saving transitions. The calendar shows the saved date, not the temporary skip hold. A manual date that does not exist in the chosen time zone is rejected.

#### How automatic queue suggestions are ordered

For automatic document suggestions in Adaptive mode, the scheduler rotates through Resume, Fair, and Priority. These are turns in the document scheduler, not a promise that every third item in a mixed session will be a document.

- **Resume:** Prefer an eligible, unconsumed invitation that is not deprioritized. The earliest scheduled release wins, then the older invitation. If there is no such invitation, try Priority, then Fair.
- **Fair:** Offer the eligible document with the oldest service ticket, regardless of priority or the seven-day deprioritization. This gives low-priority documents a turn instead of letting them wait indefinitely.
- **Priority:** Offer the eligible document with the highest saved priority on the 0–100 scale. Break ties by the oldest service ticket, then by document ID. Temporarily deprioritized items do not compete in this lane, but if no item qualifies the scheduler falls back to Fair.

A service ticket tracks a document’s place in the rotation. Previewing candidates, preloading a reader, or failing to open a document does not spend a turn. When the suggested document is successfully opened in the active reader, the scheduler renews its ticket and advances the rotation. Any unused resume invitation on the chosen document is consumed, regardless of which lane selected it.

**Strict Manual** uses the saved 0–100 priority to order eligible items instead of rotating Resume, Fair, and Priority. Equal priorities are ordered by due date, then item type and ID. Filters and date eligibility still apply. **Strict Manual** does not change how a reading date or a flashcard interval is calculated.

#### Undo and a worked example

Undo restores the affected scheduling field if it has not since been changed. It does not rewind the reader position or erase a turn that was already recorded.

Example: on Monday, **Continue later** normally schedules Tuesday. If you had already chosen Friday, it stays Friday. **Skip for now** on Monday does not replace Friday with Tuesday; it only holds automatic queue suggestions for the rest of Monday and temporarily lowers their priority. To deliberately bring Friday forward, use **Change date** and select today.

#### The scheduling math

For a document, let `p_i` be its saved priority, `g_i` its scheduled release instant, `s_i` its temporary skip hold, `q_i` its temporary exclusion from priority-based selection, `T_i` its rotation ticket, and `r_i` its unused marker for returning to a document. Use negative infinity for an absent time. The rotation ticket and marker each sort lexicographically by logical clock, device identifier, then sequence number. They are not wall-clock timestamps.

Let `B_Z(d)` be the first instant on civil day `d` in time zone `Z`. For an action on local day `d_0`, Continue keeps `g_i` if it is in the future; otherwise it sets `g_i` to the start of the next day. Skip leaves `g_i` and priority unchanged, clears the marker, and sets the hold and exclusion as follows. Change date sets `g_i` to the selected day. Continue and Change date clear both temporary restrictions and create a new marker.

$$\mathrm{Continue}:\ g_i^{\prime}=\begin{cases}g_i & g_i>t\\ B_Z(d_0+1) & g_i\le t\end{cases}$$

$$\mathrm{Skip}:\ (s_i^{\prime},q_i^{\prime})=(B_Z(d_0+1),B_Z(d_0+7))$$

At time `t`, let `a_i(t)` be true if the document is active, live, allowed in this queue scope, has no unresolved repair, and has not been seen or marked failed for this run. Eligibility is the Boolean expression below. Reaching a date does not add priority points.

$$E_i(t)=a_i(t)\ \land\ \bigl[t\ge\max(g_i,s_i)\bigr]$$

$$P_i(t)=E_i(t)\ \land\ [t\ge q_i]$$

Choose the first nonempty eligible group shown for the current phase. Within that group take the smallest tuple in lexicographic order: compare the first element, then the second if tied, and so on. `i` is the document ID, the final tie-breaker.

| Group | Membership | Sort key, ascending |
| --- | --- | --- |
| Resume | Eligible, not temporarily excluded, marker unused | `(g_i, r_i, i)` |
| Fair | Eligible | `(T_i, i)` |
| Priority | Eligible, not temporarily excluded | `(-p_i, T_i, i)` |

| Phase | First nonempty group |
| --- | --- |
| R | Resume → Priority → Fair |
| F | Fair |
| P | Priority → Fair |

$$R\to F\to P\to R$$

A successful foreground activation advances the phase once and replaces the winner’s ticket with a fresh key. It also records the document as seen in this run and consumes any unused marker on the winner, even when Fair or Priority selected it. A new queue scope starts in R. Starting a new run in that same scope clears the seen list but does not reset its phase. Preview can simulate several choices without saving changes. Failed or stale activation spends no turn, and retrying an identical committed request returns the previous result rather than advancing again.

#### Reproduce a queue run

Example: now is Tuesday at 09:00. A has a due marker, B was skipped on Monday, C and D tie at 85, and E is not due until Thursday. For readability, the ticket column shows only the logical clock; the other components do not affect this example.

| Document | Priority | Ticket | Scheduled release | Skip hold ends | Excluded from priority until | Unused return marker |
| --- | --- | --- | --- | --- | --- | --- |
| A | 20 | 40 | Mon 00:00 | — | — | yes |
| B | 10 | 5 | — | Tue 00:00 | next Mon 00:00 | no |
| C | 85 | 30 | — | — | — | no |
| D | 85 | 20 | — | — | — | no |
| E | 100 | 1 | Thu 00:00 | — | — | no |

Starting in R, the four accepted choices are **A → B → D → C**. A wins Resume. B is eligible again on Tuesday and has the oldest ticket among the remaining documents, so Fair selects it even though it is still excluded from priority-based selection. D and C tie on priority; D has the older ticket and wins P. R then has no unused marker left, so it falls back to Priority and chooses C. E is never a candidate in this trace.

In **Strict Manual**, compare the following tuple instead of cycling stages. The minus sign sorts higher priorities first. A missing date is positive infinity for this sort, so it sorts last among equal priorities. This does not bypass eligibility or filters.

$$\bigl(-p_i,\operatorname{due}_i,\operatorname{type}_i,i\bigr)$$

### Rating System

During reviews, rate each item based on your recall:

| Rating | Label | Description | Typical Interval |
|--------|-------|-------------|------------------|
| **1** | Again | Complete blackout | ~10 minutes |
| **2** | Hard | Remembered with significant effort | 1-2 days |
| **3** | Good | Remembered with some thought | 5-7 days |
| **4** | Easy | Recall was effortless | 10-14 days |

**Preview Intervals:**
Before rating, Plethora shows you exactly when each card will appear next for all four rating options. Use this to optimize your schedule!

### Card Types

#### 1. Basic Flashcards
Simple front/back cards

**Front:** What is the capital of France?
**Back:** Paris

**Best for:** Facts, definitions, vocabulary

#### 2. Cloze Deletion
Fill-in-the-blank style

**Text:** The capital of {{France}} is Paris.

**Displays as:** The capital of _____ is Paris.

**Best for:** Contextual learning, relationships

#### 3. Q&A Cards
Question and answer pairs

**Q:** Explain the difference between TCP and UDP.
**A:** TCP is connection-oriented with guaranteed delivery; UDP is connectionless without guarantees.

**Best for:** Concepts, explanations

#### 4. Image Occlusion
Hide parts of an image (diagrams, charts)

**Best for:** Anatomy, maps, diagrams

**Manual authoring:** Hover an image in any document and click **Create image occlusion card** to open the occlusion editor. Draw a region by dragging across the image, then move it by dragging inside the region, resize it via the corner handles, relabel it in the region panel, or delete it (button or Delete key). You must have at least one region to save — saving is refused otherwise.

**AI proposals are correctable:** When the AI proposes occlusion regions, the editor opens pre-filled with them. Adjust, add or delete regions before saving; if the model returns unusable regions they are clamped to the image and the editor opens so you can draw them manually — a card with zero usable regions is never saved silently.

### Creating Cards

#### From Extracts

1. While reading, select important text
2. Click **Extract** to create an extract
3. In the **Extracts** tab, review your extracts
4. Click **Create Card** on any extract
5. Choose card type (Flashcard, Cloze, Q&A)
6. Edit the card content
7. Click **Save**

The card is now scheduled for review!

#### Manual Creation

1. Click **Queue** → **Add Item**
2. Choose card type
3. Enter front/back content
4. Select category
5. Click **Create**

#### AI-Powered Generation

If you have AI configured:

1. Select an extract or document section
2. Click **Generate Cards**
3. AI will create multiple cards automatically
4. Review and edit as needed
5. Save the best ones

---

## Deck Manager

The **Deck Manager** is a full-screen view for browsing, inspecting, and editing your flashcard decks and their cards. Open it from the **Deck Manager** button on the Review home page.

### Browsing Decks

- The left sidebar lists all your decks with card counts and due-today indicators.
- Click a deck to expand it — only one deck is expanded at a time.
- Tag filters for each deck are shown as small pills below the deck name.

### Card List

When a deck is expanded, its cards appear in a virtualized, scrollable list. Each card row shows:

- **State badge** — color-coded: blue (New), orange (Learning), green (Review), red (Relearning)
- **Question preview** — up to 80 characters
- **Due date** — relative label (Today, Tomorrow, 5d, overdue)
- **Difficulty** — 1–10 mini progress bar
- **Interval** — current review interval in days
- **Review count** — how many times the card has been reviewed
- **Leech indicator** — yellow warning icon for cards with 5+ lapses

### Sorting & Filtering

**Sort** cards by due date, state, difficulty, interval, review count, or lapses. Click a sort button again to toggle ascending/descending.

**Filter** by:
- **State** — New, Learning, Review, Relearning
- **Due status** — Due today, Overdue, Not due

**Search** by question text or tag name using the search bar at the top.

### Inline Card Editor

Click any card row to expand an inline editor beneath it:

- Edit **question**, **answer**, and **tags** directly — no modal needed.
- **Cloze cards** display the cloze text with highlighted deletion ranges.
- **Complex card types** (multiple-choice, image occlusion) show a read-only preview with an "Edit in Studio" link.
- **Suspend/Unsuspend** toggle with a single click.
- Changes are saved with **optimistic updates** — the UI updates instantly and rolls back if the save fails.

### Deck Statistics Panel

The right sidebar shows statistics for the expanded deck:

- **Due today** — count of cards due now
- **Retention rate** — estimated based on lapse ratio
- **Average difficulty** — across all cards in the deck
- **Leech count** — cards with 5+ lapses (click to filter to leeches only)
- **Maturity breakdown** — stacked bar showing New / Learning / Young / Mature card distribution
- **7-day forecast** — sparkline showing projected due counts for the next week
- **FSRS memory health** — average stability and difficulty with a color-coded health indicator

### Bulk Operations

Select multiple cards using the checkboxes, then use the bulk action toolbar:

- **Suspend / Unsuspend** — batch toggle suspension
- **Delete** — remove selected cards (with confirmation)
- **Retag** — add or remove tags across all selected cards at once

### Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `Escape` | Collapse inline editor, or collapse expanded deck |

---

## Review Process

### Starting a Review Session

1. Click **Review** in the sidebar
2. See cards due today (and upcoming)
3. Click **Start Review** to begin

### Review Interface

**Card Display:**
- Front of card shown (question or prompt)
- Press **Space** or click to reveal answer
- Answer appears below

**Mixed Review Sessions (Cards + Documents):**
- Review sessions can include **learning items** and **documents** that are due for reading.
- When a document appears, you can open it directly from the session card.
- On an upgraded library, use the reading controls for whole documents, not the flashcard rating buttons. Reading dates are tracked separately and do not train the flashcard scheduler.

**Rating Interface:**
After revealing answer, four rating buttons appear:

```
[Again] [Hard] [Good] [Easy]
  ~10m   ~2d    ~7d    ~14d
```

Each button shows the **next review date** - this is the **Preview Interval** feature!

**Recovery Actions (Review Queue Inspector):**
Use these when a learning item’s schedule needs a quick nudge:

- **Compress intervals**: Pull the next review closer (shorter interval).
- **Reschedule intelligently**: Move the item to “due now”.
- **Downgrade frequency**: Push the next review out (longer interval).

These actions apply to **learning items only** and update the schedule immediately.

### Keyboard Shortcuts (Review Mode)

| Key | Action |
|-----|--------|
| `Space` | Show answer |
| `1` | Rate "Again" |
| `2` | Rate "Hard" |
| `3` | Rate "Good" (recommended default) |
| `4` | Rate "Easy" |
| `Ctrl+Enter` | Show answer |
| `Ctrl+1/2/3/4` | Rate without showing answer |
| `Esc` | Pause/end session |
| `Ctrl+E` | Edit current card (not yet implemented) |
| `Ctrl+D` | Delete current card (also used globally for "Go to dashboard") |

### Session Management

**Review Session Features:**
- **Progress Bar**: Shows cards remaining
- **Time Tracking**: Shows session duration
- **Break Timer**: Optional breaks every N cards
- **Session Limits**: Set max cards or time per session

**Ending a Session:**
- Click **Finish** when done
- Or set a limit (Settings → Review → Session Limits)
- Unfinished cards remain due for next session

### Review Strategies

#### Daily Review Routine

1. **Morning Session** (15-30 min)
   - Review cards due overnight
   - Focus on harder items

2. **Evening Session** (15-30 min)
   - Review cards added during day
   - Create new cards from reading

#### Managing Backlog

If you have many cards due (>100):

1. **Focus on New Cards**: Limit review to 20-30/day
2. **Use Filters**: Review by category (don't overwhelm)
3. **Cram Sessions**: Weekend catch-up sessions
4. **Adjust Retention**: Temporarily lower to 85% (fewer reviews)

#### Dealing with "Again" Cards

Cards rated "Again" reappear quickly (10 min). Strategies:

- **Immediate Relearning**: Review again cards within same session
- **Separate Session**: Review again cards later in day
- **Understanding Issues**: If many agains, card may be poorly written

---

## Queue Management

### Understanding the Queue

The **Queue** contains all items scheduled for review, organized by:

- **Due Date**: Items due sooner appear first
- **Priority**: User-set priority (0-100)
- **Category**: Subject area
- **Card Type**: Flashcard, cloze, etc.

### Queue Views

#### Due View
Shows items due today and overdue, sorted by due time

#### Scheduled View
Shows all scheduled items, including future reviews

#### New View
Shows newly created cards not yet reviewed

#### Automatic postpone
In Learning Settings, enable **Auto-postpone on session start** to reschedule eligible overdue items when Plethora starts a new app session. It runs once per session, spreads items across the next 30 local calendar days, and shows a nonblocking summary. Review history and memory state are preserved; manual Postpone All remains available.

### Queue Operations

**Filtering:**
- By category (e.g., "Show only Programming")
- By card type (e.g., "Show only Cloze cards")
- By priority range (e.g., "Show priority 80+")

**Sorting:**
- Due date (default)
- Priority
- Difficulty
- Random (for variety)

**Bulk Actions:**
1. Select multiple items (checkboxes)
2. Choose action:
   - **Change Category**: Move to different category
   - **Set Priority**: Bulk update priority
   - **Suspend**: Temporarily hide from reviews
   - **Delete**: Remove permanently

### Reading Extracts

Extract rows in the queue open a dedicated **extract reader** — the extract's own text is the subject, not its source document. From the reader you can:

- Read the extract's full content (rich HTML when preserved, plain text otherwise)
- **Rate** it (Again / Hard / Good / Easy) — the queue updates immediately with the new schedule, no reload needed
- **Open source document** to jump back into the document viewer at the extract's highlighted card. If the source document can no longer be loaded, the button is disabled with an explanation
- **Ghost Context Peek (`Alt`-hold)**: Hold `Alt` (or click the context peek toggle) while reviewing an extract to preview surrounding paragraphs from the parent document without leaving the queue
- **End-of-Item Triage Bar**: At the bottom of an extract, use quick triage actions (`Keep`, `Postpone`, `Archive`) to dispose of finished or low-value passages

### Queue Session Modes, Hygiene & Mobile Ergonomics

- **Zen vs. Architect Density (`Ctrl/Cmd + \`)**: Toggle globally between **Zen** mode (clean reading/review surface with scheduling telemetry hidden) and **Architect** mode (full FSRS stability, difficulty, and interval telemetry visible).
- **Unified Session Header & Provenance Pill**: Switch between **Adaptive** and **Strict Manual** ordering directly from the session header, and click the provenance pill to jump to the item's source document.
- **Timebox Playlists & Completion Ring**: Launch bounded sessions (**15m**, **45m**, or **10m Commute**) from the Queue Scroll view and track progress with the 0–100% completion ring.
- **Triage Compost Sweep**: Open the Compost Sweep modal in Queue Scroll view to rapidly triage stale postponed items using `[J]`, `[K]`, `[L]`, and `[Backspace]`.
- **Inline Leech Refactor Wizard**: Flashcards with `4+` lapses automatically display a refactor banner offering **Split into Simpler Clozes**, **Rewrite via Local AI**, or **Demote to Reading Extract**.
- **Mobile Queue Ergonomics**: On phone layouts, use the **Commute Audio Queue** toggle, the one-handed **Bottom Thumb-Arc** dock (`Again`/`Hard`/`Good`/`Easy` and `Boost Priority (-10)`/`Defer (+10)`), and **double-tap any preview paragraph** to capture it straight to your Desktop Inbox.

### Priority System

Every document, extract, and card sits somewhere in a **single ranked list** — one queue, all element types together. Priority is that ranking. Setting priority on an item is telling Plethora *where in your collection it belongs*, not attaching a score to it.

**Priority is a position, not a label.**

This is the priority-queue model, and it is the reason the numbers behave the way they do. When you set an item to 70%, it moves to the point 70% of the way up your collection — above roughly 70% of everything you own, below the top 30%. Nothing else is renumbered; the item simply slots in.

Set priority 0-100 on any item:

- **90-100**: Above nearly everything else — the handful of things you want first
- **70-80**: Upper part of the collection
- **50-60**: Middle of the pack (the default for new material)
- **20-40**: Lower part — read it eventually
- **0-10**: Bottom of the queue — reference, archive, someday

**The 1–5 importance rating.** Some views also show a compact **1–5** importance rating next to an item. That number is just your 0–100% slider bucketed into five bands — **5 is the highest** (the 81–100% range), 1 is the lowest. So a document set to 100% that displays "priority 5" is showing the *top* of the scale, not fifth place. The 1–5 rating carries no information beyond the slider; the slider itself (and the live *Position X of N* readout) is always the source of truth.

**Your percentages move on their own, and that is correct.**

Because a percentage means "this far up the collection *right now*", it shifts as the collection around it changes. Import 500 new articles and rate half of them highly, and an untouched old document will show a lower percentage than it did last week — not because you demoted it, but because more material now sits above it. Its actual place in your reading order is unchanged relative to everything that was already there.

A fixed number would quietly lie to you here: "70" set in a 100-item collection and "70" set in a 10,000-item collection would claim to mean the same thing while describing completely different positions. The percentage tells you the truth about your collection as it stands today.

**Position X of N.**

Open the priority popup on any item and it shows its live rank underneath the slider — *Position 1* is the single most important element in your collection, *Position N* the least. Reopen it after a big import and you will see the position move. This readout is looked up fresh each time you open it.

**No two items share a place.**

Setting several items to the same percentage does not stack them at one point — each is placed just after the last, so the queue stays a strict order. Bulk-setting 200 documents to 60% arranges all 200 in the neighbourhood of 60%, in order, rather than creating a 200-way tie the queue has to break arbitrarily later.

**Priority Scheduling:**
Higher priority items are shown more frequently in mixed reviews. Priority governs *importance* — what you get to first when there is more material than time. It is separate from FSRS scheduling, which governs *timing* — when a given item is next due. A low-priority card that is badly overdue can still surface ahead of a high-priority one that was reviewed yesterday.

**Extracts inherit from their document.** A new extract starts at its source document's priority, and changing the document's priority carries down to extracts still sitting at the old value. Once you set an extract's priority by hand it stops inheriting and keeps its own place.

### Queue Ordering & Reordering Behavior

Understanding how the queue orders items and why positions change helps you optimize your study flow:

1. **FSRS Scheduling & Dynamic Priority Scoring**:
   - Adaptive queues can use memory parameters such as due date, interval, stability, and difficulty for recall items. Upgraded whole documents use Reading Continuation instead: first apply eligibility, then choose a document using the reading rotation. **Strict Manual** sorts eligible items by saved priority.
   - A flashcard review can change its memory estimates. A document reading decision updates reading intent or eligibility without creating a memory review.

2. **Weighted Selection Randomization**:
   - The review engine applies a subtle weighted-decay algorithm (`randomness = 0.3` by default) when pulling items from the backend. This keeps items with similar priorities near the top while introducing slight variety to avoid queue fatigue.

3. **State Synchronization**:
   - Performing queue-modifying actions (such as archiving a document, bulk-editing priority, or modifying tags) triggers a background refresh when returning to the queue view to keep your list aligned with backend database state.
   - Passive view changes or tab switches maintain stable local order without triggering unexpected re-shuffles.


### Neural Review ("Go neural")

Neural review is an optional, exploratory mode inspired by the *Learn : Go neural* concept. Instead of working through your priority queue in order, it builds a fresh review sequence by **spreading activation** from a single starting point — the item you're currently reading — and surfacing everything connected to it. It's the mode to reach for when you want to follow a thread through your collection rather than grind through what's due.

**How to use it.** While reading in Scroll Mode, click **Go neural** in the top bar. The session swaps over to a spreading-activation queue seeded at the current document, card, or extract; the position pill turns violet and reads "Neural review · N remaining." Click **Exit** to return to exactly where you were in your reading — neural review never mutates your priority queue or scheduling. When the queue runs low, it refills automatically from the element you just finished.

**Flashcards and extracts still require a rating to advance**, just as in normal Scroll Mode, so a neural session still contributes to scheduling. Documents advance freely.

**How it decides what's "related."** Activation spreads outward from the seed through five kinds of connections, in this order:

1. **Concept groups (tags).** Items sharing a tag with the seed are treated as concept peers. Tagging is therefore doubly useful: it groups items for search *and* feeds neural review. An untagged item has no concept peers.
2. **Inter-element references.** Explicit cross-reference links, when present.
3. **Descendants.** The seed's children in the knowledge tree — the extracts and cards within a document, the cards within an extract.
4. **Semantic similarity.** When you've indexed your collection for RAG (Settings → Embeddings & RAG → Index Collection), neural review also surfaces documents whose content is embedding-similar to the seed. More similar documents appear sooner. If you haven't indexed, this source simply stays quiet — the other four still work.
5. **Parent and siblings.** The seed's parent (the document an extract lives in) and its siblings (other extracts in the same document, other cards in the same extract, plus nearby documents).

Closer connections — a direct child, a near-identical document, a shared tag — surface earlier in the queue. When the first wave yields fewer than twenty items, activation expands outward through the newly-reached elements' neighbors until the queue is full or nothing further is reachable.

**Tips:**
- Tag items you want to explore together — the tag becomes a concept group neural review will follow.
- Index your collection to unlock semantic discovery; without it, neural review relies on tree structure and tags alone.
- Neural review is read-only with respect to your normal queue. Use it freely; nothing about your priority order or due dates changes.


### Smart Queues & Adaptive Ranking (DAQE)

Smart Queues in Plethora combine two complementary systems: **Saved Queues** (which filter *which* items belong in a study session) and **Adaptive Ranking** (powered by the Dynamic Adaptive Queue Engine, or **DAQE**, which computes the optimal *order* in which candidate items appear).

#### Saved Queues (Filtering & Scope)

Create custom focused queues by filtering your collection by category, element type, rating, or priority range:

**Example Queues:**
- "Today's Focus": Due cards from main category
- "Quick Review": Easy cards, priority < 50
- "Deep Dive": Hard cards from research category
- "Exam Prep": All cards in "Biology" category

**Creating a Saved Queue:**
1. In the **Queue** view, click the **Saved Queues** dropdown menu in the header (or click **Saved Queues** in the toolbar).
2. Click **New Queue...** (or click **Customize Session** and select **Save as New Queue**).
3. Set your desired filters (categories, tags, item types, priority thresholds, session duration).
4. Enter a name and save the queue.

**Switching and Managing Saved Queues:**
- Switch between saved queues instantly using the **Saved Queues** dropdown selector in the Queue header, the **Saved Queues** toolbar button, or the Command Palette (`Ctrl/Cmd+K` → search for your queue).
- Click **Manage Queues...** in the dropdown to rename queues, delete queues, or set your default queue.

---

Choose **Strict Manual** in **Settings → Smart Queues → Queue Ordering Mode** to order eligible items by their saved 0–100 priority. Equal priorities are ordered by due instant and then item type and ID. Saved Queue filters and Optimal Session composition still control which items can appear. Explicit priority zero is the lowest value. When automatic recovery is enabled, Strict Manual keeps up to 50 active items outstanding and protects priorities of 70 and above, even if that exceeds capacity.

#### Adaptive Ranking (Dynamic Adaptive Queue Engine)

While filters decide *membership* (what enters the session), Adaptive Ranking decides *order* (what you should read right now).

Instead of ranking items solely by overdue status or a static priority number, Adaptive Ranking evaluates candidate items in real time across memory urgency, alignment with your current learning goal, cognitive energy fit, topic interleaving, and past reading friction.

> [!IMPORTANT]
> **Adaptive Ranking governs order only, never scheduling.**
> Knobs and presets never change FSRS stability, difficulty, interval, retrievability, or due dates. The schedulers still determine *when* an item is due to return; Adaptive Ranking simply decides *which due item surfaces first* in your current sitting.

##### The 5-Term Composite Scoring Formula

On every queue re-sort, DAQE calculates a deterministic composite score $S(i)$ for each candidate item:

$$S(i) = w_{\text{srs}} \cdot R_{\text{srs}}(i) + w_{\text{goal}} \cdot M_{\text{relevance}}(i) + w_{\text{fit}} \cdot M_{\text{energy\_fit}}(i, K_{\text{energy}}) - w_{\text{interleave}} \cdot P_{\text{interleave}}(i, H_{\text{recent}}) - w_{\text{friction}} \cdot P_{\text{friction}}(i)$$

Every term is normalized to the unit interval $[0, 1]$ before its weight is applied, preventing any single factor from silently dominating:

1. **Memory Urgency ($R_{\text{srs}}$)** is $0.8T + 0.2P$, where $T$ is temporal urgency and $P$ is the Adaptive priority signal. Desktop DAQE uses the item's priority standing in the library when available and can fall back to its saved slider or legacy rating. Strict Manual uses the saved 0–100 value for presentation.
   - **Reading rotation** (documents and extracts) uses the due date. New items start at neutral urgency. Future items have zero temporal urgency.
   - **Recall** (flashcards) also considers the scheduler's estimated retrievability. For a due card, temporal urgency takes the higher of recall risk and overdue readiness.
   - Overdue readiness grows smoothly with elapsed days. Fourteen days is the curve's time constant. There is no cutoff at day 14.
2. **Goal Relevance ($M_{\text{relevance}}$)**:
   Measures topical alignment with your active **Session Goal** (e.g. *"Quantum Computing foundations & entanglement proofs"*). Evaluated in three tiers:
   - *Tier 1 (Measured)*: Continuous 0–1 score from a connected AI decision model (`evaluateScore`).
   - *Tier 2 (Estimated / Defaulted)*: Local lexical keyword match between the goal and item text when no decision model is active.
   - *Tier 3 (Tag Affinity)*: Tag-based relevance blend when no goal is specified.
   - Also absorbs *cluster promotion boosts* earned when you actively engage with related material in the same knowledge cluster. If no goal or signal exists, the term cleanly reports *Not measured* (0.0).
3. **Energy Fit ($M_{\text{energy\_fit}}$)**:
   Measures proximity between an item's cognitive complexity and your target energy level $K_{\text{energy}}$ ($1\text{--}5$):
   $$M_{\text{energy\_fit}} = 1 - \frac{|\text{ItemComplexity}(i) - K_{\text{energy}}|}{4}$$
   Item complexity is classified by the decision model (*Surface Skim* = 1, *Medium Analysis* = 3, *Deep Foundational* = 5) or defaulted deterministically by element type (Document = 4, Extract = 3, Flashcard = 2).
   *Fatigue Downshift*: If your reading velocity over the last 30 days falls below 40% of baseline (over $\ge 5$ sessions), DAQE automatically shifts the effective energy target downward to lighter material to prevent cognitive burnout.
4. **Topic Variety Penalty ($P_{\text{interleave}}$)**:
   Calculates topic and semantic similarity against the recent review history window ($H_{\text{recent}}$). Higher `interleavingDiversity` penalizes items sharing tags or concepts with items you just reviewed, encouraging interleaved practice. Items with no topic overlap incur zero penalty.
5. **Resistance Penalty ($P_{\text{friction}}$)**:
   Accrues resistance points from recorded interactions:
   - Repeated postponements (+0.10 each, capped at 4)
   - Rapid skips (+0.10 each, capped at 4)
   - Abandoned reviews (+0.15 each, capped at 3)
   - Idle dominance (idle dwell exceeding 50% of total time without interaction, contributing up to +0.35)
   Items you repeatedly avoid are gently demoted, surfacing keep-or-split opportunities. Unmeasured items incur zero penalty.

---

##### The Six Ranking Knobs

You can fine-tune every dimension of the ranking formula in **Settings → Smart Queues** or via the **Customize Session** modal:

| Knob | Range | Default | Purpose |
|---|---|---|---|
| **Memory urgency** (`srsDecayWeight`) | `0.00`–`1.00` | `0.40` | How strongly overdue and at-risk items are pulled to the top. |
| **Goal relevance** (`goalRelevance`) | `0.00`–`1.00` | `0.30` | How strongly items matching your active session goal are pulled forward. |
| **Energy target** (`energyTarget`) | `1`–`5` (integer) | `3` | Your target cognitive depth (1 = light skims, 5 = dense primary sources). |
| **Topic variety** (`interleavingDiversity`) | `0.00`–`1.00` | `0.20` | How strongly repeating topics are pushed down to promote variety. |
| **Pruning** (`pruningAggressiveness`) | `0.00`–`1.00` | `0.10` | How aggressively skipped and postponed items are penalized. |
| **Away timeout** (`afkIdleTimeoutMs`) | `15`–`120` s | `45` s | Inactivity threshold before dwell tracking pauses and marks time as idle. |

Every slider adjustment takes effect immediately without requiring an "Apply" button.

---

##### Curated Presets

Presets are pre-configured vectors of the six knobs. You can switch presets from the Queue toolbar dropdown or in Settings:

- **Deep Work Sprint**: Energy target `4`, Goal relevance `0.50`, Topic variety `0.10`. Tailored for focused study of dense primary sources with minimal topic switching.
- **Tired / Mobile Commute**: Energy target `2`, Memory urgency `0.20`, Topic variety `0.40`. Surfaces short, low-friction items and varied topics for commute reading or low-energy sessions.
- **Ruthless Triage**: Pruning `0.60`, Memory urgency `0.40`. Brings avoided and postponed items to the front, forcing a clear decision: keep, split into smaller extracts, or delete.
- **Balanced Discovery**: Memory urgency `0.35`, Goal relevance `0.25`, Topic variety `0.25`, Pruning `0.15`, Energy target `3`. An even-handed default balancing retention, goals, and variety.

*Attribution honesty*: The UI displays the preset name only when your knobs match its definition exactly. If you nudge a slider, the badge smoothly transitions to indicate custom settings.

---

##### Decision Models & Local-First Privacy

Choose a decision endpoint in **Settings → Smart Queues**. The Queue ranks locally first. A configured endpoint can refine reading difficulty for a bounded shortlist. It won’t replace your local goal match unless you separately enable document context for that exact endpoint and model for the current app session.

With document context enabled, Plethora sends your session goal, document title, and a few bounded excerpts selected from the original document, including passages matched to your goal. It does not send the file, highlights, notes, or card contents. AI-excluded documents are skipped. Local-only documents can only be considered by a model on this device. Off-device endpoints require a separate permission and HTTPS. Without usable evidence or when the model abstains, the local relevance score stays in place. This changes order, not due dates.

To set up the long-context model, choose **Laya Vega (long context)** and click **Download & start**. The first setup downloads about 1.84 GB of weights plus the runtime if needed. Downloads are verified and reused. Turn on document context separately. The server is local to this device and stops when Plethora quits.

For Laya 0.5’s reader-backed model, choose **My local model server**, point it at a loopback Laya server with the Vega weights and reader already installed, and enter `vega` as the model ID. The managed Laya preset still uses its smaller classic checkpoint.

---

##### Dwell Telemetry & The Adaptive Learning Loop

Plethora tracks **active dwell** rather than passive screen time:
- Inactivity beyond the configured timeout (e.g. 45 seconds) transitions tracking to `idle` and retroactively clamps out the idle block, preventing accidental window leaves from inflating your reading metrics.
- Accrues interaction evidence such as extracts created, scroll traversal depth, and exit actions (*extract-created*, *next-item*, *postpone*, *dismiss*, *re-prioritize*).

The background learning loop uses this telemetry to adapt without model fine-tuning:
- **Cluster Promotion**: Spending sustained active time ($\ge 1$ min) creating extracts or highlights promotes the item's collection and semantic topic cluster, surfacing related knowledge sooner.
- **Resistance Recommendations**: An item skipped $\ge 3$ times receives a **Split Candidate** suggestion (prompting you to break it down). An item with $>50\%$ idle time and no interaction receives an **Auto-Demote** recommendation. Both are user-facing suggestions; neither alters your items automatically.

---

##### Explainable Score Breakdown

No score in Plethora is a black box. In the Queue list or reader:
- Click the rank details or position badge on any item (or tap the row menu on mobile) to view **Why this position**.
- Displays the composite score $S(i)$ alongside each of the 5 terms and their signed weights.
- Each term displays an honest status badge:
  - **MEASURED**: Directly calculated from live telemetry or decision model evaluation.
  - **ESTIMATED**: Derived from deterministic heuristics (such as element type complexity).
  - **NOT MEASURED**: Input signal unavailable; cleanly contributed 0 without distorting the queue.
- If a fatigue downshift has occurred, the readout explicitly shows your effective energy target alongside the target you originally set.

---

##### Managing Session Goals

To set a temporary learning target for a study block:
1. Open the **Queue** and click **Customize Session** (or the sliders icon).
2. Enter your objective in the **Session Goal** input (up to 200 characters, e.g. *"Cardiovascular physiology & hemodynamics"*).
3. Alternatively, click one of your **Recent Goals** chips to re-apply a previous objective.
4. The queue re-orders instantly to pull topically relevant documents, extracts, and flashcards forward.

### Tag-Aware Scheduling (TAS)

Tag-Aware Scheduling adds semantic intelligence to the review queue.
When enabled in Settings, TAS applies two post-processing passes over
your due items without changing underlying SM-20/FSRS intervals:

- **Prerequisite Gating**: Blocks items whose tag prerequisites haven't
  reached the configured maturity threshold.  Foundational material is
  stabilized before advanced topics appear.
- **Interference Jitter**: Separates items sharing high-coherence tags
  by a minimum time window, reducing semantic interference during review.

TAS is **opt-in** and **non-destructive** — toggle it off at any time
to return to the default queue order.  Blocked or delayed items keep
their original due dates and intervals.

#### Enabling TAS

1. Open **Settings → Tag-Aware Scheduling**.
2. Toggle **Enable TAS** on.
3. Optionally enable/disable the **Interference** and **Prerequisites**
   subsystems independently.
4. Adjust each slider to your preference.

| Setting | Range | Default | Description |
|---|---|---|---|
| Minimum Separation | 0–24 h | 4 h | Hours between items sharing a high-coherence tag |
| Coherence Threshold | 0.50–1.00 | 0.75 | Only tags with coherence ≥ this are separated |
| Maturity Ratio | 0.50–1.00 | 0.70 | Fraction of items in a prerequisite tag that must be mature |

#### Setting Up Prerequisites

Tag prerequisites let you control the order in which topics surface:

1. Open **Tag Management** (from the media panel or library toolbar).
2. Click the **Prerequisites** button at the top.
3. Click a tag name to select it for editing.
4. In the editor panel, check the tags that must be learned **before**
   this tag's items can appear in the queue.
5. Click **Save Prerequisites**.

The **dependency graph** on the right visualizes relationships — arrows
point from prerequisite to dependent tag.  Circular dependencies are
detected and rejected at save time.

> **Note**: Tags are synced from your existing items automatically.
> If a tag doesn't appear, tag some items first, then reopen Tag
> Management — TAS will detect and register them.

#### Reading the Queue

When TAS is active, the queue header shows a **TAS Active** badge
with counts of ready and blocked items.

| Badge | Means |
|---|---|
| 🟡 "Waiting on `tag` maturity (45%)" | Blocked — a prerequisite tag is only 45% mature |
| 🔵 "Delayed to avoid interference with `tag`" | Delayed — an item sharing a high-coherence tag was recently scheduled |

#### Forcing Items

You can override TAS for individual items:

- Click the **Force show** link next to any blocked or delayed item
  to add it to the current review session immediately.
- The override is session-only — the item is re-evaluated against TAS
  rules in the next session.

#### How Coherence Is Computed

Coherence measures how semantically tight a tag's items are:

1. Use **Compute Semantic Graph** from the queue view.  This requires
   a configured embedding provider (OpenAI, Ollama, Cohere, OpenRouter).
2. Each item's title, content, and tags are sent to your chosen LLM
   provider and an embedding vector is stored.
3. After embedding, TAS automatically computes each tag's **centroid**
   (mean vector of all items with that tag) and **coherence** (average
   pairwise cosine similarity of those items).
4. Coherence values appear in Tag Management next to each tag.

Tags with no embeddings yet are treated as coherence = 0 — no
interference jitter is applied for those tags.

#### Tag Maturity

A tag is **mature** for an item when that item's SM-20/FSRS stability
meets or exceeds the tag's `maturityThreshold` (default 0.8).  The
overall maturity ratio is `matureCount / itemCount`.

- Progress bars in the Prerequisite Editor show each tag's current
  maturity ratio.
- Prerequisite gating uses the configured `maturityRatio` to decide
  whether a prerequisite tag is "satisfied" enough to unlock dependent
  tags for review.

#### Tips

- **Start with prerequisites only**. Keep interference jitter off until
  you've run the embedding pipeline and have coherence values.
- **Use granular tags**. `calculus.limits` → `calculus.derivatives` is
  more effective than one broad `calculus` tag.
- **Watch the block rate**. If many items sit blocked, lower the maturity
  ratio or simplify the prerequisite graph.
- **Force-show is your safety valve**. If TAS is too aggressive for a
  particular item, force-show it — no underlying scheduling data is harmed.

---

## Language Learning

Use Plethora to learn a language while you read, watch, and review. The language features work across documents, videos, the queue, and study plans: you build a **language profile**, peek at words as you encounter them, ask an **AI tutor** for help, practice with **shadowing, dictation, pronunciation, and writing**, and let **learner evidence** suggest what to work on next.

### Turning on Language Learning

1. Open **Settings → Language Learning** and enable **Language Learning**.
2. Open the **Language Learning** tab and create a **language profile**: choose your target language, your base language, and an estimated proficiency.
3. Configure an AI provider in Settings (cloud or local) — the tutor, translation, and writing modes need one. Speech modes (shadowing, dictation, pronunciation) additionally need a speech-recognition provider (for example Groq) and microphone permission.

Profiles drive everything below: the AI tutor adapts to your vocabulary, and dictionary peek tracks your knowledge state per word.

### Dictionary Peek

Select any word or phrase in a document, transcript, or video:

- The **Language Peek** popover shows the definition, translation, pronunciation, and (where available) a sentence example.
- **Memorize** sends the word to **Flashcard Studio** as a language draft.
- **Extract** saves it as a studying extract; **Replay** replays the original audio when an aligned recording exists.

### AI Tutor

The tutor is a conversational assistant that understands your level and the text you are studying.

**Starting a tutor session:**
- In a document: select a sentence, then choose **Tutor** (or **Explain**) from the selection menu.
- From the dictionary peek: tap **Explain** on the word.
- In a video: use the **Tutor** button on the current sentence.
- In the queue: video-extract clips show an **Ask tutor** chip.

**Modes:** Explain, Roleplay, Rewrite, Grammar, Pronunciation, Collocation, Translate, Minimal Pair, Conversation, Correction, and Practice. Every reply states how it was produced — **grounded** (from your source material), **generated**, or **general** — and which privacy path it used (local or cloud; cloud analysis requires your consent).

**Session history:** completed tutor responses are saved to a local **Tutor history** panel (the newest 50). From there you can **delete** an individual session, **clear all**, or **export** the history as a JSON file. Deleting or exporting only affects your local history — provider data is never modified.

**Cancelling & retrying:** stop an in-flight reply with **Cancel**; re-run the same request with **Retry**.

### Practice Modes

The **Practice** area (Language Learning tab) offers:

- **Shadowing** — repeat after native audio. The session uses the original audio clip from the text or video you were studying when one is available, and falls back to text-to-speech otherwise.
- **Dictation** — listen and type what you hear, using the same original-audio range.
- **Pronunciation** — compare your recording with the target pronunciation.
- **Writing** — write responses and get corrections.
- **Voice conversation** — chat out loud with the tutor.

Attempts appear under **Recent attempts** in the practice hub.

### Video & Media Alignment

In a video, each sentence gets its own control row: **Replay**, **Loop**, **Auto-Pause**, **Translate**, **Mine**, **Tutor**, and **Practice**. Replay prefers the **original audio** at the exact sentence position; if the recording is missing, stale, ambiguous, or low-confidence, it falls back to text-to-speech. **Mine** creates a flashcard draft that keeps the clip's **media range**, so the card remembers exactly where in the video it came from. Practice launches reuse the same range, so shadowing and dictation play the right clip.

### Flashcard Studio

Language drafts arrive in Flashcard Studio from **Memorize** (dictionary peek), **Mine** (video), and language practice. Drafts keep their **provenance** — the source document or video, the exact media range, and the language profile — so you can always trace a card back to where you met it.

### Study Plans

Study plans work hand-in-hand with language learning:

1. When creating or editing a plan, link a **language profile** (and optionally set a target proficiency and language focus).
2. Open the plan and look for the **Learner evidence** panel. It compares the plan's goals against your real learning data and recommends next steps:
   - **Vocabulary coverage** — when a goal's terms barely overlap your known vocabulary.
   - **Practice refresh** — when you have few accepted practice attempts in the last two weeks.
   - **Flashcard mining** — when your language-linked flashcard collection is still small.
3. Each recommendation has an **Open Language Learning** button that jumps straight to the Language Learning tab.

---

## Study Plans & Guided Reading Trails

Turn your books, articles, and transcripts into a structured, objective-grounded curriculum with **Study Plans** and **Guided Reading Trails**.

### Study Queue, List & Graph Views

Inside any Study Plan's **Curriculum Outline** tab, switch between three complementary views:

- **Queue**: Your step-by-step **Study Queue**, highlighting the next recommended reading assignment (`Continue Learning`), estimated reading time, upcoming assignments, blocked prerequisites, and completed items.
- **List**: Browse and edit curriculum nodes, learning objectives, and linked reading passages.
- **Graph**: Visualize prerequisite dependencies across topics in an interactive curriculum graph.

### Generating & Customizing a Study Trail

1. Open a Study Plan and select the **Queue** view under **Curriculum Outline**.
2. Click **Generate Study Trail** (or **Rebuild Study Trail** after editing sources or objectives).
3. Plethora analyzes the structure of your selected source documents — automatically filtering out tables of contents, bibliographies, and incidental mentions — and pairs each learning objective with coherent, prerequisite-ordered reading segments.
4. Click **Preview & Edit Trail** to inspect segment provenance, swap in alternative passages, adjust manual order, defer items, or report irrelevant matches.

### Guided Reading Mode

Clicking **Start Guided Reading** opens the assigned passage directly in the Document Viewer with a dedicated **Guided Reading Mode** sidebar:

- **Assigned Boundaries & Context**: Displays the start/end section markers, estimated duration, and why this segment was selected for the learning objective.
- **Progress Tracking**: Tracks your reading progress within the assigned range (you can continue reading beyond the boundaries at any time).
- **Queue Navigation (`Prev` / `Next`)**: Move directly between reading assignments in your study plan using the **Prev** / **Next** controls (or **Next: \<Topic\>**) without returning to the Study Plans tab.
- **Notes, Extracts & Socratic Tutor**: Capture notes/extracts or open the persistent **Assistant** panel (whose conversations are saved per document and video) while reading.

### Multiple-Choice Comprehension Checks

After finishing a reading assignment, click **Finish Reading → Check Understanding** to open a low-stakes **Comprehension Check (Formative)**:

- **Multiple Choice by Default**: Presents a 4-option (`A`–`D`) multiple-choice question grounded in the passage you just read (AI-generated when a provider is configured, with a deterministic offline/privacy-safe fallback).
- **Flexible Question Angles**: Switch between *Explain in your own words*, *Apply to a new example*, *Distinguish related ideas*, *Trace the argument*, *Spot a misconception*, and *Source-grounded synthesis*, or click **New Question**.
- **Optional Written Mode**: Click **Write my own answer** at any time if you prefer to type a free-form explanation.
- **Immediate Feedback & Next Assignment**: Checking your answer highlights the correct option, explains the reasoning, and provides a **Next: \<Topic\>** button to advance straight to the next reading assignment. Formative checks never mutate your formal exam grades or FSRS flashcard intervals.

### Targeted Remediation & Assessment Eligibility

- **Targeted Remediation**: Unmet learning gaps surface automatically as remediation items in your Study Queue, linking back to prerequisite concepts or the relevant passage.
- **Assessment Eligibility**: Track readiness for formal Study Plan assessments under **Guided**, **Open**, or **Test-Out** policies.

### Lessons and your starting point

Open a draft or published plan, pick a topic, and choose **Start lesson**. The lesson opens in a wide workspace with **View source** and **Pin source** when material is linked. You can write your reasoning or use **Practice with choices** when offered; lesson questions are tied to the topic and objective, not a fixed demo. **Check starting point** is optional. It checks a prerequisite when one is available, otherwise the current topic. If your reasoning reveals a gap, the tutor explains it and gives you an unhinted problem in a different situation. A correct guess alone doesn’t count as understanding. Unfinished checks and evidence stay on this device and can guide later practice; they don’t change formal grades or mark a topic complete. If a check can’t start, confirm the configured model and linked source are available, then retry or choose **Keep studying**. If the model times out, try again when it is idle or select another configured model.


After the explanation, choose **Try a variation** to apply the idea in a new situation without hints. If the check still finds a gap, choose **Practice this prerequisite** (or **Practice this idea**). If you show your reasoning, Plethora offers the next linked prerequisite or **Continue to the lesson**, which returns you to the original question. You don’t need to open Scoped Tutor to follow this path.
For text tutoring in Study Plans, Plethora remembers your approval for the same model, endpoint, and request budget on this device. This covers eligible lesson passages and written reasoning you submit for feedback. A different model or endpoint needs a new approval. To reset it, choose **Forget saved lesson model approvals** in **Check starting point**.

**Mixed review.** Starting-point checks put ideas into your Study Plan’s review queue on this device. An unresolved idea returns the next day; supported recall widens the interval. In Plan Home or the plan editor, choose **Start mixed review** when items are due. A fresh scenario asks for your answer and reasoning without naming the concept. The model is called only when you ask for a problem or submit an answer. You can close and resume a generated problem or choose **Review this tomorrow**. Reviews do not affect grades, and local-only and excluded sources keep their privacy restrictions.

**Personal prerequisites.** In a Study Plan, open **Curriculum Outline → Graph**, select a topic, and expand **Personal prerequisites**. Choose **Suggest prerequisites** to look for missing links between existing topics. Review the rationale and any supporting quote before keeping a suggestion. A kept link appears in the graph and is available to starting-point checks; those checks can reuse evidence from other lessons in the same plan. Remove the link from the same panel at any time. The saved curriculum, grades and other devices are not changed. A library-backed plan requires current source material; model-only suggestions are visibly unverified. Cloud approval for graph suggestions is separate from tutoring approval because it includes the shortlist of topic titles. Starting-point checks and mixed reviews share the same tutoring approval when the model, endpoint and request budget match.

**Start from a goal.** In an open Study Plan, type what you want to understand and open one of the matched lessons. The goal stays on this device and isn’t saved; Plethora searches existing topics rather than rewriting the curriculum. Inside **Check starting point**, choose a focus when several prerequisites are available. If your reasoning exposes a source-backed gap, the lesson may pause for an optional check on the smaller missing concept before you try a fresh variation.

**Reasoning across lessons.** After demonstrating an idea in a source-backed variation, use **Save what you learned** to keep a claim, your reasoning steps, and the supporting passage. Later, open **Reasoning from earlier lessons** to review a note or explicitly connect it to the current lesson. You can opt a note into other plans with the same verified source. This stays on the device; it is not a grade or mastery update.

**Independent practice and side questions.** In Graph, select a topic and choose **Practice independently** for open-ended problems without changing grades or the Mixed review schedule. Where shown, **Dictate reasoning** puts the transcript into the answer box for review before submission. Confidence is optional and does not mark mastery. **Ask about this step** opens a separate conversation without replacing your answer; the model receives no hidden answer key. Cloud side questions ask for their own transfer approval.

**Teach from a free-form goal.** From Study Plans, open the teaching session and describe what you want to learn. You can optionally paste study material. Review the suggested route and revise it before you work through its steps. This session does not rewrite an existing Study Plan or change your grades. Model requests are explicit, and model-generated knowledge is not the same as a verified library source.

**Growing your reasoning graph.** You can opt in to grow a local reasoning graph from successful source-backed checks. It connects learner reasoning to the claims it supports, with links back to source passages. This does not run an extra model request by itself. Review or remove saved reasoning, and control whether it can be reused in another plan with the same verified source.

**Built-in dictation on Linux.** The Linux AppImage uses the system’s PipeWire audio capture and an installed local Whisper model. Connect a microphone and set it as the system’s input. If dictation is unavailable, check that your system has PipeWire audio tools and a local speech model is installed. Audio stays on the device, and the app puts the transcript in the answer box for you to review before sending.

### Practice a passage

Select the relevant text in the reader and choose **Practice this passage** (or **Practice** in the compact selection bar), then **Generate practice**. Predict, read the explanation, then try a variation. If the PDF selection included unrelated text, select a smaller section; if the model couldn’t ground the exercise, select a longer, more relevant passage. If cloud approval is required, review what will be sent and the execution budget. You can remember approval for passage practice with that model and endpoint on this device, or use **Forget saved model approval** in the practice screen. The saved approval doesn’t cover sending your optional written reasoning for feedback. Press **Esc** or click outside the practice dialog to return to the reader.

### Diagrams in answers and original PDF figures

Ask a normal question in **Assistant**, **Ask**, or a supported Study Plans tutor. The model can include a diagram without being asked explicitly, but not every answer needs one. **Expand diagram** opens a larger view. Supported illustrations include step sequences, relationship graphs, inclined-plane force diagrams, quadratic plots, and 2D molecular structures. Try “What does aspirin look like?” and select **Look up structure**. Plethora sends just the compound name to PubChem, not your chat or document, and shows the source record with the diagram. Plethora draws the verified structure as a scalable SVG when possible; otherwise it labels the PubChem reference image. If several records match, choose the one you meant. A few common structures are available offline; other compounds need a connection and a usable PubChem record. No match means no guessed structure. Check generated figures and equations against the source.

To explain a figure that’s already in a PDF, choose **Explain figure** in the PDF toolbar and drag around it on one page. Review the crop, pick an enabled image-capable model, then request the explanation. Numbered arrows are optional. A supported Ollama vision model running on this device can keep the crop local; cloud models receive only the previewed crop after you choose **Send crop and explain**. A text-only model won’t appear in the vision picker. If local Ollama is loading or busy, you can cancel and try again once it’s idle. AI-excluded documents cannot be sent for explanation; local-only policies block cloud vision.

**SVG: diagrams you can read and export.** In **Ask**, **Assistant**, or a supported Study Plan tutor, try “Draw how a binary search narrows the range.” A 2D diagram appears inline with the answer; there’s no **Show me** step. Use **Expand** for a larger view, **SVG** for a scalable file, or **PNG** for a bitmap when offered.

**Interactive 3D: change the view, not just the zoom.** Try “Show two mirror-image tetrahedral molecules with H, F, Cl, and Br. Let me rotate each one to see why they do not line up.” When a scene is available, choose **Show me** beside the relevant part of the answer. Drag to orbit, zoom in, and try any controls included in that scene. A question that doesn’t benefit from depth or motion may get a 2D diagram or just text.

**Visualize what you’re reading.** Highlight a passage, then right-click and choose **Visualize (3D / Diagram)**. For instance, select a paragraph describing how Earth’s tilt changes sunlight across the year. Use **Esc** to dismiss the result and return to the passage. This creates an illustration from the selection. **Explain figure**, in the PDF toolbar, instead explains an image already on the page.

**Choose a model once.** Under **Settings → AI** → **Default AI model**, select a configured provider and model for Ask and Assistant Chat. Diagram steps under **Interactive 3D** normally inherit this model with **Use default**; change a step only if you want a different model for it. Image review needs an image-capable model, and some other AI tools use separate settings.

**Understand diagram checks.** Plethora can check a diagram locally and, if your settings and consent allow it, use a vision reviewer and attempt a correction. Strict review can withhold a diagram if it can’t be reviewed or doesn’t pass. An explanation may still be available. Hosted review can send a rendered image and relevant text to the chosen provider and use its allowance. A successful check isn’t proof of scientific accuracy.

**PDF crops and usage limits.** On desktop, an image-capable ChatGPT plan model can explain the crop without a separate API key. Check the preview before sending; only the crop, not the whole PDF or surrounding text, is sent for the explanation. If ChatGPT reports a usage limit, the crop stays visible. Use **Manage ChatGPT usage** in the dialog; Plethora won’t switch to another provider automatically.

### Optional language profiles

If language learning is enabled, the plan’s language-profile controls are collapsed until opened. Choose **None** in the plan’s profile selector and save to unlink that plan. To hide these controls everywhere, turn off **Show language-learning tools in readers** in **Settings → Language Learning**.

---

## Analytics & Progress Tracking

### Dashboard Overview

The **Analytics** tab unifies guided learning sessions, spaced-repetition reviews, incremental reading, media playback, Focus Timer sessions, and Study Plans into a single local-first analytics workspace. Use the top filter bar to switch between seven sections—**Overview**, **Learning Sessions**, **Memory & Reviews**, **Reading & Media**, **Study Plans**, and **Habits & Goals**, plus **Learning Insights**—and slice any view by date preset (**Today**, **Yesterday**, **Last 7 days**, **Last 30 days**, **Last 90 days**, **This year**, **All time**, or **Custom**).

**Today's Horizon & Study Plans Bridge:**
- **Top-Down Milestones**: Shows active Study Plans, upcoming curriculum topics, and pending Assessments with a 1-click **Resume Milestone** launcher.
- **Bottom-Up Organic Discovery**: Shows due FSRS reviews and high-priority extracts with a 1-click **Launch Queue Session** launcher.
- **Inject Weak Concepts into Queue**: On any Knowledge Gap Card, click **Inject Weak Concepts into Queue** to spawn a high-urgency (`Priority 8`) extract and linked flashcard from the underlying source passage.

**Key Metrics & Metric Provenance:**
- **Active Learning Time**: Monotonic, overlap-merged active study duration across guided sessions and standalone surfaces (excluding idle time, breaks, and sleep gaps)
- **Cards Due Today**: Number awaiting review
- **Total Cards**: All cards in system
- **Recall / Retention Rate**: Percentage remembered (when no graded reviews exist in the selected range, Plethora displays *Unavailable* rather than fabricating `0%`)
- **Study Streak**: Consecutive days of activity
- **Cards Learned**: Total cards created

### Learning Sessions & History

The **Learning Sessions** section stores a permanent, searchable history of your guided learning sessions:

- **Session List & Filtering**: Filter historical sessions by date range, preset, lifecycle state (completed, ended early, interrupted, or exited), or search query.
- **Session Detail Drill-Down**: Click any session (or choose **View session details** from a session completion summary) to inspect planned vs. active, paused, and break durations, the frozen preset and timing policy snapshot, per-activity completion reasons and progress, direct links to underlying documents or decks, and a comparison against your historical sessions.

### Activity Charts & Reading / Media

**Overview & Activity Charts:**
- **30-Day Activity & Review Heatmap**: Bar chart and calendar heatmap showing daily reviews and active learning time, color-coded by rating (Again/Hard/Good/Easy)
- **Learning Curve**: Line chart showing total cards and knowledge base growth over time
- **Reading & Media**: Aggregates active time and completion progress across documents, extracts, video players, podcasts, audiobooks, and Focus Timer sessions
- **Study Plans**: Tracks curriculum milestone completion, assessment scores, and guided reading progress

### Memory & Reviews Statistics

**Review Stats:**
- Total reviews completed and rating distribution (Again / Hard / Good / Easy)
- Reviews per day, week, or month
- Deduplicated accounting: reviews completed inside a guided session count toward both that session's summary and your overall review history without double-counting

**Card Stats:**
- Total cards by category and type (Flashcard, Cloze, Q&A, Image Occlusion)
- New vs. mature cards, Knowledge Health, and the **Leech Dashboard**

**Scheduler-Aware Algorithm Metrics (FSRS / SM-20):**
- Average stability and difficulty
- Predicted retrievability and forgetting curve
- **Forecast Simulator**: Project upcoming review workload

### Category Breakdown

View performance by subject area:

- Cards per category
- Retention rate per category
- Activity level per category
- Identify strong/weak areas

### Habits, Goals & Streaks

**Setting Versioned Goals:**
1. Open **Analytics** → **Habits & Goals**
2. Set daily/weekly targets for cards to review, active study minutes, or sessions completed
3. Historical goal attainment respects the target version active on each past date, so changing a goal today does not rewrite past adherence
4. Track progress indicators and consistency streaks

**Study Streaks:**
- Consecutive days with qualifying learning activity
- Current and longest streaks displayed on the dashboard

### Personalized Learning Insights

The **Learning Insights** section generates offline, deterministic observations from your local learning history without sending data to external servers:

- **Six Toggleable Categories**: Filter insights across **Progress**, **Memory**, **Habits**, **Balance**, **Study Plans**, and **Goals**.
- **Sample-Size & Validity Gating**: Insights display confidence levels and sample counts (`n=...`) and are automatically suppressed when history is too small (for example, fewer than 5 guided sessions or 20 graded reviews) to avoid misleading conclusions.
- **Dismissal & Preferences**: Dismiss individual insights or toggle entire categories off at any time. (Optional sleep and circadian correlations remain isolated in the separate Health Vault under **Sleep Tracking & Learning Insights**.)

### Data Ownership, Export & Privacy

All learning analytics run locally and offline. From **Analytics** → **Overview** (**Data Ownership, Export & Privacy**) or **Analytics** → **Export**, you can:

1. **Export JSON** or **Export CSV**: Download a complete analytics bundle for the active date range and filters (or export printable **PDF** summary reports).
2. **Clear session history**: Delete stored guided session and active-time interval records without affecting your spaced-repetition `review_results` or scheduler state.

---

## Sleep Tracking & Learning Insights

Connect your sleep history, circadian rhythms, and physiological telemetry directly with your learning performance in the **Learning Insights** tab (accessible via the HeartPulse icon in the desktop toolbar or mobile navigation).

Inspired by Dr. Piotr Woźniak's classic SleepChart in SuperMemo, Plethora modernizes sleep and circadian tracking by pairing objective sleep observations with spaced-repetition memory retention (FSRS-7), reading sessions, and study plan mastery.

### Dashboard & Interactive Sleep Chart

The **Sleep Chart** visualizes your sleep and study history on a unified, multi-month interactive timeline:

- **Biological Wake-Date Anchoring**: Sleep episodes are anchored to the biological wake date (timezone and DST-safe), ensuring overnight sleep and daytime naps are attributed to the correct cognitive day.
- **Sleep Stages & Naps**: Displays detailed sleep stages (Deep, REM, Light, and Awake) alongside daytime naps and sleep interruptions.
- **Study Session Overlays**: Overlays flashcard review sessions, reading sessions, and assessment attempts directly on the timeline, showing exactly when you studied relative to your sleep blocks and circadian phase.
- **Date Inspection & Conflict Resolution**: Click any day to inspect detailed metrics, sleep stage breakdown, source provenance, and any multi-device discrepancies.

### Circadian & Sleep Intelligence

Plethora analyzes sleep quality and timing without requiring clinical equipment:

- **Sleep Regularity Index (SRI)**: Measures the day-to-day consistency of your sleep schedule (calculating the probability that you are in the same state—asleep vs. awake—24 hours apart). Higher regularity correlates strongly with stable cognitive performance.
- **Borbély Two-Process Model**: Displays an exploratory, non-clinical alertness simulation combining homeostatic sleep pressure (Process S) and circadian alertness (Process C) to highlight your natural peak learning windows and circadian dips.
- **Sleep Duration & Debt**: Tracks rolling sleep totals against your baseline to monitor acute sleep deprivation and recovery.
- **Physiological Recovery**: Visualizes overnight Heart Rate Variability (HRV with separated RMSSD and SDNN tracking) and Resting Heart Rate (RHR) to reflect autonomic recovery and readiness.

### Learning Performance & Memory Correlation

Rather than assuming correlation equals causation, Plethora applies conservative statistical methods to evaluate how your sleep impacts memory retention:

- **FSRS-7 Recall Residuals**: For every flashcard review, Plethora calculates `observed_recall - predicted_retrievability` chronologically prior to the rating. This isolates the physiological effect of sleep from the card's age and inherent difficulty.
- **Response Latency**: Analyzes winsorized log-latency to measure recall speed and retrieval effort across different sleep states.
- **Confounder-Adjusted Analysis**: Controls for time-of-day circadian rhythms (`sin`/`cos`), card difficulty, and prior 24-hour study workload using within-person multiple regression.
- **Evidence Inspector**: Click **Inspect Evidence** on any personal pattern to inspect sample sizes, day-clustered block bootstrap confidence intervals, and Benjamini-Hochberg False Discovery Rate (FDR) control. Plethora explicitly marks associations where data is insufficient rather than presenting premature conclusions.
- **Study Plan Health Insights Card**: Embedded health summaries appear in Study Plan Progress and Home views, showing how your sleep regularity and duration align with curriculum milestones and examination performance.

### Data Sources & Wearable Connections

Plethora supports a complete range of data collection options—from zero-wearable manual tracking to multi-device wearable ecosystems:

- **Zero Wearable Required (Manual Logging)**: Click **Log Sleep** to record sleep by hand (bed time, wake time, quality rating, and optional stages).
- **Interactive Sample Data**: Click **Sample Data** to explore the complete feature set using a temporary, synthetic dataset loaded into an in-memory vault without modifying your real records.
- **File Import & Export**: Import sleep and health records from Apple Health (`export.xml`), Plethora Health JSON, or CSV spreadsheets. Export your data as standard JSON/CSV or as a passphrase-protected encrypted bundle (`.plethora-health.enc` using PBKDF2 and AES-256-GCM).
- **Native Mobile Bridges**: On iOS, connect **Apple HealthKit**; on Android, connect **Android Health Connect** for automated, incremental background synchronization.
- **Cloud Wearable Providers**: Direct OAuth 2.0 PKCE connectors for **Oura Ring** (Cloud API v2), **WHOOP** (Developer API v2), and **Google Health** (v4, covering Pixel Watch and Fitbit).
- **Source Priority**: When multiple devices record the same sleep window (e.g., Apple Watch and Oura Ring), Plethora deduplicates records based on your preferred provider priority configured in Settings.

### Local-First Privacy Architecture

Health data is sensitive and subject to strict local-first isolation:

- **Dedicated Health Vault**: Stored in a separate on-device SQLite database (`<app_data_dir>/health/health.db`), physically isolated from the main library database (`plethora.db`).
- **Zero Cloud & AI Egress**: Health records are never included in Plethora backups, semantic chunk indexing, or AI/LLM prompt contexts.
- **Safe Vault Deletion**: Delete individual entries or perform a complete vault wipe with database compaction under **Settings → Integrations → Health & Wearables**.

---

## Settings & Customization

### Appearance Settings

#### Themes
- **147 Built-in Themes**: 26 modern curated themes and 121 legacy themes (dark and light)
- **Live Preview**: See theme changes instantly
- **Custom Themes**: Create your own color schemes

**Theme Options:**
- Modern Dark (default dark)
- Material You (Material Design 3)
- Aurora Light
- Ice Blue
- Nocturne Dark, Snow, Cartographer, Focus, and many more...

#### Custom Theme Creation

1. Settings → Appearance → Customize Theme
2. Adjust colors:
   - Primary color
   - Background color
   - Text color
   - Accent colors
3. Save as custom theme
4. Export/import themes for sharing

#### Display Options
- **Dense Mode**: Show more content per screen
- **Font Family**: Choose from 65 built-in fonts across 5 categories:
  - Sans-serif (25): Inter, Poppins, Montserrat, Space Grotesk, and more
  - Serif (5): Merriweather, Playfair Display, Lora, Crimson Text, Bitter
  - Monospace (31): JetBrains Mono, Fira Code, Source Code Pro, and more
  - Display (2): Comic Neue, Major Mono Display
  - System (4): System UI, System Serif, System Sans, System Mono
- **Font Size**: Adjust text size
- **Card Animation**: Enable/disable animations
- **Show Preview Intervals**: Display next review dates

### Learning Settings

#### Algorithm Selection

Plethora schedules flashcard reviews with **FSRS-7**, the production spaced-repetition algorithm. Learning settings show FSRS-7 as the sole scheduler; legacy algorithms (SM-18, SM-20, Plethora Classic) remain compiled for research and migration but are hidden from the picker.

**FSRS-7 (Production):**
- Dual-trace memory model (slow + fast stability traces)
- Fractional elapsed-time scheduling for same-day reviews
- 34-parameter model with optional personal optimization
- Four-button ratings with preview intervals

#### Parameters

**Desired Retention:** 0.70 - 0.95
- **90%** (default): Balances retention and review load
- **85%**: Fewer reviews, slightly less retention
- **95%**: Maximum retention, more reviews

**Learn Per Day:** 10 - 100
- **20** (default): Manageable for most users
- **50**: For intensive study periods
- **10**: Light review load

**Review Per Day:** 50 - 500
- **200** (default): Reasonable daily limit
- **500**: For clearing backlog
- **50**: Light review days

#### Interval Settings

**New Card Intervals:**
- Graduating interval (good rating): 1-10 days
- Easy interval: 3-21 days
- Minimum interval: 1 day

**Maximum Interval:**
- Cap longest intervals (365 days default)
- Prevents cards from being scheduled too far out

**Legacy long-form safety cap:**
- The duration-aware interval cap applies to the older document rating flow. It does not apply after upgrading to Reading Continuation; whole documents then follow the calendar rules described in the Document Reading Schedule section.

#### Personal Learning Coach & Optional Motivation

Under **Settings → Learning → Personal Learning Coach**, configure how proactively Plethora surfaces study suggestions:

- **Coach proactivity**:
  - **Off (on-demand only)**: No proactive nudges; open suggestions manually.
  - **Gentle (subtle daily brief)**: Light daily guidance (default).
  - **Balanced (session & gap nudges)**: Session recommendations and knowledge-gap prompts.
  - **Proactive (active pacing & remediation)**: Active pacing and targeted remediation suggestions.
  - Proactive nudges are automatically suppressed during isolated exams.
- **Optional motivation cues**: Toggle low-pressure progress reflections and consistency milestones (disabled by default).

### Review Settings

#### Session Limits

**Time Limits:**
- Max session duration (minutes)
- Break intervals
- Auto-end after limit

**Card Limits:**
- Max cards per session
- Separate limit for new cards
- Again card limit

#### Rating Options

**Rating Shortcuts:**
- Customize keyboard shortcuts
- Set default rating (Space key)
- Enable/disable rating shortcuts

**Auto-Advance:**
- Auto-move to next card after rating
- Delay before auto-advance (seconds)

### General Settings

#### Auto-Save
- Save interval (seconds)
- Save on card rating
- Save on tab switch

#### Recent Documents
- Max recent items (5-50)
- Clear recent documents

#### Default Category
- Set category for new items
- Can be overridden per item

#### Statistics
- Track review time
- Track card counts
- Update interval (real-time vs. periodic)

### Backup & Restore

This edition does not automatically sync your library between devices. Use **Backup & Restore** to move a local copy of your library.

Plethora provides a complete backup and restore system to protect your learning data and migrate between devices.

#### Complete App Backup

**What Gets Backed Up:**
- **Settings**: All preferences, themes, learning parameters
- **Documents**: All imported documents with metadata
- **Extracts**: All highlights and extracted content
- **Learning Items**: All flashcards, cloze deletions, Q&A cards
- **Scheduling Data**: Algorithm memory states (stability, difficulty, intervals), due dates
- **Collections**: All collections and document assignments
- **UI State**: Sidebar state, theme preferences
- **Optional**: Actual document files (PDFs, EPUBs, etc.)

**Creating a Backup:**

1. Go to **Settings → Import/Export → Complete App Backup**
2. Click **Open Backup & Restore**
3. Select **Export Backup**
4. Add an optional label (e.g., "Before reformatting PC")
5. Choose whether to include document files:
   - **Metadata Only**: Smaller file (~KB-MB), re-import files separately
   - **Include Files**: Larger file (~MB-GB), complete self-contained backup
6. Click **Export Backup** and save the `.incrementum` file

**File Format:**
- Extension: `.incrementum`
- Format: JSON with header comment
- Naming: `incrementum-backup-[label]-[date]-[time].incrementum`

**Restoring from Backup:**

1. Go to **Settings → Import/Export → Complete App Backup**
2. Click **Open Backup & Restore**
3. Select **Import Backup**
4. Choose your `.incrementum` file
5. Preview what's in the backup:
   - Document count
   - Extract count
   - Learning item count
   - Collection count
   - Whether files are included
6. Configure import options (optional):
   - **What to Import**: Choose specific data types
   - **Duplicate Handling**: Skip, Replace, or Merge
   - **Import Files**: Whether to restore document files
7. Click **Import Backup**
8. Wait for the import to complete (progress shown)

**Duplicate Handling Strategies:**
- **Skip**: Skip items that already exist (recommended for most cases)
- **Replace**: Overwrite existing items with backup versions
- **Merge**: Create new copies of all items (may create duplicates)

**Use Cases:**

| Scenario | Recommended Approach |
|----------|---------------------|
| **Migrate to new computer** | Export with files, import on new machine |
| **Backup before major changes** | Quick metadata-only backup |
| **Sync between devices** | Export/import workflow |
| **Share collections** | Export specific collections |
| **Archive old data** | Export and store long-term |
| **Restore after reformatting** | Import complete backup with files |

**Important Notes:**
- **Scheduling Preservation**: All scheduling data (stability, difficulty, due dates) for all algorithm types is preserved exactly
- **File Paths**: When importing without files, you'll need to re-import the original documents. Plethora will match them by content hash and restore the metadata
- **Version Compatibility**: Backups are forward-compatible but may not work with older app versions
- **Storage**: Keep backups secure - they contain your personal learning data

#### Legacy Backup Options

**Automatic Backups:**
- Backup frequency (daily, weekly)
- Max backups to keep (5-50)
- Backup location

**Manual Backup:**
- Settings → Backup → Create Backup
- Choose location
- Includes all data and settings

**Restore:**
- Settings → Backup → Restore
- Select backup file
- Confirm restore (replaces current data)

### Keyboard Shortcuts

#### Global Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+K` | Open command palette |
| `Ctrl+P` | Open command palette (alternative) |
| `Ctrl+,` | Open settings |
| `Ctrl+D` | Go to dashboard |
| `Ctrl+Q` | Go to queue |
| `Ctrl+R` | Start review |
| `Ctrl+O` | Open document |
| `Ctrl+N` | Import document (alternative) |

#### Customization

1. Settings → Keybindings
2. Select action to remap
3. Press new key combination
4. Save changes

**Reset to Defaults:** Click "Reset All" button

### Integration Settings

#### Anki Integration

**Setup:**
1. Settings → Integrations → Anki
2. Configure AnkiConnect URL (default: `http://localhost:8765`)
3. Test connection
4. Enable bidirectional sync

**Sync Options:**
- Sync to Anki on card creation
- Sync intervals from Anki
- Deck mapping (Plethora category → Anki deck)
- Tag synchronization

#### Obsidian Integration

**Setup:**
1. Settings → Integrations → Obsidian
2. Set vault path
3. Configure template
4. Enable sync

**Sync Features:**
- Export cards to Obsidian notes
- Import notes as cards
- Daily note integration
- Bidirectional tag sync

#### NotebookLM Integration

Use NotebookLM inside Plethora to research, generate study artifacts, and save reviewable extracts.

**Setup:**
1. Settings → Features → enable **NotebookLM**
2. Settings → Integrations → **NotebookLM**
3. Click **Connect** and choose provider (`mock` for testing, `cli` for live NotebookLM)
4. Select or create an active notebook

**Creating notebooks:**
- Click **New Notebook** (sidebar or empty state) and enter a title in the in-app dialog
- The title is sent to NotebookLM on the first click — no second attempt needed
- While a notebook is being created the button shows a spinner and is disabled; failures surface as a toast instead of silently doing nothing
- Creating from the empty state selects the new notebook automatically, so your next action runs against it

**What You Can Do:**
- Ask questions in NotebookLM chat directly from Plethora
- Run research prompts (web-assisted notebook research)
- Generate artifacts:
  - Flashcards
  - Quiz
  - Report (briefing document)
  - Study Guide
  - Mind Map
  - Data Table
  - Slide Deck (format: detailed/presenter, length: default/short)
  - Infographic (orientation, detail level, and style options)
  - Audio Overview
  - Video Overview
- Preview artifacts in-app:
  - Text/structured artifacts (Report, Study Guide, Mind Map, Data Table) render in dedicated viewers
  - Audio and Video Overviews play inline through the app's media players
  - Infographics display as images
  - Slide Decks display as PDFs
- Sync generated flashcards/quiz items into Plethora review queue

**Artifact actions (in the viewer):**
- **Copy** — copies the artifact content to your clipboard
- **Copy as Markdown** — copies the Markdown export (text and structured artifacts)
- **Save to Library** — imports the artifact into the current collection as a document; already-saved artifacts report that instead of duplicating
- **Export** — saves the artifact as a Markdown file through the native save dialog (JSON/HTML export is available from the Studio job details)

**Importing artifacts into the library:**
- Reports and Study Guides import as Markdown documents, ready for the queue and extraction
- Mind Maps and Data Tables import as structured documents that keep their interactive viewers
- Audio Overviews import as podcast-style items; Video Overviews as video items
- Slide Decks import as PDF documents; Infographics import as image documents and are also added to the **Image Registry** (deduplicated by content, so re-saving doesn't create duplicates)
- Imported artifacts land at the collection library root and become eligible for the Queue on the same terms as other library items

**Adding sources:**
- Add a **URL**, **YouTube** link, pasted **text**, a local **file**, or pick a document from your **Library**
- Library documents attach through the same ingestion pipeline and show pending status until NotebookLM finishes processing them
- Already-attached documents are detected so you don't add duplicates

**Save Chat Responses as Extracts:**
1. Open NotebookLM workspace chat
2. On any assistant response, click **Save as Extract**
3. Optional: highlight part of the response first to save only selected text
4. Plethora creates a NotebookLM-linked extract with thread/source metadata
5. Saved responses show an **already saved** indicator to avoid duplicates

**Ask + NotebookLM Workflow:**
1. Open a document in Plethora
2. Use **Ask** with NotebookLM research mode
3. Edit/refine generated answer text inline
4. Create extracts from the refined answer
5. Generate flashcards/cloze/Q&A items from those extracts

**Troubleshooting:**
- If artifact preview says media is unavailable, wait for NotebookLM generation to finish and reopen the artifact.
- If a video, audio, infographic, or slide deck fails to display, reopen the artifact — video/audio and infographics retry through an alternate media path automatically; slide decks offer an "Open with alternate viewer" option when they do not load.
- If using `cli` provider, ensure the NotebookLM sidecar/CLI is available in your build.
- If you changed providers or auth expired, reconnect in Integrations → NotebookLM.

#### Section Mentions (`#`)

Type `#` in the Assistant (or in Flashcard Studio) to mention part of a document in your question or prompt.

- Documents with headings or a PDF/EPUB outline list their sections, as before.
- A plain imported article with no headings gets a **derived section index**: paragraphs are grouped into labelled segments, so the popup is never empty for a document that has readable text.
- If you have text **selected** in the document, your selection appears as the first entry — choosing it attaches exactly the selected text as context (truncated to the context budget if needed, with a notice).
- If the document has no extractable text, the popup says so explicitly instead of showing an empty list.

#### Health & Wearables Integration

Manage wearable connections, data source priority, and local vault storage:

1. Navigate to **Settings → Integrations → Health & Wearables**.
2. **Local Health Vault**: Review database storage size, record counts, and last optimization date.
3. **Connect Providers**: Connect supported native platforms (Apple HealthKit on iOS, Health Connect on Android) or cloud providers (Oura, WHOOP, Google Health).
4. **Source Priority**: Arrange the priority order of your connected sources to control which provider takes precedence when overlapping sleep data is recorded.
5. **Data Transfer**: Import local health files or export passphrase-encrypted `.plethora-health.enc` backups.
6. **Wipe Vault**: Completely erase all local health and sleep records with automated SQLite compaction.

#### MCP Servers

**Model Context Protocol (MCP) Servers:**

Connect up to 3 MCP servers for AI-powered features:

1. Settings → AI → MCP Servers
2. Add server URL
3. Configure authentication
4. Enable features:
   - Smart card generation
   - Content summarization
   - Q&A assistance
   - Auto-tagging

### AI Settings

#### QA Providers

Configure AI providers for card generation:

**Supported Providers:**
- OpenAI (GPT-4, GPT-3.5)
- Anthropic (Claude)
- Ollama (local models like Llama, Mistral, Qwen)
- OpenRouter (access to many models, including free tiers)
- llama.cpp / vLLM (any GGUF model via OpenAI-compatible API)
- Custom API endpoints

**Per-Provider Settings:**
- API key
- Model name
- Temperature (creativity)
- Max tokens
- System prompt

#### On-Device Apple Intelligence (Mac & iPhone)

On supported Apple devices, Plethora can run many AI features using **Apple Foundation Models** — Apple's built-in on-device language model. This is separate from cloud providers (OpenAI, Ollama, etc.) and **does not require an API key**.

**What it is:** On-device text generation for tasks like smart tagging, summarizing, flashcard generation, and Ask Library answers.

**What it is not:** Apple Foundation Models does **not** transcribe videos or audio, does **not** read text aloud (TTS), and does **not** analyze photos. Use Plethora's **Audio Transcription** and **TTS** settings for those jobs.

**Requirements:**
- **Mac:** macOS 26 or later, Apple Silicon, Apple Intelligence turned on in System Settings
- **iPhone / iPad:** iOS 26 or later, Apple Intelligence enabled, compatible device

**How to turn it on:**
1. Open **Settings → AI Provider Settings**
2. Scroll to **On-device AI**
3. Turn on **Prefer on-device AI**
4. Check that **Foundation Models** (or **Apple Intelligence**) shows **Ready**

When Ready, Plethora automatically uses on-device Apple AI for supported tasks. You do not add Apple to the cloud provider list.

**What you can do with on-device Apple AI:**

| Feature | Works on-device? |
|---------|------------------|
| Smart Tagging | Yes |
| Summarize / explain a passage | Yes |
| Ask Library (answers from your library) | Yes |
| Generate flashcards from text | Yes |
| Extract key points, study questions | Yes |
| Studio review hints | Yes |
| Transcribe videos or audiobooks | No — use **Settings → Audio Transcription** |
| Read text aloud (TTS) | No — use **Settings → Text-to-Speech** |
| Describe images / OCR | No — use OCR or vision features |

**Privacy:**
- Processing stays **on your device** by default
- **Allow cloud fallback** is off by default — if on-device AI cannot complete a task, Plethora will **not** silently send your content to a paid cloud provider
- You can enable cloud fallback if you want Plethora to retry with your configured cloud provider when on-device AI is unavailable

**If status is not Ready:**

| Status | What it means | What to try |
|--------|---------------|-------------|
| Ready | On-device AI is available | Start using AI features normally |
| Downloading… | System model is still installing | Wait, then tap **Refresh** in On-device AI |
| Disabled | Apple Intelligence is off | Enable Apple Intelligence in System Settings |
| Not eligible | Device or region does not support it | Use a cloud or local provider instead |
| Unsupported OS | macOS/iOS below version 26 | Update your system, or use another provider |

**Tip:** Long documents are handled automatically — Plethora splits them into chunks that fit the on-device context window, then combines the results. You do not need to configure this.

#### On-Device Windows AI (Windows 11)

On Windows desktop, Plethora can run AI tasks **on your PC** without sending your library content to OpenAI, Anthropic, or other cloud APIs you configure separately. Windows offers two complementary on-device paths:

1. **System On-Device AI** — built-in Windows AI APIs for text tasks and OCR when your PC and Windows version support them
2. **Foundry Local** — an optional OpenAI-compatible local server you install yourself (works on many GPUs, including hardware without a Copilot+ NPU)

These paths are separate from cloud providers and **do not use your OpenAI API key** unless you enable cloud fallback.

**What it is:** On-device text generation for smart tagging, summarizing passages, flashcard ideas, Ask Library answers, and workflow shortcuts — plus **Windows System OCR** for scanned PDFs and images when enabled under **Settings → Documents → OCR**.

**What it is not:** System On-Device AI does **not** transcribe audio or video (use **Settings → Audio Transcription**), does **not** read text aloud (use **Settings → Text-to-Speech**), and does **not** run on every Windows PC. Copilot+ NPU features (Phi Silica text AI and Windows System OCR) require hardware and Windows builds many gaming PCs do not meet — **Foundry Local**, **Tesseract**, or a cloud provider remain the practical options there.

**Requirements:**
- **Windows 11 version 24H2 or later** (build 26100+) for System On-Device AI status checks
- **Package identity** registered at install (Plethora's Windows installer registers a sparse MSIX identity automatically; if registration fails, System On-Device AI stays inactive)
- **Copilot+ / NPU-class hardware** for Microsoft's Phi Silica language model — many discrete GPUs (for example older GeForce cards) cannot use Tier 1 text AI even when Foundry Local works well
- **Foundry Local:** any Windows PC where you install and enable the Foundry Local runtime

**How to turn it on:**
1. Open **Settings → AI Provider Settings**
2. Scroll to **On-device AI**
3. Turn on **Prefer on-device AI**
4. Review **System On-Device AI** and **Foundry Local** status rows

When **Prefer on-device AI** is on, Plethora tries System On-Device AI first on Windows, then Foundry Local if enabled, before your configured cloud provider — unless **Allow cloud fallback** is off, in which case failures stay on-device.

**What you can do:**

| Feature | System On-Device AI | Foundry Local |
|---------|---------------------|---------------|
| Smart tagging | When Ready | When runtime + model Ready |
| Summarize / explain a passage | When Ready | When Ready |
| Ask Library | When Ready | When Ready |
| Generate flashcards from text | When Ready | When Ready |
| OCR on import / PDF (Windows System OCR) | When OCR Ready | No — use Tesseract or cloud OCR |
| Transcribe audio or video | No | No |
| Read text aloud (TTS) | No | No |

**Documents → OCR:** When **Windows System OCR** appears in **Settings → Documents → OCR**, select it directly or enable **Prefer Windows System OCR** to use it automatically for import and PDF OCR when available. It uses the same Windows AI stack as above and falls back to Tesseract or your chosen OCR provider when unavailable.

**Privacy:**
- **Prefer on-device AI** routes supported tasks to on-device backends first
- **Allow cloud fallback** is off by default — Plethora will **not** silently send your library content to paid cloud APIs when on-device AI fails
- Foundry Local keeps inference on your machine; only your configured local endpoint is contacted

**If status is not Ready:**

| Status | What it means | What to try |
|--------|---------------|-------------|
| Available / Ready | Feature is ready | Use AI features normally; open **Diagnostics** if something still fails |
| Downloadable / Downloading | Windows AI model not installed yet | Wait for Windows Update or model install, then tap **Refresh** |
| Package identity missing | Sparse MSIX not registered | Reinstall or repair Plethora; check sparse MSIX paths in **Diagnostics** |
| Limited access denied | Phi Silica needs a Microsoft LAF unlock | Advanced setup only; not required for Foundry Local |
| Unsupported hardware | PC lacks required NPU for this Windows AI feature | Enable **Foundry Local**, use a cloud provider, or use Tesseract for OCR |
| Unsupported OS | Windows build below 24H2 | Update Windows or use Foundry Local / cloud |

Open **Settings → On-device AI → Diagnostics** on Windows for package identity, bridge availability, OCR ready state, and Foundry Local endpoint health.

**Tip:** On a gaming PC with a strong GPU but no Copilot+ NPU, **Foundry Local** is usually the realistic on-device AI path. System On-Device AI status is still useful to see why Phi Silica or Windows System OCR are unavailable on your hardware.

#### Auto-Generation

**Card Generation:**
- Enable auto-generate from extracts
- Number of cards per extract
- Quality threshold
- Require manual approval

**Summarization:**
- Auto-summarize long extracts
- Summary length (short, medium, long)
- Include in card content

#### Context Window

**Token Limits:**
- Max tokens per request (response length)
- Context from related cards
- Document snippet length

**Local models (Ollama):**
- **Context window** is the runtime KV-cache size sent as `num_ctx` (how much prompt + response can fit). Start at 8K–16K; higher values use more GPU/RAM.
- **Max response tokens** is a separate cap on generated length (`num_predict`). It is not the context window.
- Auto resolves to a practical value between 4K and 16K — never the model's theoretical maximum.
- Cloud providers still use only the max-response setting for output length.

---

## Advanced Features

### Knowledge Graph

Visualize connections between your knowledge:

**2D Graph View:**
- Nodes: Documents, extracts, cards
- Edges: Relationships (same category, tags, references)
- Force-directed layout
- Interactive navigation

**3D Knowledge Sphere:**
- Immersive 3D visualization
- Rotate, zoom, pan
- Color-coded by category
- Click nodes to view content

**Features:**
- Search and filter
- Highlight related items
- Export as image
- Identify knowledge gaps
- **Heatmap Modes**: Switch between **Default**, **Retrievability / Leech** (crimson for leeches with `4+` lapses, amber for low retrievability, emerald for healthy recall), and **Extract Density** (colored by unprocessed extract count).
- **`Shift+Drag` Lasso-to-Queue**: Hold `Shift` and drag a marquee box over nodes on the 2D canvas to select them and **Launch Cram** or **Create Focused Assessment** from the floating action bar.
- **Competency Evidence Inspector**: View concept mastery across five evidence dimensions (**Exposure**, **Comprehension**, **Retention**, **Application**, and **Transfer**). `Unknown` and `Insufficient evidence` states are never presented as demonstrated mastery, uncertainty reasons and local-only/AI-excluded badges are shown explicitly, and self-declared levels stay separate from verified evidence.

### RSS Reader

Learn from your favorite feeds:

#### Newsletter Directory

Discover and subscribe to popular newsletters directly in Plethora:

**Access the Newsletter Directory:**
1. Click **RSS** tab
2. Click the **Newsletter icon** (📬) in the header
3. Browse curated newsletters by category

**Newsletter Categories:**
- **Technology**: Tech news, programming, AI
- **Science**: Research, discoveries, scientific insights
- **Finance**: Investing, markets, personal finance
- **Business**: Entrepreneurship, strategy, company building
- **Health**: Wellness, medicine, healthy living
- **Lifestyle**: Culture, travel, food, personal development
- **Politics**: Policy, governance, current events
- **Arts & Literature**: Books, art, music, creative writing
- **Education**: Learning, teaching, academic insights
- **Crypto & Web3**: Blockchain, DeFi, cryptocurrency news

**Subscribing to Newsletters:**
1. Browse the directory or search for a newsletter
2. Click **Subscribe** on any newsletter
3. The feed is automatically added to your RSS subscriptions
4. New issues will appear in your RSS reader

**Newsletter Feed Discovery:**

Plethora can automatically discover RSS feeds from popular newsletter platforms:

- **Substack**: Add `/feed` to any Substack URL
  - Example: `https://author.substack.com` → `https://author.substack.com/feed`
- **Beehiiv**: Auto-discovers the `/feed` endpoint
- **Ghost blogs**: Auto-discovers the `/rss/` endpoint
- **Buttondown**: Add `/feed` to the newsletter URL
- **Generic**: Auto-discovers RSS feeds from HTML `<link>` tags

**Quick Subscribe from URL:**
1. Copy any newsletter URL
2. Click **Add Feed** in RSS tab
3. Paste the URL
4. Plethora auto-discovers the RSS feed
5. Click **Add Feed** to subscribe

**Finding Newsletter RSS Feeds:**

Most newsletter platforms publish RSS feeds:

| Platform | RSS Feed Pattern | Example |
|----------|------------------|---------|
| Substack | `https://[author].substack.com/feed` | `https://stratechery.substack.com/feed` |
| Beehiiv | `https://[newsletter].beehiiv.com/feed` | `https://banklesshq.beehiiv.com/feed` |
| Ghost | `https://[blog].ghost.io/rss/` | `https://blog.ghost.io/rss/` |
| Buttondown | `https://buttondown.email/[name]/feed` | `https://buttondown.email/newsletter/feed` |

**Supported Platforms:**
- Substack (most newsletters)
- Beehiiv
- Ghost blogs
- Buttondown
- ConvertKit
- Revue
- Medium publications
- WordPress sites (generic)

**Import/Export Newsletter Subscriptions:**
- **OPML Import**: Import from other RSS readers
- **OPML Export**: Backup your newsletter subscriptions
- Share subscriptions between devices

#### Feed Management

1. Click **RSS** tab
2. Click **Add Feed**
3. Enter feed URL
4. Set update interval
5. Enable auto-import to queue

**Feed Features:**
- Auto-poll for new articles
- Import articles as documents
- Extract key points automatically
- Create cards from feeds

**Recommended Feeds:**
- News sites (BBC, CNN, etc.)
- Blogs in your field
- Research journals
- Tech news (Hacker News, Ars Technica)

### YouTube Integration

**Video Import:**
1. Copy YouTube URL
2. Import as document
3. Plethora fetches:
   - Video metadata
   - Transcript (if available)
   - Chapter information
   - Comments (optional)

**Transcript Features:**
- Full transcript searchable
- Create extracts from transcript
- Sync transcript with video
- Create cards at timestamps

**Video Features Panel:**
- Open the **Panels** button in the video viewer
- Tabs for Bookmarks, Chapters, Transcript
- Bookmarks save timestamps for quick jumps
- Chapters can be fetched from YouTube

**Video Extracts:**
1. Open **Panels** → **Video Extracts**
2. Click **New**
3. Set start/end, a title, and optional transcript text
4. Choose **Add to Review Queue** to make the clip immediately eligible, or pick
   **Start reviewing on** a future date to keep it out of the queue until then
5. Save to create a reusable clip

A saved extract appears immediately in the source video's Extracts panel and in
the toolbar's **Extracts** tab. Its status shows **New**, **Seen · Not reviewed**,
or **Reviewed**, plus whether it is in the queue. Opening a queue item seeks to
the segment and marks it Seen only after playback is confirmed; rating the
extract changes only that extract's schedule. **Remove from queue** keeps the
saved clip and its review history, and **Review now** makes a future-scheduled
clip eligible immediately.

**SponsorBlock Integration:**
- Auto-skips sponsored segments in YouTube videos, local videos and audiobooks,
  using community-submitted data from sponsor.ajay.app
- On by default; a skipped segment shows a notification naming its category,
  with an **Undo** that returns to the start of the segment

**Configuring SponsorBlock:** [Settings] → [Integrations] → **SponsorBlock**
- **Enable SponsorBlock** — when off, no segment data is requested at all and
  playback is never moved on its own
- **Skip automatically** — when off, segments are still loaded and shown, but
  playback is not moved
- **Show skip notifications**
- **Privacy mode** — do not send view data to the service
- **Categories to skip** — only the ticked categories cause a skip
- **Reuse segment data for (hours)** — how long a fetched segment list is reused
  for the same video; set it to 0 to refetch on every play

These settings apply to playback. Downloaded pre-cuts always use SponsorBlock's
full default category set.

**Progress Tracking:**
- Resume from last position
- Mark watched sections
- Watch history

### Local Video Transcription (Desktop App)

Generate transcripts for local video files in the Tauri desktop app.

1. Open a local video
2. Open **Panels** → **Transcript**
3. Choose a model and language
4. Click **Generate Transcript**

**Transcript-First Video Slice Extraction:**
- Highlight any span across one or more transcript segments in YouTube or local video transcripts to reveal **Capture Video Slice `[mm:ss - mm:ss]`**, creating a timestamped video extract directly in your queue.

**Instant Local Media Playback & HLS Streaming:**
- Local audio/video files and HLS streams start playing immediately via streaming range requests without waiting for full-file buffering.

### Persistent TTS PiP & Role Voices (`MiniAudioPlayer`)

- **Collapsible Bottom-Right PiP**: Collapse the audio bar into a compact floating pill while reading or reviewing.
- **Waveform Scrub & Speed (`1.0x–2.5x`)**: Click anywhere on the waveform bar to seek and cycle playback speed between `1.0x`, `1.25x`, `1.5x`, `2.0x`, and `2.5x`.
- **Role Voices & Transition Chime**: Distinguishes **Extract** narration from **Q&A / Summary** prompts with a subtle transition chime and separate voice IDs.
- **`[B]` Bookmark Last 30s**: Press `B` (outside text inputs) or click **[B] 30s** to capture the last 30 seconds of spoken transcript as an audio bookmark snippet.

Notes:
- Transcription runs locally on your machine
- Requires a local file path (not available for web-only videos)

### Audiobook Transcription (Desktop App)

Create transcripts for audiobooks to enable text selection and sync.

1. Import an audiobook
2. Open the audiobook viewer
3. Click **Start Local Transcription**
4. Monitor progress and open the transcript panel

Notes:
- Transcription runs locally on your machine
- Models are managed in **Settings → Audio Transcription**

### OCR (Optical Character Recognition)

Extract text from images:

**Supported Providers:**
- Mirage Vision Engine (Local) — visual indexing across document ingestion, image occlusion, FTS5 search, and browser clips
- GLM-OCR (Local) — multimodal OCR via llama.cpp or vLLM
- Tesseract (Local)
- Google Cloud Vision
- AWS Textract
- Azure Computer Vision
- Marker (Local) — PDF to Markdown
- Nougat (Local) — scientific documents with math

**Use Cases:**
- Screenshot capture
- Scanned documents
- Images with text
- Handwritten notes

**Setup (Cloud Providers):**
1. Settings → OCR
2. Choose provider (Google, AWS, or Azure)
3. Configure API key and credentials
4. Select language(s)
5. Test with sample image

**Setup (GLM-OCR with llama.cpp):**

llama.cpp provides a lightweight local LLM server for GLM-OCR without requiring a GPU. It uses the OpenAI-compatible API on port 8080.

1. **Build llama.cpp** (if not already built):
   ```bash
   git clone https://github.com/ggml-org/llama.cpp.git
   cd llama.cpp
   cmake -B build
   cmake --build build --config Release -j$(nproc)
   ```

2. **Download a multimodal model** (GGUF format):
   ```bash
   # Qwen2.5-VL (recommended for OCR)
   huggingface-cli download bartowski/Qwen2.5-VL-7B-Instruct-GGUF \
     Qwen2.5-VL-7B-Instruct-Q4_K_M.gguf --local-dir models/
   ```

3. **Start the server**:
   ```bash
   ./build/bin/llama-server \
     -m models/Qwen2.5-VL-7B-Instruct-Q4_K_M.gguf \
     --port 8080 --host 0.0.0.0 -c 16384 -t $(nproc)
   ```

4. **Configure in Plethora**:
   - Settings → OCR → Provider: **GLM-OCR (Local)**
   - Backend: **vLLM (GPU)** (this is the llama.cpp/vLLM mode — works for both)
   - Endpoint: `http://localhost:8080/v1`
   - Model: your model filename (e.g., `Qwen2.5-VL-7B-Instruct-Q4_K_M.gguf`)

**Performance Tips:**
- Use `-c 16384` or higher for long documents (default 4096 is too small for most OCR tasks)
- Use `-t $(nproc)` to use all CPU threads
- Q4_K_M quantization offers the best quality/speed tradeoff for CPU inference
- For GPU acceleration, build llama.cpp with CUDA, Metal, or Vulkan support

**Setup (GLM-OCR with vLLM):**

vLLM provides GPU-accelerated inference for larger models. Requires an NVIDIA GPU with sufficient VRAM.

```bash
pip install -U vllm
vllm serve zai-org/GLM-OCR --allowed-local-media-path / --port 8080
```

Then configure Plethora the same way (endpoint `http://localhost:8080/v1`).

**Setup (GLM-OCR with Ollama):**

The simplest option for getting started — Ollama manages model downloads and runtime automatically.

1. Settings → OCR → Provider: **GLM-OCR (Local)**
2. Backend: **Ollama (CPU)**
3. Click **Download Ollama** (if not installed)
4. Click **Start Runtime**
5. Set model (e.g., `llava:7b` or `qwen2-vl:7b`)
6. Click **Pull Model**

**Math OCR:**
- Specialized handling for equations
- LaTeX output
- Symbol recognition
- Best for: Scientific papers, textbooks

### Command Palette

Quick access to all commands:

**Open:** `Ctrl+K` (or `Cmd+K` on Mac)

**Features:**
- Fuzzy search
- Keyboard navigation
- Recently used commands
- Search by name or shortcut
- Search results jump to the matching location in documents and highlight the query (PDF, EPUB, Web Imports)
- YouTube transcript matches seek to the timestamp and start playback
- Hover a document result to see additional matches from the same document

**Common Commands:**
- "Import document"
- "Start review"
- "Create card"
- "Open settings"
- "Export data"
- "Toggle Zen / Architect Density Mode" (`Ctrl/Cmd + \`)
- "Queue Ordering: Adaptive / Strict Manual"
- "Open Docked Q&A Creator" (`Ctrl/Cmd + Shift + Q`)
- "Chained Cloze from Selection"
- "Cycle Theme"

### Vimium Mode

Vim-style keyboard navigation for power users:

**Enable:** Settings → Keybindings → Enable Vimium

**Navigation:**
- `j` / `k`: Scroll down/up
- `h` / `l`: Scroll left/right
- `gg`: Go to top
- `G`: Go to bottom
- `/`: Search
- `n` / `N`: Next/previous search result

**Actions:**
- `f`: Link hints (clickable elements)
- `i`: Enter input mode
- `Escape`: Exit input mode

**Customization:**
- Remap keys
- Create custom commands
- Share keybinding configs

### Search & Filtering

Advanced search across all content:

**Full-Text Search:**
- Search card content, extracts, documents
- Boolean operators (AND, OR, NOT)
- Phrase search ("exact phrase")
- Wildcards (card*)

**Search Filters:**
- `category:programming`: Search in category
- `tag:urgent`: Search by tag
- `type:cloze`: Search by card type
- `due:today`: Search due cards
- `rating:again`: Search by rating

**Saved Searches:**
1. Perform search
2. Click "Save Search"
3. Name and save
4. Access from search dropdown

### Browser Extension

Connect Plethora with web browsing:

**Features:**
- Highlight web pages
- Create extracts from articles
- Sync with desktop app
- Quick-add to queue
- Browser-based reviews

**Setup:**
1. Install extension (Chrome/Firefox)
2. Pair with desktop app
3. Grant permissions
4. Start using!

**Usage:**
- Select text on webpage
- Click extension icon
- Choose "Add to Plethora"
- Syncs automatically

---

## Tips & Best Practices

### Card Creation

**DO:**
- Make cards specific (one fact per card)
- Use simple, clear language
- Include context in answers
- Add relevant examples
- Use cloze for relationships
- Keep questions concise

**DON'T:**
- Put multiple facts in one card
- Use vague wording
- Make questions too easy or too hard
- Copy large text blocks
- Use abbreviations without definition

**Example - Bad Card:**
```
Q: What is the function of the mitochondria and how does
it relate to ATP production in cellular respiration?
A: [Paragraph explanation]
```

**Example - Good Cards:**
```
Card 1:
Q: What is the primary function of mitochondria?
A: Produce ATP through cellular respiration

Card 2:
Q: What process does mitochondria use to produce ATP?
A: Cellular respiration (aerobic)

Card 3:
Q: What is the energy currency produced by mitochondria?
A: ATP (Adenosine Triphosphate)
```

### Study Routine

**Daily Schedule (20-30 min):**
1. **Morning**: Review due cards (15 min)
2. **Throughout day**: Create extracts from reading
3. **Evening**: Create cards from extracts (10-15 min)

**Weekly Schedule:**
- **Mon-Fri**: Regular reviews and card creation
- **Saturday**: Longer study sessions (1-2 hours)
- **Sunday**: Review analytics, adjust goals, organize

**Managing Large Volumes:**
- Set daily review limit (e.g., 50 cards)
- Prioritize by category (focus on one subject)
- Use smart queues to break down tasks
- Take breaks every 20-30 minutes

### Retention Optimization

**Improve Retention Rate:**
- Rate honestly (don't inflate ratings)
- Review consistently (daily is best)
- Get enough sleep (memory consolidates during sleep)
- Active recall (don't peek, think first)
- Spaced reviews (don't cram)

**Dealing with Forgetting:**
- Normal to forget 10-20% (depending on target retention)
- "Again" cards are learning opportunities
- If forgetting frequently (>30%), consider:
  - Lowering desired retention (85-90%)
  - Creating simpler cards
  - Adding more context
  - Reviewing more frequently

### Category Organization

**Best Practices:**
- Start broad, then subdivide
- Example: `Programming` → `Programming/Python` → `Programming/Python/Async`
- Use consistent naming
- Don't create too many (5-10 is manageable)
- Merge unused categories

**Example Category Structure:**
```
├── Programming
│   ├── Python
│   ├── Rust
│   └── Algorithms
├── Languages
│   ├── Spanish
│   └── Japanese
├── Science
│   ├── Physics
│   └── Biology
└── Professional
    ├── Project Management
    └── System Design
```

### Priority Management

**Priority Guidelines:**
- **100 (Critical)**: Exam prep, urgent work projects
- **80-90 (High)**: Current courses, active learning
- **60-70 (Medium)**: Ongoing interests, general knowledge
- **40-50 (Low)**: Nice-to-know, supplementary
- **0-20 (Archive)**: Reference only, rarely review

**Priority Scheduling:**
- Focus on 80+ priority for daily reviews
- Review 60-70 every few days
- Review 40-50 weekly
- Review 0-20 monthly or on-demand

### Using Preview Intervals

The **Preview Interval** feature shows you exactly when each card will appear next for all four ratings.

**How to Use:**
1. Read the card
2. Check the preview intervals below rating buttons
3. Choose rating based on:
   - Your current recall
   - How soon you want to see it again
   - Your schedule (e.g., exam coming up)

**Example Strategy:**
- Exam in 2 weeks: Rate "Easy" on important cards to see them again soon
- Busy day: Rate "Good" or "Easy" to space out reviews
- Want to master: Rate "Hard" to review more frequently

### Managing Overwhelm

**Too Many Cards Due?**
1. Set review limit (Settings → Review → Max Per Day)
2. Focus on high-priority items
3. Suspend low-priority categories temporarily
4. Consider lowering desired retention slightly

**Too Much Content to Process?**
1. Import documents gradually
2. Extract key points only (not everything)
3. Create cards selectively
4. Use categories to organize

**Burnout?**
1. Take a break (it's okay!)
2. Reduce daily limits
3. Suspend non-critical categories
4. Focus on one category at a time

---

## Troubleshooting

### Common Issues

#### Cards not appearing in review

**Possible Causes:**
- All cards reviewed for today
- Cards suspended
- Filter active hiding cards

**Solutions:**
1. Check "Due" count in Review tab
2. Review Queue → Ensure cards are unsuspended
3. Clear filters
4. Check review date (maybe cards scheduled for future)

#### Poor retention rate

**Symptoms:** Forgetting many cards, frequent "Again" ratings

**Solutions:**
1. **Review Card Quality**: Are cards clear? One fact per card?
2. **Lower Desired Retention**: Try 85% instead of 90%
3. **Review More Frequently**: Daily reviews, not cramming
4. **Add Context**: More information in answers
5. **Simplify Cards**: Break complex cards into simpler ones

#### Import failures

**Symptoms:** Document import fails or errors

**Solutions:**
1. **Check File Format**: Ensure supported format (PDF, EPUB, etc.)
2. **Check File Size**: Very large files may timeout
3. **Check URL**: Some sites block automated access
4. **Check Internet**: URL import requires connection
5. **Try Alternative**: Use copy-paste for web content

#### Performance issues

**Symptoms:** Slow loading, lag, freezes

**Solutions:**
1. **Large Database**: Archive old cards (Settings → Data → Archive)
2. **Many Images**: Images slow down loading
3. **System Resources**: Close other apps
4. **Rebuild Database**: Settings → Data → Rebuild (last resort)

#### OCR not working

**Symptoms:** OCR fails or produces poor results

**Solutions:**
1. **Check API Key**: Valid and has credits (cloud providers)
2. **Check Image Quality**: Clear, high-resolution images work best
3. **Check Language**: Correct language selected
4. **Try Alternative Provider**: Some work better for certain content
5. **Local OCR**: Use Tesseract if internet issues

#### llama.cpp not responding

**Symptoms:** "Error calling LLM" or connection refused to localhost:8080

**Solutions:**
1. **Check if server is running**: `curl http://localhost:8080/v1/models`
2. **Start the server**: see [OCR Setup](#ocr-optical-character-recognition) above
3. **Context size too small**: restart with `-c 16384` or higher
4. **Port in use**: another process may be using port 8080; check with `lsof -i :8080`
5. **Out of memory**: use a smaller quantization (Q3_K_M instead of Q4_K_M) or a smaller model

#### Ollama not starting

**Symptoms:** GLM-OCR Ollama runtime fails to start

**Solutions:**
1. **Install Ollama**: Use the Download button in Settings → OCR, or install from ollama.com
2. **Check binary path**: Set the Ollama Binary Path if not in default location
3. **Linux permissions**: You may need `sudo` to install or run the Ollama service

#### Windows: "The application has failed to start because its side-by-side configuration is incorrect"

**Symptoms:** On Windows, `plethora-tauri.exe` (or `pdf-reflow-diag.exe`) never opens a window. Instead you get a dialog that says the application's side-by-side configuration is incorrect and suggests `sxstrace.exe`. Nothing is written to Plethora's own logs, because the process is stopped **before any application code runs**.

**Confirmation:** Open Event Viewer → Windows Logs → Application and look for `SideBySide`, event ID 62, with a message like:

```
Activation context generation failed for "...\plethora-tauri.exe".
Error in manifest or policy file "...\plethora-tauri.exe" on line 1.
The required attribute "packageName" is missing from element "msix".
```

```powershell
Get-WinEvent -LogName Application -MaxEvents 300 |
  Where-Object { $_.ProviderName -eq 'SideBySide' } |
  Select-Object -First 3 TimeCreated, Id, Message | Format-List
```

**Cause:** The executable's **embedded application manifest** does not conform to the manifest schema, so Windows' Side-by-Side activation context generator rejects the whole manifest at line 1 and aborts process creation. This is a packaging defect in the build you installed, not a problem with your PC. It is fixed from Plethora 3.3.1 onward for the Windows installer.

**Solutions:**
1. **Install the current Plethora for Windows**: download the latest installer and install over the existing copy. On a broken 3.3.0 install the app cannot start at all, so it cannot update itself — the download-and-reinstall step is required, and your library and settings are kept.
2. **Confirm what you installed** (optional, needs the Windows SDK command-line tools): extract the manifest and look at the `<msix>` element:
   ```
   mt.exe -inputresource:"C:\Path\To\plethora-tauri.exe";#1 -out:%TEMP%\plethora.manifest
   ```
   A healthy manifest contains a single, empty `<msix ... />` element with `packageName`, `publisher` and `applicationId` attributes.
3. **Do not** reinstall the Microsoft Visual C++ Redistributable, run `sfc /scannow`, or re-register DLLs. The failure happens before any DLL is loaded, and the manifest's only dependency is the Microsoft Common Controls assembly that is part of Windows. These steps cannot change the outcome, and the error text does not point at them.

**Notes:**
- Package identity (Windows AI features) only becomes available when the identity package shipped with the installer can be registered, which requires it to be signed by a certificate your machine already trusts. If it cannot be registered, Plethora runs normally and only the identities-dependent Windows AI features stay off — Settings → On-device AI shows why.
- On Windows 10 2004 and later the same manifest element is what grants that identity; on older systems the application runs without it.

### Getting Help

**Resources:**
- **Documentation**: Check `docs/` folder for detailed guides
- **GitHub Issues**: Report bugs and feature requests
- **Community**: Join discussions, ask questions
- **Keyboard Shortcuts**: Press `?` in app for quick reference

**Debug Mode:**
Enable debug logging (Settings → Advanced → Debug Mode) to troubleshoot issues.

**Data Export:**
Export your data before major changes (Settings → Backup → Export)

### Recovery

**Accidental Deletion:**
1. Check backups (Settings → Backup)
2. Restore from recent backup
3. Contact support if no backup available

**Corrupted Database:**
1. Export data immediately
2. Rebuild database (Settings → Data → Rebuild)
3. Import exported data
4. Verify all data present

**Lost Progress:**
1. Check Analytics → Export for historical data
2. Restore from backup if needed
3. Sync with cloud provider if enabled

---

## Glossary

**Extract**: A piece of content extracted from a document, potential card material

**Learning Item**: Any item to be learned (flashcard, cloze, Q&A, etc.)

**Queue**: All items scheduled for review, organized by priority

**Review Session**: A period of actively recalling and rating cards

**FSRS**: Free Spaced Repetition Scheduler; FSRS-7 is the current production version with a dual-trace memory model (slow and fast stability traces)

**Stability (fast)**: The fast trace in FSRS-7's dual-trace model; paired with stability for retrievability

**Interval**: Time between reviews (e.g., 7 days)

**Stability**: How long a memory lasts (FSRS metric)

**Difficulty**: How hard an item is for you, 1-10 scale (FSRS metric)

**Retrievability**: Current probability of recall, 0-100% (FSRS metric)

**Desired Retention**: Target retention rate (typically 90%)

**Preview Interval**: Feature showing next review date for each rating option

**Cloze**: Fill-in-the-blank card type

**Suspend**: Temporarily hide item from reviews

**Category**: Subject area for organization

**Tag**: Custom label for cross-category organization

**Priority**: User-set importance (0-100)

---

## Keyboard Shortcut Reference

### Global Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl/Cmd + K` | Open command palette |
| `Ctrl/Cmd + P` | Open command palette (alternative) |
| `Ctrl/Cmd + ,` | Open settings |
| `Ctrl/Cmd + D` | Go to dashboard |
| `Ctrl/Cmd + Q` | Go to queue |
| `Ctrl/Cmd + R` | Start review |
| `Ctrl/Cmd + O` | Open document |
| `Ctrl/Cmd + N` | Import document (alternative) |
| `Ctrl/Cmd + +` | Increase interface zoom (desktop, 70–150%) |
| `Ctrl/Cmd + -` | Decrease interface zoom (desktop, 70–150%) |
| `Ctrl/Cmd + 0` | Reset interface zoom to 100% (desktop) |
| `Ctrl/Cmd + \` | Toggle Zen / Architect UI density mode |
| `Ctrl/Cmd + /` | Show keyboard shortcuts |
| `?` | Show keyboard shortcuts (no modifier) |

### Review Mode Shortcuts

| Shortcut | Action |
|----------|--------|
| `Space` | Show answer |
| `1` | Rate "Again" |
| `2` | Rate "Hard" |
| `3` | Rate "Good" |
| `4` | Rate "Easy" |
| `Ctrl/Cmd + Enter` | Show answer (alternative) |
| `Ctrl/Cmd + 1/2/3/4` | Rate without showing answer |
| `Esc` | End session |
| `Ctrl/Cmd + E` | Edit current card (not yet implemented) |
| `Ctrl/Cmd + D` | Delete current card (also used globally for "Go to dashboard") |
| `Ctrl/Cmd + S` | Suspend card |
| `Ctrl/Cmd + H` | Card history |

### Queue Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl/Cmd + F` | Focus search |
| `Ctrl/Cmd + A` | Select all |
| `Delete` | Delete selected |
| `Ctrl/Cmd + Click` | Multi-select |
| `Shift + Click` | Range select |

### Document Viewer Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl/Cmd + F` | Search in document |
| `Ctrl/Cmd + C` | Copy selected text |
| `Ctrl/Cmd + E` | Create extract from selection |
| `Ctrl/Cmd + H` | Highlight selection |
| `Ctrl/Cmd + Shift + Q` | Toggle docked Split Q&A Creator |
| `Ctrl/Cmd + J` | Toggle selection-anchored Socratic Margin thread |
| `C` | Create 1-keystroke Chained Cloze from selection |
| `B` | Bookmark & extract last 30s of active TTS/audio (outside inputs) |
| `Alt` (hold) | Ghost Context Peek inside Extract review |
| `Shift + Wheel` | Nudge priority ±5% on SelectionActionBar priority chip |
| `Shift + Drag` | Lasso-select nodes on 2D Knowledge Graph |
| `Ctrl/Cmd + Scroll` | Zoom the document (toolbar controls also available) |
| `F11` | Full screen |

---

## FAQ

**Q: How do I add newsletters to Plethora?**
A: You can add newsletters in two ways:
1. **Newsletter Directory**: Click RSS → Newsletter icon (📬) → Browse and subscribe to curated newsletters
2. **Direct URL**: Copy any newsletter URL (Substack, Beehiiv, etc.) → RSS → Add Feed → Paste URL. Plethora will auto-discover the RSS feed.

**Q: Why won't my NotebookLM video, audio, infographic, or slide deck display?**
A: Media artifacts need their file to be generated and ready before they can be previewed. Wait for generation to finish, then reopen the artifact — video/audio and infographics retry through an alternate media path automatically, and slide decks offer an "Open with alternate viewer" option when they do not load. If it still fails, reconnect NotebookLM in Settings → Integrations and regenerate the artifact.

**Q: Which newsletter platforms are supported?**
A: Plethora supports RSS feeds from Substack, Beehiiv, Ghost blogs, Buttondown, ConvertKit, Revue, Medium, and WordPress sites. Most newsletters publish RSS feeds - check the newsletter's website for an RSS link or try adding `/feed` to the URL.

**Q: How many cards should I review per day?**
A: Start with 20-50 per day. Adjust based on your schedule and goals. Consistency is more important than volume.

**Q: How many cards can I create per day?**
A: As many as you want, but focus on quality over quantity. 10-20 well-made cards are better than 50 poor ones.

**Q: What retention rate should I target?**
A: 90% is the recommended default. Adjust to 85% if you have too many reviews, or 95% for critical material.

**Q: Can I use Plethora for languages?**
A: Absolutely! See the [Language Learning](#language-learning) section for the full workflow — profiles, dictionary peek, the AI tutor, shadowing/dictation/pronunciation/writing practice, media-aligned replay, and study-plan gap recommendations. It's also excellent for vocabulary, grammar, and sentence cards — use cloze cards for grammar patterns.

**Q: How do I handle math equations?**
A: Use LaTeX syntax in cards. For OCR, use Mathpix provider for best results with math content.

**Q: Can I sync with Anki?**
A: Yes! Configure AnkiConnect in Settings → Integrations → Anki for bidirectional sync.

**Q: What's the difference between suspending and deleting?**
A: Suspending hides cards temporarily (can be unsuspended). Deleting removes permanently (can be restored from backup).

**Q: How often should I review?**
A: Daily is ideal. If you miss days, cards will accumulate but won't be "lost" - just catch up when you can.

**Q: Can I use Plethora on multiple devices?**
A: This edition does not automatically sync your library between devices. Use **Backup & Restore** to move a local copy of your library.

**Q: Is my data private?**
A: Your library is stored on your device. Optional services, such as configured AI providers or storage integrations, may receive data when you use them.

**Q: How do I export my cards?**
A: Settings → Backup → Export, or use Anki sync to export to .apkg format.

---

## Changelog

See [CHANGELOG.md](https://github.com/melpomenex/Plethora/blob/main/CHANGELOG.md) for version history and updates.

---

**Happy Learning! 🚀**

Built with ❤️ using Tauri + React + Rust
