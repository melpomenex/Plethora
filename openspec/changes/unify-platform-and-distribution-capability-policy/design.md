## Context
Vite and Rust default independently to development. The surface registry knows the OS but cannot distinguish Play from direct APK installation.

## Goals / Non-Goals
Keep the shared engine and accountless workflows available. No product activation, store submission, new bundle identity or destructive library migration.

## Decisions
Use policy/distribution.json as a positive grant list consumed by Vite and Cargo. Resolve the OS and runtime independently. Device support, authorization and consent can only narrow grants. Bind the frontend metadata to the native target to catch stale dist directories.

## Risks / Trade-offs
Build rejection may surface stale local configuration. Rebuild matching frontend assets instead of accepting defaults. Preserve user data and compatible preferences on upgrade, ignoring unsupported grants. Test negative cases independently against installed binaries because source filters alone cannot establish package contents.

## Dependencies
No prerequisite. Supplies isolation and release qualification.
