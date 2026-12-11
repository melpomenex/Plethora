import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1180, height: 820 }, launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM } });

test("zoomed PDF redraws a discarded canvas on tab return without losing its scroll or reloading", async ({ page }) => {
  let pdfRequests = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/native-annotations.pdf")) pdfRequests += 1;
  });
  await page.goto("/src/visual/entries/pdf-native-annotations-harness.html?tab-return");
  const canvas = page.locator('.page[data-page-number="1"] .canvasWrapper canvas').first();
  const scroll = page.locator("[data-document-scroll-container]");
  const pixelSignature = () => canvas.evaluate((el: HTMLCanvasElement) => {
    const { width, height } = el;
    const ctx = el.getContext("2d");
    if (!ctx || !width || !height) return 0;
    const bytes = ctx.getImageData(0, 0, width, height).data;
    let ink = 0;
    for (let i = 0; i < bytes.length; i += 4) {
      if (bytes[i + 3] > 0 && bytes[i] < 220) ink += 1;
    }
    return ink;
  });
  await expect(canvas).toBeVisible();
  await expect.poll(pixelSignature).toBeGreaterThan(500);
  const before = await pixelSignature();
  await scroll.evaluate((el) => { el.scrollTop = 230; el.scrollLeft = 25; });
  await expect.poll(() => scroll.evaluate((el) => [el.scrollTop, el.scrollLeft])).toEqual([230, 25]);
  const originalLoads = pdfRequests;
  expect(originalLoads).toBeGreaterThan(0);

  for (let round = 0; round < 2; round++) {
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expect(page.getByText("AI provider settings fixture")).toBeVisible();
    await expect(canvas).toBeHidden();
    // Simulate a WebView discarding the hidden backing store without changing
    // DOM geometry or PDF.js's finished rendering state.
    await canvas.evaluate((el: HTMLCanvasElement) => {
      const ctx = el.getContext("2d")!;
      ctx.save();
      ctx.resetTransform();
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, el.width, el.height);
      ctx.restore();
    });
    expect(await pixelSignature()).toBe(0);
    await page.getByRole("button", { name: "Original PDF", exact: true }).click();
    await expect.poll(pixelSignature).toBe(before);
    await expect.poll(() => scroll.evaluate((el) => [el.scrollTop, el.scrollLeft])).toEqual([230, 25]);
    await expect(page.getByText("283%", { exact: true })).toBeVisible();
    expect(pdfRequests).toBe(originalLoads);
  }
});

test("fixed PDF form edits survive repainting after a Settings round trip", async ({ page }) => {
  await page.goto("/src/visual/entries/pdf-native-annotations-harness.html?tab-return&form");
  const firstPage = page.locator(".page[data-page-number='1']");
  const name = firstPage.locator(".textWidgetAnnotation input[name='Name']");
  await expect(name).toHaveValue("Initial name");
  await name.fill("Edited during reading");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Original PDF", exact: true }).click();
  await expect(name).toBeVisible();
  await expect(name).toHaveValue("Edited during reading");
});
