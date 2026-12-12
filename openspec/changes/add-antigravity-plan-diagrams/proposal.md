## Why
Learners who already use Antigravity should be able to draw a diagram without adding another API account or key.
## What Changes
- Add desktop AI Settings connection using the official Antigravity CLI and its existing Google account session.
- Add an explicit diagram action to general-knowledge Document Q&A.
- Validate quota via the official CLI, block API-key and custom route configuration, and never fall back to another provider.
## Impact
- Affected specs: antigravity-plan-diagrams
- Affected code: native CLI bridge, AI Settings, Document Q&A, Settings search.
