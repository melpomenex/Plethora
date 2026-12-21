import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
const dir = process.env.DUST_RESULTS || "/tmp/dust-fixtures";
mkdirSync(dir, { recursive: true });
import { createServer } from "vite";
import { createServer as http } from "node:http";
import { resolve } from "node:path";
import { probe } from "./sandbox.ts";
const replay = process.env.DUST_REPLAY;
let reviews = 0,
  syntaxCalls = 0;
const fixture = http(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  if (req.url === "/v1/models")
    return res.end(JSON.stringify({ data: [{ id: "dust-test-2b" }, { id: "dust-test-4b" }] }));
  const q = JSON.parse(body);
  if (q.model.startsWith("syntax")) syntaxCalls++;
  const content =
    q.model === "syntax-always" ||
    (q.model === "syntax-once" &&
      !q.messages[1].content.includes("short, complete Sand3D functions"))
      ? "import sand3d as s3d\nx = ("
      : q.model === "critic"
        ? JSON.stringify({ score: ++reviews === 1 ? 75 : 95, corrections: "check the dimensions" })
        : replay && ["scope", "bearing"].includes(q.model)
          ? JSON.parse(
              readFileSync(resolve(replay, q.model === "scope" ? "retry/2.json" : "initial/3.json"))
            ).raw
          : q.model === "blocked" && !q.messages[1].content.includes("simplified classroom model")
            ? "import os"
            : probe;
  res.end(JSON.stringify({ choices: [{ message: { content }, finish_reason: "stop" }] }));
});
await new Promise((ok) => fixture.listen(0, "127.0.0.1", ok));
const base = "http://127.0.0.1:" + fixture.address().port + "/v1";
process.env.DUST_ENDPOINTS = base;
process.env.DUST_VISION_ENDPOINTS = base;
const server = await createServer({
  configFile: resolve(import.meta.dirname, "../vite.config.ts"),
  server: { port: 5296, hmr: false, watch: null },
});
await server.listen();
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1450, height: 960 } });
page.on("pageerror", (e) => console.log(e.message));
const button = (name) => page.getByRole("button", { name, exact: true }).first().click();
const engine = (label) => page.getByLabel("Engine", { exact: true }).selectOption(label);
const status = page.getByRole("status");
try {
  const origin = server.resolvedUrls.local[0].slice(0, -1);
  const post = (route, token = "", base = "") =>
    fetch(origin + "/__dust/" + route, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json", "x-dust": token },
      body: JSON.stringify({ action: "models", cfg: { base } }),
    });
  assert.equal((await post("job")).status, 403);
  const token = (await (await post("session")).json()).token;
  assert.match(await (await post("job", token, "http://127.0.0.1:1")).text(), /not approved/);
  await page.goto(origin);
  await page.locator(".workspace canvas").first().waitFor();
  await engine("SVG");
  await page.locator(".dust img").waitFor();
  await engine("Sandflow Dust");
  await page.getByLabel("Base URL").fill(base);
  await page.getByText("Profile & credentials").click();
  await page.getByPlaceholder("API key · session only").fill("SECRET_TEST_ONLY");
  await button("Refresh models");

  await status.filter({ hasText: "models found" }).waitFor();
  console.log(await page.getByLabel("Model", { exact: true }).inputValue());
  await button("Generate");
  await status.filter({ hasText: /Complete|Failed/ }).waitFor({ timeout: 180000 });
  console.log(await status.textContent());
  await page.screenshot({ path: dir + "/lab.png" });
  assert.match(await status.textContent(), /Complete/);
  assert(!(await page.evaluate(() => JSON.stringify(localStorage).includes("SECRET_TEST_ONLY"))));
  assert.match(await page.locator(".dustViewer small").first().textContent(), /12 triangles/);
  await page.getByText("Optional vision review").click();
  await page.getByLabel("Vision endpoint").fill(base);
  await page.getByPlaceholder("Vision model").fill("critic");
  await page.getByLabel(/Send six views/).check();
  await button("Review & refine");
  await status.filter({ hasText: /Review saved/ }).waitFor();
  assert.equal(reviews, 2);
  await button("Save result");
  await status.filter({ hasText: "Saved" }).waitFor();
  await page.reload();
  await engine("Sandflow Dust");
  await button("Open");
  const canvas = page.locator(".dustStage canvas").first();
  await canvas.waitFor();
  const before = await canvas.screenshot();
  const b = await canvas.boundingBox();
  await page.mouse.move(b.x + 100, b.y + 120);
  await page.mouse.down();
  await page.mouse.move(b.x + 230, b.y + 140, { steps: 8 });
  await page.mouse.up();
  assert(!before.equals(await canvas.screenshot()));
  const rotated = await canvas.screenshot();
  await page.mouse.wheel(0, -170);
  await page.waitForTimeout(150);
  assert(!rotated.equals(await canvas.screenshot()));
  await page.getByLabel("Component", { exact: true }).selectOption("0");
  await button("Wireframe");
  await page.getByLabel("Model", { exact: true }).fill("dust-test-4b");
  await button("Regenerate");
  await status.filter({ hasText: /Complete/ }).waitFor();
  await button("Compare");
  await page.locator(".dustStage canvas").nth(1).waitFor();
  const second = page.locator(".dustStage canvas").nth(1);
  const side = await second.screenshot();
  await page.getByLabel("Camera", { exact: true }).first().selectOption("Front");
  assert(!side.equals(await second.screenshot()));
  await button("Measure FPS");
  await page
    .getByText(/\d+ FPS/)
    .first()
    .waitFor();
  await page.screenshot({ path: dir + "/compare.png" });
  await button("Close comparison");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: dir + "/mobile.png", fullPage: true });
  await button("Regenerate");
  await button("Cancel");
  await status.filter({ hasText: "Cancelled" }).waitFor();
  console.log("reopen, rotate, wireframe, comparison, cancellation OK");
  await page.getByText("Generation settings", { exact: true }).click();
  const retry = page.getByLabel(/Retry syntax errors once/);
  assert.equal(await retry.isChecked(), false);
  await retry.check();
  await page.getByLabel("Model", { exact: true }).fill("syntax-once");
  await button("Regenerate");
  await status.filter({ hasText: "Complete after syntax retry" }).waitFor();
  assert.equal(syntaxCalls, 2);
  await page.locator(".dustStage canvas").first().waitFor();
  await page.getByLabel("Model", { exact: true }).fill("syntax-always");
  await button("Regenerate");
  await status.filter({ hasText: "Failed · Python syntax error on line 2" }).waitFor();
  assert.equal(syntaxCalls, 4);
  await button("Retry with simple shapes");
  await status.filter({ hasText: "Failed · Python syntax error on line 2" }).waitFor();
  assert.equal(syntaxCalls, 5);
  console.log("syntax recovery rendered, stopped at one retry, and retained manual fallback");
  await page.getByLabel("Model", { exact: true }).fill("blocked");
  await button("Regenerate");
  await status.filter({ hasText: /policy rejected/ }).waitFor();
  await button("Retry with simple shapes");
  await status.filter({ hasText: /Complete/ }).waitFor();
  await page.getByLabel("Model", { exact: true }).fill("dust-test-2b");
  await button("Regenerate");
  await status.filter({ hasText: /Complete/ }).waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  console.log("fixture failure recovery OK");
  await page.getByText("Benchmark matrix").click();
  await page.getByRole("checkbox", { name: "dust-test-2b" }).check();
  await button("Start 10 jobs");
  await button("Pause after job");
  await page.getByText(/1\/10 complete/).waitFor();
  await page.reload();
  await engine("Sandflow Dust");
  await page.getByText("Benchmark matrix").click();
  await button("Resume");
  await button("Pause after job");
  await page.getByText(/2\/10 complete/).waitFor();
  console.log("matrix persisted and resumed across reload");
  if (replay) {
    await page.setViewportSize({ width: 1420, height: 1000 });
    for (const model of ["scope", "bearing"]) {
      await page.getByLabel("Model", { exact: true }).fill(model);
      await button("Regenerate");
      await status.filter({ hasText: /Complete/ }).waitFor();
      await page.getByText(/Hybrid inspection/).click();
      await button("Next step");
      assert.notEqual(await page.getByLabel("Component", { exact: true }).inputValue(), "-1");
      if (model === "bearing") {
        const start = await canvas.screenshot();
        await button("Lift bearing balls for inspection");
        await page.waitForTimeout(700);
        assert(!start.equals(await canvas.screenshot()));
        await page.getByRole("button", { name: "Lift bearing balls for inspection" }).waitFor();
        assert(start.equals(await canvas.screenshot()));
      }
      await page.screenshot({ path: dir + "/" + model + ".png", fullPage: true });
    }
    console.log("both hybrid guides replayed");
  }
} finally {
  await browser.close();
  await server.close();
  fixture.closeAllConnections();
  fixture.close();
}
