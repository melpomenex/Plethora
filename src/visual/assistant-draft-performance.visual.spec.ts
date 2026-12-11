import { expect, test } from "@playwright/test";

test.use({ launchOptions: process.env.PLETHORA_TEST_CHROMIUM
  ? { executablePath: process.env.PLETHORA_TEST_CHROMIUM } : undefined });

test("document Assistant batches draft keystrokes and flushes the newest draft on blur", async ({page}) => {
  await page.goto("/src/visual/entries/assistant-controls-harness.html?scroll&reader-selection");
  const transcript = page.locator("[data-assistant-messages]");
  await expect(transcript.locator("[data-assistant-message-id]")).toHaveCount(24);
  const input = page.getByRole("textbox").last();
  await input.focus();
  // Use virtual time to keep the 500 ms idle boundary deterministic.
  await page.clock.install();
  await page.evaluate(() => {
    const get = Storage.prototype.getItem;
    const writes: string[] = [];
    const reads: string[] = [];
    const set = Storage.prototype.setItem;
    Object.assign(window, { assistantDraftAudit: { reads, writes } });
    Storage.prototype.getItem = function(key) {
      if (key === "assistant-panel-conversations-v1") reads.push(key);
      return get.call(this, key);
    };
    Storage.prototype.setItem = function(key, value) {
      if (key === "assistant-panel-conversations-v1") writes.push(value);
      return set.call(this, key, value);
    };
  });
  const counts = () => page.evaluate(() => {
    const audit = (window as unknown as { assistantDraftAudit: { reads: string[]; writes: string[] } }).assistantDraftAudit;
    return [audit.reads.length, audit.writes.length];
  });
  await input.pressSequentially("Explain this section");
  await expect(input).toHaveValue("Explain this section");
  expect(await counts()).toEqual([0, 0]);
  await page.clock.runFor(550);
  await expect.poll(async () => (await counts())[1]).toBe(1);

  // Merge with records added after typing; don't replace the newer transcript.
  await input.pressSequentially(" in depth");
  await page.evaluate(() => {
    const key = "assistant-panel-conversations-v1";
    const snapshot = JSON.parse(localStorage.getItem(key)!);
    snapshot["controls-fixture"].messages.push({ id: "arrived-during-edit", role: "assistant", content: "Recent reply", timestamp: Date.now() });
    localStorage.setItem(key, JSON.stringify(snapshot));
  });
  await input.blur();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("assistant-panel-conversations-v1")!)["controls-fixture"]);
  expect(saved.input).toBe("Explain this section in depth");
  expect(saved.messages.at(-1).id).toBe("arrived-during-edit");
  await expect(transcript.locator("[data-assistant-message-id]")).toHaveCount(24);

  await input.fill("Keep this draft when I leave");
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide")));
  const finalDraft = await page.evaluate(() => JSON.parse(localStorage.getItem("assistant-panel-conversations-v1")!)["controls-fixture"].input);
  expect(finalDraft).toBe("Keep this draft when I leave");
});

test("switching documents or closing the Assistant flushes only the originating draft", async ({page}) => {
  await page.goto("/src/visual/entries/assistant-controls-harness.html?scroll");
  await expect(page.locator("[data-assistant-message-id]")).toHaveCount(24);
  const input = page.getByRole("textbox").last();
  await page.clock.install();
  await input.fill("First document draft");
  await page.evaluate(() => window.assistantControlsFixture.switchDocument!());
  await expect(input).toHaveValue("");
  await input.fill("Second document draft");
  await page.evaluate(() => window.assistantControlsFixture.switchDocument!());
  await expect(input).toHaveValue("First document draft");
  await input.fill("First document draft, edited");
  await page.evaluate(() => window.assistantControlsFixture.closeAssistant!());
  await expect(page.getByText("Assistant closed")).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("assistant-panel-conversations-v1")!));
  expect(saved["controls-fixture"].input).toBe("First document draft, edited");
  expect(saved["controls-fixture"].messages).toHaveLength(24);
  expect(saved["controls-other"].input).toBe("Second document draft");
});
