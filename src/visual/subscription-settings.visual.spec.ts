import { expect, test } from "@playwright/test";

if (process.env.PLETHORA_TEST_CHROMIUM) {
  test.use({ launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM } });
}

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1366, height: 900 }]) {
  test(`subscription picker keeps roles independent and fits ${viewport.width}px`, async ({ page }, info) => {
    await page.setViewportSize(viewport);
    await page.goto("/src/visual/entries/subscription-settings-harness.html");
    const group = page.locator('[data-settings-search-target="ai.subscriptions"]');
    await expect(group.getByRole("heading", { name: "AI subscriptions" })).toBeVisible({ timeout: 30_000 });
    const picker = group.getByLabel("Provider", { exact: true });
    await expect(picker.locator('option[value="chatgpt-plan"]')).toHaveCount(1);
    await expect(picker.locator('option[value="copilot-plan"]')).toHaveCount(1);
    await expect(picker.locator('option[value="minimax-plan"]')).toHaveCount(1);
    await picker.selectOption("chatgpt-plan");
    await expect(group.getByLabel("Model", { exact: true })).toBeDisabled();
    await expect(group.getByRole("button", { name: "Continue with ChatGPT" })).toBeEnabled();
    await group.getByRole("button", { name: "Continue with ChatGPT" }).click();
    const model = group.getByLabel("Model", { exact: true });
    await model.selectOption("chat-model");
    await group.getByRole("button", { name: "Save model", exact: true }).click();
    await expect(group.getByLabel("Use for", { exact: true })).toHaveValue("both");
    const visual = (field: string) => page.locator(`[data-settings-search-target="ai.spatial.${field}"] select`);
    for (const reload of [false, true]) {
      if (reload) await page.reload();
      for (const field of ["planner", "generator", "critic", "repair", "escalation"]) {
        await expect(visual(field)).toHaveValue("inherit");
        await expect(visual(field).locator("option:checked")).toHaveText(/Use default: ChatGPT.*chat-model/);
      }
    }
    await expect(page.getByRole("button", { name: /OpenRouter Free/ })).toHaveCount(0);
    await expect(model).toHaveValue("chat-model");
    await expect(visual("reviewMode")).toHaveValue("automatic");
    await expect(page.locator('[data-settings-search-target="ai.spatial.hostedReview"] input')).toBeChecked();
    await expect(page.locator('[data-settings-search-target="ai.spatial.localOnly"] input')).not.toBeChecked();
    await model.selectOption("diagram-model");
    await group.getByLabel("Use for", { exact: true }).selectOption("diagram");
    await group.getByRole("button", { name: "Save model", exact: true }).click();
    await expect(group.getByText(/Default chat: ChatGPT plan.*Automatic diagrams: ChatGPT plan/)).toBeVisible();
    const settings = await page.evaluate(() => JSON.parse(localStorage.getItem("llm-providers-storage")!).state);
    expect(settings.defaultSubscription).toBe("chatgpt-plan");
    expect(settings.diagramSubscriptionModel).toBe("diagram-model");
    expect(settings.providers.find(p => p.provider === "chatgpt-plan")).toMatchObject({ model: "chat-model", apiKey: "" });
    expect(await group.evaluate((root) => Array.from(root.querySelectorAll("select, button")).every(node => {
      const box = node.getBoundingClientRect();
      return box.left >= 0 && box.right <= window.innerWidth;
    }))).toBe(true);
    await group.screenshot({ path: info.outputPath(`subscription-settings-${viewport.width}.png`) });
    await group.getByText("Manage connection", { exact: true }).click();
    await group.getByRole("button", { name: "Disconnect from Plethora" }).click();
    await expect(group.getByRole("status")).toContainText("Removed from Plethora");
    await expect(group.getByText(/Default chat:/)).toHaveCount(0);
  });
}


test("loads a connected provider’s catalog automatically and discards a stale result", async ({ page }) => {
  await page.goto("/src/visual/entries/subscription-settings-harness.html?connected&slow");
  const group = page.locator('[data-settings-search-target="ai.subscriptions"]');
  const provider = group.getByLabel("Provider", { exact: true });
  const model = group.getByLabel("Model", { exact: true });
  await provider.selectOption("chatgpt-plan");
  await expect(model.locator("option").first()).toHaveText("Loading models…");
  await provider.selectOption("copilot-plan");
  await expect(model.locator('option[value="copilot-model"]')).toHaveText("Copilot catalog model");
  await expect(model).toHaveValue("copilot-model");
  await page.waitForFunction(() => (window as Window & { __subscriptionSettingsTranscript?: string[] }).__subscriptionSettingsTranscript?.includes("chatgpt_plan_models:returned"));
  await expect(model.locator('option[value="sol"]')).toHaveCount(0);
  await expect(model).toHaveValue("copilot-model");
  await provider.selectOption("chatgpt-plan");
  await expect(model.locator('option[value="sol"]')).toHaveText("Sol");
  await expect(model.locator('option[value="terra"]')).toHaveText("Terra");
  await expect(model.locator('option[value="copilot-model"]')).toHaveCount(0);
  await expect(group.getByRole("button", { name: "Continue with ChatGPT" })).toHaveCount(0);
  await expect(group.getByRole("button", { name: "Save model" })).toBeDisabled();
});


test("Antigravity chat and diagram thinking choices are separate at 320px", async ({ page }) => {
  test.skip(process.env.VITE_PLETHORA_ANTIGRAVITY_CHAT_PREVIEW !== "1", "Requires the local chat preview build flag");
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/src/visual/entries/subscription-settings-harness.html");
  const group = page.locator('[data-settings-search-target="ai.subscriptions"]');
  await group.getByLabel("Provider", { exact: true }).selectOption("antigravity");
  await group.getByRole("button", { name: "Check Antigravity connection" }).click();
  await group.getByLabel("Use Antigravity for", { exact: true }).selectOption("both");
  const model = group.getByLabel("Diagram model", { exact: true });
  const effort = group.getByLabel("Diagram thinking level", { exact: true });
  await expect(model.locator('option[value=""]')).toHaveText("CLI default (Gemini 4 Hydrogen (Medium))");
  await model.selectOption("gemini-4-hydrogen");
  await effort.selectOption("gemini-4-hydrogen-high");
  await group.getByRole("button", { name: "Save Antigravity preferences" }).click();
  expect(await page.evaluate(() => localStorage.getItem("plethora-antigravity-diagram-model"))).toBe("gemini-4-hydrogen-high");
  await expect(group.getByText(/Default chat:/)).toHaveCount(0);
  expect(await model.evaluate(el => el.getBoundingClientRect().right <= window.innerWidth)).toBe(true);
  await group.getByRole("button", { name: "Open Antigravity chat" }).click();
  const chat = page.getByRole("dialog", { name: "Antigravity chat" });
  await expect(chat.getByLabel("Model", { exact: true })).toHaveValue("gemini-test");
  await chat.getByLabel("Thinking level", { exact: true }).selectOption("high");
  await chat.getByLabel("Message", { exact: true }).fill("Why does a straw look bent in water?");
  await chat.getByRole("button", { name: "Send", exact: true }).click();
  await expect(chat.getByRole("log")).toContainText("Light refracts when it changes speed.");
  await expect(chat.getByLabel("Thinking level", { exact: true })).toBeDisabled();
  await expect(chat.getByRole("button", { name: "New chat", exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("plethora-antigravity-diagram-model"))).toBe("gemini-4-hydrogen-high");
  expect(await chat.evaluate(el => el.getBoundingClientRect().right <= window.innerWidth)).toBe(true);
  await chat.getByRole("button", { name: "Close", exact: true }).click();
  await expect(chat).toHaveCount(0);
});

test("normal builds leave Antigravity chat disabled", async ({ page }) => {
  test.skip(process.env.VITE_PLETHORA_ANTIGRAVITY_CHAT_PREVIEW === "1", "Verifies the default release gate");
  await page.goto("/src/visual/entries/subscription-settings-harness.html");
  const group = page.locator('[data-settings-search-target="ai.subscriptions"]');
  await group.getByLabel("Provider", { exact: true }).selectOption("antigravity");
  await group.getByRole("button", { name: "Check Antigravity connection" }).click();
  await expect(group.getByLabel("Use Antigravity for", { exact: true }).locator('option[value="chat"]')).toBeDisabled();
  await expect(group.getByLabel("Use Antigravity for", { exact: true }).locator('option[value="diagram"]')).toBeEnabled();
});
