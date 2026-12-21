import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { Case } from "./corpus.ts";
import type { Result3D } from "../../src/lib/visuals/three/types.ts";
import type { evaluate } from "./bench-evaluate.ts";

interface Review {
  key: string;
  visual?: number;
  education?: number;
  science?: boolean;
  interaction?: boolean;
  rendered?: boolean;
  source?: boolean;
  note?: string;
  screenshot?: string;
}
interface Record3D {
  key: string;
  commit: string;
  engine: string;
  promptVersion: string;
  evidence: string;
  device: string;
  model: string;
  provider: string;
  strategy: string;
  method: string;
  settings: Record<string, string | number>;
  case: Case;
  result: Result3D;
  assessment: ReturnType<typeof evaluate>;
  ms: number;
  totalMs: number;
  rss: number;
  review?: Review;
}

function ratio(hits: number, n: number) {
  if (!n) return null;
  // Descriptive Wilson interval for independent Bernoulli samples. Paired
  // strategy comparisons on the same cases require a paired analysis instead.
  const z = 1.96,
    p = hits / n,
    d = 1 + (z * z) / n,
    center = (p + (z * z) / (2 * n)) / d;
  const margin = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) / d;
  return {
    hits,
    n,
    rate: p,
    wilson95: [Math.max(0, center - margin), Math.min(1, center + margin)],
  };
}
function score(r: Record3D) {
  if (r.assessment.category !== "needs-review") return false;
  const g = r.review;
  if (
    !g ||
    g.rendered == null ||
    g.science == null ||
    g.education == null ||
    g.visual == null ||
    (r.case.interactive && g.interaction == null) ||
    (r.case.source && g.source == null)
  )
    return undefined;
  return (
    g.rendered &&
    g.science &&
    g.education >= 4 &&
    g.visual >= 4 &&
    (!r.case.interactive || g.interaction) &&
    (!r.case.source || g.source)
  );
}

function summarize(rows: Record3D[]) {
  const n = rows.length;
  const rate = (f: (r: Record3D) => boolean | undefined) => {
    const values = rows.map(f).filter((v) => v != null);
    return ratio(values.filter(Boolean).length, values.length);
  };
  const total = (f: (r: Record3D) => number | undefined) => {
    const values = rows.map(f).filter((v) => Number.isFinite(v));
    return values.length ? { n: values.length, sum: values.reduce((a, b) => a + b, 0) } : null;
  };
  const latency = rows.map((r) => r.ms).sort((a, b) => a - b);
  const scenes = rows.filter((r) => r.case.expected === "3d");
  const outcomes = scenes.map(score);
  const successes = outcomes.filter(Boolean).length;
  const pending = outcomes.filter((v) => v === undefined).length;
  const cost = total((r) => r.result.usage?.cost);
  const extraTokens = (r: Record3D, k: string) => {
    const history = (r.result.history as { stage: string; usage: Record<string, number> }[]) ?? [];
    const values = history.filter((a) => a.stage === "repair").map((a) => a.usage[k]);
    return values.length && values.every(Number.isFinite)
      ? values.reduce((a, b) => a + b, 0)
      : undefined;
  };
  const accepted = rate(
    (r) => r.assessment.category === "needs-review" || r.assessment.category === "correct-route"
  );
  return {
    n,
    spatialRequests: scenes.length,
    route: rate((r) => r.assessment.route),
    acceptedForReviewOrCorrectRoute: accepted,
    unsupported: rate((r) => r.assessment.category === "unsupported"),
    wrongRoute: rate((r) => r.assessment.category === "wrong-route"),
    generated: rate((r) => Boolean(r.result.scene)),
    parse: rate((r) => r.assessment.parse),
    firstSchema: rate((r) => r.assessment.firstSchema),
    finalSchema: rate((r) =>
      r.assessment.firstSchema == null
        ? undefined
        : Boolean(r.result.scene && (!("schema" in r.assessment) || r.assessment.schema))
    ),
    repair: rate((r) => r.assessment.repaired),
    normalization: rate((r) => (r.assessment.normalized ? Boolean(r.result.scene) : undefined)),
    knownQuantityBinding: rate((r) =>
      r.case.source && r.case.params
        ? !!r.result.scene &&
          r.assessment.checks["source retained"] &&
          Object.keys(r.case.params).every((k) => r.assessment.checks["bound " + k])
        : undefined
    ),
    kernelChecks: rate((r) => {
      const tests = Object.entries(r.assessment.checks).filter(([k]) => k.startsWith("kernel."));
      return tests.length ? tests.every(([, v]) => v) : undefined;
    }),
    responsive: rate((r) => r.assessment.checks["state changes"]),
    rendered: rate((r) => r.review?.rendered),
    scientificCorrectness: rate((r) =>
      r.review?.science == null
        ? undefined
        : r.assessment.category === "needs-review" && r.review.science
    ),
    interactionCorrectness: rate((r) => r.review?.interaction),
    sourceFidelity: rate((r) => r.review?.source),
    visualAtLeast4: rate((r) => (r.review?.visual == null ? undefined : r.review.visual >= 4)),
    educationalAtLeast4: rate((r) =>
      r.review?.education == null ? undefined : r.review.education >= 4
    ),
    pending,
    usable: pending ? null : ratio(successes, scenes.length),
    successes,
    medianMs: n ? (latency[Math.floor((n - 1) / 2)] + latency[Math.floor(n / 2)]) / 2 : null,
    p95Ms: n ? latency[Math.ceil(n * 0.95) - 1] : null,
    repairMs: total((r) => (r.assessment.repairs ? r.assessment.repairMs : undefined)),
    repairInputTokens: total((r) => extraTokens(r, "input")),
    repairOutputTokens: total((r) => extraTokens(r, "output")),
    inputTokens: total((r) => r.result.usage?.input),
    outputTokens: total((r) => r.result.usage?.output),
    reasoningTokens: total((r) => r.result.usage?.reasoning),
    cost,
    costPerSuccess: successes && cost?.n === n && !pending ? cost.sum / successes : null,
    peakRunnerRss: rows.reduce((a, r) => Math.max(a, r.rss), 0),
    parts: total((r) => ("parts" in r.assessment ? r.assessment.parts : undefined)),
  };
}
const dimensions = {
  evidence: (r: Record3D) => r.evidence,
  comparison: (r: Record3D) =>
    [
      r.provider,
      r.model,
      r.strategy,
      r.engine.slice(0, 8),
      r.promptVersion,
      r.settings.outputMode,
      r.settings.reasoning,
      "repairs " + r.settings.repairs,
      "tokens " + r.settings.tokens,
    ].join(" · "),
  subject: (r: Record3D) => r.case.subject,
  difficulty: (r: Record3D) => String(r.case.difficulty),
  split: (r: Record3D) => r.case.split,
  model: (r: Record3D) => r.model,
  strategy: (r: Record3D) => r.strategy,
  method: (r: Record3D) => r.method,
  failureOrStatus: (r: Record3D) => r.assessment.category,
  device: (r: Record3D) => r.device,
  repairs: (r: Record3D) => String(r.assessment.repairs),
};

function group(rows: Record3D[], f: (r: Record3D) => string) {
  const groups = new Map<string, Record3D[]>();
  for (const row of rows) {
    const k = f(row);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(row);
  }
  return Object.fromEntries([...groups].map(([k, r]) => [k, summarize(r)]));
}

const escape = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
const pct = (value: ReturnType<typeof ratio>) =>
  value ? (value.rate * 100).toFixed(1) + "% (" + value.hits + "/" + value.n + ")" : "—";
function aggregateTable(data: Record<string, ReturnType<typeof summarize>>) {
  return (
    '<div class="scroll"><table><thead><tr><th>Group</th><th>Cases</th><th>Route match</th><th>Scenes</th><th>Parsed</th><th>Initial schema</th><th>Final schema</th><th>After repair</th><th>Pending</th><th>Usable</th><th>Median ms</th><th>P95 ms</th><th>Output tokens</th></tr></thead><tbody>' +
    Object.entries(data)
      .map(
        ([key, s]) =>
          "<tr>" +
          [
            key,
            s.n,
            pct(s.route),
            pct(s.generated),
            pct(s.parse),
            pct(s.firstSchema),
            pct(s.finalSchema),
            pct(s.repair),
            s.pending,
            pct(s.usable),
            s.medianMs?.toFixed(2),
            s.p95Ms?.toFixed(2),
            s.outputTokens?.sum ?? "—",
          ]
            .map((v) => "<td>" + escape(v) + "</td>")
            .join("") +
          "</tr>"
      )
      .join("") +
    "</tbody></table></div>"
  );
}
function detail(r: Record3D) {
  const screen = r.review?.screenshot;
  const picture =
    typeof screen === "string" && /^screenshots\/[a-zA-Z0-9_-]+\.png$/.test(screen)
      ? '<img loading="lazy" alt="Captured viewport" src="' + screen + '">'
      : "";
  const meta = [
    r.case.subject,
    r.strategy,
    r.model,
    r.assessment.category,
    r.evidence,
    r.case.split,
  ];
  return (
    '<details class="case" data-filter="' +
    escape(meta.join("|")) +
    '"><summary><span>' +
    escape(r.case.id) +
    " · " +
    escape(r.strategy) +
    "</span><strong>" +
    escape(r.case.prompt) +
    "</strong><span>" +
    escape(r.assessment.category) +
    "</span></summary>" +
    "<p>" +
    escape(meta.join(" · ")) +
    " · " +
    r.ms.toFixed(1) +
    " ms</p>" +
    picture +
    "<p><b>Expected " +
    escape(r.case.expected) +
    "</b> · " +
    escape(r.case.criterion) +
    "</p>" +
    (r.case.source ? "<blockquote>" + escape(r.case.source) + "</blockquote>" : "") +
    "<p><b>Received " +
    escape(r.result.representation) +
    "</b> · " +
    escape(r.result.message) +
    "</p>" +
    "<p>" +
    escape(r.assessment.problems.join(" · ")) +
    "</p><pre>" +
    escape(
      JSON.stringify(
        {
          key: r.key,
          review: r.review,
          checks: r.assessment.checks,
          usage: r.result.usage,
          history: r.result.history,
          scene: r.result.scene,
        },
        null,
        2
      )
    ) +
    "</pre></details>"
  );
}
function read<T>(path: string): T[] {
  return existsSync(path)
    ? readFileSync(path, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((s) => JSON.parse(s))
    : [];
}
export function report(dir: string) {
  const rows = read<Record3D>(join(dir, "results.jsonl"));
  if (!rows.length) throw Error("No benchmark records to summarize");
  const grades = new Map<string, Review>();
  for (const g of read<Review>(join(dir, "reviews.jsonl"))) {
    for (const n of [g.education, g.visual])
      if (n != null && (!Number.isInteger(n) || n < 1 || n > 5))
        throw Error("Grades are integers 1 to 5");
    for (const v of [g.rendered, g.source, g.interaction, g.science])
      if (v != null && typeof v !== "boolean") throw Error("Expected true or false");
    grades.set(g.key, g);
  }
  for (const row of rows) row.review = grades.get(row.key);
  const by = Object.fromEntries(Object.entries(dimensions).map(([k, f]) => [k, group(rows, f)]));
  const aggregate = {
    records: rows.length,
    uniqueCases: new Set(rows.map((r) => r.case.id)).size,
    commits: [...new Set(rows.map((r) => r.commit))],
    engines: [...new Set(rows.map((r) => r.engine))],
    by,
  };
  writeFileSync(join(dir, "report.json"), JSON.stringify(aggregate, null, 2), { mode: 0o600 });
  const filters = ["Subject", "Strategy", "Model", "Outcome", "Evidence", "Split"]
    .map((label, index) => {
      const options = [
        ...new Set(
          rows.map(
            (r) =>
              [
                r.case.subject,
                r.strategy,
                r.model,
                r.assessment.category,
                r.evidence,
                r.case.split,
              ][index]
          )
        ),
      ].sort();
      return (
        '<select aria-label="' +
        label +
        '"><option value="">' +
        label +
        "</option>" +
        options.map((s) => "<option>" + escape(s) + "</option>").join("") +
        "</select>"
      );
    })
    .join("");
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'"><title>Plethora · 3D evaluation</title>
<style>
*{box-sizing:border-box}body{font:15px/1.5 system-ui;margin:0 auto;max-width:1400px;padding:4vw;color:#17283b;background:#f5f7fa}
h1{font-size:clamp(26px,4vw,44px);line-height:1.1;margin:.4em 0}h2{font-size:18px}
.scroll,pre{overflow:auto}table{width:100%;border-collapse:collapse;background:white;font-size:13px;white-space:nowrap;font-variant-numeric:tabular-nums}td,th{padding:10px;text-align:right;border-bottom:1px solid #d1dbe1}td:first-child,th:first-child{text-align:left;position:sticky;left:0;background:#f1f6f9}th{background:#e2eaf1}details{background:white;border-bottom:1px solid #dbdfe7;padding:.7em}
summary{cursor:pointer;color:#194f73}summary span{font-size:.89em}summary strong{color:#142f3c;font-weight:550}.case summary{display:grid;grid-template-columns:minmax(150px,19%) 1fr 130px;gap:16px}select,input{padding:.7em;border:1px solid #a2b5c2;border-radius:.4em;font:inherit;max-width:100%}nav{display:flex;gap:7px;flex-wrap:wrap;margin-bottom:14px}small{color:#236654;font-weight:bold}pre{white-space:pre-wrap;max-height:450px;background:#f2f6f8;padding:1em;overflow-wrap:anywhere}img{max-width:100%}@media(max-width:700px){.case summary{display:flex;flex-direction:column;gap:3px}}
</style><main><small>PLETHORA / 3D LAB</small><h1>Generation evaluation</h1>
<p>${rows.length} records across ${aggregate.uniqueCases} distinct prompts. A route match means the requested medium was selected. It does not measure whether a scene teaches the right concept. Pending scenes require human review. Dashes indicate missing evidence.</p>
<h2>Evidence source</h2>${aggregateTable(by.evidence)}
<h2>Requested configurations</h2>${aggregateTable(by.comparison)}
<p>Model columns cover artifact attempts only. Parsing and schema rates exclude local routing and plan-only decisions. Output includes reasoning when the provider combines them. Repair reports recovery among attempted model repairs. Use report.json for denominators, Wilson intervals and resource measurements.</p>
${Object.entries(by)
  .slice(2)
  .map(
    ([k, data]) =>
      "<details><summary>Group by " + escape(k) + "</summary>" + aggregateTable(data) + "</details>"
  )
  .join("")}
<h2>Individual results · <span id="count">${rows.length}</span></h2>
<nav><input type="search" placeholder="Search ID or prompt" aria-label="Search">${filters}</nav>
${rows.map(detail).join("")}</main>
<script>
document.querySelector('nav').oninput=()=>{
const query=document.querySelector('input').value.trim().toLowerCase(),filters=Array.from(document.querySelectorAll('select'),s=>s.value);let n=0;
for(const row of document.querySelectorAll('.case')){
const data=row.dataset.filter.split('|');row.hidden=!filters.every((f,i)=>!f||f===data[i])||!row.querySelector('summary').textContent.toLowerCase().includes(query);if(!row.hidden)n++;
}
document.getElementById('count').textContent=n;
};
</script></html>`;
  writeFileSync(join(dir, "index.html"), html, { mode: 0o600 });
  console.log(join(dir, "index.html"));
  for (const [k, s] of Object.entries(by.comparison))
    console.log(k, s.n, "rows,", s.pending, "await review,", pct(s.route), "route match");
}
