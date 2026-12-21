import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { evaluate } from "./evaluate.ts";
import { profile } from "./protocol.ts";
import { generate } from "../../../src/lib/visuals/three/generation.ts";
import type { Result } from "./client";
const dir = resolve(process.env.DUST_RESULTS || "/tmp/dust-results");
const rows = [];
for (const path of readdirSync(dir, { recursive: true })
  .map(String)
  .filter((x) => /^(.*\/)?([1-7]|[a-z]+-[0-9]+)\.json$/.test(x))
  .sort()) {
  const r: Result = JSON.parse(readFileSync(resolve(dir, path), "utf8"));
  const baseline = await generate({ provider: "offline", prompt: r.prompt });
  rows.push({
    path,
    prompt: r.prompt,
    ...profile(r.config.model),
    error: r.error,
    stats: r.stats,
    inference: r.inference,
    totalMs: r.totalMs,
    worker: r.worker,
    evaluation: evaluate(r),
    offline: {
      representation: baseline.representation,
      title: baseline.scene?.title,
      message: baseline.message,
      ms: baseline.ms,
    },
  });
}
const summary = {
  samples: rows.length,
  failures: rows.filter((r) => !r.evaluation.technical).length,
  rows,
};
writeFileSync(resolve(dir, "report.json"), JSON.stringify(summary, null, 2));
console.table(
  rows.map((r) => ({
    path: r.path,
    ms: r.totalMs,
    meshes: r.stats?.meshes,
    technical: r.evaluation.technical,
    science: r.evaluation.scientific,
    offline: r.offline.title ?? r.offline.representation,
  }))
);
