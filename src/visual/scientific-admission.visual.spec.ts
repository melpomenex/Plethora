import { test, expect } from "@playwright/test";
test.use({
  launchOptions: process.env.PLETHORA_TEST_CHROMIUM
    ? { executablePath: process.env.PLETHORA_TEST_CHROMIUM }
    : undefined,
});
for (const width of [390, 1366]) {
  test(
    "local visual admission after going offline at " + width + "px",
    async ({ page, context }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.route("**/*", (route) =>
        new URL(route.request().url()).hostname === "localhost" ? route.continue() : route.abort()
      );
      await page.goto("/src/visual/entries/study-plans-mobile-harness.html?view=inline-visual");
      await page.getByText("The drawing:").waitFor();
      await page.evaluate(async () => {
        const load = (path: string) => import(path);
        const { runAssistantTurn } = await load("/src/lib/ai/assistant/orchestrator.ts");
        await load("/src/lib/visuals/three/production.ts");
        await load("/src/lib/visuals/three/answer.ts");
        Object.assign(window, { runAssistantTurn });
      });
      await context.setOffline(true);
      const results = await page.evaluate(async () => {
        const run = (
          window as unknown as {
            runAssistantTurn: typeof import("../lib/ai/assistant/orchestrator").runAssistantTurn;
          }
        ).runAssistantTurn;
        const svg =
          'Here\n```plethora-svg\n<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="20" fill="red"/></svg>\n```';
        const cell = 'BCC\n```plethora-3d\n{"template":"crystal"}\n```';
        const output = [];
        for (const [question, content] of [
          ["Draw an SVG circle", svg],
          ["Show a 3D BCC crystal", cell],
          ["No visuals", svg],
        ]) {
          const previews: string[] = [];
          const result = await run({
            scope: "chat",
            provider: "ollama",
            model: "fixture",
            baseUrl: "http://localhost:11434",
            strictLocalOnly: true,
            userQuestion: question,
            onPreview: (t) => previews.push(t),
            chatExecutor: async ({ onChunk }) => {
              onChunk?.(content);
              return { content };
            },
          });
          output.push({ answer: result.answer, audit: result.turnDiagnostics?.visual, previews });
        }
        return output;
      });
      expect(results[0].answer).toContain("plethora-svg");
      expect(results[1].answer).toContain('"type":1');
      expect(results[2].answer).toBe("Here");
      expect(results.map((r) => r.audit?.delivery)).toEqual(["first", "first", "text"]);
      for (const r of results) {
        expect(r.audit?.extraCalls).toBe(0);
        expect(r.previews.join("")).not.toContain("plethora-");
      }
    }
  );
}

test("target-only rendered evidence and fresh rejection in the browser", async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "localhost" ? route.continue() : route.abort()
  );
  await page.goto("/src/visual/entries/study-plans-mobile-harness.html?view=inline-visual");
  await page.getByText("The drawing:").waitFor();
  const result = await page.evaluate(async () => {
    // Bypass the lesson harness native command stub to exercise browser Canvas2D.
    Reflect.deleteProperty(window, "__TAURI_INTERNALS__");
    const load = (path: string) => import(path);
    const { publishVisual } = await load("/src/lib/visuals/science/publication.ts");
    const { template } = await load("/src/lib/visuals/three/core.ts");
    const { encode } = await load("/src/lib/visuals/three/answer.ts");
    const unrelated = document.createElement("p");
    unrelated.textContent = "unrelated-attachment-518";
    document.body.append(unrelated);
    const captures: number[][] = [];
    const review = async (prompt: string, image: string) => {
      if (prompt.includes("unrelated-attachment-518")) throw Error("Unrelated data");
      const img = new Image();
      img.src = image;
      await img.decode();
      captures.push([img.width, img.height]);
      return JSON.stringify({
        verdict: "repair",
        answerAccurate: false,
        issues: ["Recheck presentation"],
      });
    };
    const signal = new AbortController().signal;
    const input = encode(template("crystal", { type: 1 }));
    const scene = await publishVisual(input, {
      signal,
      review,
      strict: true,
      question: "Show BCC",
    });
    const flat = await publishVisual(
      'Circle\n```plethora-svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 150"><circle cx="70" cy="70" r="50" fill="blue"/></svg>\n```',
      { signal, review, strict: true, question: "Draw an SVG circle" }
    );
    return { scene, flat, captures };
  });
  expect(result.captures).toHaveLength(2);
  expect(result.captures[0][0]).toBeGreaterThanOrEqual(448);
  expect(result.captures[1][0]).toBeGreaterThan(0);
  expect(result.scene + result.flat).not.toContain("plethora-");
});
