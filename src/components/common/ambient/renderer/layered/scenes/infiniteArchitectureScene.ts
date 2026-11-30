import type { LayeredSceneDefinition } from "../layeredSceneTypes";

export const infiniteArchitectureScene: LayeredSceneDefinition = {
  id: "infinite-architecture-escher",
  staticTimeSec: 2.0,
  layers: [
    {
      id: "monochrome-drafting-ground",
      draw({ ctx, width, height }) {
        ctx.fillStyle = "#111111";
        ctx.fillRect(0, 0, width, height);
      },
    },
    {
      id: "recursive-isometric-stairs",
      draw({ ctx, width, height, timeSec }) {
        const size = Math.min(width, height) * 0.11;
        const shift = (timeSec * 12) % size;
        ctx.strokeStyle = "rgba(189, 189, 189, 0.18)";
        ctx.lineWidth = 1;
        const cols = Math.ceil(width / size) + 2;
        const rows = Math.ceil(height / size) + 2;
        for (let r = -1; r < rows; r++) {
          for (let c = -1; c < cols; c++) {
            const x = c * size + ((r % 2) * size) / 2;
            const y = r * (size * 0.72) + shift * 0.35;
            // Isometric cube / stair motif
            ctx.beginPath();
            ctx.moveTo(x, y - size * 0.35);
            ctx.lineTo(x + size * 0.4, y - size * 0.15);
            ctx.lineTo(x, y + size * 0.05);
            ctx.lineTo(x - size * 0.4, y - size * 0.15);
            ctx.closePath();
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(x, y + size * 0.05);
            ctx.lineTo(x, y + size * 0.45);
            ctx.stroke();
          }
        }

        // Slowly rotating central impossible triangle (Penrose-inspired)
        const cx = width * 0.5;
        const cy = height * 0.5;
        const rad = Math.min(width, height) * 0.22;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(timeSec * 0.08);
        ctx.strokeStyle = "rgba(240, 237, 231, 0.26)";
        ctx.lineWidth = 2;
        for (let ring = 0; ring < 3; ring++) {
          const r = rad * (1 - ring * 0.24);
          ctx.beginPath();
          for (let k = 0; k < 3; k++) {
            const ang = (k * Math.PI * 2) / 3 - Math.PI / 2;
            const px = Math.cos(ang) * r;
            const py = Math.sin(ang) * r;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
        ctx.restore();
      },
    },
  ],
};
