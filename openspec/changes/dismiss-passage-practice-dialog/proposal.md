## Why
Returning to the PDF from reader passage practice requires a visible exit action. Backdrop clicks and Escape should behave like other dismissible reader overlays.

## What Changes
- Close reader passage practice on a completed backdrop click or Escape.
- Keep inside clicks and drags from the exercise to the backdrop non-destructive.
- Dismiss a nested source drawer first and retain the exercise when closing that drawer.

## Capabilities
### New Capabilities
- `passage-practice-dismissal`: Reliable dismissal for the reader practice overlay.

## Impact
Reader passage practice dialog and visual regression tests. No data migration.
