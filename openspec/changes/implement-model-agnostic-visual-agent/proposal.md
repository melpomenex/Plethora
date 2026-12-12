## Why

Plethora users configure diverse providers — inexpensive DeepSeek, MiniMax, Qwen, and Inception Mercury models, OpenRouter, OpenAI, Anthropic, Gemini, and local Ollama/on-device models — many of which are text-only or lack reliable native tool calling or strict JSON schema support.

## What Changes

- Implement dynamic capability discovery (`src/lib/visuals/agent/capabilities.ts`) from Plethora's live provider/model registry without hardcoded outdated model names or silent paid model substitution.
- Implement consolidated visual-generation tool contracts (`src/lib/visuals/agent/tools.ts`) and a streaming-safe structured-text fallback protocol (`src/lib/visuals/agent/protocol.ts`) supporting `plethora-visual`, `plethora-diagram`, and `plethora-svg` blocks.
- Integrate with `enforceAssistantPrivacyAndConsent` and `ensureCloudAiDisclosure` so visual agent steps never bypass privacy or billing gates.

## Capabilities

### New Capabilities
- `model-agnostic-visual-agent`: Provider-neutral visual tool surface, streaming fallback protocol, capability-adaptive execution, and budget/privacy enforcement.

### Modified Capabilities

## Impact

- Affected code: `src/lib/visuals/agent/capabilities.ts`, `src/lib/visuals/agent/tools.ts`, `src/lib/visuals/agent/protocol.ts`, `src/lib/ai/assistant/inlineVisuals.ts`.
