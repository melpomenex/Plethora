## Context

The Linux checkout contains old independent APKs. Apple tooling and a current signed store artifact are absent. A source scan alone cannot certify the package.

## Goals / Non-Goals

Protect both production entry points, preserve non-store workflows and collect reproducible evidence without uploading, issuing credentials or changing deployment floors.

## Decisions

Use the channels from unify-platform-and-distribution-capability-policy. Bind both release scripts and lower-level build checks to the same identifiers. Inspect the base Tauri config after applying platform merge semantics, then inspect actual files to catch generated resources. Require fresh exact output paths or explicit artifact input. Keep secrets out of reports and avoid shell interpolation.

Use SHA-256, Git revision and the policy digest to detect stale evidence. Inspect the IPA and archive on macOS using signed entitlements and native tools. Inspect the AAB with bundletool and Java signing tools plus derived APKs and native libraries. Keep manual evidence under release-owner control, outside app state. Migrate by invalidating all old readiness booleans. Produce incomplete reports even on hosts missing SDKs.

Verification depends on enforce-compile-time-store-feature-isolation for graph evidence, remove-shadow-libraries-and-legacy-transcript-infrastructure for acquisition paths, and harden-store-privacy-security-and-ai-consent for privacy tests. Require device, migration, accessibility and reviewer records against the same candidate before submission.

## Risks / Trade-offs

A digest identifies bytes but cannot establish trusted provenance on its own. Require a clean source checkout and trusted build operator. Locally derived APK signatures differ from Play App Signing. Recheck delivered splits on an internal track. Human review remains necessary for policy interpretation and user-visible behavior. Roll back by withholding the candidate and rebuilding with a new build number.
