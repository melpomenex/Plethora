import { expect, test, type Page } from '@playwright/test';

test.use({ launchOptions: { executablePath: process.env.PLETHORA_TEST_CHROMIUM } });

async function openPractice(page: Page) {
  const pdf = page.locator('.textLayer');
  const first = pdf.getByText('A quorum can intersect', {exact: true});
  const last = pdf.getByText('across two majorities.', {exact: true});
  await expect(first).toBeVisible({timeout:15000});
  const start = (await first.boundingBox())!;
  const end = (await last.boundingBox())!;
  await page.mouse.move(start.x + 1,start.y + start.height/2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width - 1,end.y + end.height/2,{steps:12});
  await page.mouse.up();
  await page.mouse.click(start.x + 16,start.y + start.height/2,{button:'right'});
  await page.getByRole('menuitem',{name:'Practice this passage'}).click();
  const dialog = page.getByRole('dialog',{name:'Practice this passage'});
  await expect(dialog).toBeVisible();
  return dialog;
}

test('PDF practice closes on backdrop click and Escape without advancing the reader', async ({page})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width:1366,height:820});
  await page.goto('/src/visual/entries/assistant-controls-harness.html?reader-selection&reader-pdf&passage-practice');
  const pageDisplay=page.getByRole('spinbutton',{name:'Go to page'});
  let dialog=await openPractice(page);
  const bounds=(await dialog.boundingBox())!;
  const inside={x:bounds.x + 100,y:bounds.y + bounds.height - 30};
  const outside={x:4,y:4};
  await page.mouse.click(inside.x,inside.y);
  await expect(dialog).toBeVisible();
  await page.mouse.move(inside.x,inside.y);
  await page.mouse.down();
  await page.mouse.move(outside.x,outside.y,{steps:12});
  await page.mouse.up();
  await expect(dialog).toBeVisible();

  await page.mouse.click(outside.x,outside.y);
  await expect(dialog).toHaveCount(0);
  await expect(pageDisplay).toHaveValue('1');

  dialog=await openPractice(page);
  await dialog.getByRole('button',{name:'View source',exact:true}).click();
  const source=page.getByRole('dialog',{name:'Source context'});
  await expect(source).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(source).not.toBeVisible();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button',{name:'View source',exact:true})).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(pageDisplay).toHaveValue('1');
});
