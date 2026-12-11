import { expect, test, type Page } from '@playwright/test';

test.use({ launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM } });

async function openPractice(page: Page) {
  const pdf = page.locator('.textLayer');
  const first = pdf.getByText('A quorum can intersect', {exact: true});
  const last = pdf.getByText('across two majorities.', {exact: true});
  await expect(first).toBeVisible({timeout: 15000});
  const start = (await first.boundingBox())!;
  const end = (await last.boundingBox())!;
  await page.mouse.move(start.x + 1, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width - 1, end.y + end.height / 2, {steps: 12});
  await page.mouse.up();
  await page.mouse.click(start.x + 16, start.y + start.height / 2, {button: 'right'});
  await page.getByRole('menuitem', {name: 'Practice this passage'}).click();
  return page.getByRole('dialog', {name: 'Practice this passage'});
}

test('reader remembers approval across reloads, and forgetting restores confirmation', async ({page}) => {
  test.setTimeout(60000);
  await page.setViewportSize({width: 1366, height: 820});
  await page.addInitScript(() => {
    Reflect.set(window, 'practiceRequests', 0);
    window.addEventListener('fixture-passage-model', () => {
      Reflect.set(window, 'practiceRequests', Reflect.get(window, 'practiceRequests') + 1);
    });
  });
  const requests = () => page.evaluate(() => Reflect.get(window, 'practiceRequests'));
  await page.goto('/src/visual/entries/assistant-controls-harness.html?reader-selection&reader-pdf&passage-practice');

  let dialog = await openPractice(page);
  expect(await requests()).toBe(0);
  await dialog.getByRole('button', {name: 'Generate practice'}).click();
  const authorize = dialog.getByRole('button', {name: 'Continue with this model'});
  await expect(authorize).toBeDisabled();
  expect(await requests()).toBe(0);
  await expect(dialog.getByRole('checkbox', {name: /remember this approval/i})).toBeChecked();
  const disclosures = dialog.getByRole('region', {name: /generation details/i});
  for (const checkbox of await disclosures.getByRole('checkbox').all()) await checkbox.check();
  await authorize.click();
  await expect(dialog.getByRole('heading', {name: /avoid sharing/})).toBeVisible();
  expect(await requests()).toBe(1);

  await page.reload();
  dialog = await openPractice(page);
  expect(await requests()).toBe(0);
  await dialog.getByRole('button', {name: 'Generate practice'}).click();
  await expect(dialog.getByRole('heading', {name: /avoid sharing/})).toBeVisible();
  await expect(dialog.getByRole('button', {name: 'Continue with this model'})).toHaveCount(0);
  expect(await requests()).toBe(1);

  await page.reload();
  dialog = await openPractice(page);
  await dialog.getByRole('button', {name: 'Forget saved model approval'}).click();
  await dialog.getByRole('button', {name: 'Generate practice'}).click();
  await expect(dialog.getByRole('button', {name: 'Continue with this model'})).toBeDisabled();
  expect(await requests()).toBe(0);
});
