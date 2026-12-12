## Context

See `proposal.md` — Why. Plethora's provider layer (`src/lib/ai/providers/`) currently sets `toolCalling: false` and uses prompt-based structured JSON with `runTask`.

## Goals / Non-Goals

**Goals:**
- Resolve `ModelVisualCapabilities` dynamically from `AIProvider` and `LLMProviderConfig`.
- Support batched visual tools (`create_diagram`, `get_visual_capabilities`, `get_diagram_schema`, `write_svg`, `edit_svg`, `create_scene`, `patch_scene`, `render_diagram`, `inspect_diagram`, `validate_diagram`, `publish_diagram`).
- Parse `plethora-visual`, `plethora-diagram`, and `plethora-svg` blocks incrementally during streaming while preserving ordinary code blocks.

**Non-Goals:**
- Silently switching the user's model to a frontier vision model.

## Decisions

- **Dual invocation path**: Native tool adapter when available + tagged structured-text protocol fallback for all other models.
- **On-demand schema retrieval**: Keep default prompt instructions concise; expose full schemas via `get_diagram_schema` to minimize token overhead on inexpensive models.
- **Failure Behavior**: Malformed JSON/SVG yields actionable, concise model-readable errors; if unrecoverable, readable prose is preserved.

## Verification Requirements

- Unit tests cover DeepSeek/MiniMax/Qwen/Mercury/Ollama capability resolution, streaming partial buffers, ordinary code-fence non-interference, and privacy gate enforcement.
