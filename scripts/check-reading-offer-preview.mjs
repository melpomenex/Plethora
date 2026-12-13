import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright";

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { initial } from "./src/lib/readingContinuation/model";
      export { readOfferPreview } from "./src/lib/readingContinuation/offerPreview";
      export { installReadingStores } from "./src/lib/readingContinuation/storage";
    `,
    resolveDir: process.cwd(),
  },
  write: false,
  bundle: true,
  format: "iife",
  globalName: "reading",
});
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage();
  await page.route("**/*", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Queue preview fixture</title>" })
  );
  await page.goto("http://localhost/queue");
  await page.addScriptTag({ content: outputFiles[0].text });
  const answer = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("offer-preview-fixture", 1);
      // No documents store at all: preview must work using projected data.
      request.onupgradeneeded = () => reading.installReadingStores(request.result);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const snapshot = {
      owner: "local",
      scope: "scope-1",
      members: new Set(["a", "b", "future", "repair", "failed"]),
      seen: new Set(["a"]),
      failed: new Set(["failed"]),
    };
    const before = await reading.readOfferPreview(db, snapshot, 0, 10);
    const tx = db.transaction(
      ["reading_owners", "reading_projection", "reading_scopes"],
      "readwrite"
    );
    tx.objectStore("reading_owners").put({ key: "local", epoch: 2, writable: true, clock: "5" });
    tx.objectStore("reading_scopes").put({
      key: JSON.stringify(["local", "scope-1"]),
      owner: "local",
      phase: "F",
    });
    for (const [ordinal, [id, priority]] of [
      ["a", 60],
      ["b", 25],
      ["future", 50],
      ["repair", 70],
      ["failed", 95],
      ["outside", 99],
    ].entries()) {
      const state = { ...reading.initial(), priority };
      if (id === "future") state.intent.gate = { at: 86400000, day: "1970-01-02", zone: "UTC" };
      tx.objectStore("reading_projection").put({
        key: id,
        document: id,
        owner: "local",
        state,
        ticket: ["0", "seed", String(ordinal + 1)],
        allowed: true,
        repair: id === "repair",
        deleted: false,
      });
    }
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
    const first = await reading.readOfferPreview(db, snapshot, 0, 10);
    const zero = await reading.readOfferPreview(db, snapshot, 0, 0);
    const tomorrow = await reading.readOfferPreview(db, snapshot, 86400000, 10);
    const storage = await new Promise((resolve, reject) => {
      const tx = db.transaction(["reading_receipts", "reading_scopes"], "readonly");
      const receipts = tx.objectStore("reading_receipts").count();
      const scope = tx.objectStore("reading_scopes").get(JSON.stringify(["local", "scope-1"]));
      tx.oncomplete = () => resolve([receipts.result, scope.result.phase]);
      tx.onabort = () => reject(tx.error);
    });
    return { before, first, zero, tomorrow, storage };
  });
  assert.equal(answer.before, null);
  assert.deepEqual(answer.first, {
    phase: "F",
    revision: "5",
    ids: ["b"],
    ready: 3,
    waiting: 1,
    needsReview: 1,
  });
  assert.deepEqual(answer.zero.ids, []);
  assert.deepEqual(answer.tomorrow.ids, ["b", "future"]);
  assert.deepEqual(answer.storage, [0, "F"]);
  console.log(
    "Reading offer preview respected scope, dates and zero quota without a document store or writes."
  );
} finally {
  await browser.close();
}
