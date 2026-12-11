import { expect, test } from "@playwright/test";
test.use({ launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM } });

test("saved ‘show me’ reply draws the left-rising ramp with correct force directions", async ({page}) => {
  await page.goto("/src/visual/fixtures/document-qa.html?incline-direction");
  await expect(page.getByText("Yeah, but show me.")).toBeVisible();
  await expect(page.getByText("ramp rises to the left", {exact: true})).toBeVisible();
  const ramp = page.getByRole("img", {name: /30 degrees rising to the left/});
  await expect(ramp).toBeVisible();
  const normal = ramp.locator('[data-incline-force="normal"]');
  const gravity = ramp.locator('[data-incline-force="weight"]');
  expect(await normal.evaluate(el => Number(el.getAttribute("x2")) > Number(el.getAttribute("x1")) &&
    Number(el.getAttribute("y2")) < Number(el.getAttribute("y1")))).toBe(true);
  expect(await gravity.evaluate(el => el.getAttribute("x2") === el.getAttribute("x1") &&
    Number(el.getAttribute("y2")) > Number(el.getAttribute("y1")))).toBe(true);
  await page.getByRole("button", {name: "Expand diagram"}).click();
  await expect(page.getByRole("dialog").getByRole("img", {name: /rising to the left/})).toBeVisible();
});
