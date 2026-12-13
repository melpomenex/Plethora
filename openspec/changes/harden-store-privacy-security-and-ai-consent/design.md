## Context

The existing gate in src/lib/privacy/cloudAiDisclosure.ts recognizes two classes and allows UI registration races. The iOS Health Vault needs backup exclusion even without native sensor integrations. A generated project may retain old entitlements. The SVG renderer already has a declarative allowlist and element limits.

## Goals / Non-Goals

Protect real dispatch paths across distributions and retain useful offline and manual workflows. Exclude unqualified Apple Health access on initial store builds. This does not authorize new processing, diagnose health conditions or establish provider eligibility.

## Decisions

1. Keep disclosure state device-local. Canonicalize origins, recipient and processor identity and data categories, record scope and revision, invalidate class-only acknowledgements and independently check privacy at dispatch. No prompt on exact approved reuse. Fail closed on unrecognized recipients, cancellation, missing UI or denied privacy. Separate cloud authority from spend controls and settings sync.
2. Bind secrets to provider endpoints. Use protected native storage and session-only handling where secure persistence is unavailable. Migrate with read-back before source cleanup. Avoid secret-bearing diagnostics.
3. Continue bundled declarative rendering. Apply allowlists and complexity limits before insertion. Isolate external documents from trusted IPC and check tool authorization independently.
4. Keep the vault in separate storage and move iCloud exclusion to a Foundation-only plugin. Remove HealthKit at compile and package time through canonical policy. Exclude provider catalog actions and stale sync. Fail vault opening if exclusion fails. Keep manual imports and sleep entries.
5. Generate permissions from source overrides and compare final archives against policy, SDK contents, observed transports and retention evidence. Require human review of unresolved data collection. Coordinate store entitlements through the distribution and compile-time changes.

## Risks / Trade-offs

Reauthorization may interrupt unattended work. Never retry through another recipient. Existing local data remains in place on upgrade. Roll back a broken connector by disabling it without reverting grant validation or restoring plaintext. Physical backup checks, SDK reports, native protected storage and review decisions require platform evidence.
