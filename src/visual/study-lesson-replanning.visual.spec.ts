import { expect, test, type Locator, type Page } from '@playwright/test';
test.use({viewport:{width:320,height:680},launchOptions:{executablePath:process.env.PLETHORA_TEST_CHROMIUM}});
const path='/src/visual/entries/study-plans-mobile-harness.html?published&view=editor&adaptive-study&adaptive-bridge';

async function startingPoint(page:Page){
  await page.getByRole('button',{name:'Start lesson for the selected topic'}).click({timeout:45000});
  const dialog=page.getByRole('dialog');
  await dialog.getByRole('button',{name:'Check starting point'}).click();
  return dialog.getByRole('region',{name:'Starting-point self-check'});
}
async function generate(check:Locator){
  await check.getByRole('button',{name:'Generate starting-point check'}).click();
  const consent=check.getByRole('button',{name:'Continue with this model'});
  await expect(consent).toBeVisible();
  for(const box of await check.getByRole('checkbox').all())await box.check();
  await consent.click();
}
async function firstBridge(page:Page){
  await page.goto(path+'&adaptive-library');
  const check=await startingPoint(page);
  await generate(check);
  await check.getByRole('radio',{name:'Along the slope',exact:true}).check();
  await check.getByRole('textbox',{name:'Why?'}).fill('gravity pulls straight down so nothing acts sideways');
  await check.getByRole('button',{name:'Check prediction',exact:true}).click();
  const bridge=check.getByRole('region',{name:'Check the missing concept'});
  await expect(bridge.getByText(/Perpendicular contact force/)).toBeVisible();
  return {check,bridge};
}
test('follows a grounded detour and resumes independent transfer locally at 320px',async({page})=>{
  test.setTimeout(100000);
  const {bridge}=await firstBridge(page);
  await expect(page.locator('body')).toHaveAttribute('data-adaptive-calls','2');
  await bridge.getByText('Supporting passage').click();
  await expect(bridge.getByText(/normal force balances/)).toBeVisible();
  await bridge.getByRole('radio',{name:'Straight up',exact:true}).check();
  await bridge.getByRole('button',{name:'Check this concept'}).click();
  await expect(bridge.getByText(/That applies the concept/)).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-adaptive-calls','2');
  expect(await bridge.evaluate(e=>e.scrollWidth)).toBeLessThanOrEqual((await bridge.boundingBox())!.width+1);
  await page.reload();
  const resumed=await startingPoint(page);
  await expect(resumed.getByText(/That applies the concept/)).toBeVisible();
  await resumed.getByRole('button',{name:'Try a variation'}).click();
  await expect(resumed.getByText(/icy tilted board/)).toBeVisible();
  await expect(resumed.getByRole('region',{name:'Check the missing concept'})).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveAttribute('data-adaptive-calls',/./);
});

test('withholds the bridge result if the source is excluded, with no provider request',async({page})=>{
  test.setTimeout(100000);
  const {check,bridge}=await firstBridge(page);
  await page.evaluate(()=>{document.body.dataset.sourcePrivacy='excluded';});
  await bridge.getByRole('radio',{name:'Straight up',exact:true}).check();
  await bridge.getByRole('button',{name:'Check this concept'}).click();
  await expect(check.getByRole('alert')).toContainText('source is no longer available');
  await expect(bridge).toHaveCount(0);
  await expect(check.getByRole('button',{name:'Keep studying'})).toBeEnabled();
  await expect(page.locator('body')).toHaveAttribute('data-adaptive-calls','2');
});

test('a local free-text goal switches the next prerequisite without transmitting the learner’s wording',async({page})=>{
  test.setTimeout(100000);
  await page.goto(path+'&model-only&adaptive-chain');
  const check=await startingPoint(page);
  await check.getByText('Choose a focus',{exact:true}).click();
  await check.getByRole('textbox',{name:'What do you want to understand?'}).fill('gravity local goal marker');
  await check.getByRole('button',{name:'Direction of gravity',exact:true}).click();
  await expect(check.getByText('Next check: Direction of gravity')).toBeVisible();
  await generate(check);
  await expect(check.getByText('Which way does gravity act on a resting book?')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-lesson-goal-leaked','false');
});

test('an optional bridge can be skipped without blocking or changing independent transfer',async({page})=>{
  test.setTimeout(100000);
  const {check,bridge}=await firstBridge(page);
  await bridge.getByRole('button',{name:'Skip the extra check'}).click();
  await expect(bridge).toHaveCount(0);
  await check.getByRole('button',{name:'Try a variation'}).click();
  await expect(check.getByText(/icy tilted board/)).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-adaptive-calls','2');
});
