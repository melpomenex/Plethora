# Reading Continuation Guide & API Compatibility

## Overview

Whole-document reading uses **Continue later**, **Skip for now**, **Change date**, and **Done reading** instead of numeric FSRS grades (`Again`–`Easy`) or pacing multipliers. Flashcards and independent extracts keep FSRS scheduling unchanged.

## Actions & Worked Examples

1. **Continue later**: Arms tomorrow's local civil day (`00:00` in the action timezone) unless a later explicit gate already exists, in which case the existing future date is preserved.
2. **Change date (Pick)**: Explicitly sets `Today`, `Tomorrow`, `+3`, `+7`, `Standard revisit` (1–365 days, default 7), or a custom Gregorian `YYYY-MM-DD` date. Picking `Today` replaces any future gate and makes the document immediately eligible.
3. **Skip for now**: Keeps your saved date and priority untouched, suppresses the document through today (`S = tomorrow`), and lowers priority offers for 7 calendar days (`Q = today + 7`). If all eligible candidates are demoted, the fallback can still offer it first.
4. **Done reading / Restore reading**: Sets or clears `done` without archiving or deleting the document, and preserves any unconsumed resume token or future date.

## Offer Order (Resume → Fair → Priority)

Automatic document slots rotate `R → F → P → R`:
- **Resume (`R`)**: Unconsumed resume token with `Q <= now`, ordered by `(G, tokenKey, id)`.
- **Fair (`F`)**: All eligible documents (`G <= now`, `S <= now`), ordered by `(T, id)`.
- **Priority (`P`)**: Eligible non-demoted documents (`Q <= now`), ordered by `(-priority, T, id)`.

## Shortcuts, Undo & Recovery

- Action strip supports keyboard navigation (`Tab`, `Enter`/`Space`, `Escape` to close the date picker and restore focus).
- Every committed decision surfaces a durable **Undo** receipt (guarded compensating write) alongside **Reopen** / **Suspend** options where applicable.
- After an interruption or crash, **Manual Resume** restores the last durable format anchor without fabricating elapsed time.

## API & MCP Compatibility Notes

- Typed commands: `get_reading_stop_context`, `submit_reading_stop`, and MCP `reading_continuation_action`.
- Legacy `rate_document`, `rate_document_engaging`, and MCP `rate_document` refuse migrated live documents (`reading_projection` with `deleted = 0`).
- Sync requires `x-plethora-sync-protocol-version: 1` and `x-plethora-reading-epoch: 2` with `reading_continuation_v2` `append_event` operations once an owner is upgraded to epoch 2.
