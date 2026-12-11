import { expect, test, type Locator, type Page } from "@playwright/test";
test.setTimeout(75_000);
test.use({ launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM } });

async function approveReasoning(dialog: Locator) {
  await dialog.getByRole("checkbox", { name: /approve the off-device data/ }).check();
  await dialog.getByRole("checkbox", { name: /authorize the disclosed execution budget/ }).check();
}

async function openPractice(page: Page, options = "") {
  await page.setViewportSize({ width: 1200, height: 820 });
  await page.goto("/src/visual/entries/assistant-controls-harness.html?reader-selection&reader-pdf&passage-practice&width=240" + options);
  const pdf = page.locator(".textLayer");
  const first = pdf.getByText("A quorum can intersect", { exact: true });
  const last = pdf.getByText("across two majorities.", { exact: true });
  await expect(first).toBeVisible({ timeout: 25_000 });
  const a = (await first.boundingBox())!;
  const b = (await last.boundingBox())!;
  await page.mouse.move(a.x + 1, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 1, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
  await page.mouse.click(a.x + 16, a.y + a.height / 2, { button: "right" });
  await page.getByRole("menuitem", { name: "Practice this passage" }).click();
  const dialog = page.getByRole("dialog", { name: "Practice this passage" });
  await dialog.getByRole("button", { name: "Generate practice" }).click();
  const approve = dialog.getByRole("button", { name: "Continue with this model" });
  if (await approve.isVisible() || !await dialog.getByRole("radio", { name: "Yes, always" }).isVisible()) {
    await expect(approve.or(dialog.getByRole("radio", { name: "Yes, always" }))).toBeVisible();
    if (await approve.isVisible()) {
      for (const permission of await dialog.getByRole("checkbox").all()) await permission.check();
      await approve.click();
    }
  }
  await dialog.getByRole("radio", { name: "Yes, always" }).check();
  return dialog;
}

for (const choice of [
  { reasoning: "I assume a voter can only join one group.", feedback: "a voter can belong to both", transfer: /two independent committees/ },
  { reasoning: "I think anonymous voting makes overlap optional.", feedback: "Anonymity hides voter identities", transfer: /use secret ballots/ },
]) {
  test(`addresses "${choice.reasoning}" when the same option is chosen`, async ({ page }) => {
    await page.addInitScript(() => {
      const payloads: unknown[] = [];
      Reflect.set(window, "practicePayloads", payloads);
      window.addEventListener("fixture-passage-model", event => payloads.push((event as CustomEvent).detail));
    });
    const dialog = await openPractice(page);
    const payloads = () => page.evaluate(() => Reflect.get(window, "practicePayloads"));
    await dialog.getByLabel(/I picked this because/).fill(choice.reasoning);
    await dialog.getByRole("button", { name: "Get personalized feedback" }).click();
    await expect(dialog.getByText(/written reasoning, current exercise/)).toBeVisible();
    const proceed = dialog.getByRole("button", { name: "Continue with reasoning feedback" });
    await expect(proceed).toBeDisabled();
    expect(await payloads()).toHaveLength(1);
    await dialog.getByRole("button", { name: "Cancel personalized feedback" }).click();
    expect(await payloads()).toHaveLength(1);
    await dialog.getByRole("button", { name: "Get personalized feedback" }).click();
    await approveReasoning(dialog);
    await proceed.click();
    await expect(dialog.getByRole("region", { name: "Personalized reasoning feedback" })).toContainText(choice.feedback);
    const sent = await payloads();
    expect(sent).toHaveLength(2);
    expect(JSON.stringify(sent[1])).toContain(choice.reasoning);
    await dialog.getByRole("button", { name: "Try a variation" }).click();
    await expect(dialog.getByRole("heading", { name: choice.transfer })).toBeFocused();
    await expect(dialog.getByRole("button", { name: "Get a hint" })).toHaveCount(0);
    await expect(dialog.getByText(/need eight distinct people/)).toHaveCount(0);
    await dialog.getByRole("radio", { name: "No", exact: true }).check();
    await dialog.getByRole("button", { name: "Check answer" }).click();
    await expect(dialog.getByText(/need eight distinct people/)).toBeVisible();
    expect(await payloads()).toHaveLength(2);
  });
}

test("invalid personalized output leaves the original practice usable", async ({ page }) => {
  const dialog = await openPractice(page, "&reasoning-unavailable");
  await dialog.getByLabel(/I picked this because/).fill("I assume a voter can only join one group.");
  await dialog.getByRole("button", { name: "Get personalized feedback" }).click();
  await expect(dialog.getByRole("button", { name: "Continue with reasoning feedback" })).toBeVisible();
  await approveReasoning(dialog);
  await dialog.getByRole("button", { name: "Continue with reasoning feedback" }).click();
  await expect(dialog.getByRole("alert")).toContainText("You can still check your prediction below");
  await dialog.getByRole("button", { name: "Check prediction" }).click();
  await dialog.getByRole("button", { name: "See explanation" }).click();
  await dialog.getByRole("button", { name: "Try a variation" }).click();
  await expect(dialog.getByRole("heading", { name: /nine voters/ })).toBeVisible();
});


test("remembers and forgets reasoning separately from passage generation", async ({ page }) => {
  const dialog = await openPractice(page);
  async function ask() {
    await dialog.getByLabel(/I picked this because/).fill("I assume a voter can only join one group.");
    await dialog.getByRole("button", { name: "Get personalized feedback" }).click();
  }
  await ask();
  const remember = dialog.getByRole("checkbox", { name: /Remember reasoning approval/ });
  await expect(remember).not.toBeChecked();
  await remember.check();
  await approveReasoning(dialog);
  await dialog.getByRole("button", { name: "Continue with reasoning feedback" }).click();
  await expect(dialog.getByRole("region", { name: "Personalized reasoning feedback" })).toBeVisible();
  const approvalValues = await page.evaluate(() => [
    localStorage.getItem("plethora:passage-practice-approval:v1"),
    localStorage.getItem("plethora:passage-reasoning-approval:v1"),
  ]);
  expect(approvalValues[0]).toMatch(/^[a-f0-9]{64}$/);
  expect(approvalValues[1]).toMatch(/^[a-f0-9]{64}$/);
  expect(approvalValues[0]).not.toBe(approvalValues[1]);
  await openPractice(page);
  await ask();
  await expect(dialog.getByRole("region", { name: "Personalized reasoning feedback" })).toBeVisible();
  await dialog.getByRole("button", { name: "Forget saved reasoning approval" }).click();
  await openPractice(page);
  await ask();
  await expect(dialog.getByRole("button", { name: "Continue with reasoning feedback" })).toBeDisabled();
});
