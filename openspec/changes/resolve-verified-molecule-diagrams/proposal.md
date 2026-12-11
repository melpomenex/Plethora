## Why

Four offline examples are not enough for general chemistry tutoring. A renderer can draw a structure, but it cannot verify that a name refers to the model's proposed bonds.

## What Changes

- Resolve exact compound names through PubChem on explicit learner action for compounds not available offline.
- Draw SVG from source-verified structure data, with a labeled reference image fallback, a source identifier, and explicit disambiguation instead of drawing guessed structures.
- Limit outbound data to the displayed name, and preserve the existing offline illustrations, answer text, and responsive layout.
- Document the supported workflow and limitations in all handbook locales.

## Impact

- Affected specs: compound-illustrations (new)
- Affected code: the shared chat and lesson molecule renderer, compound lookup transport, all handbook locales
