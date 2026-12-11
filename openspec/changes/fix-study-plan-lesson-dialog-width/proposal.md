## Why

The Start lesson dialog allocates desktop width, but the lesson frame inside it can shrink to its padding in a centered flex column, wrapping headings one character per line.

## What Changes

- Make the lesson frame use the available dialog width before applying its max width and container queries.
- Cover the real Start lesson route with viewport geometry assertions rather than only testing the standalone fixture.

## Capabilities

### Modified Capabilities

- `visual-study-lesson-workspace`: Readable sizing inside the Study Plan lesson dialog.

## Impact

Shared lesson-frame CSS and Study Plans layout tests. No data changes.
