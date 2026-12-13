import type { Calendar } from "./calendar";
import { readOfferPreview, type QueueScopeSnapshot } from "./offerPreview";
import { activate, readerContext } from "./storage";

/**
 * Browser host boundary for a single automatic document slot. Preparation
 * only reads scheduling metadata and the chosen source's current revision;
 * the slot still needs proof of readable foreground content before commit.
 */
export async function prepareBrowserReadingSlot(
  db: IDBDatabase,
  input: QueueScopeSnapshot & { run: string },
  now: number,
  createId = () => crypto.randomUUID(),
) {
  const snapshot = { ...input, members: new Set(input.members), failed: new Set(input.failed), seen: new Set(input.seen) };
  if (!snapshot.run) throw new Error("Missing reading run");
  // The durable run's seen set is applied by both preview and commit. Any
  // additional transient exclusions must also be included in the proposal.
  for (const id of snapshot.seen) snapshot.failed.add(id);
  const preview = await readOfferPreview(db, snapshot, now, 1);
  const document = preview?.ids[0];
  if (!preview || !document) return null;
  const row = await readerContext(db, document);
  if (!row || row.owner !== snapshot.owner) throw new Error("Reading offer is no longer active");
  const request = createId();
  if (!request) throw new Error("Missing reading activation ID");

  let clock: Calendar | undefined;
  return {
    document,
    generation: row.generation,
    contentRevision: row.revision,
    phase: preview.phase,
    async present(
      activationClock: Calendar,
      // This callback is evaluated again under the owner lease. The host must
      // confirm the exact source generation, rendered revision and current tab.
      isForegroundReadable: (id: string, contentRevision: string) => boolean,
      signal?: AbortSignal,
    ) {
      clock ??= activationClock;
      return activate(db, snapshot.owner, {
        version: 2, owner: snapshot.owner, document, generation: row.generation,
        request, expected: row.heads.intent ?? [],
        now: clock.now, zone: clock.zone,
        mutation: { Activate: {
          scope: snapshot.scope, run: snapshot.run, phase: preview.phase,
          revision: preview.revision, contentRevision: row.revision,
          members: [...snapshot.members], failed: [...snapshot.failed],
        } },
      }, (id) => isForegroundReadable(id, row.revision), signal);
    },
  };
}
