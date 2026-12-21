import { canonicalReadingScope, type ReadingScopeDefinition } from "../lib/readingContinuation/queueScope";
import type { ReaderContext } from "../lib/readingContinuation/storage";

type Slot = {
  type: string;
  documentId?: string | null;
  podcastEpisode?: { id?: string; documentId?: string | null } | object | null;
};

/** Resolve a whole-document wrapper (including podcast episodes) to its
 * canonical document identity when available. */
export function canonicalSlotDocumentId(slot: Slot, podcastDocIds?: Record<string, string>): string | null {
  if (slot.documentId) return slot.documentId;
  if (
    slot.type === "podcast" &&
    slot.podcastEpisode &&
    typeof slot.podcastEpisode === "object" &&
    "documentId" in slot.podcastEpisode &&
    typeof slot.podcastEpisode.documentId === "string" &&
    slot.podcastEpisode.documentId
  ) {
    return slot.podcastEpisode.documentId;
  }
  if (slot.type === "podcast" && slot.podcastEpisode && "id" in slot.podcastEpisode &&
    typeof slot.podcastEpisode.id === "string") return podcastDocIds?.[slot.podcastEpisode.id] ?? null;
  return null;
}

export function buildScrollReadingScope(params: {
  scope: ReadingScopeDefinition;
  candidateDocuments: ReadonlyArray<{ id: string }>;
}): { scopeKey: string; members: string[] } {
  const seen = new Set<string>();
  const members: string[] = [];
  for (const doc of params.candidateDocuments) {
    if (!doc.id || seen.has(doc.id)) continue;
    seen.add(doc.id);
    members.push(doc.id);
  }
  return {
    scopeKey: canonicalReadingScope(params.scope),
    members,
  };
}

/** Traverse the existing session without spending an automatic scheduling
 * turn. Re-check gates at the moment a typed stop decision advances. */
export async function nextEligibleReadingSlot(
  slots: readonly Slot[],
  index: number,
  read: (id: string) => Promise<ReaderContext | null>,
  now: () => number,
  isCurrent: () => boolean,
  podcastDocIds?: Record<string, string>,
): Promise<number | null> {
  const currentDocId = slots[index] ? canonicalSlotDocumentId(slots[index], podcastDocIds) : null;
  for (let next = index + 1; next < slots.length && isCurrent(); next++) {
    const slot = slots[next];
    const slotDocId = canonicalSlotDocumentId(slot, podcastDocIds);
    if (slot.type === "podcast" && !slotDocId) {
      // Unmapped podcast wrappers may refer to a canonical document not
      // represented by documentId. Do not infer eligibility or bypass.
      return null;
    }
    if (slot.type !== "document" && !(slot.type === "podcast" && slotDocId)) return next;
    if (!slotDocId || slotDocId === currentDocId) continue;
    try {
      const context = await read(slotDocId);
      if (!isCurrent()) return null;
      if (!context) return next; // Legacy slots retain their original queue order.
      const s = context.state;
      const at = now();
      if (s.version === 2 && !s.done && !s.archived && !s.dismissed && !s.suspended &&
          !s.removed && (s.intent.gate?.at ?? -Infinity) <= at &&
          (s.intent.skip ?? -Infinity) <= at) return next;
    } catch {
      // Beyond a paused/ambiguous source we cannot guarantee order. Leave the
      // saved receipt on the current reader rather than opening legacy UI.
      return null;
    }
  }
  return null;
}
