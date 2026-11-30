import { createSeededRng, type LayeredSceneDefinition } from "../layeredSceneTypes";

export const livingForestScene: LayeredSceneDefinition = {
  id: "living-forest-scene",
  staticTimeSec: 4.0,
  layers: [
    {
      id: "forest-canopy-gradient",
      draw({ ctx, width, height }) {
        const hour = new Date().getHours();
        const isNight = hour < 6 || hour >= 20;
        const g = ctx.createLinearGradient(0, 0, 0, height);
        if (isNight) {
          g.addColorStop(0, "#0D1B18");
          g.addColorStop(1, "#152B23");
        } else {
          g.addColorStop(0, "#1D352B");
          g.addColorStop(1, "#2A4738");
        }
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);

        // Tree silhouette trunks
        ctx.fillStyle = "rgba(12, 24, 19, 0.55)";
        const trunks = [0.08, 0.21, 0.36, 0.68, 0.84, 0.94];
        for (const tx of trunks) {
          const w = width * 0.025;
          ctx.fillRect(width * tx - w * 0.5, 0, w, height);
        }
      },
    },
    {
      id: "mist-sunbeams-fireflies",
      draw({ ctx, width, height, timeSec, density }) {
        // Drifting forest mist
        const mistY = height * 0.72 + Math.sin(timeSec * 0.25) * 10;
        const mist = ctx.createLinearGradient(0, mistY - 50, 0, height);
        mist.addColorStop(0, "rgba(209, 224, 210, 0)");
        mist.addColorStop(0.5, "rgba(209, 224, 210, 0.10)");
        mist.addColorStop(1, "rgba(209, 224, 210, 0.04)");
        ctx.fillStyle = mist;
        ctx.fillRect(0, mistY - 50, width, height - mistY + 50);

        // Fireflies / forest motes
        const rng = createSeededRng(3311);
        const count = Math.round(24 * density);
        for (let i = 0; i < count; i++) {
          const x = (rng() * width + Math.sin(timeSec * 0.4 + i) * 24 + width) % width;
          const y = (rng() * height + Math.cos(timeSec * 0.35 + i) * 18 + height) % height;
          const glow = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 1.6 + i * 2));
          ctx.fillStyle = `rgba(218, 242, 138, ${glow.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(x, y, 1.5 + rng() * 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      },
    },
  ],
};
