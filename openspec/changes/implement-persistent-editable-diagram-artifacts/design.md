## Context

See `proposal.md` — Why. SQLite migrations end at `173`; `AiConversationRepository` handles conversation messages.

## Goals / Non-Goals

**Goals:**
- Additive SQLite migration `176_add_visual_diagram_artifacts` without breaking existing conversation tables.
- Cross-platform persistence (SQLite in Tauri, IndexedDB in PWA/browser).
- Revision history and v1 `LessonVisual` backward compatibility.

**Non-Goals:**
- Modifying existing `src-tauri/src/sync/` table sync scope unless explicitly requested.

## Decisions

- **Dedicated `visual_diagram_artifacts` table keyed by `conversation_id` and `message_id`**: Avoids bloating `ai_messages` rows with 50–250 KB SVG payloads while keeping clean relational links.
- **Security**: Re-sanitize or verify `sanitizedSvg` on load if schema version upgrades; enforce conversation-scoped queries to prevent cross-conversation artifact access.

## Verification Requirements

- Rust tests verify migration 176 and CRUD round-trip.
- Vitest tests verify offline persistence, revision history, v1 migration, and conversational edit resolution.
