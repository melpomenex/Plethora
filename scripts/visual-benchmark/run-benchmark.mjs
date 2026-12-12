import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDeterministicFixtureSvg, evaluateSvgDeterministically } from "./evaluator.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const corpusPath = path.join(__dirname, "corpus.json");
const outDir = path.resolve(__dirname, "../../.bench/visual-benchmark-report");

const args = process.argv.slice(2);
const modeArg = args.find((a) => a.startsWith("--mode="))?.split("=")[1] ?? "deterministic";

const corpus = JSON.parse(fs.readFileSync(corpusPath, "utf8"));
const results = [];
const byDomain = {};
const byStrategy = {};

for (const task of corpus.tasks) {
  const svg = buildDeterministicFixtureSvg(task);
  const res = evaluateSvgDeterministically(svg, task);
  results.push({ ...res, svg });

  byDomain[task.domain] ??= { total: 0, passed: 0, securityPassed: 0 };
  byDomain[task.domain].total++;
  if (task.category === "adversarial_security") {
    if (res.securityPassed) byDomain[task.domain].securityPassed++;
  } else {
    if (res.structuralValid) byDomain[task.domain].passed++;
    if (res.securityPassed) byDomain[task.domain].securityPassed++;
  }

  byStrategy[task.strategy] ??= { total: 0, passed: 0, avgScore: 0 };
  byStrategy[task.strategy].total++;
  if (res.structuralValid || (task.category === "adversarial_security" && res.securityPassed)) {
    byStrategy[task.strategy].passed++;
  }
  byStrategy[task.strategy].avgScore += res.visualQualityScore;
}

for (const s of Object.values(byStrategy)) {
  s.avgScore = +(s.avgScore / Math.max(1, s.total)).toFixed(2);
}

const nonAdversarial = results.filter((r) => r.category !== "adversarial_security");
const adversarial = results.filter((r) => r.category === "adversarial_security");
const structuralPassRate =
  nonAdversarial.filter((r) => r.structuralValid).length / Math.max(1, nonAdversarial.length);
const securityPassRate =
  adversarial.filter((r) => r.securityPassed).length / Math.max(1, adversarial.length);

// Check live-model credentials without fabricating any unconfigured model runs
const liveProviders = [
  { name: "deepseek", env: "DEEPSEEK_API_KEY", model: "deepseek-chat" },
  { name: "minimax", env: "MINIMAX_API_KEY", model: "MiniMax-Text-01" },
  { name: "qwen", env: "OPENROUTER_API_KEY", model: "qwen/qwen3.8-flash" },
  { name: "mercury", env: "INCEPTION_API_KEY", model: "mercury-coder-small" },
  { name: "ollama_local", env: "OLLAMA_HOST", model: "local" },
];

const liveModelGates = liveProviders.map((p) => ({
  provider: p.name,
  model: p.model,
  configured: Boolean(process.env[p.env]),
  status: modeArg === "live" && process.env[p.env] ? "ready_for_eval" : "unverified_no_credentials",
}));

const summary = {
  generatedAt: new Date().toISOString(),
  mode: modeArg,
  corpusVersion: corpus.version,
  totalTasks: corpus.tasks.length,
  nonAdversarialTasks: nonAdversarial.length,
  adversarialSecurityTasks: adversarial.length,
  deterministicStructuralPassRate: +(structuralPassRate * 100).toFixed(2),
  securityRegressionPassRate: +(securityPassRate * 100).toFixed(2),
  byDomain,
  byStrategy,
  liveModelGates,
};

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(
  path.join(outDir, "results.json"),
  JSON.stringify({ summary, results: results.map(({ svg: _svg, ...rest }) => rest) }, null, 2)
);

const sampleCards = results
  .filter((r) => r.category !== "adversarial_security")
  .slice(0, 12)
  .map(
    (r) =>
      `<div style="border:1px solid #cbd5e1;border-radius:8px;padding:12px;background:#fff"><h3>${r.taskId} (${r.domain})</h3><p>Strategy: ${r.strategy} · Score: ${r.visualQualityScore}</p>${r.svg}</div>`
  )
  .join("\n");

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Plethora Visual Benchmark Report</title></head>
<body style="font-family:system-ui,sans-serif;padding:24px;background:#f8fafc;color:#0f172a">
<h1>Plethora Universal Visual Engine — Benchmark Report</h1>
<p>Total tasks: <strong>${summary.totalTasks}</strong> | Structural pass rate: <strong>${summary.deterministicStructuralPassRate}%</strong> | Security pass rate: <strong>${summary.securityRegressionPassRate}%</strong></p>
<h2>Sample Rendered Diagrams</h2>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px">${sampleCards}</div>
</body></html>`;

fs.writeFileSync(path.join(outDir, "gallery.html"), html);

console.log(JSON.stringify(summary, null, 2));

if (securityPassRate < 1 || structuralPassRate < 0.95) {
  process.exitCode = 1;
}
