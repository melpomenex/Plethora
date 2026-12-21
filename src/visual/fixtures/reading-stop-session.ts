import { createDocument, getDocument, getDocuments, openDatabase, updateDocument } from "../../lib/database";
import { browserInvoke } from "../../lib/browser-backend";
import { initial } from "../../lib/readingContinuation/model";
import { readOfferPreview } from "../../lib/readingContinuation/offerPreview";
import { prepareBrowserReadingSlot } from "../../lib/readingContinuation/browserForeground";
import { canonicalReadingScope } from "../../lib/readingContinuation/queueScope";
import { readerContext } from "../../lib/readingContinuation/storage";

const owner = "fixture-local";
const generation = "fixture-generation";

export async function openReadingStopFixture(id: "html" | "epub") {
  if (!await getDocument(id)) await createDocument({ id, title: `Fixture ${id.toUpperCase()}`, file_type: id, content_hash: `fixture-${id}`, is_local_only: true, is_archived: true });
  const db = await openDatabase();
  const tx = db.transaction(["documents", "reading_owners", "reading_projection"], "readwrite");
  const accounts = tx.objectStore("reading_owners");
  const existing = accounts.get(owner);
  existing.onsuccess = () => {
    if (existing.result) return;
    accounts.add({ key: owner, owner, actor: "fixture-device", epoch: 2, writable: true, clock: "0", sequence: "0" });
    tx.objectStore("reading_projection").add({
      key: JSON.stringify([owner, id, generation]), owner, document: id, generation,
      liveDocument: id, state: initial(), heads: {}, allowed: true,
      repair: false, deleted: false, private: true, ticket: ["0", "seed", "1"],
    });
  };
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
  return {
    invoke: browserInvoke,
    async summary() {
      const row = await readerContext(db, id);
      const preview = await readOfferPreview(db, {
        owner, scope: "fixture", members: new Set([id]), seen: new Set(), failed: new Set(),
      }, Date.now(), 1);
      if (!row || !preview) throw Error("Fixture owner not found");
      const queues = await Promise.all(["get_due_queue_items", "get_due_documents_only"]
        .map((command) => browserInvoke<Array<{ id: string }>>(command, {})));
      if (queues.some((queue) => queue.some((item) => item.id === id) !== preview.ids.includes(id)))
        throw Error("Browser Queue used a stale reading date or lifecycle flag");
      return { ready: preview.ids.includes(id), position: row.position, due: row.state.intent.gate?.at ?? null };
    },
  };
}

export async function openReadingOffersFixture() {
  const collection = "fixture";
  const scenario = "automatic-offers";
  const db = await openDatabase();
  const fixtures = [
    { document: "offer-oldest", priority: 10, resume: false },
    { document: "offer-priority", priority: 90, resume: false },
    { document: "offer-invited", priority: 25, resume: true },
    { document: "offer-outside", priority: 100, resume: true },
  ];
  for (const [i, entry] of fixtures.entries()) {
    if (!await getDocument(entry.document)) {
      await createDocument({
        id: entry.document, title: entry.document, file_type: "html",
        content_hash: "revision-" + entry.document, is_local_only: true,
      });
      await updateDocument(entry.document, {
        collection_id: i === fixtures.length - 1 ? "other" : collection,
      });
    }
  }
  const tx = db.transaction(["reading_owners", "reading_projection"], "readwrite");
  const accounts = tx.objectStore("reading_owners");
  const existing = accounts.get(scenario);
  existing.onsuccess = () => {
    if (existing.result) return;
    accounts.add({ key: scenario, owner: scenario, actor: "fixture-device", epoch: 2, writable: true, clock: "0", sequence: "0" });
    fixtures.forEach(({ document, priority, resume }, i) => {
      const state = initial();
      state.priority = priority;
      if (resume) state.intent = {
        ...state.intent, source: "Continue",
        gate: { at: 0, day: "1970-01-01", zone: "UTC" },
        resume: ["0", "seed", String(i + 11)],
      };
      tx.objectStore("reading_projection").add({
        key: JSON.stringify([scenario, document, generation]), owner: scenario, document, generation,
        liveDocument: document, state, heads: {}, allowed: true, repair: false, deleted: false,
        private: true, ticket: ["0", "seed", String(i + 1)],
      });
    });
  };
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
  const run = "demo-run";
  const scope = canonicalReadingScope({ collections: [collection] });
  const snapshot = async () => ({
    owner: scenario, run, scope, seen: new Set<string>(), failed: new Set<string>(),
    members: new Set((await getDocuments()).filter((doc) => doc.collection_id === collection).map((doc) => doc.id)),
  });
  return {
    invoke: browserInvoke,
    prepare: async () => prepareBrowserReadingSlot(db, await snapshot(), Date.now()),
    preview: async () => readOfferPreview(db, await snapshot(), Date.now(), 10),
  };
}
