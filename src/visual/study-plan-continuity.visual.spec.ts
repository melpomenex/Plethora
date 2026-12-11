import { expect, test } from '@playwright/test';

test.use({ launchOptions: process.env.PLETHORA_TEST_CHROMIUM
  ? { executablePath: process.env.PLETHORA_TEST_CHROMIUM } : undefined });

const fixture = '/src/visual/entries/study-plans-mobile-harness.html?model-only&published';

test('Study Plans resumes unsaved reasoning, skips known topics, and reopens targeted weak-topic practice', async ({page}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({width: 1366, height: 768});
  await page.goto(fixture + '&view=editor');
  await page.getByRole('button', {name:'Start lesson for the selected topic'}).click();
  const dialog = page.getByRole('dialog');
  const reasoning = dialog.getByRole('textbox', {name:/reasoning/i});
  await reasoning.fill('I can explain this without looking at the book.');
  await page.reload();
  const progress = page.getByRole('region', {name:'Lesson progress'});
  await progress.getByRole('button', {name:/Resume lesson: Cryptographic Foundations 1:/}).click();
  await expect(reasoning).toHaveValue('I can explain this without looking at the book.');

  await dialog.getByRole('button', {name:'Check starting point'}).click();
  const check = dialog.getByRole('region', {name:'Starting-point self-check'});
  await check.getByText('Skip or schedule practice without a check').click();
  await expect(check.getByText('Explain the core principle')).toBeVisible();
  await check.getByRole('button', {name:/Skip for now/}).click();
  await expect(dialog).toHaveCount(0);
  await expect(progress.getByRole('heading', {name:'Skipped for now'})).toBeVisible();
  await progress.getByRole('button', {name:/lesson: Cryptographic Foundations 2:/i}).click();
  await expect(reasoning).toHaveValue('');
  await dialog.getByRole('button', {name:'Check starting point'}).click();
  await check.getByText('Skip or schedule practice without a check').click();
  await check.getByRole('button', {name:/Practice later/}).click();

  await page.goto(fixture + '&view=plan-home');
  await expect(progress.getByRole('heading', {name:'Practice later'})).toBeVisible();
  await expect(progress.getByRole('button', {name:/lesson: Cryptographic Foundations 3:/i})).toBeVisible();
  await expect(page.getByRole('heading', {name:/Cryptographic Foundations 3:/})).toBeVisible();
  await progress.getByRole('button', {name:'Restore topic'}).click();
  await expect(progress.getByRole('heading', {name:'Skipped for now'})).toHaveCount(0);

  await page.goto(fixture + '&view=editor');
  await progress.getByRole('button', {name:'Practice topic'}).click();
  await expect(page.getByRole('textbox', {name:'Assessment Title'})).toHaveValue(/Cryptographic Foundations 2:.* Practice/);
  await expect(page.locator('body')).toHaveAttribute('data-practice-targets', 'node_2');
  await expect(page.locator('body')).toHaveAttribute('data-practice-mode', 'practice');

  await page.goto(fixture + '&view=editor&new-revision');
  await expect(progress).toHaveCount(0);
  await page.getByRole('button', {name:'Start lesson for the selected topic'}).click();
  await expect(reasoning).toHaveValue('');
});
