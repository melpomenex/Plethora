## Context
Mobile overlays clear resources but the shared command list and plugin ACL expose desktop integrations. Model downloads and executable updates need separate controls.

## Goals / Non-Goals
Keep the shared engine and accountless workflows available. No product activation, store submission, new bundle identity or destructive library migration.

## Decisions
Use Rust cfg on modules and handlers, platform ACLs, compile-time Vite substitution and native plugin selection. Preserve desktop CLIs. Treat remote MCP separately and withhold it pending recipient, scope and tool authorization. Only bundled runtimes may consume downloaded data.

## Risks / Trade-offs
Build rejection may surface stale local configuration. Rebuild matching frontend assets instead of accepting defaults. Preserve user data and compatible preferences on upgrade, ignoring unsupported grants. Test negative cases independently against installed binaries because source filters alone cannot establish package contents.

## Dependencies
Requires unify-platform-and-distribution-capability-policy. Feeds implement-ios-and-google-play-release-qualification.
