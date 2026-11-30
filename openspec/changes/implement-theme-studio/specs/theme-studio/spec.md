## ADDED Requirements

### Requirement: Full-featured Theme Studio with undo/redo and non-destructive preview
The system SHALL provide a keyboard-accessible Theme Studio covering Colors, Materials, Typography, Geometry, Background, Animation, Effects, Reader, and Dynamic modifiers, with undo/redo, per-property reset, contrast warnings, and Apply / Save as New Theme / Cancel actions.

#### Scenario: Undo/redo and cancel preserve committed theme
- **WHEN** a user modifies colors and typography in Theme Studio, undoes one change, and clicks Cancel
- **THEN** the committed application theme remains unchanged and no partial draft is persisted

#### Scenario: Contrast warning surfaces for low-contrast edits
- **WHEN** the user picks a foreground/background combination below WCAG AA 4.5:1
- **THEN** Theme Studio displays a visible contrast warning with a one-click auto-fix action
