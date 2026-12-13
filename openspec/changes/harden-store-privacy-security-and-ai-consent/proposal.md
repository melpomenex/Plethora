## Why

An acknowledgement for one BYO provider currently covers unrelated recipients, and a missing presenter permits transmission. The iOS HealthKit entitlement override is disabled while the plugin is linked, and a shared backup helper complicates removal.

## What Changes

- **BREAKING** Replace class-wide AI acceptance with revocable, versioned grants at outbound requests. Ignore old grants.
- Protect credentials in platform storage and scope use to intended destinations.
- Validate active content and isolate privileged WebViews from imports and remote pages.
- Exclude unqualified Apple Health integrations while preserving local manual tracking and backup exclusion.
- Derive purpose strings and disclosures from verified release behavior and inspect final SDK manifests.

## Capabilities

### New Capabilities

- `distribution-privacy-boundaries` governs release-specific data egress, rendering and native eligibility.

### Modified Capabilities

None. This extends the existing privacy-data-control requirements. It supersedes the provider-class acceptance design in complete-ios-apple-privacy-compliance.

## Impact

Affects AI transport adapters, disclosure UI, credential stores, Tauri permissions, visual renderers, Health Vault, Swift plugins, iOS generator, release checks and submission documents. Depends on unify-platform-and-distribution-capability-policy and enforce-compile-time-store-feature-isolation. Supplies evidence to implement-ios-and-google-play-release-qualification.
