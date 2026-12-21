# Plethora Privacy & Security Architecture

> Canonical privacy architecture and data-flow map for Plethora.
>
> Core principle: **Local-First, Zero Unintended Egress, Zero-Knowledge Sync, Transparent Disclosures**.

---

## 1. Overview & Guarantees

Plethora is built on the philosophy that reading, thinking, and note-taking are intimate personal activities that deserve complete privacy:

1. **Local-First Default**: Plethora operates 100% offline without requiring an account or network connection. All documents, notes, extracts, review histories, and knowledge graphs live in a local SQLite database (`plethora.db`) on your physical device.
2. **Opt-In Cloud Augmentation**: Optional integrations (cloud AI, hosted OCR, neural voice synthesis, and remote capture) are strictly opt-in.
3. **Per-Document "Local-Only" Shield**: Any document marked `isLocalOnly` is globally prevented from leaving the device. All cloud pathways (AI, RAG, TTS, transcription, OCR) automatically divert to on-device algorithms.
5. **No Telemetry by Default**: Diagnostics and error reporting are disabled out-of-the-box (`opt_in` only) and collect only content-scrubbed performance counters.

---

## 2. Data Flow & Disclosure Registry

| Feature ID | Subsystem | Trigger | Destination | Encryption | Retention | Third-Party Access | Local Fallback |
|---|---|---|---|---|---|---|---|
| `local_health_vault` | Sleep records and learning insights | Local entry, import, or analysis | On-device `health/health.db` | Standard SQLite protected by the OS. Portable encrypted exports use AES-256-GCM. | Until deleted by the user | None for local storage and analysis | Manual logs and local imports |
| `health_oauth` | Wearable OAuth authorization codes and tokens | Optional wearable connection, authorized token refresh, and disconnection | Configured OAuth endpoint and selected wearable provider | TLS | Transient credential exchange | Selected wearable provider | Manual logs and local imports |
| `cloud_backup` | Cloud Vault Backups | Scheduled | User-configured backup destination | **End-to-End Encrypted** | Rolling 30 days | None | Local `.plethora` export |
| `cloud_ai_intelligence` | RAG & AI Learning | Manual | User-selected AI provider | **In-Transit TLS** | Depends on user-selected provider policy | User-configured credentials | On-device EmbeddingGemma, Ollama |
| `cloud_document_processing` | Cloud OCR & Reflow | Manual | User-selected OCR provider | **In-Transit TLS** | Ephemeral (deleted on completion) | Cloud OCR / Parser Workers | Local PDF parser, on-device OCR |
| `cloud_tts` | Neural TTS Synthesis | Manual | User-selected speech provider | **In-Transit TLS** | Ephemeral (cached locally) | Voice Provider | System TTS & Pocket TTS |
| `cloud_transcription` | Audio/Video Speech | Manual | User-selected transcription provider | **In-Transit TLS** | Ephemeral audio chunks | Hosted Whisper | Local Whisper.cpp |
| `telemetry_crash_reporting` | Diagnostics | **None — not shipped** | **No crash/telemetry SDK ships today** | N/A (no egress) | No data collected | None | Complete disablement (default) |
| `rss_smart_feeds` | Smart Feed topic definition & candidate article title/excerpt | Opt-in (`Hybrid`/`Cloud` consent or paid cloud embeddings) | Configured AI / Embedding Provider | **In-Transit TLS** | Ephemeral per request | User-selected provider (opt-in only) | Fast Local lexical + on-device/Ollama embeddings (default) |


---

## 3. The `isLocalOnly` Shield

Plethora enforces sensitive document isolation via `isCloudEligible(document)`.

When a document has `isLocalOnly: true` (or `metadata.isLocalOnly: true`):
- Sync engine will NOT upload the document binary or its extracts.
- Cross-library RAG and AI tutor ignore the document during query embedding.
- TTS and transcription fallback exclusively to local Whisper.cpp and system speech synthesizers.
- OCR bypasses cloud reconstructors and uses on-device engines.

The shield is surfaced as a functional per-document control ("Local-Only Shield" toggle in the
item-details popover, `src/components/settings/LocalOnlyShieldToggle.tsx`), so users can mark any
document as never-leaving-device without touching settings.

---

## 4. Data Portability

- **Portability**: All library data can be exported at any time to open `.plethora` archive format, standard Anki `.apkg` packages, Markdown trees, or SQLite database files.

### Health data

The Health Vault stores sleep, physiological measurements, and source provenance in `health/health.db`. The primary library database, Plethora library backups, E2EE library sync, semantic indexes, and AI prompts receive no Health Vault records. The iOS app sets backup exclusion on the health directory before opening it. Demo records use a separate in-memory vault for the current session and use no real learning history.

The health export commands save files only at a location selected by the user. Portable `.plethora-health.enc` bundles use PBKDF2-HMAC-SHA256 and AES-256-GCM with a user-supplied passphrase. Users control the copies they export, including deletion of those copies. The vault deletion command removes local records and runs SQLite compaction.

When you connect a wearable provider, the app uses the authorization and token endpoints you configured. It downloads observations directly from the provider to the local Health Vault. The app uses the system keychain when enabled. See [wearable provider configuration](architecture/wearable-health-providers.md) for supported clients and local import alternatives.
