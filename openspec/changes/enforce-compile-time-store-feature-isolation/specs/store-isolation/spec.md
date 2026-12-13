## Purpose
Use Rust cfg on modules and handlers, platform ACLs, compile-time Vite substitution and native plugin selection. Preserve desktop CLIs. Treat remote MCP separately and withhold it pending recipient, scope and tool authorization. Only bundled runtimes may consume downloaded data.

## ADDED Requirements

### Requirement: Native boundary
Store builds SHALL exclude desktop subscription adapters, NotebookLM CLI, local MCP, executable installers, updater, unauthorized plugins and sidecars from reachable commands and packaged resources.

#### Scenario: Forged command
- **WHEN** a webview requests an npx MCP server or APK install
- **THEN** no child starts and the command is absent or explicitly unsupported

### Requirement: Offline models
Supported local models SHALL retain discovery, compatible runtime selection, license and provenance, safe paths, integrity and size checks, cancellation, recovery, atomic install, backup exclusion and deletion.

#### Scenario: Hostile repository
- **WHEN** a model includes traversal, a library, pickle, unauthorized gated content or an invalid digest
- **THEN** installation fails without executing code or replacing a working model

### Requirement: Native speech
Apple AI and local audio SHALL check availability, locale, memory, permission and cancellation and preserve offline selection across interruption.

#### Scenario: No local recognizer
- **WHEN** local-only dictation lacks on-device support
- **THEN** the microphone is released and no cloud retry occurs

### Requirement: Redistribution
Qualification SHALL inventory dependencies, models, datasets, fonts, native libraries and derived algorithms with license evidence.

#### Scenario: Unresolved rights
- **WHEN** a shipped asset lacks redistribution evidence
- **THEN** the release remains blocked until resolved
