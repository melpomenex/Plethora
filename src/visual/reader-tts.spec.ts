import { expect, test } from "@playwright/test";

test.use({
  viewport: { width: 1280, height: 800 },
  launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM },
});

for (const format of ["markdown", "html", "epub", "pdf"]) {
  test(`Read aloud marks the spoken word in the ${format} reader`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto(`/src/visual/entries/study-reading-flow-harness.html?reader=${format}`);
    const reader = page.getByRole("region", { name: "Document content" });
    const surface = format === "epub" || format === "html" ? reader.frameLocator("iframe").first() : reader;
    await expect(surface.getByText(/quorum/i).first()).toBeVisible({ timeout: 45_000 });
    // Drive real Web Speech callbacks deterministically without a host voice.
    await page.evaluate(async (settingsUrl) => {
      const { useSettingsStore } = await import(settingsUrl);
      const settings = useSettingsStore.getState().settings;
      useSettingsStore.setState({ settings: { ...settings, tts: { ...settings.tts, enabled: true, provider: "system" } } });
      speechSynthesis.speak = (utterance) => {
        Object.assign(window, { readerUtterance: utterance });
        utterance.dispatchEvent(new Event("start"));
      };
    }, "/src/stores/settingsStore.ts");
    const controls = page.locator(".md-player-surface");
    await controls.getByRole("button", { name: /play/i }).click();
    const mark = surface.locator(".tts-word-highlight").first();
    await expect(mark).toBeVisible();
    for (const word of ["quorum", "intersect", "across"]) {
      await page.evaluate((target) => {
        const utterance = (window as Window & { readerUtterance?: SpeechSynthesisUtterance }).readerUtterance!;
        const charIndex = utterance.text.indexOf(target);
        if (charIndex < 0) throw new Error(`Missing "${target}" in "${utterance.text}"`);
        utterance.dispatchEvent(new SpeechSynthesisEvent("boundary", { utterance, charIndex, name: "word" }));
      }, word);
      await expect(mark).toHaveText(word);
      await expect(mark).toBeInViewport();
      expect(await mark.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
    }
    await controls.getByRole("button", { name: /pause/i }).click();
    await expect(mark).toHaveText("across");
    await controls.getByRole("button", { name: /stop/i }).click();
    await expect(mark).toHaveCount(0);
  });
}
