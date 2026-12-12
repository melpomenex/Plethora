## 1. Capabilities & Protocol

- [x] 1.1 Implement `src/lib/visuals/agent/capabilities.ts` and verify dynamic capability resolution across cloud, OpenRouter, custom OpenAI-compatible, and local Ollama providers.
- [x] 1.2 Implement `src/lib/visuals/agent/protocol.ts` (`splitInlineVisualsV2`) and update `src/lib/ai/assistant/inlineVisuals.ts`; verify backward compatibility and streaming partial placeholders via unit tests.

## 2. Visual Tools & Agent Loop

- [x] 2.1 Implement consolidated batched tool executor in `src/lib/visuals/agent/tools.ts` and verify schema-on-demand, edit patching, and budget/privacy checks pass unit tests.
