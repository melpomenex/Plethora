import { createSeededRng, type LayeredSceneDefinition } from "../layeredSceneTypes";

export const eventHorizonScene: LayeredSceneDefinition = {
  id: "event-horizon-cosmos",
  staticTimeSec: 4.5,
  layers: [
    {
      id: "deep-space-nebula",
      draw({ ctx, width, height, timeSec }) {
        ctx.fillStyle = "#080813";
        ctx.fillRect(0, 0, width, height);

        const neb = ctx.createRadialGradient(
          width * (0.52 + Math.sin(timeSec * 0.08) * 0.04),
          height * 0.46,
          width * 0.04,
          width * 0.5,
          height * 0.48,
          width * 0.55
        );
        neb.addColorStop(0, "rgba(192, 91, 146, 0.22)");
        neb.addColorStop(0.45, "rgba(98, 60, 145, 0.16)");
        neb.addColorStop(1, "rgba(8, 8, 19, 0)");
        ctx.fillStyle = neb;
        ctx.fillRect(0, 0, width, height);
      },
    },
    {
      id: "starfield-and-orbit",
      draw({ ctx, width, height, timeSec, density }) {
        const rng = createSeededRng(2001);
        const count = Math.round(90 * density);
        for (let i = 0; i < count; i++) {
          const depth = 0.2 + rng() * 0.8;
          const x = (rng() * width - timeSec * 4 * depth + width * 10) % width;
          const y = rng() * height;
          const twinkle = 0.45 + 0.45 * Math.sin(timeSec * 1.4 + i);
          ctx.fillStyle = `rgba(244, 189, 133, ${(twinkle * depth).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(x, y, 0.7 + depth * 1.1, 0, Math.PI * 2);
          ctx.fill();
        }

        // Gravitational lensing ring / black hole horizon
        const cx = width * 0.5;
        const cy = height * 0.48;
        const r = Math.min(width, height) * 0.12;
        ctx.strokeStyle = "rgba(244, 189, 133, 0.35)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * 1.9, r * 0.55, -0.2, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "#04040A";
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
        ctx.fill();
      },
    },
  ],
};
