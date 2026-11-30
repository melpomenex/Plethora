import { createSeededRng, type LayeredSceneDefinition } from "../layeredSceneTypes";

export const darkAcademiaScene: LayeredSceneDefinition = {
  id: "dark-academia-study",
  staticTimeSec: 4.0,
  layers: [
    {
      id: "walnut-library-arches",
      draw({ ctx, width, height }) {
        const bg = ctx.createLinearGradient(0, 0, 0, height);
        bg.addColorStop(0, "#14110E");
        bg.addColorStop(0.6, "#191612");
        bg.addColorStop(1, "#241C16");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, width, height);

        // Distant arched library windows
        ctx.fillStyle = "#22252A";
        for (let i = 0; i < 3; i++) {
          const wx = width * (0.18 + i * 0.32);
          const ww = width * 0.11;
          const wh = height * 0.42;
          const wy = height * 0.12;
          ctx.beginPath();
          ctx.arc(wx, wy + ww * 0.5, ww * 0.5, Math.PI, 0);
          ctx.lineTo(wx + ww * 0.5, wy + wh);
          ctx.lineTo(wx - ww * 0.5, wy + wh);
          ctx.closePath();
          ctx.fill();
        }
      },
    },
    {
      id: "candlelight-flicker",
      draw({ ctx, width, height, timeSec }) {
        const flicker = 0.92 + Math.sin(timeSec * 3.1) * 0.04 + Math.cos(timeSec * 5.3) * 0.03;
        const gx = width * 0.22;
        const gy = height * 0.72;
        const rad = Math.max(width, height) * 0.45 * flicker;
        const glow = ctx.createRadialGradient(gx, gy, 8, gx, gy, rad);
        glow.addColorStop(0, "rgba(195, 163, 107, 0.22)");
        glow.addColorStop(0.45, "rgba(112, 84, 62, 0.10)");
        glow.addColorStop(1, "rgba(25, 22, 18, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);
      },
    },
    {
      id: "illuminated-dust",
      draw({ ctx, width, height, timeSec, density }) {
        const rng = createSeededRng(1612);
        const count = Math.round(36 * density);
        for (let i = 0; i < count; i++) {
          const x = (rng() * width + timeSec * (2 + rng() * 3)) % width;
          const y = (rng() * height + Math.sin(timeSec * 0.4 + i) * 18 + height) % height;
          const a = 0.16 + 0.25 * (0.5 + 0.5 * Math.sin(timeSec * 0.8 + i));
          ctx.fillStyle = `rgba(232, 220, 196, ${a.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(x, y, 0.8 + rng() * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      },
    },
  ],
};
