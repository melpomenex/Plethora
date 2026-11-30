import { expect, test } from "@playwright/test";

test.use({ hasTouch: true });

for (const [width, height] of [[320, 640], [390, 844], [844, 390]]) {
  test(`extract ratings remain reachable at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/src/visual/entries/rating-orbs-harness.html?extract-review");

    const footer = page.locator("[data-extract-rating-footer]");
    const ratings = footer.getByRole("button");
    const assistant = page.getByRole("button", { name: "Assistant", exact: true });
    const notes = page.getByPlaceholder("Add notes for future review...");
    await expect(assistant).toBeVisible();
    await expect(ratings).toHaveCount(4);

    const good = footer.getByRole("button", { name: "Good", exact: true });
    await expect(good).toBeInViewport({ ratio: 1 });
    const initialTop = (await good.boundingBox())!.y;
    await notes.scrollIntoViewIfNeeded();
    expect((await good.boundingBox())!.y).toBeCloseTo(initialTop, 0);

    const assistantTop = (await assistant.boundingBox())!.y;
    for (const rating of await ratings.all()) {
      const box = (await rating.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(48);
      expect(box.height).toBeGreaterThanOrEqual(48);
      expect(box.y + box.height).toBeLessThan(assistantTop);
    }
    const floatingDock = page.locator("[data-rating-dock]");
    expect((await floatingDock.boundingBox())!.y + (await floatingDock.boundingBox())!.height)
      .toBeLessThan((await footer.boundingBox())!.y);

    await good.tap();
    await expect(page.locator("#last-action")).toHaveText("grade:3");
  });
}

test("the card sheet carries the extract selection into Cloze", async ({ page }) => {
  await page.goto("/src/visual/entries/rating-orbs-harness.html?extract-review");
  const createCard = page.getByRole("button", { name: "Create card", exact: true });
  const peek = page.getByRole("button", { name: "Peek context" });
  const sheet = page.getByRole("dialog", { name: "Create card" });
  const cloze = sheet.getByRole("button", { name: "Create Cloze", exact: true });
  const editor = page.getByPlaceholder("Edit extract content in markdown...");

  await peek.tap();
  await expect(peek).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-ghost-context-peek]")).toBeVisible();
  await peek.tap();

  await createCard.tap();
  await expect(cloze).toBeDisabled();
  await expect(sheet.getByText("Select text in the extract to create a cloze card.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(createCard).toBeFocused();

  await editor.evaluate((element: HTMLTextAreaElement) => {
    element.focus();
    element.setSelectionRange(4, 15);
  });
  await createCard.tap();
  await cloze.tap();
  await expect(sheet).toBeHidden();
  await expect(page.locator("#last-action")).toHaveText("cloze:probability:4,15");

  await createCard.tap();
  await sheet.getByRole("button", { name: "Create Q&A Card" }).tap();
  await expect(page.locator("#last-action")).toHaveText("qa");

  await createCard.tap();
  await sheet.getByRole("button", { name: "Create Flashcard..." }).tap();
  await expect(page.locator("#last-action")).toHaveText("flashcard");
});

test("desktop extract review shows the direct actions", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/src/visual/entries/rating-orbs-harness.html?extract-review");
  await page.evaluate(() => window.ratingHarness.setMobile(false));
  await expect(page.getByRole("button", { name: "Create Cloze (C)", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create Q&A (Q)", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create card", exact: true })).toHaveCount(0);
  await expect(page.locator("[data-extract-rating-footer]")).toHaveCount(0);
});
