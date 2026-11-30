import { createSeededRng, type LayeredSceneDefinition } from "../layeredSceneTypes";

export const neuralTerminalScene: LayeredSceneDefinition = {
  id: "neural-terminal-net",
  staticTimeSec: 3.0,
  layers: [
    {
      id: "terminal-void",
      draw({ ctx, width, height }) {
        ctx.fillStyle = "#080C10";
        ctx.fillRect(0, 0, width, height);
        // Subtle technical grid
        ctx.strokeStyle = "rgba(0, 230, 118, 0.05)";
        ctx.lineWidth = 1;
        const step = 48;
        for (let x = 0; x < width; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
          ctx.stroke();
        }
        for (let y = 0; y < height; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
        }
      },
    },
    {
      id: "neural-graph-signals",
      draw({ ctx, width, height, timeSec, density }) {
        const rng = createSeededRng(9001);
        const nodeCount = Math.max(10, Math.round(22 * Math.min(1.5, density)));
        const nodes: { x: number; y: number }[] = [];
        for (let i = 0; i < nodeCount; i++) {
          nodes.push({
            x: width * (0.08 + rng() * 0.84),
            y: height * (0.08 + rng() * 0.84),
          });
        }
        const maxDist = Math.min(width, height) * 0.28;
        let edgeIdx = 0;
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const dx = nodes[j].x - nodes[i].x;
            const dy = nodes[j].y - nodes[i].y;
            const d = Math.hypot(dx, dy);
            if (d < maxDist) {
              ctx.strokeStyle = "rgba(20, 34, 29, 0.9)";
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(nodes[i].x, nodes[i].y);
              ctx.lineTo(nodes[j].x, nodes[j].y);
              ctx.stroke();

              // Flowing signal pulse
              const t = (timeSec * 0.35 + edgeIdx * 0.17) % 1;
              const px = nodes[i].x + dx * t;
              const py = nodes[i].y + dy * t;
              ctx.fillStyle = edgeIdx % 3 === 0 ? "rgba(156, 107, 255, 0.75)" : "rgba(0, 230, 118, 0.75)";
              ctx.beginPath();
              ctx.arc(px, py, 2, 0, Math.PI * 2);
              ctx.fill();
              edgeIdx++;
            }
          }
        }
        for (let i = 0; i < nodes.length; i++) {
          const pulse = 0.5 + 0.5 * Math.sin(timeSec * 1.8 + i);
          ctx.fillStyle = `rgba(0, 230, 118, ${(0.3 + pulse * 0.45).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(nodes[i].x, nodes[i].y, 2.5 + pulse * 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      },
    },
    {
      id: "scanlines-and-telemetry",
      draw({ ctx, width, height, timeSec }) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
        for (let y = (timeSec * 8) % 6; y < height; y += 6) {
          ctx.fillRect(0, y, width, 1);
        }
        // Corner waveform
        const wx = width - 170;
        const wy = height - 48;
        ctx.strokeStyle = "rgba(0, 230, 118, 0.45)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i <= 140; i += 4) {
          const y = wy + Math.sin(i * 0.12 + timeSec * 3) * 8;
          if (i === 0) ctx.moveTo(wx + i, y);
          else ctx.lineTo(wx + i, y);
        }
        ctx.stroke();
      },
    },
  ],
};
