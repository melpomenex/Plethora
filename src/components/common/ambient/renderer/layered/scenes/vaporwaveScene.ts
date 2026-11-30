import type { LayeredSceneDefinition } from "../layeredSceneTypes";

export const vaporwaveScene: LayeredSceneDefinition = {
  id: "vaporwave-horizon",
  staticTimeSec: 2.8,
  layers: [
    {
      id: "synth-sky",
      draw({ ctx, width, height }) {
        const sky = ctx.createLinearGradient(0, 0, 0, height * 0.62);
        sky.addColorStop(0, "#201331");
        sky.addColorStop(0.65, "#50317C");
        sky.addColorStop(1, "#ED5FA6");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, height);

        ctx.fillStyle = "#160C24";
        ctx.fillRect(0, height * 0.62, width, height * 0.38);
      },
    },
    {
      id: "retro-sun-and-grid",
      draw({ ctx, width, height, timeSec }) {
        const horizonY = height * 0.62;
        const sunR = Math.min(width, height) * 0.16;
        const sunGrad = ctx.createLinearGradient(0, horizonY - sunR * 1.4, 0, horizonY);
        sunGrad.addColorStop(0, "#FFBA98");
        sunGrad.addColorStop(1, "#ED5FA6");
        ctx.fillStyle = sunGrad;
        ctx.beginPath();
        ctx.arc(width * 0.5, horizonY - sunR * 0.35, sunR, Math.PI, 0);
        ctx.fill();

        // Advancing perspective grid
        ctx.strokeStyle = "rgba(113, 217, 232, 0.38)";
        ctx.lineWidth = 1;
        const vanishX = width * 0.5;
        for (let i = -8; i <= 8; i++) {
          ctx.beginPath();
          ctx.moveTo(vanishX + i * 24, horizonY);
          ctx.lineTo(vanishX + i * width * 0.15, height);
          ctx.stroke();
        }
        const rows = 10;
        const phase = (timeSec * 0.45) % 1;
        for (let r = 0; r < rows; r++) {
          const t = (r + phase) / rows;
          const y = horizonY + t * t * (height - horizonY);
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
        }
      },
    },
  ],
};
