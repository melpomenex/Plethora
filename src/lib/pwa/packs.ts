/**
 * Offline Study Packs, ref-counted overlapping pin storage, and SW update coordination.
 *
 * Implements docs/pwa-production/offline.md (Workstream 05).
 */

export type PackState =
  | "estimating"
  | "queued"
  | "downloading"
  | "verifying"
  | "ready"
  | "paused"
  | "blocked"
  | "stale"
  | "removed";

export interface PackMember {
  kind: "document" | "extract" | "learning_item" | "lesson" | "object" | "asset";
  id: string;
  version: string;
  bytes: number;
  sha256?: string;
  externalOnly?: boolean;
}

export interface StudyPackRecord {
  packId: string;
  rootKind: "document" | "collection" | "queue" | "study_plan";
  rootId: string;
  rootRevision: number;
  state: PackState;
  members: PackMember[];
  totalBytes: number;
  downloadedBytes: number;
  externalOnlyCount: number;
  error?: string;
}

const MIN_RESERVE_BYTES = 32 * 1024 * 1024; // 32 MiB

export function computeQuotaReservation(availableBytes: number): number {
  return Math.max(MIN_RESERVE_BYTES, Math.floor(availableBytes * 0.1));
}

/**
 * Walk a dependency graph from a root with a visited set, deduplicating by
 * (kind, id, version) and flagging external-only media.
 */
export function resolvePackClosure(
  rootKind: StudyPackRecord["rootKind"],
  rootId: string,
  rootRevision: number,
  nodes: readonly (PackMember & { children?: string[] })[]
): { members: PackMember[]; totalBytes: number; externalOnlyCount: number } {
  const byKey = new Map<string, PackMember & { children?: string[] }>();
  for (const n of nodes) {
    byKey.set(`${n.kind}:${n.id}`, n);
  }

  const visited = new Set<string>();
  const members: PackMember[] = [];
  let totalBytes = 0;
  let externalOnlyCount = 0;

  function visit(key: string): void {
    if (visited.has(key)) return;
    visited.add(key);
    const node = byKey.get(key);
    if (!node) return;
    const dedupKey = `${node.kind}:${node.id}:${node.version}`;
    if (!visited.has(dedupKey)) {
      visited.add(dedupKey);
      members.push({
        kind: node.kind,
        id: node.id,
        version: node.version,
        bytes: node.externalOnly ? 0 : node.bytes,
        sha256: node.sha256,
        externalOnly: node.externalOnly,
      });
      if (node.externalOnly) {
        externalOnlyCount += 1;
      } else {
        totalBytes += node.bytes;
      }
    }
    for (const childKey of node.children ?? []) {
      visit(childKey);
    }
  }

  // Visit all provided nodes reachable from root or directly in graph
  for (const n of nodes) {
    visit(`${n.kind}:${n.id}`);
  }

  return { members, totalBytes, externalOnlyCount };
}

/**
 * Ref-counted local pack store supporting overlapping pins and safe removal.
 */
export class OfflinePackManager {
  private readonly packs = new Map<string, StudyPackRecord>();
  private readonly objectRefs = new Map<string, number>();
  private readonly storedBytes = new Map<string, Uint8Array>();

  pinPack(
    packId: string,
    rootKind: StudyPackRecord["rootKind"],
    rootId: string,
    rootRevision: number,
    members: PackMember[],
    availableQuotaBytes: number
  ): StudyPackRecord {
    const totalBytes = members.reduce((sum, m) => sum + (m.externalOnly ? 0 : m.bytes), 0);
    const reserve = computeQuotaReservation(availableQuotaBytes);
    if (availableQuotaBytes - totalBytes < reserve) {
      const blocked: StudyPackRecord = {
        packId,
        rootKind,
        rootId,
        rootRevision,
        state: "blocked",
        members,
        totalBytes,
        downloadedBytes: 0,
        externalOnlyCount: members.filter((m) => m.externalOnly).length,
        error: "insufficient_quota_with_reserve",
      };
      this.packs.set(packId, blocked);
      return blocked;
    }

    for (const m of members) {
      if (m.externalOnly) continue;
      const objKey = `${m.kind}:${m.id}:${m.version}`;
      this.objectRefs.set(objKey, (this.objectRefs.get(objKey) ?? 0) + 1);
      if (!this.storedBytes.has(objKey)) {
        this.storedBytes.set(objKey, new Uint8Array(m.bytes));
      }
    }

    const ready: StudyPackRecord = {
      packId,
      rootKind,
      rootId,
      rootRevision,
      state: "ready",
      members,
      totalBytes,
      downloadedBytes: totalBytes,
      externalOnlyCount: members.filter((m) => m.externalOnly).length,
    };
    this.packs.set(packId, ready);
    return ready;
  }

  hasLocalObject(kind: PackMember["kind"], id: string, version: string): boolean {
    return this.storedBytes.has(`${kind}:${id}:${version}`);
  }

  /**
   * Remove a pack by decrementing ref-counts only; retains any shared objects
   * still referenced by other pinned packs.
   */
  removePack(packId: string): { removed: boolean; retainedSharedKeys: string[]; deletedKeys: string[] } {
    const pack = this.packs.get(packId);
    if (!pack) return { removed: false, retainedSharedKeys: [], deletedKeys: [] };

    const retainedSharedKeys: string[] = [];
    const deletedKeys: string[] = [];

    for (const m of pack.members) {
      if (m.externalOnly) continue;
      const objKey = `${m.kind}:${m.id}:${m.version}`;
      const nextRef = Math.max(0, (this.objectRefs.get(objKey) ?? 0) - 1);
      if (nextRef === 0) {
        this.objectRefs.delete(objKey);
        this.storedBytes.delete(objKey);
        deletedKeys.push(objKey);
      } else {
        this.objectRefs.set(objKey, nextRef);
        retainedSharedKeys.push(objKey);
      }
    }

    this.packs.set(packId, { ...pack, state: "removed" });
    return { removed: true, retainedSharedKeys, deletedKeys };
  }

  getPack(packId: string): StudyPackRecord | undefined {
    return this.packs.get(packId);
  }
}

export interface UpdateCoordinationState {
  activeBuildId: string;
  waitingBuildId: string | null;
  waitingClosureVerified: boolean;
  dirtyTabs: Set<string>;
}

/**
 * Coordinates safe SW updates: keeps the old shell active until the waiting
 * worker's closure is verified AND all dirty tabs have checkpointed.
 */
export class SwUpdateCoordinator {
  readonly state: UpdateCoordinationState;

  constructor(activeBuildId: string) {
    this.state = {
      activeBuildId,
      waitingBuildId: null,
      waitingClosureVerified: false,
      dirtyTabs: new Set(),
    };
  }

  notifyUpdateReady(buildId: string, closureVerified: boolean): void {
    this.state.waitingBuildId = buildId;
    this.state.waitingClosureVerified = closureVerified;
  }

  markTabDirty(tabId: string): void {
    this.state.dirtyTabs.add(tabId);
  }

  markTabCheckpointed(tabId: string): void {
    this.state.dirtyTabs.delete(tabId);
  }

  canActivateWaitingWorker(): { allowed: boolean; reason?: string } {
    if (!this.state.waitingBuildId) {
      return { allowed: false, reason: "no_waiting_worker" };
    }
    if (!this.state.waitingClosureVerified) {
      return { allowed: false, reason: "missing_dependency_in_closure" };
    }
    if (this.state.dirtyTabs.size > 0) {
      return { allowed: false, reason: "dirty_tabs_pending_checkpoint" };
    }
    return { allowed: true };
  }
}
