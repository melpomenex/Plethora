import { expect, test, type Locator, type Page } from '@playwright/test';
test.use({ viewport:{width:1366,height:768},launchOptions:{executablePath:process.env.PLETHORA_TEST_CHROMIUM} });
const url='/src/visual/entries/study-plans-mobile-harness.html?model-only&published&view=editor&adaptive-study';

async function startingPoint(page:Page) {
  await page.getByRole('button',{name:'Start lesson for the selected topic'}).click({timeout:45000});
  const dialog=page.getByRole('dialog');
  await dialog.getByRole('button',{name:'Check starting point'}).click();
  return dialog.getByRole('region',{name:'Starting-point self-check'});
}

async function approve(check:Locator) {
  const button=check.getByRole('button',{name:'Continue with this model'});
  await expect(button).toBeVisible();
  const approvals=check.getByRole('checkbox');
  for(const box of await approvals.all()) await box.check();
  await button.click();
}

async function checkPhoneBounds(dialog: Locator, width: number, top: number, height: number) {
  const layout = await dialog.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    const overflow=Array.from(el.querySelectorAll('button, textarea, legend, h1, h2, h3, .vl-canvas, .vl-graph, .vl-molecule'))
      .filter(node=> node.getClientRects().length>0)
      .flatMap(node=> {
        const box=node.getBoundingClientRect();
        return box.left < rect.left-1 || box.right > rect.right+1 ? [node.textContent?.trim().slice(0,60)] : [];
      });
    return {left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom,
      content:el.scrollWidth,client:el.clientWidth,overflow};
  });
  expect(layout.left).toBeGreaterThanOrEqual(0);
  expect(layout.right).toBeLessThanOrEqual(width+1);
  expect(layout.top).toBeGreaterThanOrEqual(top);
  expect(layout.bottom).toBeLessThanOrEqual(top+height+1);
  expect(layout.content).toBeLessThanOrEqual(layout.client+1);
  expect(layout.overflow).toEqual([]);
}


for (const width of [1366, 320, 360, 390]) {
test(`a correct guess exposes a gap and guides another practice loop at ${width}px`,async({page})=>{
  test.setTimeout(135000);
  const height=width===320?568:width<500?740:768;
  await page.setViewportSize({width,height});
  await page.goto(url);
  let check=await startingPoint(page);
  await expect(check.getByText('Normal force and force components')).toBeVisible();
  await check.getByRole('button',{name:'Generate starting-point check'}).click();
  await expect(check.getByText(/Prior questions and saved reasoning notes stay/)).toBeVisible();
  await expect(page.locator('body')).not.toHaveAttribute('data-adaptive-calls',/./);
  if(width<500) await checkPhoneBounds(page.getByRole('dialog'),width,0,height);
  await approve(check);
  if(width<500) await checkPhoneBounds(page.getByRole('dialog'),width,0,height);
  const prediction=check.getByRole('radio',{name:'Along the slope',exact:true});
  await prediction.check();
  if(width<500) {
    const geometry=await check.evaluate(el=>({content:el.scrollWidth,width:el.clientWidth}));
    expect(geometry.content).toBeLessThanOrEqual(geometry.width+1);
    expect((await prediction.locator('..').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await check.getByRole('textbox',{name:'Why?'}).fill('gravity pulls straight down so nothing acts sideways');
  if(width===320) {
    // Model the visual-viewport metrics an on-screen keyboard supplies.
    await page.evaluate(()=>{
      document.documentElement.style.setProperty('--app-viewport-height','300px');
      document.documentElement.style.setProperty('--app-viewport-offset-top','36px');
    });
    await checkPhoneBounds(page.getByRole('dialog'),width,36,300);
    const textarea=check.getByRole('textbox',{name:'Why?'});
    await textarea.scrollIntoViewIfNeeded();
    const answerRect=(await textarea.boundingBox())!;
    expect(answerRect.y).toBeGreaterThanOrEqual(36);
    expect(answerRect.y+answerRect.height).toBeLessThanOrEqual(337);
    await page.evaluate(()=>{
      document.documentElement.style.removeProperty('--app-viewport-height');
      document.documentElement.style.removeProperty('--app-viewport-offset-top');
    });
  }
  await check.getByRole('button',{name:'Check prediction',exact:true}).click();
  await expect(check.getByRole('button',{name:'Continue with this model'})).toHaveCount(0);
  await expect(check.getByRole('heading',{name:/work through the missing idea/})).toBeVisible();
  await expect(check.getByText(/normal force also matters/)).toBeVisible();
  if(width<500) await checkPhoneBounds(page.getByRole('dialog'),width,0,height);

  await page.reload();
  check=await startingPoint(page);
  await expect(check.getByRole('heading',{name:/work through the missing idea/})).toBeVisible();
  await check.getByRole('button',{name:'Try a variation'}).click();
  await expect(check.getByText(/icy tilted board/)).toBeVisible();
  await expect(check.getByText(/normal force also matters/)).toHaveCount(0);
  await check.getByRole('radio',{name:'Down along the surface'}).check();
  await check.getByRole('button',{name:'Check transfer answer'}).click();
  await expect(check.getByRole('heading',{name:'Keep this prerequisite in practice'})).toBeVisible();
  await expect(page.locator('body')).not.toHaveAttribute('data-adaptive-calls',/./);

  await page.reload();
  check=await startingPoint(page);
  await expect(check.getByText(/Try a fresh problem on the same idea/)).toBeVisible();
  const practice=check.getByRole('button',{name:'Practice this prerequisite'});
  if(width<500) {
    await practice.scrollIntoViewIfNeeded();
    const box=(await practice.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x+box.width).toBeLessThanOrEqual(width+1);
  }
  await practice.click();
  await expect(check.getByRole('button',{name:'Continue with this model'})).toHaveCount(0);
  await expect(check.getByText(/steeper left-rising ramp/)).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-adaptive-fresh','true');
  await expect(page.locator('body')).toHaveAttribute('data-adaptive-reason-leaked','false');
  await check.getByRole('radio',{name:'Along the slope',exact:true}).check();
  await check.getByRole('button',{name:'Check prediction',exact:true}).click();
  await check.getByRole('button',{name:'Try a variation'}).click();
  await check.getByRole('radio',{name:'Down along the surface'}).check();
  await check.getByRole('textbox',{name:'Why?'}).fill('the normal force cancels the perpendicular component, leaving acceleration along the track');
  await check.getByRole('button',{name:'Check transfer answer'}).click();
  await expect(check.getByRole('button',{name:'Continue with this model'})).toHaveCount(0);
  await expect(check.getByRole('heading',{name:'Understanding demonstrated in this problem'})).toBeVisible();
  if(width<500) await checkPhoneBounds(page.getByRole('dialog'),width,0,height);
  await check.getByRole('button',{name:'Continue to the lesson'}).click();
  await expect(page.getByRole('dialog').getByRole('textbox',{name:/reasoning/i})).toBeFocused();

  await page.goto(url+'&new-revision');
  check=await startingPoint(page);
  await expect(check.getByRole('button',{name:'Generate starting-point check'})).toBeVisible();
  await expect(check.getByText(/Understanding demonstrated/)).toHaveCount(0);
});
}


test('source-backed checks reverify privacy before sending and preserve the exact supporting quote',async({page})=>{
  test.setTimeout(100000);
  await page.goto(url+'&adaptive-library');
  const check=await startingPoint(page);
  await check.getByRole('button',{name:'Generate starting-point check'}).click();
  await expect(check.getByRole('button',{name:'Continue with this model'})).toBeVisible();
  await page.evaluate(()=>{document.body.dataset.sourcePrivacy='excluded';});
  await approve(check);
  await expect(check.getByRole('alert')).toBeVisible();
  await expect(page.locator('body')).not.toHaveAttribute('data-adaptive-calls',/./);
  await page.evaluate(()=>{delete document.body.dataset.sourcePrivacy;});
  await approve(check);
  await check.getByRole('radio',{name:'Vertically down',exact:true}).check();
  await check.getByRole('textbox',{name:'Why?'}).fill('gravity pulls straight down so nothing acts sideways');
  await page.evaluate(()=>{document.body.dataset.sourcePrivacy='local';});
  await check.getByRole('button',{name:'Check prediction',exact:true}).click();
  await expect(check.getByRole('alert')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-adaptive-calls','1');
  await page.evaluate(()=>{delete document.body.dataset.sourcePrivacy;});
  await check.getByRole('button',{name:'Check choice only'}).click();
  await check.getByText('Supporting source: Principles of Mechanics').click();
  await expect(check.getByText(/normal force balances the component of gravity perpendicular to the surface/)).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-adaptive-calls','1');
});


test('loopback adaptive requests stay alive past the old limit, cancel, and accept a text-only check',async({page})=>{
  test.setTimeout(100000);
  await page.clock.install();
  await page.goto(url+'&adaptive-library&adaptive-local');
  const check=await startingPoint(page);
  await check.getByRole('button',{name:'Generate starting-point check'}).click();
  await expect(page.locator('body')).toHaveAttribute('data-adaptive-policy',/4096/);
  const served=JSON.parse((await page.locator('body').getAttribute('data-adaptive-policy'))!);
  expect(served).toMatchObject({policy:{configuredContextTokens:4096,maxOutputTokens:1400},pinned:true,json:true,provider:'ollama'});
  await page.clock.fastForward(76_000);
  await expect(check.getByRole('status')).toContainText('Waiting for');
  await check.getByRole('button',{name:'Cancel check'}).click();
  await expect(page.locator('body')).toHaveAttribute('data-adaptive-cancelled','true');
  await expect(check.getByRole('radio')).toHaveCount(0);
  await check.getByRole('button',{name:'Generate starting-point check'}).click();
  await expect(page.locator('body')).toHaveAttribute('data-adaptive-calls','2');
  await page.evaluate(()=>window.dispatchEvent(new Event('fixture-adaptive-reply')));
  await expect(check.getByRole('radio',{name:'Along the slope'})).toBeVisible();
  await check.getByRole('radio',{name:'Vertically down'}).check();
  await check.getByRole('button',{name:'Check prediction',exact:true}).click();
  await check.getByRole('button',{name:'Try a variation'}).click();
  await expect(check.getByText(/icy tilted board/)).toBeVisible();
});


test('forgetting approval restores the disclosure and changing the model does not reuse approval',async({page})=>{
  test.setTimeout(100000);
  await page.goto(url);
  let check=await startingPoint(page);
  await check.getByRole('button',{name:'Generate starting-point check'}).click();
  await expect(check.getByText(/remembers approval for text tutoring/)).toBeVisible();
  await approve(check);
  await expect(check.getByRole('radio',{name:'Along the slope'})).toBeVisible();
  await page.goto(url+'&alternate-tutor-model');
  check=await startingPoint(page);
  await check.getByRole('radio',{name:'Along the slope'}).check();
  await check.getByRole('textbox',{name:'Why?'}).fill('gravity pulls straight down so nothing acts sideways');
  await check.getByRole('button',{name:'Check prediction',exact:true}).click();
  await expect(check.getByRole('button',{name:'Continue with this model'})).toBeVisible();
  await expect(page.locator('body')).not.toHaveAttribute('data-adaptive-calls',/./);
  await check.getByRole('button',{name:'Cancel model request'}).click();
  await check.getByRole('button',{name:'Forget saved lesson model approvals'}).click();
  await page.goto(url);
  check=await startingPoint(page);
  await check.getByRole('radio',{name:'Along the slope'}).check();
  await check.getByRole('textbox',{name:'Why?'}).fill('gravity pulls straight down so nothing acts sideways');
  await check.getByRole('button',{name:'Check prediction',exact:true}).click();
  await expect(check.getByRole('button',{name:'Continue with this model'})).toBeVisible();
});


test('after demonstrated transfer, recommends the next unfinished prerequisite without tutor chat',async({page})=>{
  await page.goto(url+'&adaptive-chain');
  const dialog=page.getByRole('dialog');
  const check=await startingPoint(page);
  await expect(check.getByText('Normal force and force components')).toBeVisible();
  await expect(dialog.getByRole('button',{name:'Open scoped tutor'})).toHaveCount(0);
  await expect(dialog.getByRole('textbox',{name:'Reasoning answer'})).toHaveCount(0);
  await check.getByRole('button',{name:'Generate starting-point check'}).click();
  await approve(check);
  await check.getByRole('radio',{name:'Along the slope',exact:true}).check();
  await check.getByRole('button',{name:'Check prediction',exact:true}).click();
  await check.getByRole('button',{name:'Try a variation'}).click();
  await check.getByRole('radio',{name:'Down along the surface'}).check();
  await check.getByRole('textbox',{name:'Why?'}).fill('the normal force cancels the perpendicular component, leaving acceleration along the track');
  await check.getByRole('button',{name:'Check transfer answer'}).click();
  await expect(check.getByText('Direction of gravity')).toBeVisible();
  await expect(check.getByRole('button',{name:'Continue to the lesson'})).toHaveCount(0);
  await check.getByRole('button',{name:'Check next prerequisite'}).click();
  await expect(check.getByText('Which way does gravity act on a resting book?')).toBeVisible();
  await expect(check.getByRole('button',{name:'Continue with this model'})).toHaveCount(0);
});

test.describe('touch viewport',()=>{
  test.use({isMobile:true,hasTouch:true,viewport:{width:360,height:740},deviceScaleFactor:2});
  test('a phone can rotate mid-check without clipping or losing its choice',async({page})=>{
    await page.goto(url);
    await page.getByRole('button',{name:'Start lesson for the selected topic'}).tap();
    const dialog=page.getByRole('dialog');
    await dialog.getByRole('button',{name:'Check starting point'}).tap();
    const check=dialog.getByRole('region',{name:'Starting-point self-check'});
    await check.getByRole('button',{name:'Generate starting-point check'}).tap();
    for(const box of await check.getByRole('checkbox').all()) await box.tap();
    await check.getByRole('button',{name:'Continue with this model'}).tap();
    const choice=check.getByRole('radio',{name:'Along the slope'});
    await choice.locator('..').tap();
    await expect(choice).toBeChecked();
    await page.setViewportSize({width:740,height:360});
    await checkPhoneBounds(dialog,740,0,360);
    await expect(choice).toBeChecked();
    await check.getByRole('button',{name:'Check prediction',exact:true}).tap();
    const variation=check.getByRole('button',{name:'Try a variation'});
    await variation.scrollIntoViewIfNeeded();
    await expect(variation).toBeInViewport({ratio:1});
    await variation.tap();
    await expect(check.getByText(/icy tilted board/)).toBeVisible();
    await checkPhoneBounds(dialog,740,0,360);
  });
});
