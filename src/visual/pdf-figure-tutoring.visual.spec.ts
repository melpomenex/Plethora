import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 1280, height: 860 }, launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM } });
const fixture = "/src/visual/entries/assistant-controls-harness.html?reader-selection&reader-pdf&passage-practice&mixed-pdf&pdf-figure";

async function selectFigure(page: Page, suffix = "") {
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.dataset.figureRequests = "0";
      window.addEventListener("fixture-figure-model", (event) => {
        document.documentElement.dataset.figureRequests = String(Number(document.documentElement.dataset.figureRequests) + 1);
        const { messages, pinEndpoint, maxTokens, provider, model, policy, ollamaFigureJson, figureImage } = (event as CustomEvent).detail;
        (window as unknown as { figureRequest: unknown }).figureRequest = { messages, pinEndpoint, maxTokens, provider, model, policy, ollamaFigureJson, figureImage };
      });
    });
  });
  await page.goto(fixture + suffix);
  await expect(page.locator(".canvasWrapper canvas").first()).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Explain PDF figure", exact: true }).click();
  await expect(page.getByRole("button", { name: "Explain PDF figure", exact: true })).toHaveAttribute("aria-pressed", "true");
  const selection = page.locator('[data-pdf-region-purpose="figure"]');
  await expect(selection).toBeVisible();
  const b = (await selection.boundingBox())!;
  let x = b.x + 96;
  let y = Math.max(140, b.y + 50);
  if (suffix.includes("external-pdf")) {
    const caption = page.locator(".textLayer").getByText(/^Figure 1\. Caffeine and adenosine molecules/);
    await caption.scrollIntoViewIfNeeded();
    const c = (await caption.boundingBox())!;
    x = c.x + 18;
    y = Math.max(120, c.y - 118);
  }
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 135, y + 87, { steps: 9 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Preview selected figure" }).click();
  const dialog = page.getByRole("dialog", { name: "Explain PDF figure" });
  await expect(dialog.getByRole("img", { name: /selected region of the original PDF/i })).toBeVisible();
  return dialog;
}

test("real PDF region previews locally; one approved request receives that exact crop and renders accessible arrows", async ({ page }) => {
  const dialog = await selectFigure(page);
  const crop = await dialog.getByRole("img").getAttribute("src");
  expect(crop).toMatch(/^data:image\/png;base64,/);
  await expect(page.locator("html")).toHaveAttribute("data-figure-requests", "0");
  await expect(dialog.getByText(/https:\/\/api.openai.com/)).toBeVisible();
  await dialog.getByRole("button", { name: "Send crop and explain" }).click();
  await expect(dialog.getByText("Visible feature", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Visual cue: Dark shape")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-figure-requests", "1");
  await expect(dialog.getByRole("img")).toHaveAttribute("src", crop!);
  expect(await page.evaluate(() => (window as unknown as { figureRequest: unknown }).figureRequest)).toMatchObject({
    pinEndpoint: true, maxTokens: 1024,
    messages: [
      { role: "system" },
      { role: "user", content: [{ type: "text", text: "Explain the visible figure." }, { type: "image_url", imageUrl: crop }] },
    ],
  });
  await expect(dialog.locator("svg marker")).toHaveCount(1);
  await dialog.getByRole("checkbox", { name: "Show numbered arrows" }).uncheck();
  await expect(dialog.locator("svg marker")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("ChatGPT-only figure flow asks inline, keeps the crop on quota, and never retries", async ({ page }) => {
  const dialog = await selectFigure(page, "&figure-chatgpt-plan&figure-plan-quota");
  const crop = await dialog.getByRole("img").getAttribute("src");
  await expect(dialog.getByLabel("Vision model").locator("option:checked")).toHaveText("ChatGPT plan: fixture-vision");
  await dialog.getByRole("button", { name: "Send crop and explain" }).click();
  await expect(dialog.getByRole("heading", { name: "Send content to ChatGPT?" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-figure-requests", "0");
  await dialog.getByRole("button", { name: "Allow and remember" }).click();
  await expect(dialog.getByRole("alert")).toContainText("ChatGPT has reached a usage limit");
  await expect(dialog.getByRole("link", { name: "Manage ChatGPT usage" })).toBeVisible();
  await expect(dialog.getByRole("img")).toHaveAttribute("src", crop!);
  await expect(page.locator("html")).toHaveAttribute("data-figure-requests", "1");
  expect(await page.evaluate(() => (window as unknown as { figureRequest: unknown }).figureRequest)).toMatchObject({
    provider: "chatgpt-plan", model: "fixture-vision", figureImage: crop,
    messages: [{ role: "system" }, { role: "user", content: "Explain the visible figure." }],
  });
});

test("cancelling ChatGPT crop disclosure makes no request", async ({ page }) => {
  const dialog = await selectFigure(page, "&figure-chatgpt-plan");
  await dialog.getByRole("button", { name: "Send crop and explain" }).click();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Nothing was sent");
  await expect(page.locator("html")).toHaveAttribute("data-figure-requests", "0");
});

for (const model of ["qwen/qwen3.8-flash", "meta/muse-ember-1.1:free"]) {
  test("PDF crop picker recognizes " + model, async ({ page }) => {
    const dialog = await selectFigure(page, "&figure-openrouter-model=" + encodeURIComponent(model));
    const crop = await dialog.getByRole("img").getAttribute("src");
    const picker = dialog.getByLabel("Vision model");
    await expect(picker.locator("option:checked")).toHaveText("OpenRouter: " + model);
    await expect(dialog.getByText("https://openrouter.ai", { exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-figure-requests", "0");
    await dialog.getByRole("button", { name: "Send crop and explain" }).click();
    await expect(dialog.getByText("Visible feature", { exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-figure-requests", "1");
    expect(await page.evaluate(() => (window as unknown as { figureRequest: unknown }).figureRequest)).toMatchObject({
      provider: "openrouter", model, pinEndpoint: true,
      messages: [
        { role: "system" },
        { role: "user", content: [{ type: "text" }, { type: "image_url", imageUrl: crop }] },
      ],
    });
  });
}

for (const [flag, message] of [
  ["figure-excluded", /excluded from AI/],
  ["figure-local", /Local-Only/],
  ["figure-unsupported", /supported image-capable model/],
  ["figure-freshly-excluded", /excluded from AI/],
] as const) {
  test("no image transfer: " + flag, async ({ page }) => {
    const dialog = await selectFigure(page, "&" + flag);
    if (flag === "figure-freshly-excluded") await dialog.getByRole("button", { name: "Send crop and explain" }).click();
    else await expect(dialog.getByRole("button", { name: "Send crop and explain" })).toHaveCount(0);
    await expect(dialog.getByText(message)).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-figure-requests", "0");
  });
}

test("malformed model output never replaces the crop or creates an annotation", async ({ page }) => {
  const dialog = await selectFigure(page, "&figure-invalid");
  await dialog.getByRole("button", { name: "Send crop and explain" }).click();
  await expect(dialog.getByRole("alert")).toContainText("didn't return a usable explanation");
  await expect(dialog.getByRole("img")).toBeVisible();
  await expect(dialog.locator("svg")).toHaveCount(0);
});

test("an imperfect vision reply retains the summary without inventing an arrow", async ({ page }) => {
  const dialog = await selectFigure(page, "&figure-partial-reply");
  await dialog.getByRole("button", { name: "Send crop and explain" }).click();
  await expect(dialog.getByText("The two panels compare receptor binding.")).toBeVisible();
  await expect(dialog.locator("svg")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-figure-requests", "1");
});

test("a truncated vision reply identifies the output limit without retrying", async ({ page }) => {
  const dialog = await selectFigure(page, "&figure-truncated");
  await dialog.getByRole("button", { name: "Send crop and explain" }).click();
  await expect(dialog.getByRole("alert")).toContainText("reached its output limit");
  await expect(page.locator("html")).toHaveAttribute("data-figure-requests", "1");
});

test("ChemMatters figure can be cropped without leaving the reader", async ({ page }) => {
  const file = process.env.PLETHORA_SELECTION_REGRESSION_PDF;
  test.skip(!file, "Optional local reproduction using the original ChemMatters PDF.");
  await page.addInitScript(() => localStorage.setItem("plethora.feature.nativePdfRangeSource", "false"));
  await page.route("**/__fixture__/external-selection.pdf", (route) => route.fulfill({ path: file!, contentType: "application/pdf" }));
  const dialog = await selectFigure(page, "&external-pdf");
  const image = dialog.getByRole("img");
  expect(await image.evaluate(async (crop: HTMLImageElement) => {
    await crop.decode();
    const canvas = document.createElement("canvas");
    canvas.width = crop.naturalWidth;
    canvas.height = crop.naturalHeight;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(crop, 0, 0);
    const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 0; i < px.length; i += 4) {
      if (Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]) > 20) return true;
    }
    return false;
  })).toBe(true);
  await expect(page.locator("html")).toHaveAttribute("data-figure-requests", "0");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();
});

test("on-device Ollama can finish after the old deadline without releasing partial JSON", async ({ page }) => {
  const dialog = await selectFigure(page, "&figure-local-stream&figure-local");
  await page.clock.install();
  await dialog.getByRole("button", { name: "Explain figure", exact: true }).click();
  await expect(dialog.getByText(/Waiting for Ollama/)).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-figure-requests", "1");
  await page.clock.fastForward(90_000);
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await expect(dialog.getByText("1:30")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { figureRequest: unknown }).figureRequest)).toMatchObject({
    provider: "ollama", model: "lfm3-vl:latest", pinEndpoint: true, ollamaFigureJson: true,
    maxTokens: 1400, policy: { configuredContextTokens: 4096 },
  });
  await page.evaluate(() => window.dispatchEvent(new Event("fixture-complete-local-figure")));
  await expect(dialog.getByText("Local model finished the explanation.")).toBeVisible();
  await expect(dialog.getByText("Local target", { exact: true })).toBeVisible();
});

for (const stop of ["cancel", "deadline"]) {
  test("local PDF figure " + stop + " aborts the native request and ignores late output", async ({ page }) => {
    const dialog = await selectFigure(page, "&figure-local-stream&figure-local");
    await page.clock.install();
    await dialog.getByRole("button", { name: "Explain figure", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-figure-requests", "1");
    if (stop === "cancel") await dialog.getByRole("button", { name: "Cancel request" }).click();
    else await page.clock.fastForward(300_001);
    await expect(page.locator("html")).toHaveAttribute("data-figure-cancelled", "true");
    await expect(dialog.getByRole("button", { name: "Explain figure", exact: true })).toBeEnabled();
    if (stop === "deadline") await expect(dialog.getByRole("alert")).toContainText("within five minutes");
    await page.evaluate(() => window.dispatchEvent(new Event("fixture-complete-local-figure")));
    await expect(dialog.getByText("Local target", { exact: true })).toHaveCount(0);
    await expect(dialog.getByRole("img")).toBeVisible();
  });
}
