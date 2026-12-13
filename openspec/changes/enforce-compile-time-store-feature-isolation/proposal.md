## Why
Mobile overlays clear resources but the shared command list and plugin ACL expose desktop integrations. Model downloads and executable updates need separate controls.

## What Changes
- Store builds SHALL exclude desktop subscription adapters, NotebookLM CLI, local MCP, executable installers, updater, unauthorized plugins and sidecars from reachable commands and packaged resources.
- Supported local models SHALL retain discovery, compatible runtime selection, license and provenance, safe paths, integrity and size checks, cancellation, recovery, atomic install, backup exclusion and deletion.
- Apple AI and local audio SHALL check availability, locale, memory, permission and cancellation and preserve offline selection across interruption.
- Qualification SHALL inventory dependencies, models, datasets, fonts, native libraries and derived algorithms with license evidence.

## Capabilities
### New Capabilities
- `store-isolation` governs release decisions for shared frontend and native builds.

### Modified Capabilities
None.

## Impact
Vite, Cargo, Tauri permissions, platform registry, native bridges and release tooling. Requires unify-platform-and-distribution-capability-policy. Feeds implement-ios-and-google-play-release-qualification.
