import { expect, test } from '@playwright/test';
test.use({viewport:{width:320,height:640},launchOptions:{executablePath:process.env.PLETHORA_TEST_CHROMIUM}});
const fixture='/src/visual/entries/study-plans-mobile-harness.html?published&model-only&view=editor&adaptive-study&adaptive-chain';

test('a private goal finds another included topic and opens its lesson without calling a model',async({page})=>{
  await page.goto(fixture);
  await page.getByText('Start from a goal',{exact:true}).click();
  await page.getByRole('textbox',{name:'What do you want to understand?'}).fill('I want to understand the direction of gravity');
  const match=page.getByRole('listitem').filter({has:page.getByText('Direction of gravity',{exact:true})});
  await expect(match.getByRole('button',{name:'Open this lesson'})).toBeVisible();
  await expect(page.locator('body')).not.toHaveAttribute('data-adaptive-calls',/./);
  await match.getByRole('button',{name:'Open this lesson'}).click();
  await expect(page.getByRole('dialog').getByRole('heading',{name:'Direction of gravity',exact:true})).toBeVisible();
  await expect(page.locator('body')).not.toHaveAttribute('data-adaptive-calls',/./);
});
