## ADDED Requirements

### Requirement: Repaint retained PDF pages on tab return
On returning to a retained fixed-layout PDF tab, the reader SHALL recover its page paint without reopening the loaded PDF or changing the user's page, zoom, and scroll position. Hidden tab dimensions SHALL NOT overwrite the last visible reading geometry.

#### Scenario: Open Settings and return to a zoomed PDF
- **WHEN** a reader switches to another tab and back while reading a zoomed PDF
- **THEN** the original document is visible at the same position and zoom, even if the hidden page canvas lost its pixels
