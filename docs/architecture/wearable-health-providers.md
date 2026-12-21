# Wearable health provider integration

The native app opens a separate SQLite vault at `health/health.db`. Commands in `src-tauri/src/commands/health.rs` handle local records and read-only analytics. `health_sources.rs` owns native permission and synchronization flows. `health_cloud.rs` owns browser authorization and direct API synchronization. The provider catalog is the source for Settings readiness and supported categories.

## Native sources

- iOS uses the `plethora-healthkit` plugin and read-only HealthKit queries. Raw sleep sample UUIDs and the query anchor are committed with each delta so the vault can rebuild grouped sessions after a sample is deleted. Apple's read authorization is intentionally opaque to the app. The feature stays disabled in `scripts/ios-overrides/healthkit.entitlements.json` until a signed build has passed entitlement, purpose string, privacy, and physical-device checks.
- Android uses the `plethora-healthconnect` plugin. Check SDK availability and the permissions in Health Connect before diagnosing empty data. The initial read covers up to 30 days with standard permission. An explicit older-history grant allows up to 90 days. Changes use the platform cursor and tombstone the affected local records. An expired cursor triggers a bounded snapshot.

## Cloud sources

Optional wearable sign-in requires a user-configured OAuth public client that supports PKCE. For each enabled provider, set `PLETHORA_HEALTH_<PROVIDER>_CLIENT_ID` and `PLETHORA_HEALTH_<PROVIDER>_TOKEN_URL`. The token URL must use HTTPS. You can also set `PLETHORA_HEALTH_<PROVIDER>_REVOKE_URL`. Supported identifiers are `OURA`, `WHOOP`, `GOOGLE_HEALTH`, and `GARMIN`. Where provider access requires approval, set `PLETHORA_HEALTH_APPROVED_PROVIDERS` to a comma-separated list of approved provider IDs in lowercase.

Register the native redirect URI with the provider before connecting. Use endpoints operated by the provider or by an OAuth service you trust. Providers that require a confidential client secret at token exchange cannot use direct public-client sign-in. Manual import works without provider configuration.

Add a provider by implementing `CloudHealthConnector`, registering its supported categories and readiness in `health/providers/catalog.rs`, and mapping its data into `NormalizedIngestionBatch`. Use stable provider record IDs, original source time offsets, provider-specific recovery scales, and explicit RMSSD or SDNN method labels. Use the shared HTTP client for bounded pagination, response-size limits, and rate-limit handling. Mock the upstream contract before testing with an authorized vendor account.

Google uses Health API v4 data points, including separate resting heart rate and heart rate variability data types. Garmin is approval-gated. Its catalog advertises sleep and recovery from the sleep summary. Connecting its HRV and resting heart-rate feeds requires the approved commercial contract and an account for verification. Deploy the private broker and validate sign-in, refresh, consent withdrawal, scope loss, and vendor limits against credentials approved for release. [Google Health API data points](https://developers.google.com/health/reference/rest/v4/users.dataTypes.dataPoints) · [Garmin Health API](https://developer.garmin.com/gc-developer-program/enterprise/health-api/)

## Universal local file & archive import (`health/importers/`)

In addition to native mobile bridges and OAuth cloud connectors, Plethora includes a local-first `WearableImportAdapter` registry in `src-tauri/src/health/importers/` (`orchestrator.rs`, `detector.rs`, `archive.rs`, `csv_reader.rs`):

- **Content-based detection:** `detect_import_format` inspects file signatures, ZIP central directories, XML roots, JSON keys, and CSV headers deterministically without an LLM.
- **Archive security (`archive.rs`, `limits.rs`):** `SafeZipArchive` reads relevant entries directly from disk via `BufReader` and `BoundedEntryReader`, rejecting ZIP Slip (`..`, absolute paths, drive prefixes), symlinks (`S_IFLNK`), duplicate paths, nested archives, entry floods (> 50,000), and compression bombs (ratio > 120× above 1 MiB, 1.5 GiB per-entry / 2 GiB total).
- **Large-file streaming:** Apple Health `export.xml` and `export.zip` stream through `quick-xml` with XXE/DTD rejection and cancellation support beyond the legacy 50 MB limit.
- **Provider attribution & batch provenance:** Native consumer exports (Garmin `sleepData.json`, Oura `sleep.csv`/`daily_readiness.csv`, WHOOP `sleeps.csv`/`physiological_cycles.csv`, Google Takeout Fitbit `sleep-*.json`, Samsung Health `sleep`/`sleep_stage` CSVs, Withings `sleep.csv`, RingConn `sleep.csv`/`vitals.csv`, Polar `nightly_recovery_*.json`) retain their true `HealthProviderId` alongside `AcquisitionMethod::FileImport` and reference-counted `health_import_batches` / `health_import_batch_records` for safe batch deletion.

See [Privacy Architecture](../PRIVACY_ARCHITECTURE.md) for storage, egress, and deletion. See the [wearable health product guide](../product/features/platform/wearable-health-insights.md) for the user workflow.
