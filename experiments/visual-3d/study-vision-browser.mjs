import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";

const server = await createServer({
  configFile: join(import.meta.dirname, "vite.config.ts"),
  server: { port: 5294, hmr: false, watch: null },
  logLevel: "error",
});
let browser;
try {
  await server.listen();
  const origin = server.resolvedUrls.local[0];
  browser = await chromium.launch({
    executablePath: process.env.PLETHORA_TEST_CHROMIUM || "/usr/bin/chromium",
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  });
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  const errors = [],
    calls = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let trial = "corrected",
    reviews = 0,
    generations = 0;
  const mockModel = (id, image) => ({
    id,
    name: id,
    supported_parameters: ["max_tokens", "response_format"],
    architecture: {
      input_modalities: image ? ["text", "image"] : ["text"],
      output_modalities: ["text"],
    },
  });
  await page.route("**/*", async (r) => {
    const req = r.request(),
      url = req.url();
    if (url.startsWith(origin)) return r.continue();
    if (url === "https://openrouter.ai/api/v1/models")
      return r.fulfill({
        json: { data: [mockModel("mock/gen", false), mockModel("mock/vision", true)] },
      });
    assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(req.headers().authorization, "Bearer mock-science-key-no-billing");
    const body = req.postDataJSON();
    calls.push({ trial, body });
    assert.doesNotMatch(
      JSON.stringify(body),
      /mock-science-key-no-billing|Private source sentinel/
    );
    let answer,
      finish = "stop";
    if (body.model === "mock/vision") {
      reviews++;
      assert.equal(body.max_tokens, 640);
      const user = body.messages[1].content;
      assert.equal(user.length, 2);
      assert.match(user[1].image_url.url, /^data:image\/png;base64,/);
      const payload = JSON.parse(user[0].text);
      assert.ok(payload.samples.length >= 3 && payload.controls.length);
      assert.ok(payload.samples.some((s) => s.when === "initial" && s.readouts["Atoms / cell"]));
      assert.ok(payload.samples.some((s) => s.when === "type" && s.params.type === 0));
      // The generation layer now fixes the requested lattice before vision review.
      assert.equal(payload.samples.find(s => s.when === "initial").params.type, 1);
      if (trial === "unavailable") {
        answer = '{"truncated":true}';
        finish = "length";
      } else if (reviews === 1) {
        answer = JSON.stringify({ verdict: "repair", answerAccurate: true, issues: ["Explain lattice corner sharing."] });
      } else if (trial === "withhold" && reviews === 2) {
        answer = JSON.stringify({
          verdict: "repair",
          answerAccurate: true,
          issues: ["Requested comparison is missing."],
        });
      } else {
        answer = JSON.stringify({ verdict: "pass", answerAccurate: true, issues: [] });
      }
    } else {
      generations++;
      const input = JSON.parse(body.messages[1].content);
      if (generations === 2) assert.match(input.validationError, /lattice/i);
      answer = JSON.stringify(
        trial === "text"
          ? {
              answer: "Mass is unchanged; weight depends on local gravity.",
              representation: "text",
            }
          : {
              answer:
                generations === 1
                  ? "BCC has two atoms per cell. The diagram shows the arrangement."
                  : "A body-centered cube has one atom at the center, plus eight shared corners.",
              representation: "3d",
              template: "crystal",
              params: { type: generations === 1 ? 2 : 1 },
            }
      );
    }
    return r.fulfill({
      json: {
        choices: [{ message: { content: answer }, finish_reason: finish }],
        usage: { prompt_tokens: 23, completion_tokens: 16, cost: 0.000001 },
      },
    });
  });
  await page.goto(origin);
  const conflicts = await page.evaluate(async (corePath) => {
    const { studyWitness } = await import("/studyVision.ts");
    const { template } = await import("/@fs/" + corePath);
    return studyWitness("Show a BCC unit cell", "", template("crystal", { type: 2 }), 0, new AbortController().signal).checks;
  }, join(import.meta.dirname, "../../src/lib/visuals/three/core.ts"));
  assert.match(conflicts.join(" "), /lattice/i);
  await page.getByText("Hosted benchmarks · OpenRouter", { exact: true }).click();
  await page.getByLabel("OpenRouter API key").fill("mock-science-key-no-billing");
  await page.getByRole("button", { name: "Refresh models" }).click();
  await page.getByLabel("Benchmark model").selectOption("mock/gen");
  await page.getByLabel("Vision critic").selectOption("mock/vision");
  await page.getByLabel("Require science review for Generate").check();
  await page.getByRole("checkbox", { name: /Allow OpenRouter to receive/ }).check();
  await page.getByLabel("Revision passes").selectOption("1");
  await page.getByLabel("Output token limit").fill("3200");
  const prompt = page.getByLabel("Prompt", { exact: true }),
    go = page.getByRole("button", { name: "Generate with OpenRouter", exact: true });
  const q =
    "Show a BCC body-centered cubic unit cell. Compare with a simple cubic cell and explain shared corners.";
  await prompt.fill(q);
  await go.click();
  try {
    await page
      .locator(".notice")
      .filter({ hasText: "Repaired diagram passed vision review." })
      .waitFor({ timeout: 8000 });
  } catch (e) {
    console.error(
      calls.map((x) => [x.body.model, x.body.max_tokens]),
      errors,
      (await page.locator("body").innerText())
        .split("\n")
        .filter((x) => /render|scene|review|diagram|repaired|valid|explanation|BCC|FCC/i.test(x))
        .slice(-35)
        .join("\n")
    );
    throw e;
  }
  await page
    .getByRole("region", { name: "Study answer" })
    .getByText(/eight shared corners/)
    .waitFor();
  // Only the repaired candidate opens in the viewer; the FCC draft was never displayed.
  assert.equal(await page.getByText("FCC", { exact: true }).count(), 0);
  await page.getByText("BCC", { exact: true }).first().waitFor();
  assert.equal(await page.locator(".stage canvas").count(), 1);
  assert.deepEqual(
    calls.map((x) => x.body.model),
    ["mock/gen", "mock/vision", "mock/gen", "mock/vision"]
  );
  assert.equal(calls[0].body.max_tokens, 2560);
  assert.equal(calls[2].body.max_tokens, 2528);
  trial = "withhold";
  reviews = 0;
  generations = 0;
  await prompt.fill(q + " Compare the cell with the requested arrangement.");
  await go.click();
  await page
    .locator(".notice")
    .filter({
      hasText: "Science review found a mismatch or missing evidence. No diagram is shown.",
    })
    .waitFor();
  assert.equal(await page.locator(".stage canvas").count(), 0);
  await page
    .getByRole("region", { name: "Study answer" })
    .getByText(/eight shared corners/)
    .waitFor();
  trial = "unavailable";
  reviews = 0;
  generations = 0;
  await prompt.fill(q + " Check the atom count.");
  await go.click();
  await page
    .locator(".notice")
    .filter({ hasText: /vision review was unavailable or unreadable.*No diagram/i })
    .waitFor();
  assert.equal(await page.locator(".stage canvas").count(), 0);
  await page
    .getByRole("region", { name: "Study answer" })
    .getByText(/couldn’t verify the diagram or its explanation/)
    .waitFor();
  trial = "known";
  reviews = 0;
  generations = 0;
  await prompt.fill("Show a BCC unit cell and explain its corner count.");
  await go.click();
  await page
    .locator(".notice")
    .filter({ hasText: "Repaired diagram passed vision review." })
    .waitFor();
  assert.deepEqual(
    calls.filter((x) => x.trial === "known").map((x) => x.body.model),
    ["mock/gen", "mock/vision", "mock/vision"]
  );
  trial = "text";
  reviews = 0;
  generations = 0;
  await prompt.fill("Text only: what is mass versus weight?");
  await go.click();
  await page
    .getByRole("region", { name: "Study answer" })
    .getByText(/Mass is unchanged/)
    .waitFor();
  assert.equal(reviews, 0);
  assert.equal(generations, 1);
  assert.deepEqual(errors, []);
  console.log(
    "Science review browser: real WebGL evidence, separate critic, corrected lattice verified, repaired scene re-reviewed, invalid critic fail-closed, text-only does not spend on review."
  );
} finally {
  await browser?.close();
  await server.close();
}
