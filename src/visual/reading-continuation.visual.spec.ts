import { expect, test } from "@playwright/test";
import type { DocumentPosition } from "../types/position";

test.setTimeout(60000);
test.use({ timezoneId: "UTC", launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM } });
const base = "/src/visual/entries/study-reading-flow-harness.html?reader=html&readingStop";
type Summary = { ready: boolean; position: DocumentPosition | null; due: number | null };
declare global {
  interface Window {
    readingStopFixture?: () => Promise<Summary>;
  }
}
const summary = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    if (!window.readingStopFixture) throw Error("Reading fixture was not loaded");
    return window.readingStopFixture();
  });

for (const width of [360, 1280]) {
  test(`reader commits Continue later with its actual position at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 });
    await page.clock.setFixedTime(new Date("2026-12-12T12:00Z"));
    await page.goto(base);
    const reader = page.frameLocator('iframe[title="Fixture HTML"]');
    const title = reader.getByRole("heading", { name: "Fixture reading document" });
    await expect(title).toBeVisible({ timeout: 35_000 });
    await expect(page.getByRole("button", { name: "Continue later" })).toBeVisible();
    expect(await summary(page)).toEqual({ ready: true, position: null, due: null });
    await title.evaluate((element) => {
      const frame = element.ownerDocument.defaultView!;
      const range = element.ownerDocument.documentElement.scrollHeight - frame.innerHeight;
      frame.scrollTo(0, Math.round(range * 0.45));
    });
    await expect
      .poll(() => title.evaluate((el) => el.ownerDocument.defaultView!.scrollY))
      .toBeGreaterThan(10);
    await page.getByRole("button", { name: "Continue later" }).click();
    await expect(
      page.getByRole("status").getByText("Available tomorrow", { exact: true })
    ).toBeVisible();
    const stopped = await summary(page);
    expect(stopped.due).toBe(Date.parse("2026-12-13T00:00Z"));
    expect(stopped.position?.type).toBe("scroll");
    if (stopped.position?.type === "scroll") expect(stopped.position.percent).toBeCloseTo(45, 0);
    expect(stopped.ready).toBe(false);

    await page.reload();
    await expect(page.getByRole("button", { name: "Continue later" })).toBeVisible();
    expect(await summary(page)).toEqual(stopped);
    await expect.poll(() => title.evaluate((el) => {
      const frame = el.ownerDocument.defaultView!;
      return Math.round(100 * frame.scrollY / (el.ownerDocument.documentElement.scrollHeight - frame.innerHeight));
    })).toBe(45);
    await page.clock.setFixedTime(new Date("2026-12-13T00:00Z"));
    await page.reload();
    await expect(page.getByRole("button", { name: "Continue later" })).toBeVisible();
    expect(await summary(page)).toEqual({ ...stopped, ready: true });
  });
}

test("a ready HTML source spends exactly one automatic turn after presentation", async ({ page }) => {
  await page.goto("/src/visual/entries/study-reading-flow-harness.html?reader=html&readingOffers");
  const prepare = page.getByRole("button", { name: "Prepare next document" });
  const show = page.getByRole("button", { name: "Show prepared document" });
  const queue = () => page.evaluate(() => (window as unknown as {
    readingOffersFixture: () => Promise<{ phase: string; revision: string; ids: string[] }>;
  }).readingOffersFixture());
  await expect(prepare).toBeVisible();
  expect((await queue()).ids).toEqual(["offer-invited", "offer-oldest", "offer-priority"]);
  await prepare.click();
  await expect(show).toBeEnabled({ timeout: 35_000 });
  expect((await queue()).phase).toBe("R");
  expect((await queue()).revision).toBe("0");
  await show.click();
  await expect(page.getByRole("status").getByText("Presented offer-invited")).toBeVisible();
  await expect(page.frameLocator('iframe[title="offer-invited"]').getByRole("heading")).toHaveText("offer-invited");
  expect((await queue()).phase).toBe("F");
  expect((await queue()).revision).toBe("1");
  await page.reload();
  await expect(prepare).toBeVisible();
  expect((await queue()).ids).toEqual(["offer-oldest", "offer-priority"]);
  await prepare.click();
  await expect(show).toBeEnabled({ timeout: 35_000 });
  await show.click();
  await expect(page.getByRole("status").getByText("Presented offer-oldest")).toBeVisible();
  expect((await queue()).phase).toBe("P");
  expect((await queue()).ids).toEqual(["offer-priority"]);
});

test("reader Skip, Done, Pick date, and restart-surviving durable Undo via browser backend", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 780 });
  await page.clock.setFixedTime(new Date("2026-12-12T12:00Z"));
  await page.goto(base);
  const reader = page.frameLocator('iframe[title="Fixture HTML"]');
  await expect(reader.getByRole("heading", { name: "Fixture reading document" })).toBeVisible({ timeout: 35_000 });

  // Skip for now
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByRole("status").getByText(/Skipped today/)).toBeVisible();
  expect((await summary(page)).ready).toBe(false);

  // Pick date (+3 days)
  await page.getByRole("button", { name: "Change date" }).click();
  await page.getByRole("button", { name: /\+3 days/ }).click();
  await expect(page.getByRole("status").getByText(/Available 2026-12-15/)).toBeVisible();

  // Reload page (simulating app restart) and verify durable receipt exists in IndexedDB for Undo
  await page.reload();
  await expect(page.getByRole("button", { name: "Continue later" })).toBeVisible();
  const undoneAfterRestart = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("plethora");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const receipts = await new Promise<Array<{ owner: string; request: string; command: Record<string, unknown>; activation?: string }>>((resolve, reject) => {
      const tx = db.transaction(["reading_receipts"], "readonly");
      const req = tx.objectStore("reading_receipts").getAll();
      req.onsuccess = () => resolve(req.result as never[]);
      req.onerror = () => reject(req.error);
    });
    return receipts.filter((r) => !r.activation).length;
  });
  expect(undoneAfterRestart).toBeGreaterThanOrEqual(2);

  // Done reading -> Restore reading
  await page.getByRole("button", { name: "Done reading" }).click();
  await expect(page.getByRole("status").getByText("Done reading.")).toBeVisible();
  expect((await summary(page)).ready).toBe(false);
  await page.getByRole("button", { name: "Restore reading" }).click();
  await expect(page.getByRole("status").getByText("Reading restored.")).toBeVisible();
});

test("Android EPUB reader checkpoints a CFI and keeps all five actions reachable when rotated", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "__TAURI_OS_PLUGIN_INTERNALS__", {
      value: { platform: "android" },
    });
    Object.defineProperties(window.screen, {
      width: { value: 320 },
      height: { value: 640 },
    });
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.setFixedTime(new Date("2026-12-12T12:00Z"));
  await page.goto("/src/visual/entries/study-reading-flow-harness.html?reader=epub&readingStop");
  const dock = page.locator("[data-reading-controls-dock]");
  const renderer = page.locator("[data-document-content]");
  const more = dock.getByRole("button", { name: "More" });
  await expect(dock).toHaveAttribute("data-edge", "bottom", { timeout: 35_000 });
  await expect(page.locator("html")).toHaveAttribute("data-presentation", "phone");
  await expect.poll(() => page.frames().some((frame) => frame.parentFrame() !== null)).toBe(true);
  for (const viewport of [{ width: 320, height: 640 }, { width: 640, height: 320 }]) {
    await page.setViewportSize(viewport);
    for (const name of ["Continue later", "Skip for now", "Done reading"]) {
      const action = dock.getByRole("button", { name });
      await expect(action).toBeInViewport();
      expect((await action.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    expect(await dock.getByRole("button", { name: "Available now" }).count()).toBe(0);
    const [controls, body] = await Promise.all([dock.boundingBox(), renderer.boundingBox()]);
    expect(controls!.y).toBeGreaterThanOrEqual(body!.y + body!.height - 1);
    expect(await dock.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
    await more.click();
    const change = dock.getByRole("button", { name: "Change date" });
    await expect(dock.getByRole("button", { name: "Available now" })).toBeVisible();
    await change.click();
    await expect(dock.getByRole("group", { name: "Choose reading date" })).toBeVisible();
    await dock.getByRole("button", { name: "Set date" }).scrollIntoViewIfNeeded();
    await expect(dock.getByRole("button", { name: "Set date" })).toBeInViewport();
    await change.press("Escape");
    await expect(dock.getByRole("group", { name: "Choose reading date" })).toHaveCount(0);
    await expect(change).toBeFocused();
    await change.press("Escape");
    await expect(more).toBeFocused();
  }
  await more.click();
  await dock.getByRole("button", { name: "Available now" }).click();
  await expect(dock.getByRole("status").getByText("Available now", { exact: true })).toBeVisible();
  expect(await summary(page)).toMatchObject({
    due: Date.parse("2026-12-12T00:00Z"),
    position: { type: "cfi", cfi: expect.stringMatching(/^epubcfi\(/) },
  });
});

for (const [width, height] of [[320, 620], [1280, 780]]) {
  test(`real reader docks on all four edges without clipping at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.clock.setFixedTime(new Date("2026-12-12T12:00Z"));
    await page.goto(base);
    const dock = page.locator("[data-reading-controls-dock]");
    const content = page.locator("[data-document-content]");
    await expect(dock).toHaveAttribute("data-edge", "bottom", { timeout: 35000 });
    for (const edge of ["bottom", "top", "left", "right"] as const) {
      await page.evaluate(async (position) => {
        const path = "/src/stores/settingsStore.ts";
        const { useSettingsStore } = await import(/* @vite-ignore */ path);
        useSettingsStore.getState().updateSettingsCategory("scrollQueue", { readingControlsPosition: position });
      }, edge);
      await expect(dock).toHaveAttribute("data-edge", edge);
      const [box, body] = await Promise.all([dock.boundingBox(), content.boundingBox()]);
      expect(box).not.toBeNull();
      expect(body).not.toBeNull();
      const d = box!;
      const c = body!;
      expect(d.x, edge).toBeGreaterThanOrEqual(0);
      expect(d.y).toBeGreaterThanOrEqual(0);
      expect(d.x + d.width).toBeLessThanOrEqual(width + 1);
      expect(d.y + d.height).toBeLessThanOrEqual(height + 1);
      if (edge === "top") expect(d.y + d.height).toBeLessThanOrEqual(c.y + 1);
      if (edge === "bottom") expect(d.y).toBeGreaterThanOrEqual(c.y + c.height - 1);
      if (edge === "left") expect(d.x + d.width).toBeLessThanOrEqual(c.x + 1);
      if (edge === "right") expect(d.x).toBeGreaterThanOrEqual(c.x + c.width - 1);
      await dock.getByRole("button", { name: "Change date" }).click();
      await expect(dock.getByRole("group", { name: "Choose reading date" })).toBeVisible();
      expect(await dock.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
      await dock.getByRole("button", { name: "Set date" }).scrollIntoViewIfNeeded();
      await expect(dock.getByRole("button", { name: "Set date" })).toBeInViewport();
      await dock.getByRole("button", { name: "Change date" }).press("Escape");
      await expect(dock.getByRole("group", { name: "Choose reading date" })).toHaveCount(0);
    }
    await page.reload();
    await expect(dock).toHaveAttribute("data-edge", "right", { timeout: 35000 });
  });
}
