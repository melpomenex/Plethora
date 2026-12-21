import { compile, controls, duration, validate } from "./core.ts";
import { viewer, type Viewer } from "./render.ts";
import type { Scene } from "./types.ts";

type CaptureOptions = { size?: number; dark?: boolean; maxBytes?: number; signal?: AbortSignal; initialTime?: number; initialView?: "Front" | "Top" | "Side" };

export function samples(scene: Scene, initialTime?: number) {
  const t = duration(scene);
  if (t)
    return (initialTime === undefined ? [0, 0.25, 0.5, 1] : [initialTime/t,0,0.25,0.75]).map((f) => ({
      scene,
      time: t * f,
      view: "Auto",
      name: "t = " + +(t * f).toFixed(4) + " s",
    }));
  const c = controls(scene)[0];
  const result = ["Auto", "Iso", "Ortho", "Detail"].map((view) => ({
    scene,
    time: 0,
    view,
    name: view,
  }));
  if (c) {
    const value = scene.params[c.key] > (c.max + c.min) / 2 ? c.min : c.max;
    try {
      const changed = validate({ ...scene, params: { ...scene.params, [c.key]: value } });
      result[3] = {
        scene: changed,
        time: 0,
        view: "Auto",
        name: c.label + " = " + value + " " + c.unit,
      };
    } catch {
      /* Endpoint singularities keep the original detail view. */
    }
  }
  return result;
}

// PNG data URL limit includes its base64 envelope, matching provider.ts.
export function captureScene(
  input: Scene,
  { size = 1024, dark = false, maxBytes = 350000, signal, initialTime, initialView }: CaptureOptions = {}
): string {
  signal?.throwIfAborted();
  if (!Number.isFinite(size) || !Number.isFinite(maxBytes) || document.hidden)
    throw Error("Capture unavailable");
  const scene = validate(input);
  const side = Math.floor(Math.min(1536, Math.max(512, size)) / 2);
  const height = side - 54;
  const host = document.createElement("div");
  host.style.cssText =
    "position:fixed;top:0;left:0;width:" +
    side +
    "px;height:" +
    height +
    "px;opacity:0;pointer-events:none";
  host.setAttribute("aria-hidden", "true");
  const sheet = document.createElement("canvas");
  sheet.width = sheet.height = side * 2;
  const ctx = sheet.getContext("2d")!;
  ctx.fillStyle = dark ? "#162235" : "#e0e9f6";
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  ctx.font = "600 14px system-ui";
  ctx.fillStyle = dark ? "#eef6ff" : "#162235";
  const probe = document.createElement("canvas");
  probe.width = probe.height = 96;
  const alpha = probe.getContext("2d", { willReadFrequently: true })!;
  let v: Viewer | undefined;
  document.body.append(host);
  try {
    v = viewer(
      host,
      () => {},
      () => {},
      () => {}
    );
    for (const [i, sample] of samples(scene, initialTime).entries()) {
      signal?.throwIfAborted();
      const frame = compile(sample.scene, sample.time, signal);
      const hidden = scene.hidden ?? [];
      if (!frame.parts.some((p) => !hidden.includes(p.id) && p.opacity !== 0))
        throw Error("No visible geometry");
      if (sample.view === "Auto" && v.pose().ortho)
        v.restore({ ...v.pose(), ortho: false, zoom: 1 });
      const previous = v.stats.frames;
      v.update(
        frame,
        { axes: !!scene.axes, grid: scene.grid ?? false, dark, hidden, labels: true, clip: 1, explode: 0 },
        !i || sample.scene !== scene,
        sample.scene
      );
      if (i === 0 && initialView) v.fit(initialView);
      if (sample.view === "Iso") v.fit("Iso");
      if (sample.view === "Ortho") v.restore({ ...v.pose(), ortho: true, zoom: 0.8 });
      if (sample.view === "Detail") v.restore({ ...v.pose(), ortho: false, zoom: 1.45 });
      if (
        v.stats.frames === previous ||
        !v.stats.calls ||
        v.canvas.getContext("webgl2")?.isContextLost()
      )
        throw Error("Incomplete review render");
      alpha.clearRect(0, 0, 96, 96);
      alpha.drawImage(v.canvas, 0, 0, 96, 96);
      if (!alpha.getImageData(0, 0, 96, 96).data.some((n, k) => k % 4 === 3 && n > 12))
        throw Error("Empty review render");
      const x = (i % 2) * side,
        y = Math.floor(i / 2) * side;
      ctx.drawImage(v.composite(), x, y + 27, side, height);
      ctx.fillText(sample.name + " · r" + scene.revision, x + 10, y + 19, side - 20);
      const values = Object.entries(frame.values)
        .slice(0, 3)
        .map(([k, n]) => k + " " + (typeof n === "number" ? +n.toPrecision(4) : n));
      ctx.fillText(values.join("   ·   "), x + 10, y + side - 9, side - 20);
    }
    for (let width = side * 2; width >= 448; width = Math.floor(width * 0.8)) {
      signal?.throwIfAborted();
      const out = document.createElement("canvas");
      out.width = out.height = width;
      out.getContext("2d")!.drawImage(sheet, 0, 0, width, width);
      const url = out.toDataURL("image/png");
      if (url.startsWith("data:image/png;base64,") && url.length <= maxBytes) return url;
    }
    throw Error("Review image exceeds provider limit");
  } finally {
    v?.close();
    host.remove();
  }
}
