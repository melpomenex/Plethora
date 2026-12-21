import { blocked, measureSanitized } from "../science/svg";
import { openDB, type IDBPDatabase } from "idb";
import type { LessonVisual } from "../../ai/schemas/lessonVisual";
import { invokeCommand, isTauri } from "../../tauri";
import { buildVisualArtifactFromPayload } from "../agent/orchestrator";
import { sanitizeSvg } from "../svg/sanitizer";
import {
  VISUAL_ARTIFACT_SCHEMA_VERSION,
  type ValidationReport,
  type VisualArtifactPayload,
  type VisualArtifactRevision,
  type VisualArtifactV2,
  type VisualDimensions,
  type VisualProvenance,
} from "../types";

interface StoredVisualArtifactRow {
  id: string;
  conversationId?: string | null;
  messageId?: string | null;
  schemaVersion: number;
  title: string;
  description?: string | null;
  kind: VisualArtifactV2["kind"];
  provenanceJson: string;
  payloadJson: string;
  sanitizedSvg: string;
  dimensionsJson: string;
  validationJson: string;
  modelJson?: string | null;
  revisionsJson: string;
  createdAtMs: number;
  updatedAtMs: number;
}

const IDB_NAME = "plethora-visual-artifacts";
const IDB_VERSION = 1;
const IDB_STORE = "artifacts";

const memoryStore = new Map<string, VisualArtifactV2>();

async function getIdb(): Promise<IDBPDatabase | null> {
  if (typeof indexedDB === "undefined" || typeof IDBRequest === "undefined") return null;
  return openDB(IDB_NAME, IDB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        const store = db.createObjectStore(IDB_STORE, { keyPath: "id" });
        store.createIndex("by_conversation", "conversationId", { unique: false });
      }
    },
  });
}

function toRow(artifact: VisualArtifactV2): StoredVisualArtifactRow {
  return {
    id: artifact.id,
    conversationId: artifact.conversationId ?? null,
    messageId: artifact.messageId ?? null,
    schemaVersion: artifact.schemaVersion,
    title: artifact.title,
    description: artifact.description ?? null,
    kind: artifact.kind,
    provenanceJson: JSON.stringify(artifact.provenance),
    payloadJson: JSON.stringify(artifact.payload),
    sanitizedSvg: artifact.sanitizedSvg,
    dimensionsJson: JSON.stringify(artifact.dimensions),
    validationJson: JSON.stringify(artifact.validation),
    modelJson: artifact.model ? JSON.stringify(artifact.model) : null,
    revisionsJson: JSON.stringify(artifact.revisions),
    createdAtMs: artifact.createdAt,
    updatedAtMs: artifact.updatedAt,
  };
}

function fromRow(row: StoredVisualArtifactRow): VisualArtifactV2 {
  const sanitized = sanitizeSvg(row.sanitizedSvg, { allowEmpty: row.kind === "annotated-figure" });
  return {
    id: row.id,
    schemaVersion: VISUAL_ARTIFACT_SCHEMA_VERSION,
    conversationId: row.conversationId ?? undefined,
    messageId: row.messageId ?? undefined,
    title: row.title,
    description: row.description ?? undefined,
    kind: row.kind,
    provenance: JSON.parse(row.provenanceJson) as VisualProvenance,
    payload: JSON.parse(row.payloadJson) as VisualArtifactPayload,
    sanitizedSvg: sanitized.sanitizedSvg,
    dimensions: JSON.parse(row.dimensionsJson) as VisualDimensions,
    validation: JSON.parse(row.validationJson) as ValidationReport,
    model: row.modelJson ? (JSON.parse(row.modelJson) as VisualArtifactV2["model"]) : undefined,
    revisions: JSON.parse(row.revisionsJson) as VisualArtifactRevision[],
    createdAt: row.createdAtMs,
    updatedAt: row.updatedAtMs,
  };
}

// Serialize read/modify/write operations for a single artifact in this webview.
// A rejected operation must not poison the next queued edit.
const writes = new Map<string, Promise<void>>();
async function ordered<T>(id: string, operation: () => Promise<T>): Promise<T> {
  const result = (writes.get(id) ?? Promise.resolve()).then(operation);
  const tail = result.then(
    () => {},
    () => {}
  );
  writes.set(id, tail);
  try {
    return await result;
  } finally {
    if (writes.get(id) === tail) writes.delete(id);
  }
}

export function saveVisualArtifact(artifact: VisualArtifactV2): Promise<void> {
  return ordered(artifact.id, async () => {
    if (blocked(artifact.validation)) throw Error("Rejected visual");
    const existing = await getVisualArtifact(artifact.id);
    // A newly mounted message can replay the original after a user edit.
    if (existing && existing.revisions.length > artifact.revisions.length) return;
    await writeArtifact(artifact);
  });
}

async function writeArtifact(artifact: VisualArtifactV2): Promise<void> {
  if (blocked(artifact.validation)) throw Error("Rejected visual");
  const safeSvg = sanitizeSvg(artifact.sanitizedSvg, {
    allowEmpty: artifact.kind === "annotated-figure",
  }).sanitizedSvg;
  if (!safeSvg && artifact.kind !== "annotated-figure") throw Error("Unsafe visual");
  const science = measureSanitized(safeSvg);
  if (science.findings.length) throw Error("Rejected visual geometry");
  const normalized: VisualArtifactV2 = {
    ...artifact,
    sanitizedSvg: safeSvg,
    validation: { ...artifact.validation, science },
    revisions: artifact.revisions.filter((r) => !blocked(r.validation)),
  };

  if (isTauri()) {
    await invokeCommand("visual_artifact_save", { artifact: toRow(normalized) });
    return;
  }

  const db = await getIdb();
  if (db) {
    await db.put(IDB_STORE, normalized);
    return;
  }

  memoryStore.set(normalized.id, normalized);
}

export async function getVisualArtifact(id: string): Promise<VisualArtifactV2 | null> {
  if (isTauri()) {
    const row = await invokeCommand<StoredVisualArtifactRow | null>("visual_artifact_get", { id });
    return row ? fromRow(row) : null;
  }

  const db = await getIdb();
  if (db) {
    const found = (await db.get(IDB_STORE, id)) as VisualArtifactV2 | undefined;
    return found ?? null;
  }

  return memoryStore.get(id) ?? null;
}

export async function listConversationVisualArtifacts(
  conversationId: string
): Promise<VisualArtifactV2[]> {
  if (!conversationId) return [];
  if (isTauri()) {
    const rows = await invokeCommand<StoredVisualArtifactRow[]>(
      "visual_artifact_list_by_conversation",
      { conversationId }
    );
    return rows.map(fromRow);
  }

  const db = await getIdb();
  if (db) {
    const items = (await db.getAllFromIndex(
      IDB_STORE,
      "by_conversation",
      conversationId
    )) as VisualArtifactV2[];
    return items.sort((a, b) => b.createdAt - a.createdAt);
  }

  return Array.from(memoryStore.values())
    .filter((a) => a.conversationId === conversationId)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function deleteVisualArtifact(id: string): Promise<void> {
  return ordered(id, () => deleteStoredArtifact(id));
}

async function deleteStoredArtifact(id: string): Promise<void> {
  if (isTauri()) {
    await invokeCommand("visual_artifact_delete", { id });
    return;
  }
  const db = await getIdb();
  if (db) {
    await db.delete(IDB_STORE, id);
    return;
  }
  memoryStore.delete(id);
}

export async function appendArtifactRevision(
  artifactId: string,
  nextPayload: VisualArtifactPayload,
  summary: string,
  prompt?: string,
  model?: { provider: string; modelId: string }
): Promise<VisualArtifactV2 | null> {
  return ordered(artifactId, async () => {
    const existing = await getVisualArtifact(artifactId);
    if (!existing) return null;

    const rebuilt = buildVisualArtifactFromPayload(nextPayload, {
      id: existing.id,
      title: existing.title,
      description: existing.description,
      conversationId: existing.conversationId,
      messageId: existing.messageId,
      provenance: existing.provenance,
      model: model ?? existing.model,
    });

    const now = Date.now();
    const nextRevision: VisualArtifactRevision = {
      revision: existing.revisions.length + 1,
      timestamp: now,
      summary,
      payload: rebuilt.payload,
      sanitizedSvg: rebuilt.sanitizedSvg,
      validation: rebuilt.validation,
      model: model ?? existing.model,
    };

    const updated: VisualArtifactV2 = {
      ...existing,
      kind: rebuilt.kind,
      payload: rebuilt.payload,
      sanitizedSvg: rebuilt.sanitizedSvg,
      dimensions: rebuilt.dimensions,
      validation: rebuilt.validation,
      model: model ?? existing.model,
      revisions: [...existing.revisions, nextRevision],
      updatedAt: now,
    };

    await writeArtifact(updated);
    return updated;
  });
}

/**
 * Upgrade a legacy v1 LessonVisual (or older stored record) into a VisualArtifactV2
 * without requiring any model inference.
 */
export function upgradeLegacyLessonVisual(
  visual: LessonVisual,
  context?: { id?: string; conversationId?: string; messageId?: string }
): VisualArtifactV2 {
  const titleMap: Record<LessonVisual["kind"], string> = {
    sequence: "Sequence Diagram",
    graph: "Relationship Graph",
    incline: `Incline Diagram (${visual.kind === "incline" ? visual.angle : ""}°)`,
    molecule: visual.kind === "molecule" ? visual.molecule : "Molecule",
    quadratic: "Quadratic Function Plot",
  };
  return buildVisualArtifactFromPayload(
    { kind: "specialized", specialized: visual },
    {
      id: context?.id,
      title: titleMap[visual.kind],
      conversationId: context?.conversationId,
      messageId: context?.messageId,
      provenance: { kind: "general-knowledge" },
    }
  );
}

/**
 * Resolve which existing diagram in a conversation a follow-up edit prompt refers to.
 */
export async function findReferencedArtifact(
  conversationId: string,
  userPrompt: string
): Promise<VisualArtifactV2 | null> {
  const artifacts = await listConversationVisualArtifacts(conversationId);
  if (artifacts.length === 0) return null;

  const lower = userPrompt.toLowerCase();
  for (const artifact of artifacts) {
    if (artifact.title && lower.includes(artifact.title.toLowerCase())) {
      return artifact;
    }
    if (lower.includes(artifact.id.toLowerCase())) {
      return artifact;
    }
  }

  // Default to the most recent diagram when user uses deictic edit language
  if (
    /\b(diagram|figure|chart|graph|arrow|arrows|label|labels|layer|color|perspective|simplify|detail|this|it)\b/i.test(
      userPrompt
    )
  ) {
    return artifacts[0];
  }

  return null;
}

export function clearInMemoryVisualArtifacts(): void {
  memoryStore.clear();
}
