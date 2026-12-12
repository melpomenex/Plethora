import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

test.use({ launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM } });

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
