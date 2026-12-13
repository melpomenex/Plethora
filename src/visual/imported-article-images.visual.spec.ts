import { expect, test } from "@playwright/test";

test.use({ launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM } });

for (const width of [360, 1280]) {
  test(`captured article images do not add oversized icons at ${width}px after the reader refreshes styles`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.route("https://article-fixture.test/*.svg", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="680" height="220"><rect width="680" height="220" fill="teal"/></svg>',
      }),
    );
    await page.goto("/src/visual/entries/study-reading-flow-harness.html?reader=html&articleImages");
    const iframe = page.locator('iframe[title="Fixture HTML"]');
    const article = iframe.contentFrame();
    const banner = article.locator('img[alt="Article banner"]');
    const chart = article.locator('img[alt="Data chart"]');
    const icons = article.locator(".document-image-viewer-affordance svg");
    await expect(banner).toBeVisible({ timeout: 35_000 });
    await expect(chart).toBeVisible();
    await expect.poll(() => banner.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(680);
    await expect.poll(() => chart.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(680);
    await expect(icons).toHaveCount(2);

    // A second reader styling pass used to strip the independent icon CSS.
    await iframe.dispatchEvent("load");
    await expect(icons.first()).toHaveCSS("width", "18px");
    await expect(icons.first()).toHaveCSS("height", "18px");
    await expect(icons.first().locator("path")).toHaveCSS("fill", "none");
    await expect(icons.first().locator("..")).toHaveCSS("position", "absolute");

    await expect(article.getByText("Banner caption", { exact: true })).toBeVisible();
    await expect(article.getByText("Chart caption", { exact: true })).toBeVisible();
    const sectionGap = await article.getByText("The article starts here.").evaluate((paragraph) =>
      paragraph.getBoundingClientRect().top - paragraph.previousElementSibling!.getBoundingClientRect().bottom,
    );
    expect(sectionGap).toBeLessThan(45);
    await banner.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
  });
}
