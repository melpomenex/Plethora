## Why

Start Learning ranks activities against a time budget, but the budget does not govern execution. Learners need to move from a review block into incremental work with their time and progress intact.

## What Changes

- Run Start Learning through the existing persisted session with separate active-time allocations and Flexible, Guided, and Strict policies.
- Bind the review batch and incremental surfaces to the current activity, including shared reader and media checkpoints.
- Redistribute the remaining budget through DAQE plan order at activity boundaries.
- Provide recovery, session controls, transitions and summaries from the Dashboard and learning surfaces.
- Verify timing, persistence, scheduling, queue, media and assessment invariants with automated tests.

## Capabilities

### New Capabilities

- `timed-learning-session` governs active time, boundaries, and recovery within the existing learning runtime.
- `timed-learning-surface-adapters` defines ownership and checkpointing at existing surface boundaries.
- `adaptive-session-time-allocation` allocates runtime budgets to DAQE-ranked stages.
- `guided-session-controls` defines the Dashboard and global controls.
- `timed-session-acceptance` defines the integrated regression gate.

### Modified Capabilities

Existing learning runtime, review scheduling, queue order, canonical evidence and exam rules remain the underlying contracts.

## Impact

The frontend session store, DAQE planner, Review, Scroll Mode, application shell, canonical event bus, and audio owner participate. Existing backend scheduling and checkpoint APIs are reused across desktop, mobile and browser.
