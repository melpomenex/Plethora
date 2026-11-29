import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("plethora-onboarding-tour-optout", "1");
  });
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`Strict Start Learning stops due reviews and opens a scoped priority queue at ${viewport.width}px`, async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    await page.setViewportSize(viewport);
    await page.goto("/");
    const openDashboard = async () => {
      await page.locator(".app-shell").waitFor({ timeout: 30_000 });
      const launcher = page.getByRole("button", { name: /^start learning$/i });
      if (!await launcher.isVisible()) await page.getByRole("button", { name: "Dashboard", exact: true }).first().click();
      await expect(launcher).toBeVisible({ timeout: 20_000 });
    };
    await openDashboard();
    const seeded = await page.evaluate(async () => {
      const module = "/src/lib/browser-backend.ts";
      const { browserInvoke } = await import(/* @vite-ignore */ module);
      const fileStorePath = "/src/lib/browser-file-store.ts";
      const { storeBrowserFile } = await import(/* @vite-ignore */ fileStorePath);
      const content = "# Guided reading worksheet\n\n" + "Reading in a timed block.\n\n".repeat(90);
      const file = new File([content], "Guided reading worksheet.markdown", { type: "text/markdown" });
      const document = await browserInvoke("import_document", { filePath: storeBrowserFile(file) });
      await browserInvoke("update_document", { id: document.id, updates: { content } });
      const cards = await Promise.all([
        ["Which state follows a checkpoint?", "Ready"],
        ["What is the purpose of a monotonic clock?", "Measure elapsed time"],
        ["What remains due after a timed review ends?", "The unanswered cards"],
      ].map(([question, answer]) => browserInvoke("create_learning_item", {
        itemType: "flashcard", question, answer, documentId: document.id, allowDuplicate: true,
      })));
      return { ids: cards.map(card => card.id) };
    });
    await page.reload();
    await openDashboard();
    await page.getByRole("button", { name: "Customize session" }).click();
    await page.getByRole("radio", { name: /balanced/i }).click();
    await page.getByRole("radio", { name: "5m", exact: true }).click();
    await page.getByLabel("Timing policy").selectOption("strict");
    await page.getByRole("button", { name: /^start learning$/i }).click();

    const status = page.getByRole("region", { name: "Active learning session" });
    await expect(status.getByRole("button", { name: "Pause", exact: true })).toBeVisible({ timeout: 30_000 });
    const readSession = () => page.evaluate(() => JSON.parse(localStorage.getItem("plethora.learningSession.v1")!).state);
    const start = await readSession();
    expect(start.activeSession.activities[0].block.kind).toBe("review");
    expect(start.activeSession.activities[0].status).toBe("in_progress");
    const reviewCard = page.getByRole("article", { name: "Flashcard card" });
    await expect(reviewCard).toContainText(/which state follows|purpose of a monotonic clock|remains due after/i);
    await status.getByRole("button", { name: "Session options" }).click();
    await status.getByLabel("Set activity budget").selectOption("1");
    await expect.poll(async () => (await readSession()).activeSession?.activities[0].block.allocatedSeconds).toBe(60);
    await status.getByRole("button", { name: "Session options" }).click();
    await expect(status.getByRole("button", { name: "Session options" })).toHaveAttribute("aria-expanded", "false");
    await page.screenshot({ path: testInfo.outputPath("review.png") });

    const advanceActiveTime = (seconds: number) => page.evaluate(async seconds => {
      const controllerPath = "/src/lib/learning-runtime/guidedSessionController.ts";
      const { guidedSessionController } = await import(/* @vite-ignore */ controllerPath);
      const monotonicNow = performance.now.bind(performance);
      const wallNow = Date.now.bind(Date);
      let offset = 0;
      Object.defineProperty(performance, "now", { configurable: true, value: () => monotonicNow() + offset });
      Date.now = () => wallNow() + offset;
      for (let elapsed = 0; elapsed < seconds; elapsed += 10) {
        offset += Math.min(10, seconds - elapsed) * 1000;
        guidedSessionController.tick();
      }
    }, seconds);
    await advanceActiveTime(65);
    await expect.poll(async () => (await readSession()).activeSession?.activities[0].block.outcome).toBe("activity_time");
    await expect.poll(async () => (await readSession()).activeSession?.activities[1].status).toBe("in_progress");
    const handoff = await readSession();
    expect(handoff.activeSession.activities[0].block.reviewedCardIds ?? []).toEqual([]);
    expect(handoff.activeSession.elapsedActiveSeconds).toBe(60);
    await expect(status).toContainText(/Session (4:00|3:59|3:58) left/);
    await expect(reviewCard).toBeHidden();
    const queue = await page.evaluate(async () => {
      const tabsPath = "/src/stores/tabsStore.ts";
      const browserPath = "/src/lib/browser-backend.ts";
      const { useTabsStore } = await import(/* @vite-ignore */ tabsPath);
      const { browserInvoke } = await import(/* @vite-ignore */ browserPath);
      const state = useTabsStore.getState();
      const tab = state.tabs.find(candidate => candidate.id === state.activeTabHistory.at(-1));
      const due = await browserInvoke("get_due_items", {});
      return { type: tab?.type, data: tab?.data, dueIds: due.map(card => card.id) };
    });
    expect(queue.type).toBe("queue-scroll");
    expect(queue.data.itemTypes.learningItems).toBe(false);
    expect(queue.dueIds).toEqual(expect.arrayContaining(seeded.ids));
    await expect(page.getByText("Reading in a timed block.", { exact: true }).first()).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("incremental.png") });
    await advanceActiveTime(245);
    const summary = page.getByRole("region", { name: "Session summary" });
    await expect(summary).toContainText("5:00 active learning");
    const final = await readSession();
    expect(final.activeSession).toBeNull();
    expect(final.sessionHistory[0].blocks.map(block => block.outcome)).toEqual(["activity_time", "session_time"]);
    await page.screenshot({ path: testInfo.outputPath("summary.png") });
  });
}

test("Strict media stops local audio and preserves partial playback position", async ({ page }) => {
  test.setTimeout(75_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.locator(".app-shell").waitFor({ timeout: 30_000 });
  const documentId = await page.evaluate(async () => {
    const browserPath = "/src/lib/browser-backend.ts";
    const fileStorePath = "/src/lib/browser-file-store.ts";
    const controllerPath = "/src/lib/learning-runtime/guidedSessionController.ts";
    const { browserInvoke } = await import(/* @vite-ignore */ browserPath);
    const { storeBrowserFile } = await import(/* @vite-ignore */ fileStorePath);
    const { guidedSessionController } = await import(/* @vite-ignore */ controllerPath);
    const rate = 8000;
    const frames = 12 * rate;
    const wave = new ArrayBuffer(44 + frames * 2);
    const header = new DataView(wave);
    const ascii = (start: number, value: string) => {
      for (let index = 0; index < value.length; index += 1) header.setUint8(start + index, value.charCodeAt(index));
    };
    ascii(0, "RIFF");
    header.setUint32(4, wave.byteLength - 8, true);
    ascii(8, "WAVEfmt ");
    header.setUint32(16, 16, true);
    header.setUint16(20, 1, true);
    header.setUint16(22, 1, true);
    header.setUint32(24, rate, true);
    header.setUint32(28, rate * 2, true);
    header.setUint16(32, 2, true);
    header.setUint16(34, 16, true);
    ascii(36, "data");
    header.setUint32(40, frames * 2, true);
    for (let frame = 0; frame < frames; frame += 1) {
      header.setInt16(44 + frame * 2, Math.round(900 * Math.sin(frame / rate * Math.PI * 880)), true);
    }
    const file = new File([wave], "Local guided recording.wav", { type: "audio/wav" });
    const document = await browserInvoke("import_document", { filePath: storeBrowserFile(file) });
    await browserInvoke("update_document", { id: document.id, updates: { fileType: "audio" } });
    guidedSessionController.begin({
      title: "Timed media", profileId: "balanced", timingPolicy: "strict", timeBudgetMinutes: 5,
      activities: [{
        id: "local-audio", activityType: "media_consumption", title: "Local guided recording",
        status: "pending", dedupeKey: `document:${document.id}`,
        sourceReferences: [{ entityKind: "document", entityId: document.id, documentId: document.id }],
        conceptReferences: [], goalReferences: [], estimatedMinutes: 5,
        priorityMetadata: { score: 1 }, prerequisiteRequirements: [],
        recommendationReason: "Local audio", capabilityRequirements: { required: [], optional: [] },
        resumeState: null, completionPolicy: { mode: "explicit" },
        isLocalOnly: false, isAiExcluded: false, examIsolated: false,
        block: { kind: "media", allocatedSeconds: 3, requestedSeconds: 3 },
      }],
    });
    return document.id;
  });

  const status = page.getByRole("region", { name: "Active learning session" });
  await expect(status).toContainText("Activity 0:03 left");
  const play = page.getByRole("button", { name: "Play", exact: true });
  await expect(play).toBeVisible({ timeout: 20_000 });
  await expect(status).toContainText("Activity 0:03 left");
  await expect.poll(() => page.evaluate(() => Array.from(document.querySelectorAll("audio")).some(audio => audio.readyState >= 2)), { timeout: 15_000 }).toBe(true);
  await play.click();
  await expect(page.getByRole("region", { name: "Session summary" })).toContainText("0:03 active learning", { timeout: 12_000 });
  const recorded = await page.evaluate(async id => {
    const positionPath = "/src/api/position.ts";
    const { getDocumentPosition } = await import(/* @vite-ignore */ positionPath);
    return {
      position: await getDocumentPosition(id),
      block: JSON.parse(localStorage.getItem("plethora.learningSession.v1")!).state.sessionHistory[0].blocks[0],
      playing: Array.from(document.querySelectorAll("audio")).some(audio => !audio.paused),
    };
  }, documentId);
  expect(recorded.block).toMatchObject({ activeSeconds: 3, outcome: "activity_time" });
  expect(recorded.playing).toBe(false);
  expect(recorded.position).toMatchObject({ type: "time", seconds: expect.any(Number) });
  expect(recorded.position.seconds).toBeGreaterThan(0);
  expect(recorded.position.seconds).toBeLessThan(12);
});
