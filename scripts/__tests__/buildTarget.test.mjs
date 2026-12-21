import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("verify-frontend-build metadata", () => {
  it("built frontend passes only the matching runtime verification", () => {
    const metadataPath = path.join(root, "dist/plethora-build-metadata.json");
    if (!existsSync(metadataPath)) {
      console.warn("Skipping: dist/plethora-build-metadata.json not found (run vite build first)");
      return;
    }
    const metadata = JSON.parse(readFileSync(metadataPath, "utf8"));
    assert.ok(["tauri", "web", "pwa"].includes(metadata.target));
    assert.ok(["development", "sideload", "store"].includes(metadata.profile));
    assert.match(metadata.gitSha, /^(?:unknown|[0-9a-f]{7,64})$/);
    assert.equal(metadata.buildId, `${metadata.version}+${metadata.gitSha}`);
    assert.match(metadata.bundleDigest, /^[0-9a-f]{64}$/);
    for (const expected of ["tauri", "web", "pwa"]) {
      const result = spawnSync(process.execPath,
        ["scripts/verify-frontend-build.mjs", "--expect-target=" + expected], { cwd: root });
      assert.equal(result.status, expected === metadata.target ? 0 : 1);
    }
  });
});
