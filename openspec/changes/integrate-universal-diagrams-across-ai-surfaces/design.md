## Context

See `proposal.md` — Why. Most surfaces already use `AssistantResponseContent`, while `CommandCenter`, `SocraticMarginThread`, `LessonSideQuestions`, `GoalTeachingSession`, `PassagePractice`, and `LanguageTutorHost` currently render custom text or limited visuals.

## Goals / Non-Goals

**Goals:**
- Provide `UniversalDiagramCard` and `ExpandedDiagramDialog` with zoom, pan, SVG/PNG export, provenance badges, and accessibility.
- Upgrade all remaining custom-text conversational surfaces to use shared visual rendering.
- Preserve existing Assistant scroll behavior and mobile responsiveness.

**Non-Goals:**
- Rewriting non-conversational UI surfaces.

## Decisions

- **Shared component adoption**: Route all conversational markdown/visual outputs through `AssistantResponseContent` or `UniversalDiagramCard` so future surfaces inherit universal diagrams automatically.
- **Cross-Platform**: Touch-friendly pinch/drag pan and scroll-contained mobile diagrams.

## Verification Requirements

- Component tests verify inline rendering, expand modal, export actions, streaming placeholder, mobile viewport layout, Document Q&A, Ask Library, and Study Plans surfaces.
