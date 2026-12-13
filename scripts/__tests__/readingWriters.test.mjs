import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classify, inventory } from "../reading-writers.mjs";

test("document writer changes require review against both continuation audits", () => {
  const allowed = JSON.parse(readFileSync(new URL("../reading-writers.json", import.meta.url)));
  assert.deepEqual(inventory(), allowed);
});

test("recognizes direct SQL, generic rows, MCP and IndexedDB writes", () => {
  assert.deepEqual(
    classify(`
    UPDATE documents
    SET next_reading_date = ?1
    repo.update_document(&row)
    "rate_document" => self.execute_rate_document(arguments)
    tx.objectStore("documents").put(snapshot)
    docs.put({ ...old, next_reading_date: now })
  `),
    { sql: 1, row: 1, grade: 2, indexedDB: 2 }
  );
});
