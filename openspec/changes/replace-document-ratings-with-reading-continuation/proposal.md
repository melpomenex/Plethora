## Why

Leaving a proof open, finishing a chapter and recalling a fact provide different evidence. Plethora currently asks readers for grades, then applies different timing rules by client and can move the date again on startup.

## What Changes

- **BREAKING** Replace whole-document grades, pacing multipliers and implicit postponement with Continue later, Skip for now, Change date and Done reading. Keep every valid existing date and protect inactive documents.
- Make tomorrow the usual eligibility date. Rotate automatic document offers through Resume, Fair and Priority. Preserve manual access and independent mixed-session quotas.
- Store actual offers, user decisions, position and observed activity separately. Make changes undoable offline.
- **BREAKING** Fence old writers, including MCP and whole-row sync, before enabling the new contract. Keep a reversible legacy snapshot.
- Preserve flashcard scheduling, independent extracts, annotations, access to sources and existing timeboxes.

## Capabilities

### New Capabilities

- `reading-continuation` defines intent, calendar and reader interactions.
- `reading-offer-order` defines eligible document selection and fairness.
- `reading-evidence` defines anchors, observed activity and coverage.
- `reading-continuation-storage` governs atomic writes, compatibility, migration and verification.

### Modified Capabilities

- `document-rating` separates reading from grade-driven workflows.
- `document-interval-modifier` retires the multiplier and editor.
- `postpone-engine`, `postpone-settings` and `postpone-ui` separate document dates from interval calculations.
- `postpone-session-orchestration` excludes documents from automatic shifts.
- `queue-bulk-actions` makes document targeting explicit.
- `scroll-mode-queue-order` preserves sequential sessions and changes Optimal document selection.
- `queue-overlay-activation` and `queue-tactile-orbs` restrict grading gestures and feedback to graded entities.

## Impact

One coordinated change because the date promise depends on every writer and offer surface sharing the same gate. Affects Rust, SQLite, Tauri mobile, web IndexedDB, sync protocol and server admission, import/export, reader controls, activity statistics, Queue and Schedule. No new service, trained model or required settings panel. Implementation is deferred. See [design](design.md), [investigation](investigation.md) and [verification](verification.md).

See the [design validation record](validation.md) for the checks performed and existing repository failures.
