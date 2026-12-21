import type { PrivacyDisclosure } from '../../types/privacy';

/**
 * Canonical Privacy & Data-Flow Registry.
 *
 * Maps every cloud-touching subsystem to its data egress characteristics,
 * encryption state, retention policy, and third-party model involvement.
 *
 * Sourced by docs/PRIVACY_ARCHITECTURE.md, in-app Privacy Center, and store privacy labels.
 */
export const DISCLOSURE_REGISTRY: Record<string, PrivacyDisclosure> = {
  local_health_vault: {
    id: 'local_health_vault',
    name: 'Local Health Vault',
    category: 'integrations',
    dataLeavesDevice: false,
    trigger: 'never',
    destination: 'Separate on-device SQLite health database',
    retention: 'Until deleted by the user',
    encryptionState: 'none_local_only',
    thirdPartyInvolvement: 'None for local storage and analysis',
    userDeletable: true,
    localFallback: 'Manual sleep logs and local file imports',
    description:
      'Sleep, biometrics, and related learning analysis stay on your device. The vault uses standard SQLite and relies on device storage protections. You can export a passphrase-protected copy to a location you choose.',
    labelMapping: {
      dataTypes: [],
      linkedToIdentity: false,
      usedForTracking: false,
      purposes: [],
    },
  },
  health_oauth: {
    id: 'health_oauth',
    name: 'Wearable Provider Sign-in',
    category: 'integrations',
    dataLeavesDevice: true,
    trigger: 'opt_in',
    destination: 'Configured OAuth endpoint and selected wearable provider',
    retention: 'Credentials processed during authorization, refresh, or revocation',
    encryptionState: 'in_transit_tls',
    thirdPartyInvolvement: 'The wearable provider selected during connection',
    userDeletable: true,
    localFallback: 'Manual sleep logs and local file imports',
    description:
      'When you connect a configured wearable provider, the app exchanges sign-in codes or tokens at the configured endpoint. Health records are downloaded directly from the provider to the local Health Vault.',
    labelMapping: {
      dataTypes: [],
      linkedToIdentity: false,
      usedForTracking: false,
      purposes: [],
    },
  },
  cloud_backup: {
    id: 'cloud_backup',
    name: 'Cloud Encrypted Backups',
    category: 'sync',
    dataLeavesDevice: true,
    trigger: 'scheduled',
    destination: 'User-configured backup destination',
    retention: 'Rolling 30-day retention or user-configured backup history',
    encryptionState: 'e2e_encrypted',
    thirdPartyInvolvement: 'None (encrypted with client-derived backup passphrase/key)',
    userDeletable: true,
    localFallback: 'Local manual and automated .plethora export files',
    description:
      'Full database and collection snapshots exported into encrypted archive containers.',
    labelMapping: {
      dataTypes: ['user_content'],
      linkedToIdentity: true,
      usedForTracking: false,
      purposes: ['app_functionality'],
    },
  },
  cloud_ai_intelligence: {
    id: 'cloud_ai_intelligence',
    name: 'Cloud Intelligence & RAG Indexing',
    category: 'ai',
    dataLeavesDevice: true,
    trigger: 'manual',
    destination: 'Configured Model Provider',
    retention: 'Ephemeral processing (zero data retention for training)',
    encryptionState: 'in_transit_tls',
    thirdPartyInvolvement: 'OpenAI, Anthropic, DeepSeek, or OpenRouter (BYO key or Pro gateway)',
    userDeletable: true,
    localFallback: 'On-device EmbeddingGemma, Ollama, and SQLite FTS5 vector search',
    description:
      'Document excerpts and query embeddings sent for semantic search, tutoring, and flashcard generation. Excluded if document is flagged local-only.',
    labelMapping: {
      dataTypes: ['user_content'],
      linkedToIdentity: true,
      usedForTracking: false,
      purposes: ['app_functionality'],
    },
  },
  cloud_document_processing: {
    id: 'cloud_document_processing',
    name: 'Cloud Document Reconstruction & OCR',
    category: 'core',
    dataLeavesDevice: true,
    trigger: 'manual',
    destination: 'Plethora Document Conversion Service',
    retention: 'Ephemeral (deleted immediately upon job completion)',
    encryptionState: 'in_transit_tls',
    thirdPartyInvolvement: 'Cloud OCR / Parser workers',
    userDeletable: true,
    localFallback: 'Local native PDF parser, on-device OCR, and Markdown/EPUB renderers',
    description:
      'Scanned PDFs and complex layouts processed into clean reflowed text and SVG math equations.',
    labelMapping: {
      dataTypes: ['user_content'],
      linkedToIdentity: true,
      usedForTracking: false,
      purposes: ['app_functionality'],
    },
  },
  cloud_tts: {
    id: 'cloud_tts',
    name: 'Premium Neural Text-to-Speech',
    category: 'media',
    dataLeavesDevice: true,
    trigger: 'manual',
    destination: 'Neural TTS Voice Synthesis Endpoints',
    retention: 'Ephemeral audio synthesis (cached locally in app audio cache)',
    encryptionState: 'in_transit_tls',
    thirdPartyInvolvement: 'Neural voice synthesis provider',
    userDeletable: true,
    localFallback: 'System native TTS engines and on-device Pocket/Sherpa models',
    description:
      'Extracted sentence text synthesized to natural neural audio streams.',
    labelMapping: {
      dataTypes: ['user_content'],
      linkedToIdentity: true,
      usedForTracking: false,
      purposes: ['app_functionality'],
    },
  },
  cloud_transcription: {
    id: 'cloud_transcription',
    name: 'Cloud Audio & Video Transcription',
    category: 'media',
    dataLeavesDevice: true,
    trigger: 'manual',
    destination: 'Plethora Whisper Transcription Clusters',
    retention: 'Ephemeral audio chunks deleted after segment generation',
    encryptionState: 'in_transit_tls',
    thirdPartyInvolvement: 'Hosted Whisper models',
    userDeletable: true,
    localFallback: 'On-device Whisper.cpp and native platform speech recognition',
    description:
      'Audio segments sent for speech-to-text conversion and word-level timestamp alignment.',
    labelMapping: {
      dataTypes: ['user_content'],
      linkedToIdentity: true,
      usedForTracking: false,
      purposes: ['app_functionality'],
    },
  },
  telemetry_crash_reporting: {
    id: 'telemetry_crash_reporting',
    name: 'Diagnostics & Crash Reporting (Not Currently Shipped)',
    category: 'telemetry',
    dataLeavesDevice: false,
    trigger: 'never',
    destination: 'None — no crash-reporting or telemetry SDK ships in current builds',
    retention: 'No diagnostic data is collected or transmitted today',
    encryptionState: 'none_local_only',
    thirdPartyInvolvement: 'None',
    userDeletable: true,
    localFallback: 'Complete disablement (default). The opt-in endpoint described previously does not exist yet; if a crash reporter ships under a future proposal, this entry will be updated before it ever transmits.',
    description:
      'Corrected disclosure: no crash-reporting SDK ships in current builds and no diagnostics leave the device. This entry is reserved for a strictly opt-in, content-scrubbed diagnostics flow that may ship later.',
    labelMapping: {
      dataTypes: [],
      linkedToIdentity: false,
      usedForTracking: false,
      purposes: [],
    },
  },
  rss_smart_feeds: {
    id: 'rss_smart_feeds',
    name: 'RSS Smart Feeds (Optional Cloud / Hybrid Classification)',
    category: 'ai',
    dataLeavesDevice: true,
    trigger: 'opt_in',
    destination: 'Selected LLM or Embedding Provider (only when Hybrid, Cloud, or paid cloud embeddings are explicitly consented)',
    retention: 'Ephemeral per evaluation request (zero persistent server profile)',
    encryptionState: 'in_transit_tls',
    thirdPartyInvolvement: 'User-configured cloud provider only when opted in; none in Fast Local or Intelligent Local (Ollama) modes',
    userDeletable: true,
    localFallback: 'Fast Local hybrid lexical + on-device/Ollama embeddings (default, zero network egress)',
    description:
      'Smart Feeds run locally by default. Only when you explicitly choose Hybrid or Cloud mode with per-feed consent (or enable paid cloud embeddings) are the Smart Feed topic definition and candidate article title/summary/excerpt sent to your configured provider — never reading history, library documents, or Study Plans.',
    labelMapping: {
      dataTypes: ['user_content'],
      linkedToIdentity: false,
      usedForTracking: false,
      purposes: ['app_functionality'],
    },
  },
};

/**
 * Returns list of all registered privacy disclosures.
 */
export function getAllDisclosures(): PrivacyDisclosure[] {
  return Object.values(DISCLOSURE_REGISTRY);
}

/**
 * Lookup disclosure by feature ID.
 */
export function getDisclosure(id: string): PrivacyDisclosure | undefined {
  return DISCLOSURE_REGISTRY[id];
}
