import { expect, test, type Page } from '@playwright/test';
test.use({viewport:{width:360,height:740},launchOptions:{executablePath:process.env.PLETHORA_TEST_CHROMIUM}});
const url='/src/visual/entries/study-plans-mobile-harness.html?model-only&published&view=editor&adaptive-study&adaptive-chain';
const start=new Date('2026-12-14T10:00:00Z');
async function approve(page:Page){
  const d=page.getByRole('dialog');
  const button=d.getByRole('button',{name:'Continue with this model'});
  if(await button.isVisible()){
    for(const box of await d.getByRole('checkbox').all())await box.check();
    await button.click();
  }
}

test('a real starting-point gap appears tomorrow and returns as a fresh mixed problem after reopening',async({page})=>{
  test.setTimeout(90000);
  await page.clock.setFixedTime(start);
  await page.goto(url);
  await page.getByRole('button',{name:'Start lesson for the selected topic'}).click();
  const d=page.getByRole('dialog');
  await d.getByRole('button',{name:'Check starting point'}).click();
  await d.getByRole('button',{name:'Generate starting-point check'}).click();
  await expect(d.getByRole('button',{name:'Continue with this model'})).toBeVisible();
  await approve(page);
  await d.getByRole('radio',{name:'Vertically down'}).check();
  await d.getByRole('button',{name:'Check prediction',exact:true}).click();
  await expect(d.getByRole('button',{name:'Try a variation'})).toBeVisible();
  await d.getByRole('button',{name:'Keep studying'}).click();
  await d.getByRole('button',{name:'Close lesson'}).click();
  const queue=page.getByRole('region',{name:'Delayed review queue'});
  await expect(queue).toContainText('Nothing due');
  await page.clock.setFixedTime(new Date(start.getTime()+86_400_000));
  await page.reload();
  await expect(queue).toContainText('1 idea is due');
  await queue.getByRole('button',{name:'Start mixed review'}).click();
  await d.getByRole('button',{name:'Generate review problem'}).click();
  await expect(d.getByText(/puck leaves your hand/)).toBeVisible();
  await expect(d.getByText('Normal force and force components',{exact:true})).toHaveCount(0);
  await expect(d.getByText(/unbalanced component of weight/)).toHaveCount(0);
  await page.reload();
  await queue.getByRole('button',{name:'Resume mixed review'}).click();
  await expect(d.getByText(/puck leaves your hand/)).toBeVisible();
  await expect(page.locator('body')).not.toHaveAttribute('data-adaptive-calls',/./);
  const bounds=await d.evaluate(e=>({w:e.clientWidth,scroll:e.scrollWidth,x:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right}));
  expect(bounds.scroll).toBeLessThanOrEqual(bounds.w+1);
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.right).toBeLessThanOrEqual(361);
  await d.getByRole('textbox',{name:/what would happen/i}).fill('The net force points down the slope, so the puck accelerates downhill.');
  await d.getByRole('button',{name:'Check my answer'}).click();
  await expect(d.getByText('Applied independently')).toBeVisible();
  await expect(d.getByText('Nothing else is due in this plan.')).toBeVisible();
});

test('recall interleaves two concepts without cueing the next, with no hidden generation',async({page})=>{
  await page.goto(url+'&mixed-review-fixture');
  const queue=page.getByRole('region',{name:'Delayed review queue'});
  await expect(queue).toContainText('2 ideas are due');
  await expect(queue).not.toContainText('Direction of gravity');
  await queue.getByRole('button',{name:'Start mixed review'}).click();
  const d=page.getByRole('dialog');
  await expect(page.locator('body')).not.toHaveAttribute('data-adaptive-calls',/./);
  await d.getByRole('button',{name:'Generate review problem'}).click();
  await expect(d.getByRole('button',{name:'Continue with this model'})).toBeVisible();
  await approve(page);
  await expect(d.getByText(/puck leaves your hand/)).toBeVisible();
  await d.getByRole('textbox',{name:/what would happen/i}).fill('The net force points down the slope, so the puck accelerates downhill.');
  await d.getByRole('button',{name:'Check my answer'}).click();
  await expect(d.getByText('Applied independently')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-adaptive-calls','2');
  await d.getByRole('button',{name:'Next review problem'}).click();
  await expect(d.getByText(/ball is tossed upward/)).toBeVisible();
  await expect(d.getByText('Direction of gravity',{exact:true})).toHaveCount(0);
});

test('a newly local-only pinned document blocks remote submission despite saved approval',async({page})=>{
  await page.goto(url+'&mixed-review-fixture&adaptive-library');
  await page.getByRole('button',{name:'Start mixed review'}).click();
  const d=page.getByRole('dialog');
  await d.getByRole('button',{name:'Generate review problem'}).click();
  await expect(d.getByRole('button',{name:'Continue with this model'})).toBeVisible();
  await approve(page);
  await expect(d.getByText(/puck leaves your hand/)).toBeVisible();
  await page.evaluate(()=>{document.body.dataset.sourcePrivacy='local';});
  await d.getByRole('textbox',{name:/what would happen/i}).fill('The net force points down the slope.');
  await d.getByRole('button',{name:'Check my answer'}).click();
  await expect(d.getByRole('alert')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-adaptive-calls','1');
  await expect(d.getByText('Applied independently')).toHaveCount(0);
});


test('corrects a question that names the answer without sending saved prompt history',async({page})=>{
  await page.goto(url+'&mixed-review-fixture&recall-correction');
  await page.getByRole('button',{name:'Start mixed review'}).click();
  const d=page.getByRole('dialog');
  await d.getByRole('button',{name:'Generate review problem'}).click();
  await expect(d.getByRole('button',{name:'Continue with this model'})).toBeVisible();
  await approve(page);
  await expect(d.getByText(/puck leaves your hand/)).toBeVisible();
  await expect(d.getByText(/Use Normal force and force components/)).toHaveCount(0);
  await expect(page.locator('body')).toHaveAttribute('data-adaptive-calls','2');
  await expect(page.locator('body')).toHaveAttribute('data-recall-history-sent','false');
});
