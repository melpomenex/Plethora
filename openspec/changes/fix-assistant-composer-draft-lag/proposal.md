## Why
Keystrokes in the desktop Assistant synchronously parse, normalize and serialize the complete saved conversation index. Cost grows with accumulated document chats even if only the current draft changes.

## What Changes
- Coalesce draft-only edits until typing pauses and flush on blur, document switch, or page exit.
- Preserve immediate transcript writes and existing snapshot format; merge draft saves with the latest transcript.
- Keep unchanged assistant answers out of composer-only render work.

## Capabilities
### New Capabilities
- `assistant-composer-responsiveness`: Responsive document chat input with durable drafts.

## Impact
Desktop Assistant. No migration, external service, or provider configuration change.
