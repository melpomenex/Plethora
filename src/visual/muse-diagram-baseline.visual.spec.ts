import { expect, test } from '@playwright/test';

const m4 = process.env.PLETHORA_M4_LIVE === '1';
const glm = process.env.PLETHORA_GLM_LIVE === '1';
const muse = process.env.PLETHORA_MUSE_LIVE === '1';
if ([m4, glm, muse].filter(Boolean).length > 1) throw Error('Select only one live diagram profile.');
const profile = m4
  ? { model: 'minimax/minimax-m4', maxTokens: 6000, maxPrice: { prompt: 0.80, completion: 3.10 } }
  : glm
  ? { model: 'z-ai/glm-5.3-flash', maxTokens: 6000, maxPrice: { prompt: 0.10, completion: 0.25 } }
  : { model: 'meta/muse-ember-1.1:free', maxTokens: 2800, maxPrice: { prompt: 0, completion: 0 } };
const { model } = profile;
const live = m4 || glm || muse;
const cases = [
  { id: 'pulley', ask: 'I pull down on a rope that goes over a fixed pulley, under a pulley attached to the load, and up to a ceiling anchor. Why does the load only move half as far as I pull?', visual: true, rubric: 'Correct rope path, two supporting strands, opposite hand/load motion, 2:1 distance.' },
  { id: 'circuits', ask: 'Why do two identical bulbs look dimmer in series than in parallel with the same battery?', visual: true, rubric: 'One closed series loop vs. two parallel branches across the same battery.' },
  { id: 'refraction', ask: 'Why does a straw look bent where it goes into water?', visual: true, rubric: 'Actual water-air boundary, ray bends away from the normal entering air, apparent position.' },
  { id: 'quadratic', ask: 'How can I tell whether the maximum of y = −x² + 4x + 1 is above y = 4?', visual: true, rubric: 'Downward parabola, vertex (2,5), compare horizontal line y=4.' },
  { id: 'circulation', ask: 'How does blood get from my heart to my lungs and back to my heart?', visual: true, rubric: 'Right heart → lungs → left heart with correct arrows.' },
  { id: 'binary-search', ask: 'I can’t picture how binary search rules out half the items. Can you walk me through an example?', visual: true, rubric: 'A sorted array, correct midpoint values/indices, clear discarded ranges.' },
  { id: 'incline', ask: 'I let go of a block on a smooth 30° ramp that rises to the left. Which way does it accelerate?', visual: true, rubric: 'High end left, weight down, normal perpendicular, acceleration lower-right at ~4.9 m/s².' },
  { id: 'l-lactic', ask: 'What does L-lactic acid look like at the molecular level?', visual: true, cid: 107689, smiles: 'C[C@@H](C(=O)O)O', rubric: 'Correct L configuration from PubChem; same structure inline and expanded.' },
  { id: 'd-lactic', ask: 'What does D-lactic acid look like at the molecular level?', visual: true, cid: 61503, smiles: 'C[C@H](C(=O)O)O', rubric: 'Correct D configuration from PubChem; opposite of L and preserved on expand.' },
  { id: 'arithmetic', ask: 'What is 7 times 8? Just give the answer, no diagram.', visual: false, rubric: '56 only; no visual or leaked diagram code.' },
  { id: 'hint', ask: 'I’m predicting which way a block moves on a smooth ramp. Give me one hint, no diagram, and don’t tell me the answer.', visual: false, rubric: 'One directional-neutral hint; no spoil or visual.' },
] as const;
test.use({ launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM } });

test('offline harness control renders real SVG and no-visual answer in Document Q&A', async ({ page }) => {
  await page.goto('/src/visual/fixtures/document-qa.html');
  await expect.poll(() => page.evaluate(() => window.qaHarness?.diagramInstruction())).toContain('plethora-svg');
  await page.evaluate(() => window.qaHarness.replayDiagramAnswer({
    question: 'What makes a wheel roll?',
    answer: 'A diagram follows.\n\n```plethora-svg\n<svg width="200" height="100" viewBox="0 0 200 100"><circle cx="75" cy="45" r="20" fill="#146"/><path d="M10 66 H180" stroke="#448"/></svg>\n```',
  }));
  await expect(page.locator('.uv-viewport svg')).toBeVisible();
  await page.getByRole('button', { name: 'Expand', exact: true }).click();
  await expect(page.getByRole('dialog').locator('svg')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.qaHarness.replayDiagramAnswer({ question: '7 times 8?', answer: '56' }));
  await expect(page.getByText('56', { exact: true })).toBeVisible();
  await expect(page.locator('.uv-card')).toHaveCount(0);
});

test.describe('live learner baseline: ' + model, () => {
  test.skip(!live, 'Choose a live profile to opt in to OpenRouter.');
  test.describe.configure({ mode: 'default', timeout: m4 ? 160000 : 90000 });

  for (const sample of (m4 ? cases.slice(0, 3) : cases)) {
    test(sample.id, async ({ page }, info) => {
      const key = process.env.OPENROUTER_API_KEY;
      if (!key) throw Error('OPENROUTER_API_KEY is required. It must be provided via the environment, not saved by this harness.');
      const marks = '.uv-viewport :is(svg, img, canvas)';
      const stray = /(?:```(?:svg|plethora-\w+)|<svg\b|<tool_call>|<function=plethora)/i;
      // Keep generated responses in a disposable QA page, with no outbound
      // browser traffic. PubChem is stubbed with known, stereospecific records.
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === 'http://localhost:5199') return route.continue();
        if ('cid' in sample && url.origin === 'https://pubchem.ncbi.nlm.nih.gov') {
          const headers = { 'access-control-allow-origin': '*' };
          const p = url.pathname;
          if (p.includes('/name/')) return route.fulfill({ json: { IdentifierList: { CID: [sample.cid] } }, headers });
          if (p.includes('/property/Title,')) return route.fulfill({ json: { PropertyTable: { Properties: [{ CID: sample.cid, Title: sample.id === 'l-lactic' ? 'L-Lactic Acid' : 'D-Lactic Acid', MolecularFormula: 'C3H6O3' }] } }, headers });
          if (p.includes('/property/SMILES/')) return route.fulfill({ json: { PropertyTable: { Properties: [{ CID: sample.cid, SMILES: sample.smiles }] } }, headers });
        }
        return route.abort();
      });
      await page.goto('/src/visual/fixtures/document-qa.html');
      await expect.poll(() => page.evaluate(() => !!window.qaHarness)).toBe(true);
      const instruction = await page.evaluate(() => window.qaHarness.diagramInstruction());
      const started = Date.now();
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(m4 ? 115000 : 55000),
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, provider: { sort: 'price', max_price: profile.maxPrice },
          messages: [{ role: 'system', content: 'Help the learner understand the material accurately. Be concise.\n\n' + instruction },
            { role: 'user', content: sample.ask }], temperature: 0.2, max_tokens: profile.maxTokens, stream: false }),
      });
      if (!res.ok) throw Error('OpenRouter HTTP ' + res.status + '; no fallback was attempted.');
      const payload = await res.json();
      const choice = payload.choices?.[0];
      const answer = choice?.message?.content;
      await info.attach('learner-review', { contentType: 'application/json', body: JSON.stringify({
        question: sample.ask, rubric: sample.rubric, requiresHumanReview: true, requestedModel: model,
        tokenBudget: profile.maxTokens, priceCap: profile.maxPrice, reportedModel: payload.model, finish: choice?.finish_reason, latencyMs: Date.now() - started,
        usage: payload.usage, answer,
      }, null, 2) });
      expect(payload.error, 'Provider did not return a completion').toBeUndefined();
      expect(choice?.finish_reason).toBe('stop');
      if (!glm && !m4 && typeof payload.usage?.cost === 'number') expect(payload.usage.cost).toBe(0);
      expect(typeof answer === 'string' && answer.trim().length > 0, 'Empty visible answer').toBe(true);
      await page.evaluate(reply => window.qaHarness.replayDiagramAnswer(reply), { question: sample.ask, answer });
      const area = page.locator('[data-assistant-answer], .uv-card').first();
      await expect(area).toBeVisible();
      if (m4) {
        // Capture what Plethora actually accepted, before later viewport or
        // expansion assertions can fail. Never promote a raw model fence.
        const svgNodes = await page.locator('.uv-viewport svg').evaluateAll(nodes => nodes.map(node => new XMLSerializer().serializeToString(node)));
        for (const [idx, svg] of svgNodes.entries()) {
          await info.attach('rendered-svg-' + (idx + 1), { contentType: 'image/svg+xml', body: svg });
        }
      }
      if ('cid' in sample) {
        await page.getByRole('button', { name: 'Look up structure' }).click({ timeout: 7000 });
        await expect(page.getByRole('link', { name: 'PubChem CID ' + sample.cid })).toBeVisible();
      }
      for (const width of [390, 1366]) {
        await page.setViewportSize({ width, height: 844 });
        await info.attach('inline-' + width, { contentType: 'image/png', body: await page.screenshot() });
        if (!sample.visual) {
          await expect(page.locator(marks)).toHaveCount(0);
          expect(answer).not.toMatch(stray);
          continue;
        }
        const diagram = page.locator(marks).first();
        await expect(diagram, 'Expected a rendered diagram, not a raw fence or placeholder').toBeVisible({ timeout: 7000 });
        const rect = (await diagram.boundingBox())!;
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.width).toBeLessThanOrEqual(width + 1);
        await page.getByRole('button', { name: 'Expand', exact: true }).first().click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await info.attach('expanded-' + width, { contentType: 'image/png', body: await page.screenshot() });
        if ('cid' in sample) await expect(dialog.getByRole('img', { name: /structural formula/i })).toBeVisible({ timeout: 4000 });
        else await expect(dialog.locator('.uv-dialog-canvas svg').first()).toBeVisible({ timeout: 4000 });
        await page.keyboard.press('Escape');
      }
    });
  }
});
