import { chromium, expect, test } from "@playwright/test";
import { existsSync } from "node:fs";

const TARGET_THEME_IDS = [
  "dark-academia",
  "neural-terminal",
  "liquid-glass",
  "zen-garden",
  "infinite-architecture",
  "event-horizon",
  "retro-futurism",
  "obsidian",
  "vaporwave",
  "abyss",
  "art-nouveau",
  "fractal-consciousness",
  "e-ink",
  "manuscript",
  "oled-midnight",
  "nordic",
  "blueprint",
  "rose-pine",
  "solarized-dark",
  "circadian",
  "seasons",
  "living-forest",
  "ambient-weather",
  "adaptive-reader",
  "adaptive-media",
  "knowledge-universe",
  "flow-state",
  "deep-focus",
  "ambient-audio",
];

test("renders and captures all 29 themes on desktop and representative mobile", async ({ baseURL }) => {
  const executablePath = existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined;
  const browser = await chromium.launch({ headless: true, executablePath });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  try {
    await page.goto(`${baseURL ?? "http://localhost:5199"}/src/visual/entries/themes-29-harness.html`);
    await page.getByTestId("themes-29-harness").waitFor();

    for (const id of TARGET_THEME_IDS) {
      await page.evaluate((tid) => window.setVisualTheme?.(tid), id);
      await expect(page.getByTestId("themes-29-harness")).toHaveAttribute("data-theme-id", id);
      await page.screenshot({ path: `.playwright/results/themes-29/${id}-desktop.png` });
    }

    await page.setViewportSize({ width: 390, height: 844 });
    for (const id of ["retro-futurism", "abyss", "e-ink", "knowledge-universe"]) {
      await page.evaluate((tid) => window.setVisualTheme?.(tid), id);
      await expect(page.getByTestId("themes-29-harness")).toHaveAttribute("data-theme-id", id);
      await page.screenshot({ path: `.playwright/results/themes-29/${id}-mobile.png` });
    }
  } finally {
    await browser.close();
  }
});
