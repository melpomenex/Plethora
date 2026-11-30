import type { LayeredSceneDefinition } from "../layeredSceneTypes";

export const obsidianScene: LayeredSceneDefinition = {
  id: "obsidian-marble",
  staticTimeSec: 1.5,
  layers: [
    {
      id: "black-marble",
      draw({ ctx, width, height }) {
        const g = ctx.createLinearGradient(0, 0, width, height);
        g.addColorStop(0, "#090909");
        g.addColorStop(0.5, "#151412");
        g.addColorStop(1, "#090909");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      },
    },
    {
      id: "champagne-gold-veins",
      draw({ ctx, width, height, timeSec }) {
        const shimmer = 0.12 + 0.06 * Math.sin(timeSec * 0.35);
        ctx.strokeStyle = `rgba(198, 166, 107, ${shimmer.toFixed(3)})`;
        ctx.lineWidth = 1.3;
        for (let v = 0; v < 4; v++) {
          ctx.beginPath();
          const y0 = height * (0.2 + v * 0.22);
          ctx.moveTo(0, y0);
          ctx.bezierCurveTo(
            width * 0.33,
            y0 - 40 + v * 15,
            width * 0.66,
            y0 + 50 - v * 12,
            width,
            y0 - 20
          );
          ctx.stroke();
        }
      },
    },
  ],
};
