## Why
PDF figure explanations use an 85-second UI timeout for local Ollama and cloud inference alike. Local requests that queue or slowly generate can outlast it, and removing the spinner does not cancel the native request.

## What Changes
- Use a cancellable, endpoint-pinned native stream for loopback Ollama figure inference, with a longer bounded deadline and visible elapsed time.
- Request concise JSON without extended thinking for figure inference only; keep cloud transport and privacy checks unchanged.

## Capabilities
### New Capabilities
- `local-pdf-figure-response`: Report and cancel in-flight local figure inference without discarding the selected crop.
