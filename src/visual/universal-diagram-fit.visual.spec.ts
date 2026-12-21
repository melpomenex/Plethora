import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

test.use({ launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

const simpleSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><rect width="640" height="400" fill="white"/><path d="M20 20 H620 V380 H20 Z" fill="none" stroke="black"/><text x="36" y="58">Left edge label</text></svg>';
const recordedDir = process.env.PLETHORA_REPLAY_M4_DIR;
const snapshots = process.env.PLETHORA_REPLAY_CAPTURE_DIR;
const examples = recordedDir
  ? readdirSync(recordedDir).filter(file => file.endsWith('.svg')).map(file => readFileSync(join(recordedDir, file), 'utf8')).flatMap(svg => {
    if (/supporting strands/i.test(svg)) return [{ id: 'pulley', svg }];
    if (/series and parallel/i.test(svg)) return [{ id: 'circuits', svg }];
    return [];
  })
  : [];
if (recordedDir && new Set(examples.map(e => e.id)).size !== 2) throw new Error('Expected both saved M4 diagrams.');

for (const { id, svg } of [{ id: 'viewbox-only', svg: simpleSvg }, ...examples]) {
  for (const width of [320, 390, 1366]) {
    test(id + ' stays in bounds inline and expanded at ' + width + 'px', async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.route('**/*', route => new URL(route.request().url()).origin === 'http://localhost:5199' ? route.continue() : route.abort());
      await page.goto('/src/visual/fixtures/document-qa.html');
      await expect.poll(() => page.evaluate(() => Boolean(window.qaHarness))).toBe(true);
      await page.evaluate(({ id, svg }) => window.qaHarness.replayDiagramAnswer({
        question: 'Explain ' + id,
        answer: 'Here is the diagram.\n\n```plethora-svg\n' + svg + '\n```',
      }), { id, svg });

      const diagram = page.locator('.uv-viewport svg');
      await expect(diagram).toBeVisible();
      // Measure both boxes in one browser frame: the chat may still be
      // smoothly scrolling to the newly replayed answer.
      const inline = await diagram.evaluate(svg => {
        const s = svg.getBoundingClientRect();
        const p = svg.closest('.uv-viewport')!.getBoundingClientRect();
        return { left: s.left - Math.max(0, p.left), right: Math.min(innerWidth, p.right) - s.right, top: s.top - p.top, bottom: p.bottom - s.bottom };
      });
      for (const [edge, space] of Object.entries(inline)) expect(space, 'inline ' + edge).toBeGreaterThanOrEqual(-0.5);
      if (snapshots && id !== 'viewbox-only') await page.locator('.uv-card').screenshot({ path: join(snapshots, id + '-inline-' + width + '.png') });

      await page.getByRole('button', { name: 'Expand', exact: true }).click();
      const dialog = page.getByRole('dialog');
      const expanded = dialog.locator('svg');
      await expect(expanded).toBeVisible();
      await expect.poll(() => dialog.locator('.uv-dialog-canvas').evaluate(canvas => {
        const svg = canvas.querySelector('svg');
        if (!svg) return Number.NEGATIVE_INFINITY;
        const s = svg.getBoundingClientRect();
        const p = canvas.getBoundingClientRect();
        if (!s.width || !s.height) return Number.NEGATIVE_INFINITY;
        return Math.min(s.left - p.left, p.right - s.right, s.top - p.top, p.bottom - s.bottom);
      }), { message: 'Expanded SVG fits before the user zooms or pans' }).toBeGreaterThanOrEqual(-0.5);
      if (snapshots && id !== 'viewbox-only') await dialog.screenshot({ path: join(snapshots, id + '-expanded-' + width + '.png') });
    });
  }
}

for (const { name, paint } of [
  { name: 'transparent', paint: '' },
  { name: 'authored-dark', paint: '<rect width="240" height="150" fill="#172554"/>' },
]) {
  test(name + ' SVG stays readable across app themes without altering its artwork', async ({ page }) => {
    await page.goto('/src/visual/fixtures/document-qa.html');
    await expect.poll(() => page.evaluate(() => Boolean(window.qaHarness))).toBe(true);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150">' +
      paint + '<path d="M20 80 H210" stroke="currentColor"/><text x="20" y="42" fill="' +
      (paint ? '#ffffff' : 'currentColor') + '" font-size="16">Diagram label</text></svg>';
    const setTheme = (theme: 'light' | 'dark') => page.evaluate((mode) => {
      document.documentElement.dataset.theme = mode;
    }, theme);
    await setTheme('light');
    await page.evaluate((markup) => window.qaHarness.replayDiagramAnswer({
      question: 'Explain the diagram',
      answer: 'Here is the diagram.\n\n```plethora-svg\n' + markup + '\n```',
    }), svg);
    const inline = page.locator('.uv-viewport .uv-raw-svg');
    await expect(inline.locator('svg text')).toHaveText('Diagram label');
    await expect(inline).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');

    await setTheme('dark');
    await expect(inline).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(inline.locator('text')).toHaveCSS('fill', paint ? 'rgb(255, 255, 255)' : 'rgb(15, 23, 42)');
    if (paint) await expect(inline.locator('rect')).toHaveCSS('fill', 'rgb(23, 37, 84)');

    await page.getByRole('button', { name: 'Expand', exact: true }).click();
    const dialog = page.getByRole('dialog');
    const expanded = dialog.locator('.uv-raw-svg');
    await expect(expanded).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(expanded.locator('text')).toHaveCSS('fill', paint ? 'rgb(255, 255, 255)' : 'rgb(15, 23, 42)');
    if (paint) await expect(expanded.locator('rect')).toHaveCSS('fill', 'rgb(23, 37, 84)');

    const downloadPromise = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Export SVG' }).click();
    const download = await downloadPromise;
    const saved = readFileSync((await download.path())!, 'utf8');
    expect(saved).toContain('stroke="currentColor"');
    expect(saved).not.toContain('background-color');
    if (paint) expect(saved).toContain('fill="#172554"');
    else expect(saved).not.toContain('<rect');

    await setTheme('light');
    await expect(expanded).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(inline).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  });
}

for (const touch of [false, true]) {
  test.describe(touch ? 'touch diagram preview' : 'desktop diagram preview', () => {
    test.use({ hasTouch: touch });
    test('centers, zooms, and dismisses only outside the preview', async ({ page, context }) => {
      const viewport = touch ? { width: 360, height: 520 } : { width: 1366, height: 768 };
      await page.setViewportSize(viewport);
      await page.goto('/src/visual/fixtures/document-qa.html');
      await expect.poll(() => page.evaluate(() => Boolean(window.qaHarness))).toBe(true);
      await page.evaluate((svg) => window.qaHarness.replayDiagramAnswer({
        question: 'Explain the diagram',
        answer: 'Here is the diagram.\n\n```plethora-svg\n' + svg + '\n```',
      }), simpleSvg);
      const expand = page.getByRole('button', { name: 'Expand', exact: true });
      const dialog = page.getByRole('dialog');
      await expand.click();
      await expect(dialog).toBeVisible();
      const bounds = (await dialog.boundingBox())!;
      expect(Math.abs(bounds.x + bounds.width / 2 - viewport.width / 2)).toBeLessThan(2);
      expect(Math.abs(bounds.y + bounds.height / 2 - viewport.height / 2)).toBeLessThan(2);
      expect(bounds.y).toBeGreaterThan(0);

      const canvas = dialog.locator('.uv-dialog-canvas');
      const box = (await canvas.boundingBox())!;
      const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      const scale = () => canvas.locator('.uv-dialog-figure').evaluate((figure) => {
        return new DOMMatrix(getComputedStyle(figure).transform).a;
      });

      if (touch) {
        const client = await context.newCDPSession(page);
        const fingers = (spread: number) => [
          { id: 1, x: center.x - spread, y: center.y },
          { id: 2, x: center.x + spread, y: center.y },
        ];
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(36) });
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(65) });
        await expect.poll(scale).toBeGreaterThan(1.4);
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(30) });
        await expect.poll(scale).toBeLessThan(1);
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(center.x, center.y);
        await page.mouse.wheel(0, -120);
        await expect.poll(scale).toBeGreaterThan(1.2);
        await page.mouse.wheel(0, 240);
        await expect.poll(scale).toBeLessThan(1.2);
      }
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: 'Reset' }).click();
      await expect.poll(scale).toBe(1);
      await page.mouse.click(center.x, center.y);
      await expect(dialog).toBeVisible();
      if (touch) await page.touchscreen.tap(3, 3);
      else await page.mouse.click(3, 3);
      await expect(dialog).toBeHidden();
      await expand.click();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    });
  });
}

for (const touch of [false, true]) {
  test.describe(touch ? '3D cue on touch' : '3D cue on desktop', () => {
    test.use({ hasTouch: touch, isMobile: touch, viewport: { width: touch ? 390 : 1100, height: 844 } });
    test('shows SVG inline and loads only the vetted 3D view on demand', async ({ page }) => {
      await page.route('**/*', route => new URL(route.request().url()).origin === 'http://localhost:5199' ? route.continue() : route.abort());
      await page.goto('/src/visual/fixtures/document-qa.html');
      await expect.poll(() => page.evaluate(() => Boolean(window.qaHarness))).toBe(true);
      await page.evaluate(svg => window.qaHarness.replayDiagramAnswer({
        question: 'Why does the cross product point up?',
        answer: [
          'First, the vectors sweep out an area.', '', '```plethora-svg show-me', svg, '```', '',
          'The normal sticks out of the plane.', '', '```plethora-3d', '{"template":"cross"}', '```', '',
          'The conclusion stays visible.',
        ].join('\n'),
      }), simpleSvg);

      const svg = page.locator('.uv-viewport svg');
      const cue = page.getByRole('button', { name: 'Show me', exact: true });
      const stage = page.locator('.uv-inline-spatial-stage canvas');
      await expect(svg).toBeVisible();
      await expect(cue).toBeVisible();
      await expect(stage).toHaveCount(0);
      if (touch) await cue.tap();
      else {
        await cue.hover();
        await expect(page.locator('.uv-show-me-label')).toBeVisible();
        await expect(stage).toHaveCount(0);
        await cue.press('Enter');
      }
      await expect(stage).toBeVisible();
      const slider = page.getByRole('slider', { name: 'Directed angle' });
      await expect(slider).toBeVisible();
      const initial = await slider.inputValue();
      await slider.press('ArrowRight');
      await expect(slider).not.toHaveValue(initial);
      const figure = page.locator('.uv-inline-spatial');
      await figure.getByRole('button', {name:'Expand',exact:true}).click();
      await expect(figure).toHaveAttribute('data-expanded','true');
      await page.keyboard.press('Escape');
      await expect(figure).toHaveAttribute('data-expanded','false');
      const labels = figure.getByRole('button',{name:'Labels',exact:true});
      await expect(labels).toHaveAttribute('aria-pressed','false');
      await expect(figure.locator('.tag')).toHaveCount(0);
      await labels.click();
      await expect(figure.locator('.tag').first()).toBeVisible();
      await labels.click();
      await expect(figure.locator('.tag')).toHaveCount(0);
      await labels.click();
      await expect(figure.locator('.tag').first()).toBeVisible();
      await expect(slider).not.toHaveValue(initial);
      await expect(svg).toBeVisible();
      await expect(page.getByText('The conclusion stays visible.')).toBeVisible();
      if (touch) await cue.tap();
      else await cue.press('Space');
      await expect(stage).toHaveCount(0);
      await expect(svg).toBeVisible();
    });
    test('renders a custom scene but never offers an invalid one', async ({ page }) => {
      await page.route('**/*', route => new URL(route.request().url()).origin === 'http://localhost:5199' ? route.continue() : route.abort());
      await page.goto('/src/visual/fixtures/document-qa.html');
      await expect.poll(() => page.evaluate(() => Boolean(window.qaHarness))).toBe(true);
      await page.evaluate(() => window.qaHarness.replayDiagramAnswer({
        question: 'Show how moving a sphere changes its depth',
        answer: [
          'Depth changes along the Z axis.', '```plethora-3d',
          JSON.stringify({ scene: { title: 'Depth comparison', duration: 2,
            controls: [{ key: 'depth', label: 'Depth', unit: '', min: -2, max: 2, initial: 0, step: 1 }],
            objects: [{ id: 'ball', kind: 'sphere', at: ['t', 0, 'depth'], radius: 0.4 },
              { id: 'reference', kind: 'box', size: [1, 1, 1], at: [0, 0, -2] }] }}),
          '```',
        ].join('\n'),
      }));
      const cue = page.getByRole('button', { name: 'Show me', exact: true });
      await expect(cue).toBeVisible();
      await cue.click();
      await expect(page.locator('.uv-inline-spatial-stage canvas')).toBeVisible();
      await expect(page.getByRole('slider', { name: 'Depth' })).toBeVisible();
      await expect(page.getByRole('slider', { name: 'Time' })).toBeVisible();
      const speed = page.getByRole('slider', { name: /Playback speed/ });
      await speed.press('Home');
      await expect(speed).toHaveValue('0.1');
      for (let i = 0; i < 4; i++) await speed.press('ArrowRight');
      await expect(speed).toHaveValue('0.5');
      await page.getByRole('button', { name: 'Play', exact: true }).click();
      await expect(page.getByRole('slider', { name: 'Time' })).not.toHaveValue('0');
      await cue.click();
      await expect(page.locator('.uv-inline-spatial-stage canvas')).toHaveCount(0);
      await page.evaluate(() => window.qaHarness.replayDiagramAnswer({
        question: 'Try a malformed scene',
        answer: 'The explanation is still visible.\n```plethora-3d\n{"scene":{"title":"Empty","objects":[]}}\n```',
      }));
      await expect(page.getByText('The explanation is still visible.')).toBeVisible();
      await expect(cue).toHaveCount(0);
    });
  });
}
