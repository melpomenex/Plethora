import { expect, test, type Page } from '@playwright/test';

test.use({ viewport:{width:320,height:700},launchOptions:{executablePath:process.env.PLETHORA_TEST_CHROMIUM} });
const base='/src/visual/entries/study-plans-mobile-harness.html?model-only&published&view=editor&adaptive-study&independent-practice-fixture';
async function practice(page:Page) {
  const button=page.getByRole('button',{name:'Practice independently',exact:true});
  if(!await button.isVisible())await page.getByTestId('study-plan-outline-mode-graph').click();
  await button.click();
  return page.getByRole('dialog',{name:'Independent practice'});
}
async function generate(page:Page) {
  const d=await practice(page);
  await expect(page.locator('body')).not.toHaveAttribute('data-adaptive-calls',/./);
  await d.getByRole('button',{name:'Generate practice problem'}).click();
  const approve=d.getByRole('button',{name:'Continue with this model'});
  await expect(approve).toBeVisible();
  for(const checkbox of await d.getByRole('checkbox').all())await checkbox.check();
  await approve.click();
  await expect(d.getByText(/puck leaves your hand/)).toBeVisible();
  return d;
}

test('practices a graph topic without a due item or score and resumes the question after reload',async({page})=>{
  test.setTimeout(90_000);
  await page.goto(base);
  const queue=page.getByRole('region',{name:'Delayed review queue'});
  await expect(queue).toHaveCount(0);
  let d=await generate(page);
  await expect(d.getByText('The unbalanced component of weight points down the slope.',{exact:true})).toHaveCount(0);
  await expect(d.getByRole('button',{name:'Check my answer'})).toBeDisabled();
  await expect(d.getByRole('button',{name:'Ask about this step'})).toHaveCount(0);
  const answer=d.getByRole('textbox',{name:/what would happen/i});
  await answer.fill('A draft I did not send.');
  await expect(d.getByRole('radio',{name:/30%/})).toBeVisible();
  await d.getByRole('radio',{name:/30%/}).click();
  await expect(d.getByRole('radio',{name:/30%/})).toBeChecked();
  await d.getByRole('button',{name:'Clear confidence'}).click();
  await expect(d.getByRole('radio',{name:/30%/})).not.toBeChecked();
  await page.reload();
  d=await practice(page);
  await expect(d.getByText(/puck leaves your hand/)).toBeVisible();
  await expect(page.locator('body')).not.toHaveAttribute('data-adaptive-calls',/./);
  await expect(d.getByRole('textbox',{name:/what would happen/i})).toHaveValue('');
  const bounds=await d.evaluate(e=>({w:e.clientWidth,scroll:e.scrollWidth,x:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right}));
  expect(bounds.scroll).toBeLessThanOrEqual(bounds.w+1);
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.right).toBeLessThanOrEqual(321);
  await d.getByRole('radio',{name:/90%/}).click();
  await d.getByRole('textbox',{name:/what would happen/i}).fill('The net force points downhill, so the puck accelerates downhill.');
  await d.getByRole('button',{name:'Check my answer'}).click();
  await expect(d.getByText('Applied independently')).toBeVisible();
  await expect(d.getByRole('button',{name:'Ask about this step'})).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-practice-confidence-sent','false');
  await d.getByText('What a good answer explains').click();
  await expect(d.getByText('The unbalanced component of weight points down the slope.',{exact:true})).toBeVisible();
  await d.getByRole('button',{name:'Try another problem'}).click();
  await expect(d.getByText(/sled coasts onto a smooth tilted track/)).toBeVisible();
  await d.getByRole('button',{name:'Close practice'}).click();
  await expect(queue).toHaveCount(0);
});

test('denies a graph practice answer if its source becomes local-only after the question',async({page})=>{
  await page.goto(base+'&adaptive-library&adaptive-graph');
  const d=await generate(page);
  await page.evaluate(()=>{ document.body.dataset.sourcePrivacy='local'; });
  await d.getByRole('textbox',{name:/what would happen/i}).fill('The net force is downhill.');
  await d.getByRole('button',{name:'Check my answer'}).click();
  await expect(d.getByRole('alert')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-adaptive-calls','1');
  await expect(d.getByText('Applied independently')).toHaveCount(0);
});
