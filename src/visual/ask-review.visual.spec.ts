import { test, expect } from "@playwright/test";

test.use({
  viewport: { width: 1280, height: 900 },
  launchOptions: {
    executablePath: process.env.PLETHORA_TEST_CHROMIUM,
    args: ["--enable-unsafe-swiftshader"],
  },
});

for (const medium of ["svg", "3d", "slider-crank"]) {
  test(
    "Strict Ask submits a rendered " + medium + " PNG to the selected plan",
    async ({ page }) => {
      test.setTimeout(60000);
      await page.goto("/src/visual/fixtures/document-qa.html");
      const composer = page.getByRole("textbox", { name: "Your question" });
      await expect(composer).toBeVisible();
      await page.evaluate(async (medium) => {
        const load = (path: string) => import(path);
        const { useLLMProvidersStore } = await load("/src/stores/llmProvidersStore.ts");
        const { useSettingsStore } = await load("/src/stores/settingsStore.ts");
        const { setCloudAiDisclosurePresenter } = await load(
          "/src/lib/privacy/cloudAiDisclosure.ts"
        );
        setCloudAiDisclosurePresenter(async () => true);
        const model = "gpt-6-luna",
          provider = "chatgpt-plan";
        useLLMProvidersStore.setState({
          providers: [
            {
              id: "plan",
              provider,
              model,
              enabled: true,
              name: "ChatGPT",
              diagramReviewModel: model,
              apiKey: "",
              temperature: 0.1,
              maxTokens: 4096,
            },
          ],
          defaultSubscription: provider,
          diagramSubscription: provider,
          diagramSubscriptionModel: model,
        });
        const settings = useSettingsStore.getState().settings;
        useSettingsStore.setState({
          settings: {
            ...settings,
            ai: {
              ...settings.ai,
              strictLocalOnly: false,
              memoryEnabled: true,
              spatial: { reviewMode: "strict", hostedReview: true, localOnly: false, seconds: 180 },
            },
          },
        });
        const reviews: Array<{
          model: string;
          width: number;
          height: number;
          privateData: boolean;
        }> = [];
        Object.assign(window, {
          reviews,
          __TAURI_INTERNALS__: {
            transformCallback: () => 1,
            invoke: async (
              command: string,
              args: {
                svg: string;
                width: number;
                height: number;
                model: string;
                reviewImage?: string;
                messages: unknown;
                events: { onmessage: (text: string) => void };
              }
            ) => {
              if (command === "render_svg_diagram") {
                const canvas = document.createElement("canvas");
                canvas.width = args.width;
                canvas.height = args.height;
                const img = new Image();
                img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(args.svg);
                await img.decode();
                canvas.getContext("2d")!.drawImage(img, 0, 0, args.width, args.height);
                return { dataUrl: canvas.toDataURL(), width: args.width, height: args.height };
              }
              if (command !== "chatgpt_plan_complete") return null;
              if (args.reviewImage) {
                if (!args.reviewImage.startsWith("data:image/png;base64,iVBORw0KGgo"))
                  throw Error("Expected a PNG");
                const image = new Image();
                image.src = args.reviewImage;
                await image.decode();
                reviews.push({
                  model: args.model,
                  width: image.width,
                  height: image.height,
                  privateData: /Whole Library|How We Learn|Spacing, Retrieval/.test(
                    JSON.stringify(args.messages)
                  ),
                });
              }
              const text = args.reviewImage
                ? JSON.stringify({ verdict: "pass", answerAccurate: true, issues: [] })
                : medium === "svg"
                  ? 'Circle\n```plethora-svg\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 150"><circle cx="70" cy="70" r="50" fill="blue"/></svg>\n```'
                  : medium === "slider-crank"
                    ? "Use the slider to set the angle."
                    : 'BCC\n```plethora-3d\n{"template":"crystal"}\n```';
              args.events.onmessage(text);
              return { text };
            },
          },
        });
      }, medium);
      await page.getByRole("button", { name: /Answer from:/ }).click();
      await page.getByRole("menuitemradio", { name: /General knowledge/ }).click();
      await composer.fill(
        medium === "svg"
          ? "Draw an SVG of a blue circle"
          : medium === "slider-crank"
            ? "Build an animated slider-crank mechanism with a 2-unit crank radius and a 5-unit connecting rod. Allow me to control the crank angle and display piston position. Maintain the connecting rod's length throughout the animation."
            : "Show an interactive 3D BCC crystal unit cell"
      );
      await page.getByRole("button", { name: "Ask", exact: true }).click();
      const answer = await page.evaluate(async () => {
        const load = (path: string) => import(path);
        const { useDocumentQAStore: store } = await load("/src/stores/documentQAStore.ts");
        if (store.getState().isProcessing)
          await new Promise<void>((resolve) => {
            const stop = store.subscribe((s: { isProcessing: boolean }) => {
              if (!s.isProcessing) {
                stop();
                resolve();
              }
            });
          });
        return {
          messages: store.getState().messages.map((m: { content: string }) => m.content),
          reviews: Reflect.get(window, "reviews"),
        };
      });
      expect(answer.messages.at(-1)).toContain(
        "plethora-" + (medium === "slider-crank" ? "3d" : medium)
      );
      expect(answer.reviews).toEqual([
        {
          model: "gpt-6-luna",
          width: expect.any(Number),
          height: expect.any(Number),
          privateData: false,
        },
      ]);
      expect(Math.min(answer.reviews[0].width, answer.reviews[0].height)).toBeGreaterThan(32);
    }
  );
}

for (const streamedError of [false, true]) {
test("Strict Ask recovers a free OpenRouter image reviewer after " + (streamedError ? "an SSE 503" : "HTTP 503"), async ({ page }) => {
  test.setTimeout(60000);
  const requests: Array<{ model: string; image: boolean }> = [];
  await page.route("https://openrouter.ai/api/v1/chat/completions", async (route) => {
    const request = route.request().postDataJSON();
    const image = request.messages?.some((m: { content?: unknown }) =>
      Array.isArray(m.content) && m.content.some(p => p.image_url?.url?.startsWith("data:image/png;base64,iVBORw0KGgo"))
    ) ?? false;
    requests.push({ model: request.model, image });
    if (image && request.model !== "openrouter/free") {
      const error = { error: { code: 503, message: "No endpoints" } };
      if (streamedError)
        await route.fulfill({ status: 200, contentType: "text/event-stream", body: `data: ${JSON.stringify(error)}\n\n` });
      else await route.fulfill({ status: 503, json: error });
      return;
    }
    const content = image
      ? '{"verdict":"pass","answerAccurate":true,"issues":[]}'
      : 'BCC\n```plethora-3d\n{"template":"crystal"}\n```';
    await route.fulfill({ json: { choices: [{ message: { content }, finish_reason: "stop" }], usage: { prompt_tokens: 20, completion_tokens: 25 } } });
  });
  await page.goto("/src/visual/fixtures/document-qa.html");
  const composer = page.getByRole("textbox", { name: "Your question" });
  await expect(composer).toBeVisible();
  await page.evaluate(async () => {
    const load = (path: string) => import(path);
    const { useLLMProvidersStore } = await load("/src/stores/llmProvidersStore.ts");
    const { useSettingsStore } = await load("/src/stores/settingsStore.ts");
    const { roleId } = await load("/src/lib/visuals/three/preferences.ts");
    const { setCloudAiDisclosurePresenter } = await load("/src/lib/privacy/cloudAiDisclosure.ts");
    setCloudAiDisclosurePresenter(async () => true);
    const model = "example/vision:free";
    useLLMProvidersStore.setState({
      providers: [{
        id: "router", provider: "openrouter", model, enabled: true, name: "OpenRouter",
        baseUrl: "https://openrouter.ai/api/v1", apiKey: "test-key",
        modelPricing: { [model]: { imageInput: true } }, temperature: 0.1, maxTokens: 4096,
      }],
    });
    const settings = useSettingsStore.getState().settings;
    useSettingsStore.setState({ settings: { ...settings, ai: { ...settings.ai,
      memoryEnabled: false, strictLocalOnly: false, spatial: {
        reviewMode: "strict", hostedReview: true, localOnly: false,
        critic: roleId("router", model), seconds: 45,
      },
    } } });
  });
  await page.getByRole("button", { name: /Answer from:/ }).click();
  await page.getByRole("menuitemradio", { name: /General knowledge/ }).click();
  await composer.fill("Show an interactive 3D BCC crystal unit cell");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect.poll(async () => page.evaluate(async () => {
    const load = (p: string) => import(p);
    const { useDocumentQAStore } = await load("/src/stores/documentQAStore.ts");
    return useDocumentQAStore.getState().messages.at(-1)?.content;
  }), { timeout: 30000 }).toContain("plethora-3d");
  expect(requests).toEqual([
    { model: "example/vision:free", image: false },
    { model: "example/vision:free", image: true },
    { model: "openrouter/free", image: true },
  ]);
});
}

test("Automatic Ask opens the reported enantiomers locally without model calls", async ({ page }) => {
  test.setTimeout(45000);
  let outbound = 0;
  await page.route("https://openrouter.ai/api/v1/chat/completions", async (route) => {
    outbound++;
    await route.abort();
  });
  await page.goto("/src/visual/fixtures/document-qa.html");
  const composer = page.getByRole("textbox", { name: "Your question" });
  await expect(composer).toBeVisible();
  await page.evaluate(async () => {
    const load = (path: string) => import(path);
    const { useLLMProvidersStore } = await load("/src/stores/llmProvidersStore.ts");
    const { useSettingsStore } = await load("/src/stores/settingsStore.ts");
    const { roleId } = await load("/src/lib/visuals/three/preferences.ts");
    const { setCloudAiDisclosurePresenter } = await load("/src/lib/privacy/cloudAiDisclosure.ts");
    setCloudAiDisclosurePresenter(async () => true);
    const model = "openrouter/free";
    useLLMProvidersStore.setState({ providers: [{ id: "router", provider: "openrouter", model,
      name: "OpenRouter", enabled: true, apiKey: "test-key", baseUrl: "https://openrouter.ai/api/v1",
      temperature: 0.1, maxTokens: 4096 }] });
    const settings = useSettingsStore.getState().settings;
    useSettingsStore.setState({ settings: { ...settings, ai: { ...settings.ai, spatial: {
      reviewMode: "automatic", hostedReview: true, localOnly: false, critic: roleId("router", model)
    } } } });
  });
  await page.getByRole("button", { name: /Answer from:/ }).click();
  await page.getByRole("menuitemradio", { name: /General knowledge/ }).click();
  await composer.fill("Create two mirror-image tetrahedral molecules side by side. Each has a central carbon bonded to hydrogen, fluorine, chlorine and bromine. Maintain approximately 109.47-degree bond angles and correct opposing stereochemistry. The molecules must be non-superimposable through rotation alone.");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText(/Each carbon has four bonds at about 109.47/)).toBeVisible();
  await page.getByRole("button", { name: /Show me|Mirror-image molecules/ }).first().click();
  await expect(page.locator("canvas").first()).toBeVisible();
  expect(outbound).toBe(0);
});
