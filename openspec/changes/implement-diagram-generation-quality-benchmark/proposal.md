## Why

Claims that the Universal Visual Engine improves diagram quality and structural validity for inexpensive models (DeepSeek, MiniMax, Qwen, Mercury, local Ollama) must be backed by a reproducible benchmark corpus rather than anecdotal examples.

## What Changes

- Create a reproducible 200+ task visual benchmark corpus (`scripts/visual-benchmark/corpus.json`) spanning 10+ academic and conceptual domains, including novel non-template prompts, follow-up edits, source-grounded prompts, and adversarial security payloads.
- Implement `scripts/visual-benchmark/evaluator.mjs` and `run-benchmark.mjs` supporting deterministic mode (all strategies & fixtures, zero API keys required) and live-model mode (DeepSeek, MiniMax, Qwen, Mercury, OpenRouter, Ollama, frontier reference when configured), outputting JSON metrics and an inspectable HTML gallery.

## Capabilities

### New Capabilities
- `diagram-generation-quality-benchmark`: Reproducible 200+ task visual generation benchmark corpus, deterministic & live-model evaluator, and HTML review gallery.

### Modified Capabilities

## Impact

- Affected code: `scripts/visual-benchmark/corpus.json`, `scripts/visual-benchmark/evaluator.mjs`, `scripts/visual-benchmark/run-benchmark.mjs`.
