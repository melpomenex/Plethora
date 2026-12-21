import { expect, test } from "@playwright/test";

test.use({
  viewport: { width: 1280, height: 820 },
  launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM },
});

test("right-click copies the current EPUB selection even when the WebView drops its range", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (text: string) => { document.body.dataset.fixtureCopied = text; } },
    });
  });
  await page.goto("/src/visual/entries/assistant-controls-harness.html?reader-selection&reader-epub&width=240", { waitUntil: "domcontentloaded" });
  const frame = page.getByRole("region", { name: "Document content" }).frameLocator('iframe[srcdoc*="/one.xhtml"]');
  const word = frame.locator("strong").filter({ hasText: "quorum" });
  await expect(word).toBeVisible({ timeout: 20000 });
  await word.evaluate((node) => {
    const doc = node.ownerDocument;
    const selection = doc.getSelection()!;
    const range = doc.createRange();
    range.selectNodeContents(node);
    selection.removeAllRanges();
    selection.addRange(range);
    // Model a WebView collapsing selection after mousedown but before contextmenu.
    doc.body.addEventListener("mousedown", (event) => {
      if (event.button === 2) selection.removeAllRanges();
    }, { once: true });
  });
  const bounds = (await word.boundingBox())!;
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2, { button: "right" });
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem", { name: /create extract/i }).first()).toBeVisible();
  await menu.getByRole("menuitem", { name: /^copy(?: selection)?\b/i }).click();
  await expect(page.locator("body")).toHaveAttribute("data-fixture-copied", "quorum");
  await expect(menu).toHaveCount(0);
});

test("Queue’s embedded EPUB responds to the Linux selection event with the dock and Assistant visible", async ({ page }) => {
  await page.goto("/src/visual/entries/assistant-controls-harness.html?reader-selection&reader-epub&queue-epub", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("button", { name: "Continue later", exact: true })).toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-epub-menu-region", /"right"/);
  const frame = page.getByRole("region", { name: "Document content" }).frameLocator('iframe[srcdoc*="/one.xhtml"]');
  const word = frame.locator("strong").filter({ hasText: "quorum" });
  await expect(word).toBeVisible({ timeout: 20000 });
  await word.evaluate(node => {
    const doc = node.ownerDocument;
    const range = doc.createRange();
    range.selectNodeContents(node);
    const selection = doc.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  });
  const bounds = (await word.boundingBox())!;
  await page.evaluate(({ x, y }) => {
    window.dispatchEvent(new CustomEvent("plethora:native-epub-menu", { detail: { x, y } }));
  }, { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 });
  const menu = page.getByRole("menu");
  await expect(menu).toContainText(/create extract/i);
  await expect(menu).toContainText(/copy/i);
  await expect(menu).toContainText(/highlight/i);
});

test("Alt+1–5 from the focused Queue EPUB reaches the actual reading controls exactly once", async ({ page }) => {
  await page.goto("/src/visual/entries/assistant-controls-harness.html?reader-selection&reader-epub&queue-epub", { waitUntil: "domcontentloaded" });
  const frame = page.getByRole("region", { name: "Document content" }).frameLocator('iframe[srcdoc*="/one.xhtml"]');
  const word = frame.locator("strong").filter({ hasText: "quorum" });
  await expect(word).toBeVisible({ timeout: 20000 });
  await expect(page.locator("body")).toHaveAttribute("data-epub-menu-region", /"right"/);
  const press = async (digit: number) => {
    await word.evaluate(node => node.ownerDocument.defaultView!.focus());
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe("IFRAME");
    await page.evaluate(d => window.dispatchEvent(new CustomEvent("plethora:native-epub-reading-key", { detail: d })), digit);
  };
  await press(5);
  await expect(page.getByRole("group", { name: "Choose reading date" })).toBeVisible();
  await page.keyboard.press("Escape");
  for (const [index, digit] of [4, 2, 1, 3].entries()) {
    await press(digit);
    await expect.poll(() => page.locator("body").evaluate(node => JSON.parse(node.dataset.queueReadingCommits ?? "[]").length)).toBe(index + 1);
  }
  const actions = await page.locator("body").evaluate(node => JSON.parse(node.dataset.queueReadingCommits!));
  expect(actions).toEqual([{ Pick: expect.any(String) }, "Skip", "Continue", { Flag: ["done", true] }]);
});

for (const plan of [false, true]) {
test(plan ? "Queue Visualize uses ChatGPT with every API provider disabled"
  : "Queue Visualize puts the one-time cloud agreement first and remembers it after reload", async ({ page }) => {
  test.setTimeout(60000);
  const fixture = "/src/visual/entries/assistant-controls-harness.html?reader-selection&reader-epub&queue-epub&selection-visual-review" + (plan ? "&selection-plan" : "");
  const openSelectionAction = async (name = /Visualize/) => {
    const frame = page.getByRole("region", { name: "Document content" }).frameLocator('iframe[srcdoc*="/one.xhtml"]');
    const word = frame.locator("strong").filter({ hasText: "quorum" });
    await expect(word).toBeVisible({ timeout: 20000 });
    await word.evaluate(node => {
      const doc = node.ownerDocument;
      const range = doc.createRange();
      range.selectNodeContents(node);
      doc.getSelection()!.removeAllRanges();
      doc.getSelection()!.addRange(range);
    });
    // EPUB can relocate during the asynchronous initial font/layout pass.
    // Retry the fixture's menu event if that pass dismisses its first menu.
    const visualize = page.getByRole("menuitem", { name });
    await expect(async () => {
      const b = (await word.boundingBox())!;
      await page.evaluate(({ x, y }) => window.dispatchEvent(
        new CustomEvent("plethora:native-epub-menu", { detail: { x, y } }),
      ), { x: b.x + b.width / 2, y: b.y + b.height / 2 });
      await visualize.click({ timeout: 900 });
    }).toPass({ timeout: 10000 });
  };
  await page.goto(fixture, { waitUntil: "domcontentloaded" });
  await openSelectionAction();
  const permission = page.getByRole("dialog", { name: "Send content to cloud AI?" });
  await expect(permission).toBeVisible();
  await expect(page.locator('div[role="dialog"][inert]')).toHaveCount(1);
  expect(await page.evaluate(() => Reflect.get(window, "readerVisualRequests").length)).toBe(0);
  const approve = permission.getByRole("button", { name: "Allow and remember" });
  // The API fixture checks pointer access; the plan fixture checks keyboard access.
  if (plan) await approve.press("Enter");
  else await approve.click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "readerVisualRequests").length)).toBe(2);
  await expect(permission).toHaveCount(0);
  const requests = await page.evaluate(() => Reflect.get(window, "readerVisualRequests"));
  if (plan) expect(requests.map((r: { provider: string; model: string }) => [r.provider, r.model]))
    .toEqual([["chatgpt-plan", "fixture-luna"], ["chatgpt-plan", "fixture-luna"]]);
  expect(JSON.stringify(requests)).toContain("quorum");
  expect(JSON.stringify(requests)).not.toContain("across two majorities");
  expect(JSON.stringify(requests[1])).toContain("data:image/png;base64");
  await expect(page.getByText("The marker provides a schematic representation.")).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("fixture-approve-diagram")));
  await expect(page.getByText("The marker provides a schematic representation.")).toBeVisible();

  await page.reload({ waitUntil: "domcontentloaded" });
  await openSelectionAction();
  // No permission button is clicked after reload. Both stages have to start anyway.
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "readerVisualRequests").length)).toBe(2);
  await expect(permission).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("fixture-approve-diagram")));
  await expect(page.getByText("The marker provides a schematic representation.")).toBeVisible();
  if (plan) {
    await page.reload({ waitUntil: "domcontentloaded" });
    await openSelectionAction(/Explain/);
    await expect(page.getByText("Quorum explained by the selected plan.")).toBeVisible();
    const explanation = await page.evaluate(() => Reflect.get(window, "readerVisualRequests"));
    expect(explanation).toHaveLength(1);
    expect(explanation[0]).toMatchObject({ provider: "chatgpt-plan", model: "fixture-luna" });
  }
});
}
