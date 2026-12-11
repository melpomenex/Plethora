import { expect, test } from '@playwright/test';

test.use({ launchOptions: process.env.PLETHORA_TEST_CHROMIUM
  ? { executablePath:process.env.PLETHORA_TEST_CHROMIUM } : undefined });
const fixture = '/src/visual/entries/study-plans-mobile-harness.html?view=editor&published';

test('a published plan hides language controls when opted out, including previously linked plans', async ({page})=>{
  await page.goto(fixture+'&linked-language');
  await expect(page.getByRole('button',{name:/start lesson for the selected topic/i})).toBeVisible();
  await expect(page.getByText(/Link a language profile|Language profile: Linked/)).toHaveCount(0);
  await expect(page.getByRole('combobox',{name:'Target proficiency'})).toHaveCount(0);
});

for (const linked of [false,true]) {
  test(`the opted-in ${linked?'linked':'unlinked'} plan keeps settings collapsed until opened`, async ({page})=>{
    await page.goto(fixture+'&language'+(linked?'&linked-language':''));
    const summary=page.getByText(linked?'Language profile: Linked':'Link a language profile',{exact:true});
    await expect(summary).toBeVisible();
    await expect(page.getByRole('combobox',{name:'Target proficiency'})).toHaveCount(0);
    await summary.click();
    await expect(page.getByRole('combobox',{name:'Target proficiency'})).toBeVisible();
    await summary.click();
    await expect(page.getByRole('combobox',{name:'Target proficiency'})).toHaveCount(0);
  });
}
