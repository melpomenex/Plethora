import { expect, test } from "@playwright/test";

test.use({
  viewport: { width: 1280, height: 800 },
  launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM },
});

test("clearing the Assistant selection removes Create Extract and allows a new selection", async ({ page }) => {
  await page.goto("/src/visual/entries/assistant-controls-harness.html?reader-selection&reader-epub");
  const reader = page.getByRole("region", { name: "Document content" });
  const passage = reader.frameLocator('iframe[srcdoc*="/one.xhtml"]').getByText("quorum", { exact: true });
  const extractButton = page.locator("[data-extract-button]");
  const selectionChip = page.getByTestId("selection-context-chip");
  const clearSelection = page.getByTestId("selection-context-clear");
  await expect(passage).toBeVisible({ timeout: 15000 });

  for (const activation of ["click", "Enter"]) {
    const { x, y, width, height } = (await passage.boundingBox())!;
    await page.mouse.move(x, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width, y + height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(extractButton).toBeVisible();
    await expect(selectionChip).toContainText("quorum");

    if (activation === "click") {
      await clearSelection.click();
    } else {
      // The reader retains its extract action when the native highlight collapses.
      await passage.evaluate((element) => element.ownerDocument.getSelection()?.removeAllRanges());
      await expect(extractButton).toBeVisible();
      await clearSelection.press(activation);
    }

    await expect(selectionChip).toHaveCount(0);
    await expect(extractButton).toHaveCount(0);
    await expect.poll(() => passage.evaluate((element) => element.ownerDocument.getSelection()?.toString())).toBe("");
  }
});

test("highlighting an Assistant reply pins its quote and keeps the selection menu usable", async ({ page }) => {
  await page.goto("/src/visual/entries/assistant-controls-harness.html?scroll&reader-selection");
  const reader = page.getByRole("region", { name: "Document content" });
  await expect(reader).toBeVisible();
  const conversation = page.locator("[data-assistant-messages]");
  const message = page.getByText(/^Message 22\./);
  await expect(message).toBeVisible();
  const points = await message.evaluate((element) => {
    const range = document.createRange();
    range.setStart(element.firstChild!, 0);
    range.setEnd(element.firstChild!, 11);
    const { left, right, top, height } = range.getBoundingClientRect();
    return { left, right, y: top + height / 2 };
  });
  await page.mouse.move(points.left, points.y);
  await page.mouse.down();
  await page.mouse.move(points.right, points.y, { steps: 8 });
  await page.mouse.up();
  const selectedText = await page.evaluate(() => window.getSelection()?.toString().trim());
  expect(selectedText).toBe("Message 22.");
  const selectionChip = page.getByTestId("selection-context-chip");
  await expect(selectionChip).toContainText("Assistant");
  await expect(selectionChip).toContainText(selectedText);
  const scrollTop = await conversation.evaluate((element) => element.scrollTop);

  await page.mouse.click((points.left + points.right) / 2, points.y, { button: "right" });
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem", { name: "Copy Selection" })).toBeVisible();

  // Another response can grow while the user is deciding which action to take.
  await conversation.locator('[data-assistant-message-id="fixture-23"]').evaluate(async (element) => {
    element.style.minHeight = `${element.getBoundingClientRect().height + 120}px`;
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });

  expect(await conversation.evaluate((element) => element.scrollTop)).toBe(scrollTop);
  expect(await page.evaluate(() => window.getSelection()?.toString().trim())).toBe(selectedText);
  await expect(selectionChip).toContainText(selectedText);
  await expect(reader.locator("[data-extract-button]")).toHaveCount(0);

  await menu.getByRole("menuitem", { name: "Ask about Selection" }).click();
  await expect(page.getByRole("textbox")).toBeFocused();
  await expect(page.getByRole("textbox")).toHaveValue("");
  await expect(selectionChip).toContainText(selectedText);
  await expect(menu).toHaveCount(0);
});
