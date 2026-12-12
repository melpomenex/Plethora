## Why

Plethora has over a dozen conversational AI surfaces (Main Assistant, Document Q&A, Ask Library, Reader Assistant, AskSheet, Ask Plethora, Socratic Margin Thread, TutorSheet, Study Mode, Guided Lessons, Lesson Side Questions, Goal Teaching Sessions, Passage Practice, Flashcard Studio, Language Tutor, NotebookLM). Universal diagrams must work across all applicable surfaces through shared infrastructure rather than per-surface silos.

## What Changes

- Upgrade `AssistantResponseContent` (`src/components/common/AssistantResponseContent.tsx`) and `UniversalDiagramCard` (`src/components/visuals/UniversalDiagramCard.tsx`) with inline placement, stable streaming placeholders, zoom/pan modal, SVG/PNG export, copy/retry/cancel controls, and mobile-legible responsive layout.
- Wire automatic visual intent instructions and shared rendering across every applicable conversational surface and prompt builder.

## Capabilities

### New Capabilities
- `universal-ai-surface-diagrams`: Shared inline diagram presentation, responsive/mobile controls, and universal integration across all Plethora conversational AI surfaces.

### Modified Capabilities

## Impact

- Affected code: `src/components/visuals/*`, `src/components/common/AssistantResponseContent.tsx`, `src/lib/ai/assistant/promptBuilder.ts`, `src/lib/ai/tasks/definitions/*`, `src/components/search/CommandCenter.tsx`, `src/components/viewer/SocraticMarginThread.tsx`, `src/components/study-plans/lessons/*`, `src/components/language/LanguageTutorHost.tsx`.
