## ADDED Requirements

### Requirement: Lesson content fills its dialog
Starting a lesson from the Study Plan editor SHALL provide readable horizontal space for the title, prompt and answer controls, even when the frame is an inline-size query container inside a flex dialog.

#### Scenario: Starting a lesson from the editor
- **WHEN** the learner selects Start lesson in the plan editor
- **THEN** the lesson uses the available width up to the designed content cap instead of collapsing to a one-character column
- **AND** the answer controls remain visible without horizontal scrolling at laptop and mobile widths

### Requirement: A Study Plan lesson owns keyboard focus and Back while open
Starting a lesson from the Study Plan editor SHALL place keyboard focus inside the lesson, contain tab navigation, and restore focus to the opening control when it remains available. Escape and the app's Back action SHALL dismiss only the topmost lesson surface.

#### Scenario: Close a nested source drawer before the lesson
- **WHEN** the learner opens the lesson's source drawer and presses Escape or invokes the app's Back action
- **THEN** only the source drawer closes and focus returns to View source
- **AND** a second Escape or Back closes the lesson and restores focus to its opener when available
