/**
 * Instant Reader (/read), content-sniffed intake, Just Read vs Add to Library,
 * and opt-in Curated Demos (/demo).
 *
 * Implements docs/pwa-production/entry.md (Workstream 06).
 */

export type CanonicalFileType = "pdf" | "epub" | "markdown" | "html" | "other";

export interface ContentDetectionResult {
  canonicalType: CanonicalFileType;
  subtype?: "txt" | "json" | "markdown" | "html";
  isEncryptedPdf?: boolean;
  hasDrm?: boolean;
  valid: boolean;
  reason?: string;
}

const decoder = new TextDecoder("utf-8", { fatal: false });

/**
 * Sniff actual bytes rather than trusting filename extensions.
 */
export function detectDocumentContent(
  bytes: Uint8Array,
  filename: string
): ContentDetectionResult {
  if (bytes.byteLength === 0) {
    return { canonicalType: "other", valid: false, reason: "empty_file" };
  }

  // PDF signature: %PDF-
  if (
    bytes.byteLength >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    const sample = decoder.decode(bytes.subarray(0, Math.min(bytes.byteLength, 32768)));
    const isEncryptedPdf = /\/Encrypt\b/.test(sample);
    return { canonicalType: "pdf", isEncryptedPdf, valid: true };
  }

  // ZIP / EPUB signature: PK\x03\x04
  if (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  ) {
    const sample = decoder.decode(bytes.subarray(0, Math.min(bytes.byteLength, 65536)));
    if (sample.includes("META-INF/encryption.xml") || sample.includes("META-INF/rights.xml")) {
      return { canonicalType: "epub", hasDrm: true, valid: false, reason: "epub_drm_unsupported" };
    }
    if (sample.includes("application/epub+zip") || sample.includes("META-INF/container.xml")) {
      return { canonicalType: "epub", hasDrm: false, valid: true };
    }
  }

  const lower = filename.toLowerCase();
  const text = decoder.decode(bytes);

  if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
    return { canonicalType: "markdown", subtype: "markdown", valid: true };
  }
  if (lower.endsWith(".htm") || lower.endsWith(".html") || /^\s*<!doctype html|^\s*<html/i.test(text)) {
    return { canonicalType: "html", subtype: "html", valid: true };
  }
  if (lower.endsWith(".json")) {
    try {
      JSON.parse(text);
      return { canonicalType: "other", subtype: "json", valid: true };
    } catch {
      return { canonicalType: "other", subtype: "txt", valid: false, reason: "malformed_json" };
    }
  }
  if (lower.endsWith(".txt")) {
    return { canonicalType: "other", subtype: "txt", valid: true };
  }

  return { canonicalType: "other", subtype: "txt", valid: true };
}

/**
 * Strip active scripts, inline event handlers, javascript: URLs, and forms from imported HTML/SVG.
 */
export function sanitizeImportedMarkup(html: string): string {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, "")
    .replace(/<form\b[\s\S]*?<\/form>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/href\s*=\s*(?:"javascript:[^"]*"|'javascript:[^']*')/gi, 'href="#"')
    .replace(/src\s*=\s*(?:"javascript:[^"]*"|'javascript:[^']*')/gi, 'src=""');
}

export interface LocalRecentRecord {
  id: string;
  objectUUID: string;
  title: string;
  canonicalType: CanonicalFileType;
  scope: "recent_only" | "library";
  collectionId?: string;
  inQueue: boolean;
  uploadApproved: boolean;
  lastPage: number;
  lastCfi?: string;
  statusBanner: "Saved on this device";
}

export function createJustReadRecent(
  id: string,
  objectUUID: string,
  title: string,
  canonicalType: CanonicalFileType
): LocalRecentRecord {
  return {
    id,
    objectUUID,
    title,
    canonicalType,
    scope: "recent_only",
    inQueue: false,
    uploadApproved: false,
    lastPage: 1,
    statusBanner: "Saved on this device",
  };
}

export function promoteRecentToLibrary(
  recent: LocalRecentRecord,
  options: { collectionId: string; enrollInQueue: boolean; approveUpload: boolean }
): LocalRecentRecord {
  return {
    ...recent,
    scope: "library",
    collectionId: options.collectionId,
    inQueue: options.enrollInQueue,
    uploadApproved: options.approveUpload,
  };
}

export interface CuratedDemoExample {
  id: "physics-pendulum" | "philosophy-argument" | "spanish-cafe";
  version: number;
  title: string;
  attribution: string;
  cards: Array<{ id: string; front: string; back: string }>;
}

export const CURATED_DEMO_EXAMPLES: readonly CuratedDemoExample[] = Object.freeze([
  {
    id: "physics-pendulum",
    version: 1,
    title: "Pendulum Period & Length",
    attribution: "Plethora Original Curated Example (CC-BY-4.0)",
    cards: [
      {
        id: "demo-phys-1",
        front: "Which swings slower: a longer pendulum string or a shorter string?",
        back: "The longer string swings slower; for small angles, period scales with sqrt(L/g).",
      },
    ],
  },
  {
    id: "philosophy-argument",
    version: 1,
    title: "Validity vs. Soundness",
    attribution: "Plethora Original Curated Example (CC-BY-4.0)",
    cards: [
      {
        id: "demo-phil-1",
        front: "Can an argument be valid with false premises?",
        back: "Yes. Validity depends on logical form, whereas soundness requires validity plus true premises.",
      },
    ],
  },
  {
    id: "spanish-cafe",
    version: 1,
    title: "Un café, por favor",
    attribution: "Plethora Original Curated Example (CC-BY-4.0)",
    cards: [
      {
        id: "demo-es-1",
        front: "¿Qué significa 'para llevar'?",
        back: "To go / takeaway.",
      },
    ],
  },
]);

/**
 * Copy ONLY the user's selected demo card(s) into the personal profile,
 * never copying demo schedules or touching existing guest samples.
 */
export function copySelectedDemoCards(
  example: CuratedDemoExample,
  selectedCardIds: readonly string[],
  existingPersonalCards: readonly { id: string; front: string; back: string }[]
): Array<{ id: string; front: string; back: string; fromDemo: string }> {
  const selected = new Set(selectedCardIds);
  const existingIds = new Set(existingPersonalCards.map((c) => c.id));
  const copied: Array<{ id: string; front: string; back: string; fromDemo: string }> = [];

  for (const card of example.cards) {
    if (!selected.has(card.id)) continue;
    const targetId = existingIds.has(card.id) ? `${card.id}-copy` : card.id;
    copied.push({
      id: targetId,
      front: card.front,
      back: card.back,
      fromDemo: example.id,
    });
  }
  return copied;
}
