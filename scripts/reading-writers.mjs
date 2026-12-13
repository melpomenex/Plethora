import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Temporary migration inventory. Remove allowances as each adapter is retired.
// Count occurrences per file so a second caller in an audited file also fails.
const writers = {
  sql: /\b(?:UPDATE\s+["`\[]?documents\b(?:\s+AS\s+\w+)?\s+SET|(?:INSERT(?:\s+OR\s+\w+)?|REPLACE)\s+INTO\s+["`\[]?documents\b|DELETE\s+FROM\s+documents\b)/gi,
  row: /\b(?:update_document|updateDocument|create_document(?:_tx)?|createDocument|update_document_(?:scheduling(?:_with_consecutive)?|dismiss|archive|priority)|restore_document_scheduling)\s*\(|["']update_document["']/g,
  grade: /\b(?:rate_document(?:_engaging)?|rateDocument(?:Engaging)?|execute_rate_document)\b/g,
  indexedDB:
    /\b(?:store|docs|documents|target|documentStore|objectStore\(\s*(?:STORES\.documents|['"]documents['"])\s*\))\s*\.\s*(?:put|add|delete|clear)\s*\(|\b(?:put|remove|add)\(STORES\.documents\b/g,
  decision:
    /\b(?:dismissDocument|archiveDocument|rescheduleDocument|postponeItem|bulkPostponeItems|restoreDocumentScheduling|advanceItem)\s*\(/g,
};

export function classify(source) {
  return Object.fromEntries(
    Object.entries(writers)
      .map(([kind, pattern]) => [kind, source.match(pattern)?.length ?? 0])
      .filter(([, count]) => count)
  );
}

export function inventory() {
  const result = {};
  for (const root of ["src", "src-tauri/src"]) {
    for (const file of readdirSync(root, { recursive: true }).sort()) {
      if (!/\.(tsx?|rs|sql|js)$/.test(file) || /__tests__|\.(test|spec|bench)\./.test(file))
        continue;
      const path = join(root, file).replaceAll("\\", "/");
      const counts = classify(readFileSync(path, "utf8"));
      if (Object.keys(counts).length) result[path] = counts;
    }
  }
  return result;
}
