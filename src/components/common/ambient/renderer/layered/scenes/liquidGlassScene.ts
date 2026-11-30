import type { LayeredSceneDefinition } from "../layeredSceneTypes";

export const liquidGlassScene: LayeredSceneDefinition = {
  id: "liquid-glass-refraction",
  staticTimeSec: 2.5,
  layers: [
    {
      id: "iridescent-base",
      draw({ ctx, width, height }) {
        const g = ctx.createLinearGradient(0, 0, width, height);
        g.addColorStop(0, "#17172C");
        g.addColorStop(0.5, "#2B2D52");
        g.addColorStop(1, "#17172C");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      },
    },
    {
      id: "liquid-forms",
      draw({ ctx, width, height, timeSec }) {
        const blobs = [
          { cx: 0.28, cy: 0.32, r: 0.28, color: "rgba(131, 137, 217, 0.24)", sx: 0.25, sy: 0.18 },
          { cx: 0.72, cy: 0.65, r: 0.32, color: "rgba(205, 165, 233, 0.20)", sx: -0.2, sy: 0.22 },
          { cx: 0.52, cy: 0.45, r: 0.24, color: "rgba(169, 228, 245, 0.18)", sx: 0.16, sy: -0.24 },
        ];
        const minDim = Math.min(width, height);
        for (let i = 0; i < blobs.length; i++) {
          const b = blobs[i];
          const x = width * b.cx + Math.sin(timeSec * b.sx + i) * width * 0.06;
          const y = height * b.cy + Math.cos(timeSec * b.sy + i) * height * 0.06;
          const rad = minDim * b.r;
          const rg = ctx.createRadialGradient(x, y, rad * 0.1, x, y, rad);
          rg.addColorStop(0, b.color);
          rg.addColorStop(1, "rgba(23, 23, 44, 0)");
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(x, y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      },
    },
  ],
};
