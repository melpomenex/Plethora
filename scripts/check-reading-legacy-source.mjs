// Run in a disposable Chromium context; accesses no user library or network.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright";

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { Calendar } from "./src/lib/readingContinuation/calendar";
      export { previewLegacySchedule, verifyStagedRehearsal, reportLegacyMigration } from "./src/lib/readingContinuation/legacySource";
      export { installReadingStores } from "./src/lib/readingContinuation/storage";
      export { stageMigrationChunk } from "./src/lib/readingContinuation/migrationStorage";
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
    route.fulfill({ contentType: "text/html", body: "<title>Disposable legacy source</title>" })
  );
  await page.goto("http://localhost/reading");
  await page.addScriptTag({ content: outputFiles[0].text });
  const result = await page.evaluate(async () => {
    const database = await new Promise((resolve, reject) => {
      const request = indexedDB.open("legacy-fixture", 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        const store = db.createObjectStore("documents", { keyPath: "id" });
        for (const [id, next_reading_date, reading_count, extra] of [
          ["a", null, 0, {}],
          ["b", null, 1, {}],
          ["c", "2026-12-12T10:00:00-05:00", 0, {}],
          ["d", "2026-12-13T01:00:00+14:00", 0, {}],
          ["e", null, 0, { is_dismissed: true }],
          ["f", null, 0, { _deleted: true }],
        ]) {
          store.add({
            id,
            file_type: "pdf",
            next_reading_date,
            reading_count,
            title: "secret-title",
            file_path: "secret-path",
            content: "secret-body",
            ...extra,
          });
        }
        reading.installReadingStores(db);
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    const now = Date.parse("2026-12-12T12:00Z");
    const from = Date.parse("2026-12-08T00:00Z");
    const calendar = new reading.Calendar(now, {
      name: "UTC",
      version: "fixture",
      from,
      until: Date.parse("2026-12-20T00:00Z"),
      offsets: [[from, 0]],
    });
    const first = await reading.previewLegacySchedule(database, calendar, "seed");
    const cutoff = 2;
    const checkpoint = await reading.stageMigrationChunk(
      database,
      "local",
      "candidate",
      first.manifest,
      0,
      first.rows.slice(0, cutoff)
    );
    const second = await reading.previewLegacySchedule(database, calendar, "seed");
    const completed = await reading.stageMigrationChunk(
      database,
      "local",
      "candidate",
      second.manifest,
      checkpoint,
      second.rows.slice(cutoff)
    );
    const verified = await reading.verifyStagedRehearsal(
      database,
      "local",
      "candidate",
      calendar,
      "seed"
    );
    const details = await new Promise((resolve, reject) => {
      const tx = database.transaction(
        ["documents", "reading_owners", "reading_projection"],
        "readonly"
      );
      const get = tx.objectStore("documents").get("a");
      const owners = tx.objectStore("reading_owners").count();
      const projection = tx.objectStore("reading_projection").count();
      tx.oncomplete = () =>
        resolve([
          get.result.content,
          get.result.next_reading_date,
          owners.result,
          projection.result,
        ]);
      tx.onabort = () => reject(tx.error);
    });
    const mutate = database.transaction("documents", "readwrite");
    const store = mutate.objectStore("documents");
    const read = store.get("a");
    read.onsuccess = () => store.put({ ...read.result, next_reading_date: "2027-01-01" });
    await new Promise((resolve, reject) => {
      mutate.oncomplete = resolve;
      mutate.onabort = () => reject(mutate.error);
    });
    const changed = await reading.previewLegacySchedule(database, calendar, "seed");
    let manifestChangedRejected = false;
    try {
      await reading.stageMigrationChunk(
        database,
        "local",
        "candidate",
        changed.manifest,
        0,
        changed.rows
      );
    } catch (error) {
      manifestChangedRejected = String(error).includes("checkpoint changed");
    }
    let verificationChangedRejected = false;
    try {
      await reading.verifyStagedRehearsal(database, "local", "candidate", calendar, "seed");
    } catch (error) {
      verificationChangedRejected = String(error).includes("source or cursor changed");
    }
    return {
      first,
      second,
      report: reading.reportLegacyMigration(first),
      checkpoint,
      completed,
      details,
      manifestChangedRejected,
      verificationChangedRejected,
      verified,
    };
  });
  assert.deepEqual(result.first, result.second);
  assert.deepEqual(result.report, { total: 6, readyBefore: 3, readyAfter: 2,
    unexplainedReleases: 1, repairRows: [{ id: "b", reason: "missingDateAfterScheduling" }] });
  assert.deepEqual(result.first.beforeEligibleIds, ["a", "b", "c"]);
  assert.deepEqual(result.first.unexplainedReleaseIds, ["d"]);
  assert.equal(result.first.rows[1].seed.repair, "missingDateAfterScheduling");
  assert.equal(result.first.rows[4].seed.state.dismissed, true);
  assert.equal(result.first.rows[5].seed.state.removed, true);
  assert.ok(result.first.rows.every((row) => !row.rawSnapshot.includes("secret-")));
  assert.equal(result.checkpoint, 2);
  assert.equal(result.completed, 6);
  assert.deepEqual(result.details, ["secret-body", null, 0, 0]);
  assert.equal(result.manifestChangedRejected, true);
  assert.equal(result.verificationChangedRejected, true);
  assert.deepEqual(result.verified, { total: 6, repairIds: ["b"], unexplainedReleaseIds: ["d"] });
  console.log("Legacy IndexedDB scan audit, restart, field privacy, and change detection passed.");
} finally {
  await browser.close();
}
