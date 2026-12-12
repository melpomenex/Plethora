# Connect AI subscriptions in Plethora

## Why

Learners should be able to use eligible accounts they already pay for, without a separate API key or a wall of sign-in buttons.

## What changes

- Add a compact AI Settings picker for subscription connections and a default chat model. Leave existing API-key and local-provider settings intact.
- Route eligible subscription requests only through documented provider integrations, with explicit authorization, honest billing labels, and no silent fallback.
- Keep assistant chat and optional automatic illustration roles distinct. Google Antigravity remains an official-harness illustration route, not a raw chat endpoint.
