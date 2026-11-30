import {
  createSeededRng,
  withMaskedViewport,
  type LayeredSceneDefinition,
} from "../layeredSceneTypes";

const TELEMETRY_LINES = [
  "SYS.01  CORRELATION MATRIX OK",
  "ADC.CH4  4.821 V  [NOMINAL]",
  "MEM.BANK 0x4F2A -> 0x9C10",
  "FLUX.LOG 0.0042 Wb/m^2",
  "OSC.SYNC LOCKED 60.00 Hz",
  "TAPE.02  READ_BLOCK 1084",
  "TEMP.CORE 312.4 K  STABLE",
  "BUS.ARB  GRANTED SLOT_03",
];

export const retroFuturismScene: LayeredSceneDefinition = {
  id: "retro-futurism-crt",
  staticTimeSec: 3.4,
  layers: [
    {
      id: "lab-backdrop",
      draw({ ctx, width, height }) {
        const bg = ctx.createLinearGradient(0, 0, 0, height);
        bg.addColorStop(0, "#1E1914");
        bg.addColorStop(0.55, "#302A23");
        bg.addColorStop(1, "#221D18");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, width, height);

        // Subtle warm ambient wall wash
        const glow = ctx.createRadialGradient(
          width * 0.5,
          height * 0.35,
          width * 0.05,
          width * 0.5,
          height * 0.35,
          width * 0.65
        );
        glow.addColorStop(0, "rgba(215, 120, 50, 0.16)");
        glow.addColorStop(1, "rgba(48, 42, 35, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);

        // Vintage laboratory desk & console housing silhouette
        const consoleTop = height * 0.16;
        const consoleH = height * 0.66;
        const consoleX = width * 0.07;
        const consoleW = width * 0.86;

        ctx.fillStyle = "#3E342A";
        ctx.strokeStyle = "#75523A";
        ctx.lineWidth = Math.max(2, width * 0.0025);
        ctx.beginPath();
        ctx.roundRect(consoleX, consoleTop, consoleW, consoleH, 18);
        ctx.fill();
        ctx.stroke();

        // Brushed-metal bezel strip
        ctx.fillStyle = "#4E4135";
        ctx.fillRect(consoleX + 12, consoleTop + consoleH * 0.72, consoleW - 24, consoleH * 0.22);

        // Analogue dial gauges on lower console
        for (let i = 0; i < 4; i++) {
          const cx = consoleX + consoleW * (0.14 + i * 0.12);
          const cy = consoleTop + consoleH * 0.83;
          const r = Math.min(consoleW, consoleH) * 0.045;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fillStyle = "#221D18";
          ctx.fill();
          ctx.strokeStyle = "#D7B67A";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      },
    },
    {
      id: "crt-screens",
      draw({ ctx, width, height, timeSec }) {
        const cx = width * 0.07;
        const cy = height * 0.16;
        const cw = width * 0.86;
        const ch = height * 0.66;

        const screens = [
          {
            mode: "oscilloscope" as const,
            x: cx + cw * 0.05,
            y: cy + ch * 0.08,
            w: cw * 0.26,
            h: ch * 0.52,
            skewY: -0.02,
          },
          {
            mode: "terminal" as const,
            x: cx + cw * 0.34,
            y: cy + ch * 0.06,
            w: cw * 0.32,
            h: ch * 0.55,
            skewY: 0,
          },
          {
            mode: "radar" as const,
            x: cx + cw * 0.69,
            y: cy + ch * 0.08,
            w: cw * 0.26,
            h: ch * 0.26,
            skewY: 0.02,
          },
          {
            mode: "wireframe" as const,
            x: cx + cw * 0.69,
            y: cy + ch * 0.37,
            w: cw * 0.26,
            h: ch * 0.24,
            skewY: 0.015,
          },
        ];

        for (const scr of screens) {
          // Outer CRT bezel
          ctx.save();
          ctx.translate(scr.x, scr.y);
          if (scr.skewY) ctx.transform(1, scr.skewY, 0, 1, 0, 0);
          ctx.fillStyle = "#171411";
          ctx.strokeStyle = "#8C6849";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.roundRect(-5, -5, scr.w + 10, scr.h + 10, 10);
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          withMaskedViewport(ctx, scr, (w, h) => {
            // Phosphor CRT glass background
            ctx.fillStyle = "#0F1612";
            ctx.fillRect(0, 0, w, h);

            if (scr.mode === "oscilloscope") {
              // Graticule grid
              ctx.strokeStyle = "rgba(215, 182, 122, 0.14)";
              ctx.lineWidth = 1;
              for (let gx = 1; gx < 6; gx++) {
                ctx.beginPath();
                ctx.moveTo((w * gx) / 6, 0);
                ctx.lineTo((w * gx) / 6, h);
                ctx.stroke();
              }
              for (let gy = 1; gy < 4; gy++) {
                ctx.beginPath();
                ctx.moveTo(0, (h * gy) / 4);
                ctx.lineTo(w, (h * gy) / 4);
                ctx.stroke();
              }
              // Dual phosphor waveforms
              ctx.strokeStyle = "#D77832";
              ctx.lineWidth = 2;
              ctx.beginPath();
              for (let px = 0; px <= w; px += 3) {
                const norm = px / w;
                const y =
                  h * 0.5 +
                  Math.sin(norm * 10 + timeSec * 2.4) * h * 0.22 +
                  Math.cos(norm * 23 - timeSec * 1.3) * h * 0.08;
                if (px === 0) ctx.moveTo(px, y);
                else ctx.lineTo(px, y);
              }
              ctx.stroke();

              ctx.strokeStyle = "#F1E4CE";
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              for (let px = 0; px <= w; px += 4) {
                const norm = px / w;
                const y = h * 0.5 + Math.cos(norm * 7 - timeSec * 1.8) * h * 0.16;
                if (px === 0) ctx.moveTo(px, y);
                else ctx.lineTo(px, y);
              }
              ctx.stroke();
            } else if (scr.mode === "terminal") {
              ctx.fillStyle = "#D7B67A";
              const fontSize = Math.max(9, Math.round(h * 0.075));
              ctx.font = `${fontSize}px ui-monospace, monospace`;
              const lineH = fontSize * 1.45;
              const scrollIdx = Math.floor(timeSec * 0.65);
              for (let row = 0; row < 7; row++) {
                const line = TELEMETRY_LINES[(scrollIdx + row) % TELEMETRY_LINES.length];
                ctx.globalAlpha = row === 6 ? 0.95 : 0.72;
                ctx.fillText(line, 12, 20 + row * lineH);
              }
              // Blinking cursor
              if (Math.floor(timeSec * 1.6) % 2 === 0) {
                ctx.fillStyle = "#D77832";
                ctx.fillRect(12, 20 + 6.3 * lineH, fontSize * 0.6, fontSize * 0.9);
              }
              ctx.globalAlpha = 1;
            } else if (scr.mode === "radar") {
              const rx = w * 0.5;
              const ry = h * 0.5;
              const rad = Math.min(w, h) * 0.4;
              ctx.strokeStyle = "rgba(215, 182, 122, 0.28)";
              ctx.lineWidth = 1;
              for (const mult of [0.35, 0.68, 1]) {
                ctx.beginPath();
                ctx.arc(rx, ry, rad * mult, 0, Math.PI * 2);
                ctx.stroke();
              }
              const angle = (timeSec * 0.9) % (Math.PI * 2);
              ctx.strokeStyle = "#D77832";
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(rx, ry);
              ctx.lineTo(rx + Math.cos(angle) * rad, ry + Math.sin(angle) * rad);
              ctx.stroke();

              // Radar blips
              const rng = createSeededRng(1977);
              for (let b = 0; b < 4; b++) {
                const ba = rng() * Math.PI * 2;
                const br = (0.25 + rng() * 0.65) * rad;
                const diff = ((angle - ba) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
                const alpha = Math.max(0.12, 1 - diff / (Math.PI * 1.4));
                ctx.fillStyle = `rgba(241, 228, 206, ${alpha.toFixed(2)})`;
                ctx.beginPath();
                ctx.arc(rx + Math.cos(ba) * br, ry + Math.sin(ba) * br, 2.5, 0, Math.PI * 2);
                ctx.fill();
              }
            } else if (scr.mode === "wireframe") {
              // Rotating 3D octahedron projection
              const rx = w * 0.5;
              const ry = h * 0.5;
              const scale = Math.min(w, h) * 0.32;
              const a = timeSec * 0.7;
              const b = timeSec * 0.45;
              const verts: [number, number, number][] = [
                [0, 1, 0],
                [0, -1, 0],
                [1, 0, 0],
                [-1, 0, 0],
                [0, 0, 1],
                [0, 0, -1],
              ];
              const proj = verts.map(([x, y, z]) => {
                const x1 = x * Math.cos(a) - z * Math.sin(a);
                const z1 = x * Math.sin(a) + z * Math.cos(a);
                const y2 = y * Math.cos(b) - z1 * Math.sin(b);
                return [rx + x1 * scale, ry + y2 * scale] as [number, number];
              });
              const edges: [number, number][] = [
                [0, 2], [0, 3], [0, 4], [0, 5],
                [1, 2], [1, 3], [1, 4], [1, 5],
                [2, 4], [4, 3], [3, 5], [5, 2],
              ];
              ctx.strokeStyle = "#D7B67A";
              ctx.lineWidth = 1.5;
              for (const [u, v] of edges) {
                ctx.beginPath();
                ctx.moveTo(proj[u][0], proj[u][1]);
                ctx.lineTo(proj[v][0], proj[v][1]);
                ctx.stroke();
              }
            }

            // Gentle CRT scanline overlay
            ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
            const scanOffset = (timeSec * 12) % 4;
            for (let sy = scanOffset; sy < h; sy += 4) {
              ctx.fillRect(0, sy, w, 1);
            }
          });
        }
      },
    },
    {
      id: "status-leds",
      draw({ ctx, width, height, timeSec }) {
        const cx = width * 0.07;
        const cy = height * 0.16;
        const cw = width * 0.86;
        const ch = height * 0.66;
        for (let i = 0; i < 6; i++) {
          const lx = cx + cw * (0.64 + i * 0.045);
          const ly = cy + ch * 0.83;
          const active = Math.sin(timeSec * 1.4 + i * 1.9) > 0.1;
          ctx.beginPath();
          ctx.arc(lx, ly, 4, 0, Math.PI * 2);
          ctx.fillStyle = active ? "#D77832" : "#5A4434";
          ctx.fill();
        }
      },
    },
  ],
};
