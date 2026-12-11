## Why
A PDF that has already loaded may display a blank canvas after switching to another workspace tab and back, especially in a zoomed desktop reader. Returning to the tab should not require reopening the file or resetting the view.

## What Changes
- Refresh visible fixed-page canvases following reader reactivation, without reloading the PDF or changing its viewport.
- Ignore zero-sized scroll geometry while a tab is hidden.
- Add regression coverage through the actual mounted-tab lifecycle.

## Capabilities
### New Capabilities
- `pdf-tab-activation`: Keep fixed PDF pages painted and preserve the reader's place when its tab becomes visible again.
