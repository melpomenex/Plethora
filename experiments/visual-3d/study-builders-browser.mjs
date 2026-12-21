import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";

const server = await createServer({
  configFile: join(import.meta.dirname, "vite.config.ts"),
  server: { port: 5292, hmr: false, watch: null },
  logLevel: "error",
});
let browser;
try {
  await server.listen();
  const origin = server.resolvedUrls.local[0];
  browser = await chromium.launch({
    executablePath: process.env.PLETHORA_TEST_CHROMIUM || "/usr/bin/chromium",
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1080 } });
  const external = [],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (r) => {
    if (r.request().url().startsWith(origin)) return r.continue();
    external.push(r.request().url());
    return r.abort();
  });
  await page.goto(origin);
  const prompt = page.getByLabel("Prompt", { exact: true });
  const out = process.argv[2];
  if (out) await mkdir(out, { recursive: true });
  const cases = [
    [
      "chiral",
      "I don’t get chirality. Could I spin a carbon bonded to H, F, Cl and Br until it matches its mirror image?",
      "Mirror-image molecules",
    ],
    [
      "chiral-iodine",
      "Can I rotate an enantiomer with a carbon attached to hydrogen, chlorine, bromine and iodine to match its mirror image?",
      "Mirror-image molecules",
    ],
    [
      "tunneling",
      "If a quantum particle has less energy than a finite barrier, can I see what happens to it by varying barrier width?",
      "Quantum tunneling: probability density",
    ],
    [
      "octree",
      "When my octree refines the cell containing a point, do the other seven split too? I want to see which branch changes.",
      "Octree subdivision",
    ],
    [
      "seasons",
      "My friend in Canada had snow while it was summer in Australia. Is the Earth closer to the Sun in their summer?",
      "Axial tilt and seasons",
    ],
    [
      "optics",
      "My flashlight is underwater and pointed upward at a shallow angle. Why can I see the beam reflect instead of escaping? Can I vary its angle?",
      "Total internal reflection",
    ],
    [
      "wire",
      "If I look down at a vertical wire with current flowing down through it, which way do its magnetic field lines run?",
      "Magnetic field of a wire",
    ],
  ];
  const baseline = process.env.PLETHORA_LUNA_BASELINE;
  if (out && baseline) {
    for (const id of ["chirality", "tunneling"]) {
      await page
        .getByLabel("Import JSON", { exact: true })
        .setInputFiles(join(baseline, id + "-contract.json"));
      await page.locator(".stage canvas").first().waitFor();
      await page
        .locator(".stage")
        .first()
        .screenshot({ path: join(out, "prior-" + id + ".png") });
    }
  }
  for (const [id, question, title] of cases) {
    await prompt.fill(question);
    await page.getByRole("button", { name: "Generate", exact: true }).click();
    const heading=page.getByRole("heading", {name:title,exact:true});
    try { await heading.waitFor({timeout:7000}); }
    catch(e){
      console.error(id,errors,(await page.locator("body").innerText()).split("\n").filter(l=>/unsupported|construction|scene|model call|budget|verification|interrupted/i.test(l)).slice(-15));
      throw e;
    }
    await page.getByRole("region", { name: "Study answer" }).waitFor();
    const stage = page.locator(".stage").first();
    await stage.locator("canvas").first().waitFor();
    if (id === "chiral-iodine") await stage.getByRole("list", { name: "Atom color key" }).getByText("I", { exact: true }).waitFor();
    assert.ok(
      await stage
        .locator("canvas")
        .first()
        .evaluate((c) => !!c.getContext("webgl2")),
      "Expected actual WebGL2"
    );
    if (out) await stage.screenshot({ path: join(out, id + ".png") });
    if (id === "optics") {
      const before = await stage.screenshot();
      assert.equal(await stage.getByText("Transmitted", { exact: true }).count(), 0);
      await page.getByLabel("Incidence value", { exact: true }).fill("30");
      await page.getByLabel("Incidence value", { exact: true }).press("Tab");
      await stage.getByText("Transmitted", { exact: true }).waitFor();
      const after = await stage.screenshot({
        path: out ? join(out, "optics-below-critical.png") : undefined,
      });
      assert.notDeepEqual(before, after);
    }
    if (id === "seasons")
      assert.equal(await page.getByLabel("Time", { exact: true }).inputValue(), "6");
    if (id === "chiral") {
      assert.equal(
        await stage.getByRole("list", { name: "Atom color key" }).getByRole("listitem").count(),
        5
      );
      await page.getByLabel("Left roll value", { exact: true }).waitFor();
      const before = await stage.screenshot();
      await page.getByLabel("Left turn value", { exact: true }).fill("90");
      await page.getByLabel("Left turn value", { exact: true }).press("Tab");
      const after = await stage.screenshot({
        path: out ? join(out, "chiral-rotated.png") : undefined,
      });
      assert.notDeepEqual(before, after);
    }
    if (id === "tunneling") {
      const before = await stage.screenshot();
      await page.getByLabel("Barrier width value", { exact: true }).fill("2");
      await page.getByLabel("Barrier width value", { exact: true }).press("Tab");
      const after = await stage.screenshot({
        path: out ? join(out, "tunneling-wide.png") : undefined,
      });
      assert.notDeepEqual(before, after);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [id, question, title] of cases.filter(
    ([id]) => id === "chiral" || id === "tunneling"
  )) {
    await prompt.fill(question);
    await page.getByRole("button", { name: "Generate", exact: true }).click();
    const heading=page.getByRole("heading", {name:title,exact:true});
    try { await heading.waitFor({timeout:7000}); }
    catch(e){
      console.error(id,errors,(await page.locator("body").innerText()).split("\n").filter(l=>/unsupported|construction|scene|model call|budget|verification|interrupted/i.test(l)).slice(-15));
      throw e;
    }
    const stage = page.locator(".stage").first();
    await stage.locator("canvas").first().waitFor();
    const bounds = await stage.boundingBox();
    assert.ok(
      bounds && bounds.x >= -1 && bounds.x + bounds.width <= 391,
      "Narrow scene fits without horizontal overflow"
    );
    if (out) await stage.screenshot({ path: join(out, id + "-narrow.png") });
  }
  if (process.env.PLETHORA_LUNA_PROBE) {
    const questions = JSON.parse(await readFile(process.env.PLETHORA_LUNA_PROBE, "utf8"));
    const replay = await page.evaluate(
      async ({ base, questions }) => {
        const { vettedStudy } = await import(base + "studyBuilders.ts");
        return questions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          result: vettedStudy(q.prompt) ?? null,
        }));
      },
      { base: origin, questions }
    );
    if (out) await writeFile(join(out, "vetted-replay.json"), JSON.stringify(replay, null, 2));
  }
  const checks = await page.evaluate(
    async ({ base, root }) => {
      const { enantiomerScene, tunnelingScene, studyPlan } = await import(
        base + "studyBuilders.ts"
      );
      const { compile, validate } = await import("/@fs/" + root + "/src/lib/visuals/three/core.ts");
      const chir = validate(enantiomerScene(["F", "Cl", "Br"]));
      const get = (f, id) => f.parts.find((p) => p.id === id);
      const f0 = compile(chir),
        f1 = compile({
          ...chir,
          params: { ...chir.params, LeftYaw: 90, LeftPitch: 31, LeftRoll: 20 },
        });
      const at = (f, id) => get(f, id).at;
      const sub = (a, b) => a.map((x, i) => x - b[i]);
      const determinant = (a, b, c) =>
        a[0] * (b[1] * c[2] - b[2] * c[1]) -
        a[1] * (b[0] * c[2] - b[2] * c[0]) +
        a[2] * (b[0] * c[1] - b[1] * c[0]);
      const handed = (f, side) => {
        const h = at(f, side + "H");
        return determinant(...["F", "Cl", "Br"].map((s) => sub(at(f, side + s), h)));
      };
      const L = handed(f0, "Left"),
        R = handed(f0, "Right");
      const wireDown = studyPlan(
        "Looking from above, the magnetic field around a wire with downward current?"
      );
      const t = validate(tunnelingScene());
      const frames = [0.4, 1.1, 2.4].map((width) => compile({ ...t, params: { width } }));
      const pts = (f, id) => get(f, id).points;
      const continuity = frames.every((f) =>
        [
          sub(pts(f, "incoming").at(-1), pts(f, "inside")[0]),
          sub(pts(f, "inside").at(-1), pts(f, "outgoing")[0]),
        ].every((d) => Math.hypot(...d) < 1e-7)
      );
      const rightFixed = f0.parts
        .filter((p) => p.id.startsWith("Right"))
        .every((p) => JSON.stringify(get(f1, p.id)) === JSON.stringify(p));
      const small = pts(frames[0], "outgoing")[0][1],
        large = pts(frames[2], "outgoing")[0][1];
      return {
        fixedPivot: Math.hypot(...sub(at(f0, "LeftC"), at(f1, "LeftC"))) < 1e-9,
        ligandMoved: Math.hypot(...sub(at(f0, "LeftF"), at(f1, "LeftF"))) > 0.5,
        rightFixed,
        reflectionAndRotation:
          Math.abs(L + R) < 1e-9 && Math.abs(L - handed(f1, "Left")) < 1e-9 && Math.abs(L) > 1,
        bonded: JSON.stringify(get(f1, "LeftBondH").end) === JSON.stringify(at(f1, "LeftH")),
        continuity,
        nonzeroReducedTransmission: small > large && large > 0,
        wireDown: wireDown?.downward === true,
        safeFallback: [
          "No diagrams: why does a quantum particle tunnel?",
          "Compare quantum tunneling with scanning tunneling microscopy.",
          "Derive the transmission coefficient of a double barrier.",
          "Show the magnetic field around two wires.",
          "What is the difference between a hypothesis and a theory?",
          "Can I use a quadtree instead of an octree?",
          "Show a phenyl and methyl amino acid with two stereocenters.",
          "Can I place four mutually perpendicular arrows in 3D?",
        ].every((q) => !studyPlan(q)),
      };
    },
    { base: origin, root: join(import.meta.dirname, "../..") }
  );
  for (const [k, v] of Object.entries(checks)) assert.ok(v, k);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(JSON.stringify({ webglCases: cases.length, checks, modelCalls: 0 }));
} finally {
  await browser?.close();
  await server.close();
}
