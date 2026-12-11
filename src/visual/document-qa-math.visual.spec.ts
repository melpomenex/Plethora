import { expect, test } from "@playwright/test";
test.use({ launchOptions: process.env.PLETHORA_TEST_CHROMIUM
  ? { executablePath: process.env.PLETHORA_TEST_CHROMIUM } : undefined });

test("saved ramp equations preserve currency, exponents and vector notation in a narrow pane", async ({page}) => {
  await page.setViewportSize({width:420,height:800});
  await page.route("**/src/visual/fixtures/document-qa.html?math-superscripts", async (route) => {
    const response = await route.fetch();
    await route.fulfill({response,headers:{
      ...response.headers(),
      "content-security-policy": "style-src-elem 'self' 'unsafe-inline'; style-src-attr 'none'",
    }});
  });
  await page.goto("/src/visual/fixtures/document-qa.html?math-superscripts");
  const answer = page.locator("[data-assistant-answer]").filter({hasText:"supplies cost"});
  await expect(answer).toContainText("$12.50 + $7.25 = $19.75");
  expect(await answer.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  const formulas = page.locator("[data-assistant-answer] math");
  await expect(formulas).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
  const degrees = formulas.locator("msup").filter({hasText:"30∘"});
  await expect(degrees).toHaveCount(2);
  const accelerationUnits = formulas.locator("msup").filter({hasText:"m/s2"});
  await expect(accelerationUnits).toHaveCount(2);
  await expect(formulas.last().locator("mover")).toHaveCount(1);

  for (const group of [degrees,accelerationUnits]) {
    for (const exponent of await group.all()) {
      expect(await exponent.evaluate((node) => {
        const base = node.children[0].getBoundingClientRect();
        const superscript = node.children[1].getBoundingClientRect();
        return superscript.width > 2 && superscript.height > 2 &&
          superscript.top < base.top - 1 && superscript.left >= base.left &&
          superscript.top >= node.closest("math")!.getBoundingClientRect().top - 1;
      })).toBe(true);
    }
  }
});
