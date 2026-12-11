import { expect, test } from "@playwright/test";

test.use({ launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM } });

for (const { width, format } of [{width: 1366, format: "pdf"}, {width: 820, format: "epub"}, {width: 390, format: "pdf"}]) {
  test(`practise from a reader selection in a ${format} at ${width}px without creating a plan`, async ({ page }) => {
    await page.setViewportSize({ width: Math.max(width, 820), height: 820 });
    await page.addInitScript(() => {
      const payloads: unknown[] = [];
      Reflect.set(window, "practicePayloads", payloads);
      window.addEventListener("fixture-passage-model", event => payloads.push((event as CustomEvent).detail));
    });
    await page.goto(`/src/visual/entries/assistant-controls-harness.html?reader-selection&reader-${format}&passage-practice&width=240`);
    const reader = page.getByRole("region", { name: "Document content" });
    const epub = reader.frameLocator('iframe[srcdoc*="/one.xhtml"]').locator("p").filter({ hasText: "can intersect" });
    const pdf = page.locator(".textLayer");
    const passage = format === "pdf" ? pdf.getByText("A quorum can intersect", {exact: true}) : epub;
    const last = format === "pdf" ? pdf.getByText("across two majorities.", {exact: true}) : epub;
    await expect(passage).toBeVisible({ timeout: 15000 });
    const firstBox = (await passage.boundingBox())!;
    const lastBox = (await last.boundingBox())!;
    await page.mouse.move(firstBox.x + 1, firstBox.y + firstBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(lastBox.x + lastBox.width - 1, lastBox.y + lastBox.height / 2, { steps: 12 });
    await page.mouse.up();
    await page.mouse.click(firstBox.x + 16, firstBox.y + firstBox.height / 2, {button:"right"});
    const action = page.getByRole("menuitem", { name: "Practice this passage" });
    await action.click();
    const dialog = page.getByRole("dialog", { name: "Practice this passage" });
    await expect(dialog).toBeVisible();
    // Desktop selection stays realistic; resize the open modal independently.
    if (width < 820) await page.setViewportSize({ width, height: 820 });
    const count = () => page.evaluate(() => Reflect.get(window, "practicePayloads").length);
    expect(await count()).toBe(0);
    await dialog.getByRole("button", { name: "Generate practice" }).click();
    const approve = dialog.getByRole("button", { name: "Continue with this model" });
    await expect(approve).toBeDisabled();
    expect(await count()).toBe(0);
    await dialog.getByRole("button", {name:"Cancel", exact:true}).click();
    expect(await count()).toBe(0);
    await dialog.getByRole("button", { name: "Generate practice" }).click();
    await expect(approve).toBeDisabled();
    for (const permission of await dialog.getByRole("checkbox").all()) await permission.check();
    await approve.click();
    const initial = dialog.getByRole("heading", { name: /avoid sharing/ });
    await expect(initial).toBeFocused();
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    const [payload] = await page.evaluate(() => Reflect.get(window, "practicePayloads"));
    expect(JSON.stringify(payload).replace(/\\n/g, " ")).toMatch(/A quorum can intersect\s+across two majorities\./);
    const submit = dialog.getByRole("button", { name: "Check prediction" });
    await expect(submit).toBeDisabled();
    await dialog.getByRole("radio", { name: "Yes, always" }).check();
    await submit.click();
    await expect(dialog.getByRole("status")).toContainText("Compare the sum");
    await expect(dialog.getByText(/someone must be counted/)).toHaveCount(0);
    await dialog.getByRole("button", { name: "See explanation" }).click();
    await expect(dialog.getByRole("heading", { name: "Why it works" })).toBeFocused();
    await expect(dialog.getByText(/someone must be counted/)).toBeVisible();
    await dialog.getByRole("button", { name: "Try a variation" }).click();
    await expect(dialog.getByRole("heading", { name: /nine voters/ })).toBeFocused();
    await expect(dialog.getByRole("button", { name: "Get a hint" })).toHaveCount(0);
    await expect(dialog.getByText(/someone must be counted/)).toHaveCount(0);
    await dialog.getByRole("radio", { name: "No", exact: true }).check();
    await dialog.getByRole("button", { name: "Check answer" }).click();
    await expect(dialog.getByRole("heading", { name: "Variation solved" })).toBeFocused();
    await dialog.getByRole("button", { name: "Back to reading" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(passage).toBeVisible();
    expect(await count()).toBe(1);
  });
}
