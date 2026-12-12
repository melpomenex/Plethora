## 1. Shared Inline Presentation UI

- [x] 1.1 Implement `src/components/visuals/UniversalDiagramCard.tsx`, `ExpandedDiagramDialog.tsx`, and `visualDiagram.css`; verify expand, zoom/pan, SVG/PNG export, and mobile layout via component tests.
- [x] 1.2 Upgrade `src/components/common/AssistantResponseContent.tsx` and `src/components/study-plans/lessons/LessonIllustration.tsx` to render `VisualArtifactV2` and legacy `LessonVisual` seamlessly.

## 2. Universal Surface Integration

- [x] 2.1 Update prompt builders (`promptBuilder.ts`, `libraryTask.ts`, `tutorTask.ts`, `lessonSideTask.ts`, `freeformGoalTask.ts`, `passageReasoningTask.ts`) with concise automatic visual intent instructions.
- [x] 2.2 Wire `CommandCenter.tsx`, `SocraticMarginThread.tsx`, `LessonSideQuestions.tsx`, `GoalTeachingSession.tsx`, `PassagePractice.tsx`, and `LanguageTutorHost.tsx` to render inline diagrams; verify surface coverage tests pass.
