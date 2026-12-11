## Why
Dragging through a figure caption in a fixed-layout PDF can unexpectedly select an adjacent column and labels inside the figure. This makes copied text, highlights and passage practice inaccurate.

## What Changes
- Keep visually separate text runs apart, even on pages with no consistent column gutter.
- Keep a mouse drag within a confidently connected visual text lane when both ends are in that lane.
- Retain normal range behavior for intentional cross-column and cross-page selections.

## Capabilities
### New Capabilities
- `pdf-passage-selection-layout`: Geometric selection for fixed-layout PDF text on mixed layouts.

## Impact
PDF geometric selection and its consumers. No new dependency, OCR change or data migration.
