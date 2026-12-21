import { parseArgs } from "node:util";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { corpus } from "./corpus.ts";
import { evaluate, initial } from "./bench-evaluate.ts";
import { report } from "./report.ts";
import * as offline from "../../src/lib/visuals/three/generation.ts";
import type { LocalRequest } from "../../src/lib/visuals/three/provider.ts";

const flags = ["smoke", "full", "compare", "resume", "report", "offline", "no-network"];
const args = [
  "provider",
  "model",
  "subject",
  "strategy",
  "difficulty",
  "case",
  "split",
  "seed",
  "limit",
  "concurrency",
  "max-cost",
  "max-output-tokens",
  "repair-attempts",
  "device",
  "report-directory",
  "reasoning",
  "mode",
  "timeout",
];
const { values } = parseArgs({
  options: Object.fromEntries([
    ...flags.map((k) => [k, { type: "boolean" }]),
    ...args.map((k) => [k, { type: "string" }]),
  ]),
}) as { values: Record<string, string> };
const list = (k: string, fallback: string) => [
  ...new Set((values[k] ?? fallback).split(",").map((s) => s.trim())),
];
function number(k: string, fallback: number, min: number, max: number) {
  const n = Number(values[k] ?? fallback);
  if (!Number.isSafeInteger(n) || n < min || n > max) throw Error("Invalid --" + k);
  return n;
}
const dir = resolve(values["report-directory"] ?? "experiments/visual-3d/results");
const file = join(dir, "results.jsonl");
mkdirSync(dir, { recursive: true, mode: 0o700 });
const existing = existsSync(file) ? readFileSync(file, "utf-8") : "";
if (values.report) {
  report(dir);
  process.exit(0);
}
if (existing && !values.resume)
  throw Error("Use --resume to append to an existing report or choose another --report-directory.");
// Recover a torn final append only. Keep malformed complete lines visible as errors.
if (existing && !existing.endsWith("\n")) {
  let partial = existing.slice(existing.lastIndexOf("\n") + 1);
  try {
    JSON.parse(partial);
    appendFileSync(file, "\n");
  } catch {
    writeFileSync(file + ".partial", partial, { mode: 0o600 });
    writeFileSync(file, existing.slice(0, -partial.length));
  }
}
const prior = new Set(
  (existsSync(file) ? readFileSync(file, "utf-8") : "")
    .split("\n")
    .filter(Boolean)
    .map((s) => JSON.parse(s).key)
);
const providers = list("provider", "offline"),
  models = list("model", "rules");
if (providers.some((p) => !["ollama", "openai-local", "offline"].includes(p)))
  throw Error("Only installed local models or offline rules are authorized.");
const live = providers.some((p) => p !== "offline");
if (live && (models.includes("rules") || values.offline || values["no-network"]))
  throw Error("Set --model and omit offline flags for an explicit local run.");
const maxCost = Number(values["max-cost"] ?? 0);
if (!Number.isFinite(maxCost) || maxCost < 0) throw Error("Invalid cost budget");
const seed = number("seed", 42, 0, 0xffffffff);
const timeout = number("timeout", 120000, 1000, 300000);
const settings = {
  tokens: number("max-output-tokens", 768, 32, 4096),
  repairs: number("repair-attempts", 1, 0, 2),
  reasoning: values.reasoning ?? "off",
  outputMode: values.mode ?? "json",
  maxCost,
  timeout,
  seed,
};
const concurrency = number("concurrency", 1, 1, 4);
const device = values.device ?? process.platform + "-" + process.arch;
const strategies = list("strategy", values.compare ? "template,scene,procedural,hybrid" : "auto");
if (
  !["json", "tool", "text"].includes(settings.outputMode) ||
  !["on", "off"].includes(settings.reasoning) ||
  strategies.some((s) => !["auto", "template", "scene", "procedural", "hybrid"].includes(s))
)
  throw Error("Unsupported generation setting");
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const sourceDir = "src/lib/visuals/three";
const engine = hash(
  readdirSync(sourceDir)
    .filter((f) => f.endsWith(".ts") && !f.includes(".test."))
    .sort()
    .map((f) => readFileSync(join(sourceDir, f), "utf-8"))
    .join("\n")
);
// Source archives have no Git metadata. The source digest still identifies the renderer.
let commit = "archive";
if (existsSync(".git")) {
  commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
}
const promptVersion = offline.promptVersion;
const limit = number("limit", values.smoke ? 6 : corpus.length, 1, corpus.length);
const wanted = list(
  "case",
  values.smoke && !values.subject && !values.split && !values.difficulty
    ? "vectors-4,projectiles-3,primitives-1,arrays-2,algebra-2,passage-5"
    : ""
);
const candidates = corpus.filter(
  (c) =>
    (!wanted[0] || wanted.includes(c.id)) &&
    (!values.subject || c.subject.toLowerCase().includes(values.subject.toLowerCase())) &&
    (!values.difficulty || list("difficulty", "").includes(String(c.difficulty))) &&
    (!values.split || list("split", "").includes(c.split))
);
if (!candidates.length || (wanted[0] && candidates.length !== wanted.length))
  throw Error("Unknown or conflicting filters");
const strata = new Map<string, typeof candidates>();
for (const c of candidates.sort((a, b) => hash(seed + a.id).localeCompare(hash(seed + b.id)))) {
  if (!strata.has(c.subject)) strata.set(c.subject, []);
  strata.get(c.subject)!.push(c);
}
const selected = [];
for (let i = 0; selected.length < Math.min(limit, candidates.length); i++) {
  for (const group of strata.values())
    if (group[i] && selected.length < limit) selected.push(group[i]);
}
const jobs = providers
  .flatMap((provider) =>
    (provider === "offline" ? ["rules"] : models).flatMap((model) =>
      strategies.flatMap((strategy) =>
        selected.map((c) => {
          const config = {
            provider,
            model,
            strategy,
            settings,
            device,
            engine,
            promptVersion,
            schemaVersion: 1,
            benchmarkVersion: 1,
          };
          return { c, config, key: hash(JSON.stringify([c, config])) };
        })
      )
    )
  )
  .filter((job) => !prior.has(job.key));
let vite: import("vite").ViteDevServer | undefined;
let generate = offline.generate;
if (live) {
  const { createServer } = await import("vite");
  vite = await createServer({
    configFile: false,
    appType: "custom",
    cacheDir: ".bench/v3d-vite",
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  generate = (await vite.ssrLoadModule("/src/lib/visuals/three/generation.ts")).generate;
}
const stop = new AbortController();
process.once("SIGINT", () => stop.abort());
process.once("SIGTERM", () => stop.abort());
console.log(jobs.length + " new jobs, " + prior.size + " retained records");
let done = 0;
const queue = jobs.values();
try {
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      for (const { c, config, key } of queue) {
        if (stop.signal.aborted) break;
        const previous = initial(c);
        const { provider, model, strategy } = config;
        const request: LocalRequest = {
          ...settings,
          outputMode: settings.outputMode as LocalRequest["outputMode"],
          provider,
          model,
          strategy: strategy as LocalRequest["strategy"],
          difficulty: c.difficulty,
          prompt: c.prompt,
          source: c.source,
          previous,
          signal: AbortSignal.any([stop.signal, AbortSignal.timeout(timeout)]),
        };
        const start = performance.now();
        const result = await generate(request).catch(
          (e) =>
            ({ strategy, representation: "error", message: String(e) }) as Awaited<
              ReturnType<typeof generate>
            >
        );
        if (stop.signal.aborted) break;
        const ms = performance.now() - start;
        const assessment = evaluate(c, result, previous);
        const evidence =
          provider === "offline"
            ? "offline-rules"
            : result.history?.length
              ? "live-attempt"
              : "local-routing";
        const row = {
          key,
          commit,
          ...config,
          evidence,
          method: result.strategy,
          case: c,
          previous,
          result,
          assessment,
          ms,
          totalMs: performance.now() - start,
          rss: process.memoryUsage.rss(),
        };
        appendFileSync(
          file,
          JSON.stringify(row, (_k, v) =>
            typeof v === "string"
              ? v.replace(/(?:bearer\s+|sk-|ghp_|AIza)[a-zA-Z0-9._-]{12,}/gi, "[redacted]")
              : v
          ) + "\n",
          { mode: 0o600 }
        );
        if (++done % 50 === 0 || live)
          console.log(
            done + "/" + jobs.length,
            c.id,
            provider,
            model,
            strategy,
            assessment.category,
            Math.round(ms) + " ms"
          );
      }
    })
  );
} finally {
  await vite?.close();
  if (existsSync(file)) report(dir);
  if (stop.signal.aborted) process.exitCode = 130;
}
