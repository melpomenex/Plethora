// Runs the actual lab. An exact discovered local model ID is mandatory.
import { chromium } from "playwright";
import { createServer } from "vite";
import { mkdirSync, existsSync, writeFileSync, readFileSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import { suites } from "./corpus.ts";
import { defaults } from "./protocol.ts";
const models = [...new Set((process.env.DUST_MODEL || "").split(",").filter(Boolean))];
if (!models.length) throw Error("Set DUST_MODEL to approved local model IDs, comma separated");
const dir = resolve(process.env.DUST_RESULTS || "/tmp/dust-results");
const concurrency = Number(process.env.DUST_CONCURRENCY || 1);
if (![1, 2, 3].includes(concurrency)) throw Error("Choose 1–3 lanes");
const suite = process.env.DUST_SUITE;
if (suite && !Object.hasOwn(suites, suite)) throw Error("Unknown suite");
const jobs = models.flatMap((model, index) =>
  (suite
    ? suites[suite]
    : (process.env.DUST_CASES || "1,2,3,4,5").split(",").map((id) => {
        if (!/^[1-7]$/.test(id)) throw Error("Invalid case");
        return { id };
      })
  ).map((c) => ({ model, index, ...c }))
);
mkdirSync(dir, { recursive: true, mode: 0o700 });
const config = JSON.stringify({ defaults, models, suite, concurrency, ids: jobs.map((j) => j.id) });
const manifest = resolve(dir, "run.json");
if (existsSync(manifest) && readFileSync(manifest, "utf8") !== config)
  throw Error("Use another DUST_RESULTS directory");
writeFileSync(manifest, config);
const server = await createServer({
  configFile: resolve(import.meta.dirname, "../vite.config.ts"),
  server: { port: 5297, hmr: false, watch: null },
});
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.PLETHORA_TEST_CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
let paused = false;
process.once("SIGINT", () => {
  paused = true;
  console.log("Pausing after current jobs");
});
async function lane() {
  const page = await browser.newPage({ viewport: { width: 1400, height: 980 } });
  await page.goto(server.resolvedUrls.local[0]);
  await page.getByLabel("Engine", { exact: true }).selectOption("Sandflow Dust");
  await page.getByText("Generation settings", { exact: true }).click();
  await page.getByLabel(/Retry syntax errors once/).uncheck();
  await page.getByText("Generation settings", { exact: true }).click();
  await page.getByRole("button", { name: "Refresh models" }).click();
  await page.getByRole("status").filter({ hasText: "models found" }).waitFor();
  const available = await page
    .locator("#modelList option")
    .evaluateAll((xs) => xs.map((x) => x.value));
  if (!models.every((id) => available.includes(id))) throw Error("Model unavailable");
  while (!paused && jobs.length) {
    const { id, model, index, prompt } = jobs.shift();
    const path = resolve(dir, "model-" + index, id);
    mkdirSync(resolve(dir, "model-" + index), { recursive: true });
    if (existsSync(path + ".json")) continue;
    await page.getByLabel("Model", { exact: true }).fill(model);
    if (prompt) await page.getByLabel("Object description").fill(prompt);
    else await page.getByLabel("Examples and history").selectOption({ index: +id });
    await page.getByRole("button", { name: /^(re)?generate$/i }).click();
    const status = page.getByRole("status");
    await status.filter({ hasText: /Complete|Failed/ }).waitFor({ timeout: 990000 });
    console.log(index, id, await status.textContent());
    await page.screenshot({ path: path + ".png" });
    const event = page.waitForEvent("download");
    await page.getByText("Export bundle").click();
    const file = await event;
    await file.saveAs(path + ".partial");
    renameSync(path + ".partial", path + ".json");
    await file.delete();
  }
}
try {
  await Promise.all(Array.from({ length: concurrency }, lane));
} finally {
  await browser.close();
  await server.close();
}
