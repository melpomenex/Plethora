import { chromium } from "playwright";
import { createServer } from "vite";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const server = await createServer({
  configFile: join(import.meta.dirname, "vite.config.ts"),
  server: { port: 5279, hmr: false, watch: null },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.PLETHORA_TEST_CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
try {
  const page = await browser.newPage();
  const url = server.resolvedUrls.local[0];
  await page.route("**/*", (r) =>
    r.request().isNavigationRequest()
      ? r.fulfill({ body: "<!doctype html><body>PRIVATE TEXT</body>", contentType: "text/html" })
      : r.request().url().startsWith(url)
        ? r.continue()
        : r.abort()
  );
  await page.goto(url);
  const result = await page.evaluate(
    async (base) => {
      const { captureScene, samples } = await import(base + "capture.ts");
      const { template, compile } = await import(base + "core.ts");
      const { viewer } = await import(base + "render.ts");
      const motion = template("spring"),
        scene = template("cross");
      const labels = compile(scene).parts.flatMap((p) => (p.label ? [p.label] : []));
      const painted = [];
      const fill = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (...args) {
        painted.push(args[0]);
        return fill.apply(this, args);
      };
      const image = captureScene(scene);
      const animation = captureScene(motion, { dark: true });
      CanvasRenderingContext2D.prototype.fillText = fill;
      let rejected = false;
      try {
        captureScene(scene, { maxBytes: 32 });
      } catch {
        rejected = true;
      }
      const host = document.createElement("div");
      host.style.cssText = "width:320px;height:240px;position:relative";
      document.body.append(host);
      let lost = false;
      const v = viewer(
        host,
        () => {},
        () => {
          lost = true;
        },
        () => {}
      );
      const opts = { grid: false, axes: false, labels: true, dark: false, clip: 1, hidden: [] };
      v.update(compile(scene), opts, true, scene);
      v.fit("Side");
      const before = v.pose();
      v.update(compile(motion), opts, false, motion);
      const stable = JSON.stringify(before) === JSON.stringify(v.pose());
      const annotated = v.composite().toDataURL();
      v.update(compile(motion), { ...opts, labels: false }, false, motion);
      const plain = v.composite().toDataURL();
      v.canvas.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext();
      await new Promise((r) => setTimeout(r, 100));
      v.close();
      host.remove();
      return {
        image,
        animation,
        stable,
        lost,
        annotated: annotated !== plain,
        labels,
        painted,
        rejected,
        times: samples(motion).map((s) => s.time),
        leaks: document.body.childElementCount,
      };
    },
    "/@fs/" + join(import.meta.dirname, "../../src/lib/visuals/three") + "/"
  );
  assert.ok(result.stable && result.lost && result.rejected && result.annotated);
  assert.equal(result.leaks, 0);
  assert.equal(new Set(result.times).size, 4);
  assert.ok(result.labels.length > 0 && result.labels.every((l) => result.painted.includes(l)));
  assert.ok(!result.painted.some((l) => l.includes("PRIVATE")));
  for (const name of ["image", "animation"]) {
    assert.ok(result[name].length <= 350000);
    if (process.argv[2] && process.argv[2] !== "--stress")
      writeFileSync(
        join(process.argv[2], name + ".png"),
        Buffer.from(result[name].split(",")[1], "base64")
      );
  }
  if (process.argv.includes("--stress")) {
    const cdp = await page.context().newCDPSession(page);
    const heaps = [];
    for (let run = 0; run < 5; run++) {
      await page.evaluate(
        async (base) => {
          const { captureScene } = await import(base + "capture.ts");
          const { template } = await import(base + "core.ts");
          for (let i = 0; i < 4; i++) {
            captureScene(template(i % 2 ? "cross" : "spring"), { size: 512 });
            if (document.body.childElementCount) throw Error("Residual capture DOM");
            await new Promise((r) => requestAnimationFrame(r));
          }
        },
        "/@fs/" + join(import.meta.dirname, "../../src/lib/visuals/three") + "/"
      );
      await cdp.send("HeapProfiler.collectGarbage");
      heaps.push((await cdp.send("Runtime.getHeapUsage")).usedSize);
    }
    console.log("20 captures · JS heap after collection", heaps);
  }
  console.log("Capture passed", result.labels, result.times);
} finally {
  await browser.close();
  await server.close();
}
