import { createSeededRng, type LayeredSceneDefinition } from "../layeredSceneTypes";

export const artNouveauScene: LayeredSceneDefinition = {
  id: "art-nouveau-botanical",
  staticTimeSec: 2.2,
  layers: [
    {
      id: "sage-parchment",
      draw({ ctx, width, height }) {
        const bg = ctx.createLinearGradient(0, 0, width, height);
        bg.addColorStop(0, "#202F26");
        bg.addColorStop(0.5, "#26372D");
        bg.addColorStop(1, "#1C2922");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, width, height);
      },
    },
    {
      id: "swaying-vines-and-petals",
      draw({ ctx, width, height, timeSec, density }) {
        ctx.strokeStyle = "rgba(182, 164, 109, 0.32)";
        ctx.lineWidth = 1.6;
        for (let side of [0.08, 0.92]) {
          const baseX = width * side;
          const sway = Math.sin(timeSec * 0.5 + side * 5) * 12;
          ctx.beginPath();
          ctx.moveTo(baseX, height);
          ctx.bezierCurveTo(
            baseX + sway,
            height * 0.65,
            baseX - sway,
            height * 0.35,
            baseX + sway * 0.5,
            height * 0.08
          );
          ctx.stroke();
        }

        // Drifting petals
        const rng = createSeededRng(1900);
        const count = Math.round(12 * density);
        ctx.fillStyle = "rgba(215, 185, 160, 0.35)";
        for (let i = 0; i < count; i++) {
          const x = (rng() * width + Math.sin(timeSec * 0.4 + i) * 20 + width) % width;
          const y = (rng() * height + timeSec * (6 + rng() * 6)) % height;
          ctx.beginPath();
          ctx.ellipse(x, y, 4, 2, timeSec * 0.3 + i, 0, Math.PI * 2);
          ctx.fill();
        }
      },
    },
  ],
};
