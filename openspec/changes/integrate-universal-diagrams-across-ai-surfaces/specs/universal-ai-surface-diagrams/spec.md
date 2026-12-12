## ADDED Requirements

### Requirement: Universal inline presentation across all conversational surfaces
Plethora SHALL render inline universal diagrams across Main Assistant, Reader Assistant, PWA Assistant, Document Q&A, Ask Library, AskSheet, Ask Plethora, Socratic Margin Thread, TutorSheet, Study Mode, Guided Lessons, Lesson Side Questions, Goal Teaching Sessions, Passage Practice, Flashcard Studio, Language Tutor, and NotebookLM via shared presentation components.

#### Scenario: Diagram renders inline in Document Q&A, Ask Library, and Study Plans
- **WHEN** a model includes a visual block in Document Q&A, Ask Library (`CommandCenter`), or Lesson Side Questions
- **THEN** the response renders the diagram inline between explanatory paragraphs with expand, SVG/PNG export, and accessible caption controls.

#### Scenario: Streaming and mobile legibility are preserved
- **WHEN** a diagram is streaming or viewed on a mobile-sized viewport
- **THEN** a stable placeholder is shown during streaming without rendering partial invalid SVG or causing scroll jumps, and large diagrams remain legible via horizontal pan/zoom rather than shrinking labels below readability.
