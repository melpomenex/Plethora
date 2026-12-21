import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { loadConfigFromFile } from "vite";

test("web and PWA builds expose only approved public settings", async () => {
  process.env.VITE_GIT_SHA = "abcdef123456";
  process.env.VITE_UNRELATED_SECRET = "fixture-never-embed";
  process.env.VITE_SKIP_DEMO_IMPORT = "1";
  for (const mode of ["production", "pwa"]) {
    const { config } = await loadConfigFromFile({ command: "build", mode }, "vite.config.ts");
    assert.deepEqual(config.envPrefix, []);
    assert.equal(config.define["import.meta.env.VITE_SKIP_DEMO_IMPORT"], '"1"');
    assert.equal(JSON.stringify(config.define).includes("fixture-never-embed"), false);
    assert.equal(config.server.proxy, undefined);
    assert.equal(config.base, "/");
    assert.equal(config.define.__PWA_MODE__, JSON.stringify(true));
  }
});

test("all locked application packages have registry integrity metadata", () => {
  const { packages } = JSON.parse(readFileSync("package-lock.json", "utf8"));
  const manifest = JSON.parse(readFileSync("package.json", "utf8"));
  for (const key of ["dependencies", "devDependencies"]) {
    assert.deepEqual(packages[""][key], manifest[key]);
  }
  for (const [path, entry] of Object.entries(packages)) {
    if (!path) continue;
    if (entry.inBundle && !entry.resolved) {
      const parent = path.slice(0, path.lastIndexOf("/node_modules/"));
      assert.ok(packages[parent]?.integrity, path);
      continue;
    }
    const target = new URL(entry.resolved);
    assert.equal(target.origin, "https://registry.npmjs.org", path);
    assert.equal(target.username + target.password + target.search + target.hash, "", path);
    assert.match(entry.integrity, /^sha(?:256|384|512)-/, path);
  }
});
