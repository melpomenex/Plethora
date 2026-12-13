## Why

The current readiness helper returns true for every input, the iOS archive script accepts an overridden profile and Gradle permits debug credentials for release. Apple and Google need separately inspected builds, with evidence that survives handoff between engineering and release owners.

## What Changes

- **BREAKING** Replace unconditional readiness claims with explicit outcomes bound to a commit, policy, target and artifact digest. Existing results confer no eligibility.
- Reject inconsistent distribution, signing, SDK and configuration inputs in store entry points. Preserve desktop and sideload workflows.
- Inspect mobile packages and related artifacts, produce JSON and Markdown evidence, and require human and device records before release.

## Capabilities

### New Capabilities

- `mobile-store-qualification` covers artifact identity, inspection and submission evidence.

### Modified Capabilities

None. This implements verification for commercial-release-readiness and supplements release-candidate-gate.

## Impact

Affects mobile build scripts, Gradle, GitHub Actions, the TypeScript readiness helper, release tests and operator documentation. Depends on the canonical distribution policy, isolation, content removal and privacy changes. No user library migration, submission or live infrastructure change.
