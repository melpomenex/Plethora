## Context

The previous cache handler could call undocumented services after a miss. A separate document reader could start a download. Browser settings included both a credential and the URL to receive it.

## Goals / Non-Goals

Keep learning independent of acquisition and make legacy configuration harmless. Do not change playback permissions, erase existing data, revoke third-party sessions, deploy servers, or claim OAuth rights.

## Decisions

1. Delete removed book clients, routes, scripts, and cover fallbacks. A UI gate leaves dormant IPC and packaging paths.
2. Use local transcript reads and a user-confirmed file provider. Preserve legacy caches and tag unknown provenance conservatively. Reject malformed files before writes. Do not fall back to downloads on a miss, including during indexing.
3. Separate official embeds, authorized Data API metadata and library management from undocumented extraction. No agreement was located for private APIs. Keep an extension point for a future authorized provider. Never infer authorization from a channel, persisted value, proxy or public playback.
4. Purge retired credentials by key on startup and strip obsolete fields from settings boundaries. Do not open user cookie files or touch historical backups.
5. Apply removal on all platforms independently of distribution switches. Coordinate with unify-platform-and-distribution-capability-policy and enforce-compile-time-store-feature-isolation. Feed negative probes into implement-ios-and-google-play-release-qualification. AI disclosure remains the responsibility of harden-store-privacy-security-and-ai-consent.

## Risks / Trade-offs

Automatic captions for third-party videos will be unavailable. Users may import authorized files. Old installed clients or live services require separate retirement by the operator. A rollback must retain acquisition restrictions and never reconstruct credentials.
