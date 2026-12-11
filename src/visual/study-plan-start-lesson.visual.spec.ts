import { expect, test } from "@playwright/test";

test.use({launchOptions:process.env.PLETHORA_TEST_CHROMIUM ? {executablePath:process.env.PLETHORA_TEST_CHROMIUM} : undefined});
for (const [width,height] of [[390,844],[1366,768],[1920,1080]]) {
  test(`Start lesson uses the available dialog width at ${width}px`, async ({page})=>{
    await page.setViewportSize({width,height});
    await page.goto("/src/visual/entries/study-plans-mobile-harness.html?view=editor");
    await page.getByRole("button",{name:/^Start lesson for the selected/i}).click();
    const dialog=page.getByRole("dialog");
    const heading=dialog.getByRole("heading",{name:/cryptographic foundations/i});
    const draft=dialog.getByRole("textbox",{name:/reasoning/i});
    await expect(heading).toBeVisible();
    await expect(draft).toBeInViewport({ratio:1});
    const geometry=await dialog.evaluate(el=>{
      const frame=el.querySelector(".visual-lesson")!;
      const title=el.querySelector("h1")!;
      const lineHeight=parseFloat(getComputedStyle(title).lineHeight);
      return {
        panel:el.clientWidth, frame:frame.getBoundingClientRect().width,
        titleWidth:title.getBoundingClientRect().width, titleLines:title.getBoundingClientRect().height/lineHeight,
        scrollWidth:el.scrollWidth,
      };
    });
    expect(geometry.frame).toBeGreaterThanOrEqual(geometry.panel-2);
    expect(geometry.titleWidth).toBeGreaterThan(170);
    expect(geometry.titleLines).toBeLessThanOrEqual(width<500?5:3);
    expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.panel+1);
    await draft.fill("My reasoning fits in the lesson.");
    await expect(draft).toHaveValue("My reasoning fits in the lesson.");
  });
}

for (const entry of ["editor", "plan-home"]) {
  test(`published topic starts a lesson from ${entry} without opening a draft`, async ({page}) => {
    await page.setViewportSize({width:1366,height:768});
    await page.goto("/src/visual/entries/study-plans-mobile-harness.html?published&view="+entry);
    const label = entry === "editor" ? "Start lesson for the selected topic" : "Start lesson";
    await page.getByRole("button",{name:label,exact:true}).click();
    await expect(page.getByRole("dialog").getByRole("heading",{name:/cryptographic foundations 1:/i})).toBeVisible();
    await expect(page.getByRole("dialog").getByRole("textbox",{name:/reasoning/i})).toBeEditable();
    await expect(page.getByRole("button",{name:"Review & Publish"})).toHaveCount(0);
  });
}


test("lesson captures and restores focus, with the source drawer taking Escape and Back first", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto("/src/visual/entries/study-plans-mobile-harness.html?view=editor&adaptive-study&adaptive-library");
  await page.getByRole("button",{name:"List",exact:true}).click();
  await page.getByText("Normal force and force components",{exact:true}).first().click();
  const start = page.getByRole("button",{name:/^Start lesson for the selected/i});
  await start.click();
  const lesson = page.getByRole("dialog",{name:/normal force and force components/i});
  const source = lesson.getByRole("button",{name:"View source"});
  await expect.poll(() => lesson.evaluate(el => el.contains(document.activeElement))).toBe(true);
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Tab");
    await expect.poll(() => lesson.evaluate(el => el.contains(document.activeElement))).toBe(true);
  }

  await source.click();
  const drawer = page.getByRole("dialog",{name:"Source context"});
  await expect(drawer.getByRole("button",{name:"Close"})).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(source).toBeFocused();
  await expect(lesson).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(lesson).toBeHidden();
  await expect(start).toBeFocused();

  await start.click();
  await source.click();
  // Invoke the same overlay dispatcher consumed by native Android Back.
  const back = () => page.evaluate(async () => {
    const path = "/src/lib/overlayStack.ts";
    return (await import(path)).requestOverlayBack();
  });
  expect(await back()).toBe(true);
  await expect(drawer).toBeHidden();
  await expect(source).toBeFocused();
  await expect(lesson).toBeVisible();
  expect(await back()).toBe(true);
  await expect(lesson).toBeHidden();
  await expect(start).toBeFocused();
});
