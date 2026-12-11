import { expect, test, type Locator, type Page } from '@playwright/test';

test.use({viewport:{width:320,height:640},launchOptions:{executablePath:process.env.PLETHORA_TEST_CHROMIUM}});
const base='/src/visual/entries/study-plans-mobile-harness.html?published&view=editor&adaptive-study&muse-fixture';
async function approve(surface: Locator) {
  const button=surface.getByRole('button',{name:'Continue with this model'});
  await expect(button).toBeVisible();
  for(const checkbox of await surface.getByRole('checkbox').all())await checkbox.check();
  await button.click();
}
async function openGraph(page: Page) {
  const summary=page.getByText('Personal prerequisites',{exact:true});
  if(!await summary.isVisible()) await page.getByTestId('study-plan-outline-mode-graph').click();
  await summary.click();
  return page.getByRole('region',{name:'Personal prerequisites'});
}
async function startCheck(page: Page) {
  await page.getByRole('button',{name:'Start lesson for the selected topic'}).click();
  const d=page.getByRole('dialog');
  await d.getByRole('button',{name:'Check starting point'}).click();
  return d;
}

test('a reviewed source-backed link is kept on a phone, routes the lesson and can be removed',async({page})=>{
  test.setTimeout(90_000);
  await page.goto(base+'&adaptive-library&adaptive-graph');
  let graph=await openGraph(page);
  await graph.getByRole('button',{name:'Suggest prerequisites'}).click();
  await expect(page.locator('body')).not.toHaveAttribute('data-graph-calls',/./);
  await approve(graph);
  const proposal=graph.getByRole('article');
  await expect(proposal.getByRole('heading',{name:'Normal force and force components'})).toBeVisible();
  await expect(proposal.getByText(/normal force balances the component/)).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-graph-leaks','false');
  expect(await graph.evaluate(el=>el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  const keep=proposal.getByRole('button',{name:'Keep personal link'});
  await keep.scrollIntoViewIfNeeded();
  const bounds=(await keep.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(321);
  expect(bounds.height).toBeGreaterThanOrEqual(44);
  await keep.click();
  await expect(graph.getByText(/Normal force and force components.*Personal link/)).toBeVisible();
  await page.reload();
  graph=await openGraph(page);
  await expect(graph.getByText(/Personal link.*Not checked yet/)).toBeVisible();
  const lesson=await startCheck(page);
  await expect(lesson.getByText(/Check a prerequisite:.*Normal force/)).toBeVisible();
  await lesson.getByRole('button',{name:'Keep studying'}).click();
  await lesson.getByRole('button',{name:'Close lesson'}).click();
  await graph.getByRole('button',{name:'Remove personal link'}).click();
  await expect(graph.getByText('Personal link removed.')).toBeVisible();
  await graph.getByRole('button',{name:'Suggest prerequisites'}).click();
  await expect(proposal.getByRole('heading',{name:'Normal force and force components'})).toBeVisible();
  await expect(graph.getByRole('button',{name:'Continue with this model'})).toHaveCount(0);
  await expect(page.locator('body')).toHaveAttribute('data-graph-calls','1');
});

test('changing a document privacy flag after the graph disclosure blocks the model request',async({page})=>{
  await page.goto(base+'&adaptive-library&adaptive-graph');
  const graph=await openGraph(page);
  await graph.getByRole('button',{name:'Suggest prerequisites'}).click();
  await expect(graph.getByRole('button',{name:'Continue with this model'})).toBeVisible();
  await page.evaluate(()=>{document.body.dataset.sourcePrivacy='local';});
  await approve(graph);
  await expect(graph.getByRole('alert')).toBeVisible();
  await expect(page.locator('body')).not.toHaveAttribute('data-graph-calls',/./);
});

test('one approval for Muse Ember in a lesson covers Mix review generation and grading after reload',async({page})=>{
  test.setTimeout(90_000);
  await page.goto(base+'&adaptive-library&mixed-review-fixture');
  const check=await startCheck(page);
  await check.getByRole('button',{name:'Generate starting-point check'}).click();
  await expect(check.getByText('meta/muse-ember-1.1:free')).toBeVisible();
  await approve(check);
  await expect(check.getByRole('heading',{name:'Make a prediction'})).toBeVisible();
  await page.reload();
  const queue=page.getByRole('region',{name:'Delayed review queue'});
  await queue.getByRole('button',{name:'Start mixed review'}).click();
  const review=page.getByRole('dialog');
  await review.getByRole('button',{name:'Generate review problem'}).click();
  await expect(review.getByText(/puck leaves your hand/)).toBeVisible();
  await expect(review.getByRole('button',{name:'Continue with this model'})).toHaveCount(0);
  await review.getByRole('textbox',{name:/what would happen/i}).fill('The unbalanced force points down the slope.');
  await review.getByRole('button',{name:'Check my answer'}).click();
  await expect(review.getByText('Applied independently')).toBeVisible();
  await expect(review.getByRole('button',{name:'Continue with this model'})).toHaveCount(0);
});

test('distinguishes no eligible topic from an eligible search that finds no defensible link',async({page})=>{
  await page.goto(base+'&adaptive-library&adaptive-graph&graph-no-candidates');
  let graph=await openGraph(page);
  await graph.getByRole('button',{name:'Suggest prerequisites'}).click();
  await expect(graph.getByText(/No eligible unlinked topics/)).toBeVisible();
  await expect(graph.getByRole('button',{name:'Continue with this model'})).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveAttribute('data-graph-calls',/./);
  await page.goto(base+'&adaptive-library&adaptive-graph&graph-model-empty');
  graph=await openGraph(page);
  await graph.getByRole('button',{name:'Suggest prerequisites'}).click();
  await approve(graph);
  await expect(graph.getByText(/Checked eligible topics: 1/)).toBeVisible();
  await expect(graph.getByRole('button',{name:'Keep personal link'})).toHaveCount(0);
});
