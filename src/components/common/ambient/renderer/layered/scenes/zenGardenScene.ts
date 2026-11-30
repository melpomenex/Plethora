import { createSeededRng, type LayeredSceneDefinition } from "../layeredSceneTypes";

export const zenGardenScene: LayeredSceneDefinition = {
  id: "zen-garden-mist",
  staticTimeSec: 3.0,
  layers: [
    {
      id: "washi-mountains",
      draw({ ctx, width, height }) {
        const bg = ctx.createLinearGradient(0, 0, 0, height);
        bg.addColorStop(0, "#1D2B24");
        bg.addColorStop(0.6, "#25362D");
        bg.addColorStop(1, "#18241E");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, width, height);

        // Ink-wash distant mountain silhouettes
        ctx.fillStyle = "rgba(82, 107, 87, 0.35)";
        ctx.beginPath();
        ctx.moveTo(0, height * 0.68);
        ctx.quadraticCurveTo(width * 0.25, height * 0.42, width * 0.52, height * 0.62);
        ctx.quadraticCurveTo(width * 0.78, height * 0.46, width, height * 0.65);
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();
        ctx.fill();
      },
    },
    {
      id: "drifting-mist-and-ripples",
      draw({ ctx, width, height, timeSec, density }) {
        // Gentle mist band
        const mistY = height * 0.6 + Math.sin(timeSec * 0.2) * 8;
        const mist = ctx.createLinearGradient(0, mistY - 40, 0, mistY + 60);
        mist.addColorStop(0, "rgba(209, 213, 194, 0)");
        mist.addColorStop(0.5, "rgba(209, 213, 194, 0.12)");
        mist.addColorStop(1, "rgba(209, 213, 194, 0)");
        ctx.fillStyle = mist;
        ctx.fillRect(0, mistY - 40, width, 100);

        // Water ripples
        const rx = width * 0.72;
        const ry = height * 0.82;
        for (let i = 0; i < 3; i++) {
          const phase = (timeSec * 0.18 + i * 0.33) % 1;
          const r = 12 + phase * 65;
          ctx.strokeStyle = `rgba(145, 165, 139, ${(0.28 * (1 - phase)).toFixed(2)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(rx, ry, r, r * 0.32, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Occasional falling bamboo leaves
        const rng = createSeededRng(707);
        const count = Math.round(10 * density);
        ctx.fillStyle = "rgba(145, 165, 139, 0.45)";
        for (let i = 0; i < count; i++) {
          const x = (rng() * width + timeSec * (8 + rng() * 6)) % width;
          const y = (rng() * height + timeSec * (10 + rng() * 8)) % height;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(timeSec * 0.6 + i);
          ctx.beginPath();
          ctx.ellipse(0, 0, 5, 1.8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      },
    },
  ],
};
