## 1. Inventory and consent

- [x] 1.1 Trace AI, sync, secrets, WebView and health flows and record applicable policies and gaps.
- [x] 1.2 Replace provider-class grants with scoped revocable consent, clear old authority and update disclosure UI.
- [x] 1.3 Enforce consent and strict local/document rules at every transport including retries, native commands, background and automated paths.
- [x] 1.4 Verify routing, scope, concurrency, restart, missing UI, revocation and cancellation with no-send tests.

## 2. Secrets and rendering

- [x] 2.1 Protect native credentials, endpoint binding, migrations and lifecycle cleanup. Test failure and export paths.
- [x] 2.2 Harden declarative SVG processing and test malformed inputs and complexity limits.
- [ ] 2.3 Verify navigation, CSP, imports, privileged IPC and tool isolation on shipped builds (verified in source/tests and unsigned Play AAB manifest; signed builds pending).

## 3. Health and release evidence

- [x] 3.1 Separate backup exclusion and gate HealthKit bridge, stale connections, catalog and UI without removing manual tracking.
- [x] 3.2 Exercise health canaries across exports, indexing, automated AI, sync, backups, telemetry and local analytics.
- [x] 3.3 Generate unique contextual permissions and verify deterministic regeneration.
- [ ] 3.4 Inspect signed artifacts, SDK manifests, entitlements, device denial behavior, required reasons, data retention and public disclosures on each store channel (blocked on signed Play AAB, macOS Xcode IPA, and physical devices).
