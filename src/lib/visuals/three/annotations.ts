import type { Camera, Vector3 } from "three";
import { place, type Rect } from "./composition.ts";

export const MAX_VISIBLE_LABELS = 6;

export function annotations(host: HTMLElement, select: (id: string) => void) {
  const measure = document.createElement("canvas").getContext("2d")!;
  const font = "600 12px system-ui, sans-serif";
  measure.font = font;
  const nodes = new Map<
    string,
    { node: HTMLElement; line: HTMLElement; previous?: number; text?: string; width?: number }
  >();
  const paint: Array<(ctx: CanvasRenderingContext2D) => void> = [];
  function layout(
    rawLabels: { id: string; pos: Vector3; start?: Vector3; label: string; color: string }[],
    camera: Camera,
    dark: boolean,
    silhouette?: Rect
  ) {
    // Apply the quota after projection so offscreen anchors cannot starve visible ones.
    const labels = [];
    for (const label of rawLabels) {
      const tip = label.pos.clone().project(camera);
      if (Math.abs(tip.z) <= 1 && Math.abs(tip.x) <= 0.98 && Math.abs(tip.y) <= 0.98)
        labels.push({ ...label, tip });
      if (labels.length === MAX_VISIBLE_LABELS) break;
    }
    const w = host.clientWidth,
      h = host.clientHeight;
    const inset = host.classList.contains("webgl") ? (w < 490 ? 84 : 59) : 12;
    const used: Rect[] = [];
    // Reserve projected arrow tips and shafts before placing any text.
    for (const { tip, start } of labels) {
      const origin = start?.clone().project(camera);
      for (const k of origin ? [0, 0.2, 0.45, 0.7] : [0]) {
        const q = origin ? tip.clone().lerp(origin, k) : tip;
        used.push({
          left: ((1 + q.x) * w) / 2 - 6,
          top: ((1 - q.y) * h) / 2 - 6,
          width: 12,
          height: 12,
        });
      }
    }
    const reserved = used.length;
    const foreground = dark ? "#f6faff" : "#152439",
      background = dark ? "#202e45" : "#ffffff";
    paint.length = 0;
    for (const [id, pair] of nodes)
      if (!labels.some((l) => l.id === id)) {
        pair.line.remove();
        pair.node.remove();
        nodes.delete(id);
      }
    for (const { id, tip: p, label, color } of labels) {
      let pair = nodes.get(id);
      if (!pair) {
        const node = document.createElement("span"),
          line = document.createElement("span");
        node.className = "tag";
        node.style.cssText =
          "position:absolute;z-index:1;box-sizing:border-box;height:23px;padding:0 6px;border:0;border-left:3px solid;transform:none;border-radius:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:auto;cursor:pointer;box-shadow:0 1px 4px #15243933";
        node.style.font = font;
        node.style.lineHeight = "23px";
        node.onclick = () => select(id);
        line.style.cssText =
          "position:absolute;pointer-events:none;transform-origin:0 0;height:1.25px;opacity:0.85";
        host.append(line, node);
        pair = { node, line };
        nodes.set(id, pair);
      }
      const { line, node } = pair;
      const x = ((1 + p.x) * w) / 2,
        y = ((1 - p.y) * h) / 2;
      if (label !== pair.text) {
        pair.text = label;
        pair.width = Math.ceil(measure.measureText(label).width) + 18;
        node.title = node.textContent = label;
      }
      const width = Math.min(pair.width!, Math.floor(w * 0.42));
      const box = place(x, y, w, h, width, used, pair.previous, inset, silhouette);
      node.style.visibility = line.style.visibility = box ? "visible" : "hidden";
      if (!box) continue;
      pair.previous = box.index;
      const { left, top, height } = box;
      const dx = Math.max(left, Math.min(left + width, x)) - x,
        dy = Math.max(top, Math.min(top + height, y)) - y;
      Object.assign(line.style, {
        background: color,
        left: x + "px",
        top: y + "px",
        width: Math.hypot(dx, dy) + "px",
        transform: "rotate(" + Math.atan2(dy, dx) + "rad)",
      });
      Object.assign(node.style, {
        left: left + "px",
        top: top + "px",
        width: width + "px",
        background,
        color: foreground,
        borderLeftColor: color,
      });
      paint.push((ctx) => {
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + dx, y + dy);
        ctx.stroke();
        ctx.fillStyle = background;
        ctx.fillRect(left, top, width, height);
        ctx.fillStyle = color;
        ctx.fillRect(left, top, 3, height);
        ctx.fillStyle = foreground;
        ctx.font = font;
        ctx.textBaseline = "middle";
        ctx.fillText(label, left + 9, top + 11.5, width - 14);
      });
    }
    return used.length - reserved;
  }
  return {
    layout,
    paint: (ctx: CanvasRenderingContext2D) => paint.forEach((f) => f(ctx)),
    close: () => {
      for (const { line, node } of nodes.values()) {
        line.remove();
        node.remove();
      }
      nodes.clear();
      paint.length = 0;
    },
  };
}
