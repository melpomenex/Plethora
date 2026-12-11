import { expect, test } from '@playwright/test';
test.use({launchOptions:{executablePath:process.env.PLETHORA_TEST_CHROMIUM}});
const host = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/';

for (const width of [360,1366]) {
  test('Document Q&A draws a verified compound at '+width+'px', async ({page}) => {
    await page.setViewportSize({width,height:760});
    const requests: string[]=[];
    await page.route(host+'**', async route => {
      const path=route.request().url().slice(host.length);
      requests.push(path);
      const headers={'access-control-allow-origin':'*'};
      if (path.startsWith('name/aspirin/')) return route.fulfill({json:{IdentifierList:{CID:[2244]}},headers});
      if (path.startsWith('cid/2244/property/Title,')) return route.fulfill({json:{PropertyTable:{Properties:[{CID:2244,Title:'Aspirin',MolecularFormula:'C9H8O4'}]}},headers});
      if (path.startsWith('cid/2244/property/SMILES/')) return route.fulfill({json:{PropertyTable:{Properties:[{CID:2244,SMILES:'CC(=O)OC1=CC=CC=C1C(=O)O'}]}},headers});
      return route.abort();
    });
    await page.goto('/src/visual/fixtures/document-qa.html?compound-structure');
    const fetch=page.getByRole('button',{name:'Look up structure'});
    await expect(fetch).toBeVisible();
    expect(requests).toEqual([]);
    await fetch.click();
    const img=page.getByRole('img',{name:'Aspirin structural formula'});
    await expect(img).toBeVisible();
    await expect.poll(()=>img.evaluate((node:HTMLImageElement)=>node.naturalWidth)).toBeGreaterThan(0);
    const src = await img.getAttribute('src');
    expect(src).toMatch(/^data:image\/svg\+xml/);
    const svg = decodeURIComponent(src!.slice(src!.indexOf(',') + 1));
    expect(svg).toContain('<svg');
    expect(svg).toMatch(/<(line|path|polygon)\b/);
    expect(svg).not.toMatch(/<script/i);
    const link=page.getByRole('link',{name:'PubChem CID 2244'});
    await expect(link).toHaveAttribute('href','https://pubchem.ncbi.nlm.nih.gov/compound/2244');
    await page.getByRole('button',{name:'Expand diagram'}).click();
    const expanded=page.getByRole('dialog',{name:'Expanded diagram'});
    await expect(expanded.getByRole('img',{name:'Aspirin structural formula'})).toBeVisible();
    const bounds=await expanded.boundingBox();
    expect(bounds?.x).toBeGreaterThanOrEqual(0);
    expect((bounds?.x ?? 0)+(bounds?.width ?? width)).toBeLessThanOrEqual(width);
    expect(requests).toHaveLength(3);
  });
}
