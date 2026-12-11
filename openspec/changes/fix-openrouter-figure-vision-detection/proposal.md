## Why
The vision picker rejects enabled OpenRouter Qwen3.8 Flash and Muse Ember 1.1 because their model IDs contain none of its expected vision markers, even though OpenRouter advertises image input.

## What Changes
- Recognize verified image-capable OpenRouter IDs in the shared vision capability check.
- Preserve the existing fail-closed selection and disclosure behavior, without provider discovery requests or changes to user settings.

## Capabilities
### New Capabilities
- `pdf-figure-tutoring`: Recognize verified OpenRouter vision models whose IDs have no vision marker.

## Impact
Shared vision detection, figure picker and regression coverage. No provider requests are needed to resolve the known models.
