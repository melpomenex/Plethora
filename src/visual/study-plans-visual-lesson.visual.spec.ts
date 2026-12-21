import { test, expect } from '@playwright/test';

const harness = '/src/visual/entries/study-plans-mobile-harness.html';
test.use({ launchOptions: process.env.PLETHORA_TEST_CHROMIUM ? {executablePath:process.env.PLETHORA_TEST_CHROMIUM}:undefined });

test('laptop: app navigation, source drawer, guided hints, then independent transfer', async ({page}) => {
  await page.setViewportSize({width:1366,height:768});
  await page.goto(harness+'?view=visual-layout');
  await expect(page.getByRole('heading',{name:'Forces on an incline'})).toBeVisible();
  const check=page.getByRole('button',{name:'Check answer'});
  await expect(check).toBeInViewport({ratio:1});
  await expect(check).toBeDisabled();
  await expect(page.getByTestId('gravity-arrow')).toHaveCount(0);
  await page.getByRole('radio',{name:'Straight down'}).check();
  const reasoning=page.getByRole('textbox',{name:/what makes/i});
  await reasoning.fill('The ramp blocks the block.');
  const open=page.getByRole('button',{name:'View source'});
  await open.click();
  await expect(page.getByRole('dialog',{name:'Source context'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await expect(reasoning).toHaveValue('The ramp blocks the block.');
  await expect(page.getByRole('radio',{name:'Straight down'})).toBeChecked();
  await check.click();
  await expect(page.getByRole('status')).toHaveText(/Think along the surface/);
  await page.getByRole('button',{name:'Get a hint'}).click();
  await expect(page.getByTestId('gravity-arrow')).toBeVisible();
  await expect(page.getByTestId('normal-arrow')).toHaveCount(0);
  await page.getByRole('button',{name:'Next hint'}).click();
  await expect(page.getByTestId('normal-arrow')).toBeVisible();
  await page.getByRole('radio',{name:'Down the ramp'}).check();
  await check.click();
  await page.getByRole('button',{name:/try a new problem/i}).click();
  await expect(page.getByText('Independent practice')).toBeVisible();
  await expect(page.getByTestId('gravity-arrow')).toHaveCount(0);
  await expect(page.getByRole('button',{name:/hint/})).toHaveCount(0);
  await page.getByRole('radio',{name:'Up the ramp'}).check();
  await check.click();
  await expect(page.getByRole('status')).toHaveText(/Not quite/);
  await page.getByRole('radio',{name:'Down the ramp'}).check();
  await check.click();
  await expect(page.getByRole('status')).toHaveText(/Lesson complete/);
  await page.getByRole('button',{name:'Restart lesson'}).click();
  await expect(reasoning).toHaveValue('');
  await page.locator('.vl-path').getByRole('button',{name:'Study Plans',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Study Plans',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Try a visual lesson'})).toHaveCount(0);
});

test('wide: source is pinnable; narrow: no extra column or horizontal overflow', async ({page}) => {
  await page.setViewportSize({width:1600,height:900});
  await page.goto(harness+'?view=visual-layout');
  await page.getByRole('button',{name:'Pin source',exact:true}).click();
  await expect(page.getByRole('complementary',{name:'Source context'})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByRole('complementary',{name:'Source context'})).not.toBeVisible();
  expect(await page.locator('.visual-lesson').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
  await page.getByRole('button',{name:'View source'}).click();
  await expect(page.getByRole('dialog',{name:'Source context'})).toBeVisible();
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await expect(page.getByRole('button',{name:'View source'})).toBeFocused();
});

test('inline diagrams render in chat, expand, and let users switch and adjust math boards', async ({page}) => {
  await page.setViewportSize({width:1366,height:768});
  await page.goto(harness+'?view=inline-visual');
  await expect(page.getByText('The drawing:')).toBeVisible();
  await expect(page.getByText('It stays in the chat.')).toBeVisible();
  await expect(page.locator('.vl-inline .MafsView').first()).toBeVisible();
  const expand=page.getByRole('button',{name:'Expand diagram'});
  await expand.click();
  const pop=page.getByRole('dialog',{name:'Expanded diagram'});
  await expect(pop).toBeVisible();
  await pop.getByRole('button',{name:'JSXGraph'}).click();
  await expect(pop.locator('.vl-plot svg').first()).toBeVisible();
  await pop.getByRole('slider',{name:'Coefficient a'}).fill('2');
  await expect(pop.getByText('y = (2)x² + (0)x + (0)')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(expand).toBeFocused();
});

for (const [kind, label] of [['incline','Ramp at 30 degrees rising to the right with weight and normal forces shown'],['molecule','ethanol structural formula']] as const) {
  test(`draws ${kind} from vetted primitives`,async ({page})=>{
    await page.goto(harness+'?view=inline-visual&kind='+kind);
    const graphic=page.locator('.vl-inline').getByRole('img',{name:label});
    await expect(graphic).toBeVisible();
    if (kind === 'incline') await expect(graphic.locator('path,line').first()).toBeAttached();
  });
}


test('saved compiler reply with a plain fence renders a real diagram', async ({page})=>{
  await page.goto(harness+'?view=inline-visual&kind=reported');
  await expect(page.getByRole('img',{name:'Directed relationship diagram'})).toBeVisible();
  await expect(page.getByText('It stays in the chat.')).toBeVisible();
  await expect(page.locator('pre code').filter({hasText:'plethora-visual'})).toHaveCount(0);
});

for (const sample of [
  { kind: 'caffeine', name: 'caffeine', nitrogen: 4, oxygen: 2, bonds: 19 },
  { kind: 'molecule', name: 'ethanol', nitrogen: 0, oxygen: 1, bonds: 2 },
  { kind: 'water', name: 'water', nitrogen: 0, oxygen: 1, bonds: 0 },
  { kind: 'benzene', name: 'benzene', nitrogen: 0, oxygen: 0, bonds: 9 },
]) {
  test(`saved ${sample.name} illustration uses visible labels and explicit bonds`, async ({page}) => {
    await page.goto(harness + '?view=inline-visual&kind=' + sample.kind);
    const image = page.locator('.vl-inline').getByRole('img', {name: sample.name + ' structural formula'});
    await expect(image).toBeVisible();
    const graphic = await image.evaluate(async (node: HTMLImageElement) => {
      await node.decode();
      const svg = new DOMParser().parseFromString(decodeURIComponent(node.src.split(',')[1]), 'image/svg+xml');
      const labels = Array.from(svg.querySelectorAll('text tspan')).map(label => label.textContent?.trim());
      const unpositioned = Array.from(svg.querySelectorAll('text')).filter(label => !label.parentElement?.hasAttribute('transform')).length;
      // Rasterize the atom text alone, so colored bond ends cannot make this pass.
      svg.querySelectorAll('g[mask], defs, mask').forEach(element => element.remove());
      const atoms = new Image();
      atoms.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
      await atoms.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 400;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(atoms, 0, 0);
      let red = 0, blue = 0;
      const pixels = ctx.getImageData(0, 0, 400, 400).data;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] < 160) continue;
        if (pixels[i] > pixels[i+2] + 80) red++;
        if (pixels[i+2] > pixels[i] + 80) blue++;
      }
      const full = new DOMParser().parseFromString(decodeURIComponent(node.src.split(',')[1]), 'image/svg+xml');
      return {
        nitrogen: labels.filter(label => label === 'N').length,
        oxygen: labels.filter(label => label === 'O').length,
        bonds: full.querySelectorAll('line').length,
        rings: full.querySelectorAll('g[mask] circle').length,
        unpositioned, red, blue,
      };
    });
    expect(graphic).toMatchObject({nitrogen:sample.nitrogen, oxygen:sample.oxygen, bonds:sample.bonds, rings:0, unpositioned:0});
    if (sample.nitrogen) expect(graphic.blue).toBeGreaterThan(100);
    if (sample.oxygen) expect(graphic.red).toBeGreaterThan(100);
    if (sample.kind === 'caffeine') {
      await page.getByRole('button', {name:'Expand diagram'}).click();
      const expanded = page.getByRole('dialog', {name:'Expanded diagram'}).getByRole('img', {name:'caffeine structural formula'});
      await expect(expanded).toBeVisible();
      await expanded.evaluate((node: HTMLImageElement) => node.decode());
    }
  });
}
