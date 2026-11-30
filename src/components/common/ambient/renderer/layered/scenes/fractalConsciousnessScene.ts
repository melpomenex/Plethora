import type { LayeredSceneDefinition } from "../layeredSceneTypes";

export const fractalConsciousnessScene: LayeredSceneDefinition = {
  id: "fractal-consciousness",
  staticTimeSec: 3.6,
  layers: [
    {
      id: "fractal-backdrop",
      draw({ ctx, width, height }) {
        const g = ctx.createRadialGradient(
          width * 0.5,
          height * 0.5,
          10,
          width * 0.5,
          height * 0.5,
          Math.max(width, height) * 0.65
        );
        g.addColorStop(0, "#381B68");
        g.addColorStop(0.55, "#170C2D");
        g.addColorStop(1, "#0E061D");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      },
    },
    {
      id: "recursive-sacred-fractal",
      draw({ ctx, width, height, timeSec }) {
        const cx = width * 0.5;
        const cy = height * 0.5;
        const baseR = Math.min(width, height) * 0.26;
        const colors = ["#E74799", "#F6BA53", "#4DE2BE", "#6638AC"];
        const drawBranch = (x: number, y: number, r: number, depth: number, rot: number) => {
          if (depth <= 0 || r < 4) return;
          ctx.strokeStyle = colors[depth % colors.length];
          ctx.globalAlpha = 0.14 + depth * 0.04;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.stroke();
          const branches = 3;
          for (let i = 0; i < branches; i++) {
            const ang = rot + (i * Math.PI * 2) / branches;
            drawBranch(
              x + Math.cos(ang) * r * 0.52,
              y + Math.sin(ang) * r * 0.52,
              r * 0.48,
              depth - 1,
              -rot * 1.15
            );
          }
        };
        drawBranch(cx, cy, baseR, 4, timeSec * 0.14);
        ctx.globalAlpha = 1;
      },
    },
  ],
};
