import type { Key, Receipt, State } from "./model";
import type {
  EvidenceWrite,
  GenerationTombstone,
  PositionWrite,
  ScopedDisplay,
  ScopedWrite,
} from "./merge";

export type ExchangeKind =
  | "snapshot"
  | "delta"
  | "collection_archive"
  | "local_web_exchange";

export interface ExchangeDocument {
  id: string;
  generation: string;
  seed: State;
  initialTicket: Key;
  private?: boolean;
  isLocalOnly?: boolean;
  filePath?: string;
}

export interface ExchangeEnvelope {
  version: 2;
  kind: ExchangeKind;
  owner: string;
  epoch: 1 | 2;
  actor: string;
  shared: boolean;
  documents: ExchangeDocument[];
  writes: ScopedWrite[];
  displays: ScopedDisplay[];
  positions: PositionWrite[];
  evidence: EvidenceWrite[];
  tombstones: GenerationTombstone[];
  receipts: Receipt[];
  localPhase?: string;
  localScopes?: unknown;
  transientUi?: unknown;
}

function portableFilePath(filePath?: string): string | undefined {
  if (!filePath) return undefined;
  return /^https?:\/\//i.test(filePath) ? filePath : undefined;
}

export function exportExchange(
  envelope: Omit<ExchangeEnvelope, "version">
): ExchangeEnvelope {
  if (!envelope.owner || !envelope.actor) {
    throw new Error("Missing exchange owner or actor");
  }
  if (!envelope.shared) {
    return { version: 2, ...structuredClone(envelope) };
  }
  const privateIds = new Set(
    envelope.documents
      .filter((d) => d.private || d.isLocalOnly)
      .map((d) => d.id)
  );
  const documents = envelope.documents
    .filter((d) => !privateIds.has(d.id))
    .map((d) => {
      const safePath = portableFilePath(d.filePath);
      return {
        id: d.id,
        generation: d.generation,
        seed: structuredClone(d.seed),
        initialTicket: [...d.initialTicket] as Key,
        ...(safePath ? { filePath: safePath } : {}),
      };
    });

  return {
    version: 2,
    kind: envelope.kind,
    owner: envelope.owner,
    epoch: envelope.epoch,
    actor: envelope.actor,
    shared: true,
    documents,
    writes: structuredClone(envelope.writes.filter((w) => !privateIds.has(w.document))),
    displays: structuredClone(envelope.displays.filter((d) => !privateIds.has(d.document))),
    positions: structuredClone(envelope.positions.filter((p) => !privateIds.has(p.document))),
    evidence: structuredClone(envelope.evidence.filter((e) => !privateIds.has(e.document))),
    tombstones: structuredClone(
      envelope.tombstones.filter((t) => !privateIds.has(t.document))
    ),
    receipts: structuredClone(envelope.receipts),
  };
}

export function importExchange(raw: unknown): ExchangeEnvelope {
  if (!raw || typeof raw !== "object") throw new Error("Invalid exchange envelope");
  const env = raw as ExchangeEnvelope;
  if (env.version !== 2) throw new Error("Unsupported exchange version");
  if (
    !["snapshot", "delta", "collection_archive", "local_web_exchange"].includes(env.kind)
  ) {
    throw new Error("Unsupported exchange kind");
  }
  if (!env.owner || !env.actor || (env.epoch !== 1 && env.epoch !== 2)) {
    throw new Error("Invalid exchange identity");
  }
  if (env.shared) {
    if (env.localPhase !== undefined || env.localScopes !== undefined || env.transientUi !== undefined) {
      throw new Error("Shared exchange contains forbidden local state");
    }
    for (const doc of env.documents) {
      if (doc.private || doc.isLocalOnly) {
        throw new Error("Shared exchange contains private document");
      }
      if (doc.filePath && !/^https?:\/\//i.test(doc.filePath)) {
        throw new Error("Shared exchange contains machine-specific path");
      }
    }
  }
  return structuredClone(env);
}

export function cloneForBackupRestore(
  envelope: ExchangeEnvelope,
  freshActor: string
): ExchangeEnvelope {
  if (!freshActor || freshActor === envelope.actor) {
    throw new Error("Backup clone requires a fresh actor ID");
  }
  return {
    ...structuredClone(envelope),
    actor: freshActor,
  };
}

export function importAsCopy(
  envelope: ExchangeEnvelope,
  freshActor: string,
  suffix: string
): ExchangeEnvelope {
  if (!suffix) throw new Error("Copy import requires a fresh identity suffix");
  const cloned = cloneForBackupRestore(envelope, freshActor);
  const mapDoc = (id: string) => `${id}::${suffix}`;
  const mapGen = (g: string) => `${g}::${suffix}`;
  return {
    ...cloned,
    documents: cloned.documents.map((d) => ({
      ...d,
      id: mapDoc(d.id),
      generation: mapGen(d.generation),
    })),
    writes: cloned.writes.map((w) => ({
      ...w,
      document: mapDoc(w.document),
      generation: mapGen(w.generation),
    })),
    displays: cloned.displays.map((d) => ({
      ...d,
      document: mapDoc(d.document),
      generation: mapGen(d.generation),
    })),
    positions: cloned.positions.map((p) => ({
      ...p,
      document: mapDoc(p.document),
      generation: mapGen(p.generation),
    })),
    evidence: cloned.evidence.map((e) => ({
      ...e,
      document: mapDoc(e.document),
      generation: mapGen(e.generation),
    })),
    tombstones: cloned.tombstones.map((t) => ({
      ...t,
      document: mapDoc(t.document),
      generation: mapGen(t.generation),
    })),
  };
}

export interface RollbackRehearsalResult {
  writable: false;
  preservedEpoch: 2;
  exportedOperationCount: number;
  legacyChecksumMatches: boolean;
  liveRejoinBlocked: boolean;
}

export function rehearseIsolatedRollback(
  legacySnapshot: string,
  expectedChecksum: string,
  v2Operations: readonly ScopedWrite[],
  actualChecksumFn: (raw: string) => string
): RollbackRehearsalResult {
  const legacyChecksumMatches = actualChecksumFn(legacySnapshot) === expectedChecksum;
  return {
    writable: false,
    preservedEpoch: 2,
    exportedOperationCount: v2Operations.length,
    legacyChecksumMatches,
    liveRejoinBlocked: true,
  };
}
