import { createSeededRng, type LayeredSceneDefinition } from "../layeredSceneTypes";

export const abyssScene: LayeredSceneDefinition = {
  id: "abyss-ocean",
  staticTimeSec: 5.0,
  layers: [
    {
      id: "deep-water",
      draw({ ctx, width, height }) {
        const grad = ctx.createLinearGradient(0, 0, 0, height);
        grad.addColorStop(0, "#052030");
        grad.addColorStop(0.45, "#03121C");
        grad.addColorStop(1, "#01090F");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      },
    },
    {
      id: "caustics-and-silhouettes",
      draw({ ctx, width, height, timeSec }) {
        // Soft descending light caustics
        for (let i = 0; i < 5; i++) {
          const x = width * (0.12 + i * 0.2) + Math.sin(timeSec * 0.25 + i) * width * 0.03;
          const beam = ctx.createLinearGradient(x, 0, x + width * 0.06, height * 0.68);
          beam.addColorStop(0, "rgba(53, 208, 208, 0.09)");
          beam.addColorStop(1, "rgba(18, 103, 130, 0)");
          ctx.fillStyle = beam;
          ctx.beginPath();
          ctx.moveTo(x - width * 0.04, 0);
          ctx.lineTo(x + width * 0.05, 0);
          ctx.lineTo(x + width * 0.15, height * 0.72);
          ctx.lineTo(x - width * 0.09, height * 0.72);
          ctx.closePath();
          ctx.fill();
        }

        // Distant gliding manta silhouette
        const mx = ((timeSec * 14) % (width + 240)) - 120;
        const my = height * 0.26 + Math.sin(timeSec * 0.5) * 14;
        ctx.fillStyle = "rgba(9, 44, 64, 0.55)";
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.quadraticCurveTo(mx + 34, my - 18, mx + 68, my);
        ctx.quadraticCurveTo(mx + 34, my + 8, mx, my);
        ctx.fill();
      },
    },
    {
      id: "organic-jellyfish",
      draw({ ctx, width, height, timeSec, density }) {
        const jellies = [
          { bx: 0.22, by: 0.42, size: 34, speed: 0.75, phase: 0.0 },
          { bx: 0.54, by: 0.34, size: 46, speed: 0.58, phase: 1.7 },
          { bx: 0.78, by: 0.56, size: 28, speed: 0.85, phase: 3.1 },
          { bx: 0.38, by: 0.68, size: 22, speed: 0.92, phase: 4.4 },
        ];
        const count = density < 0.6 ? 2 : jellies.length;

        for (let j = 0; j < count; j++) {
          const spec = jellies[j];
          const pulse = Math.sin(timeSec * spec.speed + spec.phase);
          const jx = width * spec.bx + Math.sin(timeSec * 0.22 + spec.phase) * 26;
          const jy =
            height * spec.by +
            Math.cos(timeSec * 0.35 + spec.phase) * 18 -
            pulse * 6;
          const bellW = spec.size * (1 + pulse * 0.12);
          const bellH = spec.size * (0.72 - pulse * 0.1);

          // Bioluminescent aura
          const aura = ctx.createRadialGradient(jx, jy, 2, jx, jy, spec.size * 2.1);
          aura.addColorStop(0, "rgba(53, 208, 208, 0.26)");
          aura.addColorStop(0.5, "rgba(18, 103, 130, 0.10)");
          aura.addColorStop(1, "rgba(3, 18, 28, 0)");
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(jx, jy, spec.size * 2.1, 0, Math.PI * 2);
          ctx.fill();

          // Flowing multi-segment tentacles
          ctx.strokeStyle = "rgba(179, 244, 235, 0.45)";
          ctx.lineWidth = 1.4;
          for (let t = -2; t <= 2; t++) {
            ctx.beginPath();
            const startX = jx + t * (bellW * 0.28);
            const startY = jy + bellH * 0.2;
            ctx.moveTo(startX, startY);
            for (let seg = 1; seg <= 4; seg++) {
              const sway = Math.sin(timeSec * 1.4 - seg * 0.7 + t + spec.phase) * (5 + seg * 2);
              ctx.lineTo(startX + sway, startY + seg * (spec.size * 0.48));
            }
            ctx.stroke();
          }

          // Translucent bell dome
          const bellGrad = ctx.createRadialGradient(
            jx,
            jy - bellH * 0.2,
            2,
            jx,
            jy,
            bellW
          );
          bellGrad.addColorStop(0, "rgba(179, 244, 235, 0.78)");
          bellGrad.addColorStop(0.65, "rgba(53, 208, 208, 0.42)");
          bellGrad.addColorStop(1, "rgba(18, 103, 130, 0.18)");
          ctx.fillStyle = bellGrad;
          ctx.beginPath();
          ctx.ellipse(jx, jy, bellW, bellH, 0, Math.PI, 0);
          ctx.quadraticCurveTo(jx, jy + bellH * 0.35, jx - bellW, jy);
          ctx.fill();
        }
      },
    },
    {
      id: "marine-particles",
      draw({ ctx, width, height, timeSec, density }) {
        const rng = createSeededRng(4201);
        const count = Math.round(45 * density);
        for (let i = 0; i < count; i++) {
          const baseX = rng() * width;
          const baseY = rng() * height;
          const speed = 4 + rng() * 8;
          const x = (baseX + Math.sin(timeSec * 0.3 + i) * 14 + width) % width;
          const y = (baseY - timeSec * speed + height * 10) % height;
          const alpha = 0.2 + 0.35 * (0.5 + 0.5 * Math.sin(timeSec * 1.1 + i));
          ctx.fillStyle = `rgba(179, 244, 235, ${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(x, y, 1 + rng() * 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      },
    },
  ],
};
