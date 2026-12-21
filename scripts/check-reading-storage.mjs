// Run with node scripts/check-reading-storage.mjs. Uses two real, same-origin
// tabs in an isolated browser context. No app profile, relay or network access.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { build } from "esbuild";
const { outputFiles } = await build({
  stdin: {
    contents:
      'export * from "./src/lib/readingContinuation/storage";export {stageMigrationChunk} from "./src/lib/readingContinuation/migrationStorage";export {openDatabase,updateDocument,bulkPutDocuments} from "./src/lib/database";export {initial} from "./src/lib/readingContinuation/model";export {readOfferPreview} from "./src/lib/readingContinuation/offerPreview"',
    resolveDir: process.cwd(),
  },
  write: false,
  bundle: true,
  format: "iife",
  globalName: "reading",
});
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const context = await browser.newContext();
  await context.route("**/*", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Reading storage</title>",
    })
  );
  async function open() {
    const tab = await context.newPage();
    await tab.goto("http://localhost/reading");
    await tab.addScriptTag({ content: outputFiles[0].text });
    await tab.evaluate(async () => {
      window.db = await new Promise((resolve, reject) => {
        const req = indexedDB.open("test", 1);
        req.onupgradeneeded = () => {
          req.result.createObjectStore("documents", { keyPath: "id" });
          reading.installReadingStores(req.result);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    });
    return tab;
  }
  const a = await open(),
    b = await open();
  await a.evaluate(async () => {
    window.stale = await new Promise((resolve, reject) => {
      const req = indexedDB.open("plethora", 9);
      req.onupgradeneeded = () =>
        req.result
          .createObjectStore("documents", { keyPath: "id" })
          .put({ id: "legacy", title: "original" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  });
  await assert.rejects(
    b.evaluate(async () => {
      await reading.openDatabase();
    }),
    /Close other Plethora tabs/
  );
  await a.evaluate(() => stale.close());
  const upgraded = await b.evaluate(async () => {
    localStorage.setItem("plethora.idb-library-migrated", "1");
    const connection = await reading.openDatabase();
    const old = await new Promise((resolve) => {
      const request = connection.transaction("documents").objectStore("documents").get("legacy");
      request.onsuccess = () => resolve(request.result);
    });
    return [
      connection.version,
      old.title,
      connection.objectStoreNames.contains("reading_receipts"),
    ];
  });
  assert.deepEqual(upgraded, [13, "original", true]);
  await b.evaluate(async () => {
    const connection = await reading.openDatabase();
    const tx = connection.transaction(["reading_owners", "reading_projection"], "readwrite");
    tx.objectStore("reading_owners").put({ key: "fenced", epoch: 2, writable: false });
    tx.objectStore("reading_projection").put({ key: 'fenced:legacy', owner: "fenced",
      generation: "once", document: "legacy", liveDocument: "legacy", deleted: false });
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
  });
  await assert.rejects(b.evaluate(() => reading.updateDocument("legacy", { next_reading_date: "2026-12-15" })), /legacy scheduling/i);
  await assert.rejects(b.evaluate(() => reading.bulkPutDocuments([{ id: "legacy", next_reading_date: "2026-12-15" }])), /legacy scheduling/i);
  const edited = await b.evaluate(() => reading.updateDocument("legacy", { title: "ordinary metadata edit" }));
  assert.equal(edited.title, "ordinary metadata edit");
  assert.equal(edited.next_reading_date, undefined);
  await a.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open("plethora", 14);
        req.onblocked = () => reject(Error("v13 tab did not release its connection"));
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          req.result.close();
          resolve();
        };
      })
  );
  await assert.rejects(
    b.evaluate(async () => {
      await reading.openDatabase();
    }),
    /version/i
  );
  const migration = (tab, start, firstId, snapshot, secondId) =>
    tab.evaluate(({ start, firstId, snapshot, secondId }) => {
      const row = (id, ordinal, rawSnapshot) => ({
        rawSnapshot,
        seed: {
          id, rawDate: null, state: reading.initial(), ticket: ["0", "seed", String(ordinal)],
          allowed: true, repair: null, eligible: true,
        },
      });
      const rows = [row(firstId, start + 1, snapshot)];
      if (secondId) rows.push(row(secondId, start + 2, '{"original":true}'));
      return reading.stageMigrationChunk(db, "stage-owner", "generation", "a".repeat(64), start, rows);
    }, { start, firstId, snapshot, secondId });
  assert.equal(await migration(a, 0, "a", '{"raw":null}'), 1);
  await assert.rejects(migration(b, 0, "a", '{"raw":"changed"}'), /replay differed/);
  await assert.rejects(migration(b, 2, "c", '{"raw":null}'), /checkpoint changed/);
  // Force a unique-document failure after the first write in a chunk.
  await assert.rejects(migration(b, 1, "b", '{"raw":null}', "a"), /constraint|aborted/i);
  const c = await open();
  assert.equal(await migration(c, 0, "a", '{"raw":null}'), 1);
  assert.equal(await migration(c, 1, "b", '{"raw":null}', "c"), 3);
  await c.close();
  const isolation = await b.evaluate(async () => {
    const tx = db.transaction(["reading_projection", "reading_owners", "reading_migration_rows"], "readonly");
    const read = (name) => new Promise((resolve, reject) => {
      const req = tx.objectStore(name).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const [projection, owners, rows] = await Promise.all([
      read("reading_projection"), read("reading_owners"), read("reading_migration_rows"),
    ]);
    return [projection.length, owners.length, rows[0].rawSnapshot, rows[0].rawSha256.length];
  });
  assert.deepEqual(isolation, [0, 0, '{"raw":null}', 64]);
  assert.equal(await b.evaluate(() => reading.readerContext(db, "a")), null);

  const cmd = {
    version: 2,
    owner: "o",
    document: "d",
    generation: "g",
    request: "r",
    expected: [],
    now: 0,
    mutation: { Decide: "Continue" },
    zone: {
      name: "UTC",
      version: "test",
      from: -86400000,
      until: 864000000,
      offsets: [[-86400000, 0]],
    },
  };
  const submit = (tab, command) => tab.evaluate((c) => reading.submit(db, "o", c), command);
  await assert.rejects(submit(a, cmd), /upgrade required/);
  await a.evaluate(async () => {
    const tx = db.transaction(["reading_owners", "reading_projection", "documents"], "readwrite");
    tx.objectStore("documents").put({ id: "d", is_local_only: true, content_hash: "revision-1" });
    tx.objectStore("reading_owners").put({
      key: "o",
      owner: "o",
      actor: "test",
      epoch: 2,
      writable: true,
      clock: "0",
      sequence: "0",
    });
    tx.objectStore("reading_projection").put({
      key: JSON.stringify(["o", "d", "g"]),
      owner: "o",
      document: "d",
      generation: "g",
      liveDocument: "d",
      heads: {},
      private: false,
      ticket: ["0", "seed", "1"],
      allowed: true,
      repair: false,
      state: reading.initial(),
    });
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = reject;
    });
  });
  await a.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === "reading_receipts") {
        IDBObjectStore.prototype.add = add;
        throw new DOMException("injected quota", "QuotaExceededError");
      }
      return add.apply(this, args);
    };
  });
  await assert.rejects(submit(a, cmd), /quota/);
  const [first, duplicate] = await Promise.all([submit(a, cmd), submit(b, cmd)]);
  assert.deepEqual(first.key, ["1", "test", "1"]);
  assert.deepEqual(first, duplicate);
  await a.close();
  const restarted = await open();
  assert.deepEqual(await submit(restarted, cmd), first);
  await assert.rejects(submit(b, { ...cmd, mutation: { Decide: "Skip" } }), /already used/);
  const edits = await Promise.allSettled(
    [b, restarted].map((tab, i) =>
      submit(tab, { ...cmd, request: "edit" + i, mutation: { Decide: { Priority: 0 } } })
    )
  );
  assert.equal(edits.filter((e) => e.status === "fulfilled").length, 1);
  assert.match(String(edits.find((e) => e.status === "rejected").reason), /Stale/);
  const undo = { ...cmd, request: "undo", expected: [first.key], mutation: { Undo: "r" } };
  const restored = await submit(b, undo);
  assert.equal(restored.after.intent.gate, null);
  assert.equal(restored.after.priority, 0);
  await assert.rejects(submit(b, { ...undo, request: "repeat" }), /Stale/);
  const journal = await b.evaluate(
    () =>
      new Promise((resolve) => {
        const req = db.transaction("reading_operations").objectStore("reading_operations").getAll();
        req.onsuccess = () => resolve(req.result.map((r) => r.queued));
      })
  );
  assert.deepEqual(journal, [0, 0, 0]);
  const activation = {
    ...cmd,
    request: "display",
    expected: [restored.key],
    mutation: {
      Activate: {
        scope: "private-scope", run: "current", phase: "R", revision: restored.key[0],
        contentRevision: "revision-1", members: ["d", "higher-priority"], failed: ["higher-priority"],
      },
    },
  };
  const show = (tab, request, visible = true) =>
    tab.evaluate(
      ({ request, visible }) =>
        reading.activate(db, "o", request, () => {
          if (!visible) return false;
          window.shown = (window.shown ?? 0) + 1;
          return true;
        }),
      { request, visible }
    );
  await b.evaluate(async () => {
    const tx = db.transaction(["reading_projection"], "readwrite");
    tx.objectStore("reading_projection").put({
      key: JSON.stringify(["o", "higher-priority", "g"]), owner: "o",
      document: "higher-priority", generation: "g", liveDocument: "higher-priority",
      heads: {}, private: true, allowed: true, repair: false,
      ticket: ["0", "seed", "2"], state: reading.initial(),
    });
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = reject; });
  });
  const candidate = activation.mutation.Activate;
  await assert.rejects(show(b, { ...activation, mutation: {
    Activate: { ...candidate, failed: [] },
  } }), /Stale/);
  await assert.rejects(show(b, { ...activation, mutation: {
    Activate: { ...candidate, contentRevision: "old-revision" },
  } }), /Stale/);
  assert.equal(await b.evaluate(() => window.shown ?? 0), 0);
  await assert.rejects(show(b, activation, false), /unreadable/);
  const attempts = await Promise.allSettled([
    show(b, activation),
    show(restarted, { ...activation, request: "other" }),
  ]);
  assert.equal(attempts.filter((e) => e.status === "fulfilled").length, 1);
  assert.match(String(attempts.find((e) => e.status === "rejected").reason), /Stale/);
  const winning =
    attempts[0].status === "fulfilled" ? activation : { ...activation, request: "other" };
  await show(b, winning);
  const reveals = await Promise.all(
    [b, restarted].map((tab) => tab.evaluate(() => window.shown ?? 0))
  );
  assert.equal(reveals[0] + reveals[1], 1);
  const [cursor, log] = await b.evaluate(async () =>
    Promise.all(
      ["reading_scopes", "reading_operations"].map(
        (name) =>
          new Promise((resolve) => {
            const req = db.transaction(name).objectStore(name).getAll();
            req.onsuccess = () => resolve(req.result);
          })
      )
    )
  );
  assert.equal(cursor.length, 1);
  assert.equal(cursor[0].phase, "F");
  assert.deepEqual(cursor[0].seen, ["d"]);
  const preview = (run) => restarted.evaluate((run) => reading.readOfferPreview(db, {
    owner: "o", scope: "private-scope", run,
    members: new Set(["d"]), seen: new Set(), failed: new Set(),
  }, 0, 10), run);
  assert.deepEqual((await preview("current")).ids, []);
  assert.equal((await preview("current")).ready, 1);
  assert.deepEqual((await preview("new-run")).ids, ["d"]);

  assert.equal(log.length, 4);
  assert.equal(JSON.stringify(log).includes("private-scope"), false);
  const stop = { ...cmd, request: "stop", expected: [restored.key],
    checkpoint: { revision: "revision-1", expectedRequest: null, position: { type: "page", page: 3 } } };
  const checkpoint = (tab) => tab.evaluate(() => new Promise((resolve, reject) => {
    const req = db.transaction("reading_checkpoints").objectStore("reading_checkpoints").get(JSON.stringify(["o", "d", "g"]));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
  await assert.rejects(submit(b, { ...stop, checkpoint: { ...stop.checkpoint, revision: "other-revision" } }), /source changed/);
  await b.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === "reading_receipts") {
        IDBObjectStore.prototype.add = add;
        throw new DOMException("checkpoint rollback", "QuotaExceededError");
      }
      return add.apply(this, args);
    };
  });
  await assert.rejects(submit(b, stop), /checkpoint rollback/);
  assert.equal(await checkpoint(b), undefined);
  const stopped = await submit(b, stop);
  assert.equal(stopped.after.intent.gate.at, 86400000);
  assert.equal((await checkpoint(restarted)).position.page, 3);
  const reopened = await restarted.evaluate(() => reading.readerContext(db, "d"));
  assert.deepEqual(reopened.position, { type: "page", page: 3 });
  assert.equal(reopened.currentRequest, "stop");
  assert.equal(reopened.state.intent.gate.at, 86400000);
  assert.deepEqual(await submit(restarted, stop), stopped);
  await assert.rejects(submit(b, { ...stop, request: "new-stop", expected: [stopped.key] }), /position changed/);
  await submit(b, { ...cmd, request: "undo-stop", expected: [stopped.key], mutation: { Undo: "stop" } });
  assert.equal((await checkpoint(b)).position.page, 3);
  const checkpointsInWire = await b.evaluate(() => new Promise((resolve) => {
    const req = db.transaction("reading_operations").objectStore("reading_operations").getAll();
    req.onsuccess = () => resolve(req.result.some((r) => Object.hasOwn(r.payload.command ?? {}, "checkpoint")));
  }));
  assert.equal(checkpointsInWire, false);
  console.log(
    "IndexedDB staging, atomic checkpoints, rollback, two-tab activation, restart and compensation passed."
  );
} finally {
  await browser.close();
}
