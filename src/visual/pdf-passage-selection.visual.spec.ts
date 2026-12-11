import { expect, test } from "@playwright/test";

test.use({ viewport:{width:1280,height:860}, launchOptions:{executablePath:process.env.PLETHORA_TEST_CHROMIUM} });
const fixture="/src/visual/entries/assistant-controls-harness.html?reader-selection&reader-pdf&passage-practice";

test("caption selection stays in its visual column and feeds the exact practice source",async({page})=>{
  await page.goto(fixture+"&mixed-pdf");
  const text=page.locator(".textLayer");
  const first = text.getByText("A quorum can intersect",{exact:true});
  const last = text.getByText("across two majorities.",{exact:true});
  await expect(first).toBeVisible();
  const a=(await first.boundingBox())!, b=(await last.boundingBox())!;
  // Drag backwards across wrapped text that shares baselines with another column.
  await page.mouse.move(b.x+b.width-0.25,b.y+b.height/2);
  await page.mouse.down();
  await page.mouse.move(a.x+0.25,a.y+a.height/2,{steps:15});
  await page.mouse.up();
  await page.mouse.click(a.x+12,a.y+a.height/2,{button:"right"});
  await page.getByRole("menuitem",{name:"Practice this passage"}).click();
  await page.getByRole("button",{name:"View source",exact:true}).click();
  const quote=page.getByRole("dialog",{name:"Source context"}).locator("blockquote");
  await expect(quote).toHaveText("A quorum can intersect across two majorities.");
});

test("the ChemMatters figure caption excludes surrounding columns and figure labels",async({page})=>{
  const file=process.env.PLETHORA_SELECTION_REGRESSION_PDF;
  test.skip(!file,"Optional local reproduction against the reported document.");
  // Exercise the native viewer's whole-file path; this fixture does not emulate
  // range transport scheduling for real multi-chunk documents.
  await page.addInitScript(() => localStorage.setItem("plethora.feature.nativePdfRangeSource","false"));
  await page.route("**/__fixture__/external-selection.pdf",route=>route.fulfill({path:file!,contentType:"application/pdf"}));
  await page.goto(fixture+"&external-pdf");
  const first=page.locator(".textLayer").getByText(/^Figure 1\. Caffeine and adenosine molecules/);
  const last=page.locator(".textLayer").getByText("making you alert instead of sleepy.",{exact:true});
  await first.scrollIntoViewIfNeeded();
  const a=(await first.boundingBox())!, b=(await last.boundingBox())!;
  await page.mouse.move(a.x+0.25,a.y+a.height/2);
  await page.mouse.down();
  await page.mouse.move(b.x+b.width-0.25,b.y+b.height/2,{steps:16});
  await page.mouse.up();
  await page.mouse.click(a.x+15,a.y+a.height/2,{button:"right"});
  await page.getByRole("menuitem",{name:"Practice this passage"}).click();
  await page.getByRole("button",{name:"View source",exact:true}).click();
  const quote=page.getByRole("dialog",{name:"Source context"}).locator("blockquote");
  await expect(quote).toHaveText(/^Figure 1\. Caffeine and adenosine molecules.*making you alert instead of sleepy\.$/s);
  await expect(quote).not.toContainText(/yerba mate|kola nuts|Nucleus|Brain cell with caffeine/i);
});
