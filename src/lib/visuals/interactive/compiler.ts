import type { InteractiveVisualSpec } from "../types";
import {
  getVisualDesignTokens,
  SEMANTIC_COLOR_PALETTE,
  type VisualDesignTokens,
  type VisualThemeMode,
} from "../designTokens";
import { evaluateExpression, parseExpression } from "./expression";

export interface CompiledInteractiveSvgResult {
  svg: string;
  width: number;
  height: number;
  viewBox: string;
}

const DEFAULT_WIDTH = 640;
const DEFAULT_HEIGHT = 400;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sanitizeFragment(raw: string): string {
  let inner = raw.trim();
  const outerMatch = inner.match(/^<svg\b[^>]*>([\s\S]*?)<\/svg>$/i);
  if (outerMatch) {
    inner = outerMatch[1].trim();
  } else {
    inner = inner.replace(/^<svg\b[^>]*>/i, "").replace(/<\/svg>$/i, "").trim();
  }
  return inner
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript\s*:/gi, "");
}

function resolveParams(
  spec: InteractiveVisualSpec,
  overrides?: Record<string, number>
): Record<string, number> {
  const params: Record<string, number> = {};
  if (spec.parameters) {
    for (const p of spec.parameters) {
      params[p.name] = p.defaultValue;
    }
  }
  if (overrides) {
    for (const [k, v] of Object.entries(overrides)) {
      if (typeof v === "number" && Number.isFinite(v)) {
        params[k] = v;
      }
    }
  }
  return params;
}

function wrapSvg(
  width: number,
  height: number,
  title: string,
  tokens: VisualDesignTokens,
  body: string
): CompiledInteractiveSvgResult {
  const viewBox = `0 0 ${width} ${height}`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}" role="img" aria-label="${escapeXml(title)}">` +
    `<rect x="0" y="0" width="${width}" height="${height}" fill="${tokens.background}" />` +
    body +
    `</svg>`;
  return { svg, width, height, viewBox };
}

function renderHeader(title: string, subtitle: string | undefined, width: number, tokens: VisualDesignTokens): string {
  let out = `<text x="${width / 2}" y="26" text-anchor="middle" fill="${tokens.textPrimary}" font-family="${escapeXml(tokens.fontSans)}" font-size="15" font-weight="600">${escapeXml(title)}</text>`;
  if (subtitle) {
    out += `<text x="${width / 2}" y="44" text-anchor="middle" fill="${tokens.textSecondary}" font-family="${escapeXml(tokens.fontSans)}" font-size="11">${escapeXml(subtitle)}</text>`;
  }
  return out;
}

function compileFunctionPlot(
  spec: InteractiveVisualSpec,
  params: Record<string, number>,
  tokens: VisualDesignTokens
): CompiledInteractiveSvgResult {
  const width = DEFAULT_WIDTH;
  const height = DEFAULT_HEIGHT;
  const padLeft = 56;
  const padRight = 28;
  const padTop = 54;
  const padBottom = 44;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const [xMin, xMax] = spec.domain ?? [-10, 10];
  const [yMin, yMax] = spec.range ?? [-10, 10];

  const toPxX = (x: number) => padLeft + ((x - xMin) / (xMax - xMin || 1)) * plotW;
  const toPxY = (y: number) => padTop + ((yMax - y) / (yMax - yMin || 1)) * plotH;

  let body = renderHeader(spec.title, spec.description, width, tokens);

  // Plot frame & grid
  body += `<rect x="${padLeft}" y="${padTop}" width="${plotW}" height="${plotH}" fill="${tokens.surface}" stroke="${tokens.border}" stroke-width="1" />`;

  const gridSteps = 5;
  for (let i = 0; i <= gridSteps; i++) {
    const gx = padLeft + (plotW * i) / gridSteps;
    const xVal = xMin + ((xMax - xMin) * i) / gridSteps;
    body += `<line x1="${gx.toFixed(1)}" y1="${padTop}" x2="${gx.toFixed(1)}" y2="${padTop + plotH}" stroke="${tokens.border}" stroke-width="0.5" opacity="0.6" />`;
    body += `<text x="${gx.toFixed(1)}" y="${padTop + plotH + 16}" text-anchor="middle" fill="${tokens.textSecondary}" font-family="${escapeXml(tokens.fontMono)}" font-size="10">${Number(xVal.toFixed(2))}</text>`;

    const gy = padTop + (plotH * i) / gridSteps;
    const yVal = yMax - ((yMax - yMin) * i) / gridSteps;
    body += `<line x1="${padLeft}" y1="${gy.toFixed(1)}" x2="${padLeft + plotW}" y2="${gy.toFixed(1)}" stroke="${tokens.border}" stroke-width="0.5" opacity="0.6" />`;
    body += `<text x="${padLeft - 8}" y="${(gy + 3).toFixed(1)}" text-anchor="end" fill="${tokens.textSecondary}" font-family="${escapeXml(tokens.fontMono)}" font-size="10">${Number(yVal.toFixed(2))}</text>`;
  }

  // Zero axes if visible
  if (xMin <= 0 && xMax >= 0) {
    const zx = toPxX(0);
    body += `<line x1="${zx.toFixed(1)}" y1="${padTop}" x2="${zx.toFixed(1)}" y2="${padTop + plotH}" stroke="${tokens.textSecondary}" stroke-width="1.25" />`;
  }
  if (yMin <= 0 && yMax >= 0) {
    const zy = toPxY(0);
    body += `<line x1="${padLeft}" y1="${zy.toFixed(1)}" x2="${padLeft + plotW}" y2="${zy.toFixed(1)}" stroke="${tokens.textSecondary}" stroke-width="1.25" />`;
  }

  // Clip path for curves
  body += `<defs><clipPath id="plot-clip"><rect x="${padLeft}" y="${padTop}" width="${plotW}" height="${plotH}" /></clipPath></defs>`;

  const seriesList = spec.series ?? [];
  const samples = 160;
  let legendX = padLeft + 12;
  const legendY = padTop + 18;

  for (let sIdx = 0; sIdx < seriesList.length; sIdx++) {
    const series = seriesList[sIdx];
    const color =
      series.color ??
      SEMANTIC_COLOR_PALETTE[sIdx % SEMANTIC_COLOR_PALETTE.length].stroke;

    let pathD = "";
    try {
      const compiled = parseExpression(series.expression);
      let penDown = false;
      let previousY = 0;
      for (let i = 0; i <= samples; i++) {
        const x = xMin + ((xMax - xMin) * i) / samples;
        const y = evaluateExpression(compiled, { ...params, x, t: x });
        if (!Number.isFinite(y) || y < yMin - (yMax - yMin) * 2 || y > yMax + (yMax - yMin) * 2) {
          penDown = false;
          continue;
        }
        // Probe large screen jumps. Don't connect the two sides of a step or pole.
        if (penDown && Math.abs(y - previousY) > (yMax - yMin) * 0.08) {
          const mid = x - (xMax - xMin) / (2 * samples);
          const value = evaluateExpression(compiled, { ...params, x: mid, t: mid });
          if (!Number.isFinite(value) || Math.abs(value - (previousY + y) / 2) > Math.abs(y - previousY) * 0.4)
            penDown = false;
        }
        previousY = y;
        const px = toPxX(x);
        const py = toPxY(y);
        pathD += `${penDown ? "L" : "M"} ${px.toFixed(2)} ${py.toFixed(2)} `;
        penDown = true;
      }
    } catch {
      // Invalid expression: skip curve gracefully
    }

    if (pathD) {
      body += `<path data-series-id="${escapeXml(series.id)}" d="${pathD.trim()}" fill="none" stroke="${escapeXml(color)}" stroke-width="2.25" clip-path="url(#plot-clip)" />`;
    }

    body += `<rect x="${legendX}" y="${legendY - 9}" width="12" height="3" fill="${escapeXml(color)}" />`;
    body += `<text x="${legendX + 16}" y="${legendY - 4}" fill="${tokens.textPrimary}" font-family="${escapeXml(tokens.fontSans)}" font-size="11">${escapeXml(series.label)}</text>`;
    legendX += Math.max(90, series.label.length * 7 + 32);
  }

  return wrapSvg(width, height, spec.title, tokens, body);
}

function compilePhysicsSandbox(
  spec: InteractiveVisualSpec,
  params: Record<string, number>,
  tokens: VisualDesignTokens
): CompiledInteractiveSvgResult {
  const width = DEFAULT_WIDTH;
  const height = DEFAULT_HEIGHT;
  const model = spec.physicsModel ?? "incline";
  let body = renderHeader(spec.title, spec.description, width, tokens);

  if (model === "incline") {
    const angleDeg = Math.max(5, Math.min(75, params.angle ?? params.theta ?? 30));
    const mass = params.mass ?? params.m ?? 5;
    const rad = (angleDeg * Math.PI) / 180;

    // Fit both dimensions with a single scale so the slope and rotated block agree.
    const baseW = Math.min(360, 220 / Math.tan(rad));
    const baseX = (width - baseW) / 2;
    const baseY = 310;
    const riseH = baseW * Math.tan(rad);
    const topX = baseX + baseW;
    const topY = baseY - riseH;

    // Ground & Ramp
    body += `<line x1="60" y1="${baseY}" x2="580" y2="${baseY}" stroke="${tokens.border}" stroke-width="2" />`;
    body += `<polygon points="${baseX},${baseY} ${topX},${baseY} ${topX},${topY.toFixed(1)}" fill="${tokens.surfaceElevated}" stroke="${tokens.accentPrimary}" stroke-width="2" />`;

    // Angle arc
    body += `<path d="M ${baseX + 50} ${baseY} A 50 50 0 0 0 ${(baseX + 50 * Math.cos(rad)).toFixed(1)} ${(baseY - 50 * Math.sin(rad)).toFixed(1)}" fill="none" stroke="${tokens.accentTertiary}" stroke-width="1.5" />`;
    body += `<text x="${baseX}" y="${baseY + 25}" fill="${tokens.textPrimary}" font-family="${escapeXml(tokens.fontMono)}" font-size="12">θ = ${angleDeg.toFixed(1)}°</text>`;

    // Block on ramp midpoint
    const midX = (baseX + topX) / 2;
    const midY = (baseY + topY) / 2;
    const blockSize = 44;
    const angleNeg = -angleDeg;
    body += `<g transform="translate(${midX.toFixed(1)}, ${midY.toFixed(1)}) rotate(${angleNeg.toFixed(1)})">`;
    body += `<rect x="${-blockSize / 2}" y="${-blockSize}" width="${blockSize}" height="${blockSize}" rx="4" fill="${tokens.surface}" stroke="${tokens.accentSecondary}" stroke-width="2" />`;
    body += `<circle cx="0" cy="${-blockSize / 2}" r="3" fill="${tokens.textPrimary}" />`;
    body += `</g>`;

    // Scaled force vectors for a block in contact with a fixed plane.
    for (const [name, color] of [["weight", tokens.danger], ["normal", tokens.success]]) {
      body += `<defs><marker id="force-${name}" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="8" refX="9" refY="4" orient="auto"><path d="M0 0 L9 4 L0 8 Z" fill="${color}" /></marker></defs>`;
    }
    const bcx = midX - (blockSize / 2) * Math.sin(rad);
    const bcy = midY - (blockSize / 2) * Math.cos(rad);
    body += `<line x1="${bcx.toFixed(1)}" y1="${bcy.toFixed(1)}" x2="${bcx.toFixed(1)}" y2="${(bcy + 65).toFixed(1)}" stroke="${tokens.danger}" marker-end="url(#force-weight)" stroke-width="2.25" />`;
    body += `<text x="${(bcx + 8).toFixed(1)}" y="${(bcy + 58).toFixed(1)}" fill="${tokens.danger}" font-family="${escapeXml(tokens.fontMono)}" font-size="11">mg</text>`;

    // Normal force vector perpendicular to slope
    const normal = 65 * Math.cos(rad);
    const nx = bcx - normal * Math.sin(rad);
    const ny = bcy - normal * Math.cos(rad);
    body += `<line x1="${bcx.toFixed(1)}" y1="${bcy.toFixed(1)}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="${tokens.success}" marker-end="url(#force-normal)" stroke-width="2.25" />`;
    body += `<text x="${(nx - 24).toFixed(1)}" y="${(ny - 12).toFixed(1)}" fill="${tokens.success}" font-family="${escapeXml(tokens.fontMono)}" font-size="11">N</text>`;
    body += `<text x="${width/2}" y="381" text-anchor="middle" fill="${tokens.textPrimary}" font-size="13">m = ${mass} kg · mg = ${(mass*9.81).toFixed(2)} N · N = mg cos θ = ${(mass*9.81*Math.cos(rad)).toFixed(2)} N</text>`;
  } else if (model === "pendulum") {
    const angleDeg = params.angle ?? params.theta ?? 25;
    const length = params.length ?? params.L ?? 1.5;
    const rad = (angleDeg * Math.PI) / 180;
    const pivotX = width / 2;
    const pivotY = 82;
    const rodPx = Math.max(90, Math.min(220, length * 110));
    const bobX = pivotX + rodPx * Math.sin(rad);
    const bobY = pivotY + rodPx * Math.cos(rad);

    // Support ceiling & vertical equilibrium
    body += `<line x1="${pivotX - 90}" y1="${pivotY}" x2="${pivotX + 90}" y2="${pivotY}" stroke="${tokens.border}" stroke-width="3" />`;
    body += `<line x1="${pivotX}" y1="${pivotY}" x2="${pivotX}" y2="${pivotY + rodPx + 24}" stroke="${tokens.border}" stroke-width="1" stroke-dasharray="5 5" />`;

    // Swing arc
    const arcLeftX = pivotX - rodPx * Math.sin(Math.abs(rad));
    const arcRightX = pivotX + rodPx * Math.sin(Math.abs(rad));
    const arcY = pivotY + rodPx * Math.cos(Math.abs(rad));
    if (Math.abs(angleDeg) > 1) {
      body += `<path d="M ${arcLeftX.toFixed(1)} ${arcY.toFixed(1)} A ${rodPx} ${rodPx} 0 0 0 ${arcRightX.toFixed(1)} ${arcY.toFixed(1)}" fill="none" stroke="${tokens.accentTertiary}" stroke-width="1.25" stroke-dasharray="4 4" />`;
    }

    // Rod & bob
    body += `<line x1="${pivotX}" y1="${pivotY}" x2="${bobX.toFixed(1)}" y2="${bobY.toFixed(1)}" stroke="${tokens.textPrimary}" stroke-width="2.5" />`;
    body += `<circle cx="${pivotX}" cy="${pivotY}" r="5" fill="${tokens.accentPrimary}" />`;
    body += `<circle cx="${bobX.toFixed(1)}" cy="${bobY.toFixed(1)}" r="18" fill="${tokens.accentPrimary}" stroke="${tokens.background}" stroke-width="2" />`;
    body += `<text x="${pivotX}" y="${height - 22}" text-anchor="middle" fill="${tokens.textSecondary}" font-family="${escapeXml(tokens.fontMono)}" font-size="12">L = ${length.toFixed(2)} m, θ = ${angleDeg.toFixed(1)}°</text>`;
  } else {
    // wave
    const amplitude = params.amplitude ?? params.A ?? 1.0;
    const frequency = params.frequency ?? params.f ?? 1.0;
    const phase = params.phase ?? params.phi ?? 0;

    const padX = 56;
    const midY = 220;
    const plotW = width - padX * 2;
    const maxAmpPx = 100;
    const scaleY = Math.min(maxAmpPx, amplitude * 45);

    body += `<line x1="${padX}" y1="${midY}" x2="${padX + plotW}" y2="${midY}" stroke="${tokens.border}" stroke-width="1.25" />`;
    body += `<line x1="${padX}" y1="${midY - 120}" x2="${padX}" y2="${midY + 120}" stroke="${tokens.border}" stroke-width="1.25" />`;

    const pts: string[] = [];
    for (let i = 0; i <= 180; i++) {
      const t = (i / 180) * 2 * Math.PI * frequency + phase;
      const px = padX + (plotW * i) / 180;
      const py = midY - Math.sin(t) * scaleY;
      pts.push(`${i === 0 ? "M" : "L"} ${px.toFixed(2)} ${py.toFixed(2)}`);
    }
    body += `<path d="${pts.join(" ")}" fill="none" stroke="${tokens.accentPrimary}" stroke-width="2.5" />`;
    body += `<text x="${width / 2}" y="${height - 22}" text-anchor="middle" fill="${tokens.textSecondary}" font-family="${escapeXml(tokens.fontMono)}" font-size="12">A = ${amplitude.toFixed(2)}, f = ${frequency.toFixed(2)} Hz, φ = ${phase.toFixed(2)} rad</text>`;
  }

  return wrapSvg(width, height, spec.title, tokens, body);
}

function logGamma(n: number): number {
  let sum = 0;
  for (let i = 2; i <= n; i++) {
    sum += Math.log(i);
  }
  return sum;
}

function binomialPmf(k: number, n: number, p: number): number {
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  const logComb = logGamma(n) - logGamma(k) - logGamma(n - k);
  return Math.exp(logComb + k * Math.log(p) + (n - k) * Math.log(1 - p));
}

function compileDistribution(
  spec: InteractiveVisualSpec,
  params: Record<string, number>,
  tokens: VisualDesignTokens
): CompiledInteractiveSvgResult {
  const width = DEFAULT_WIDTH;
  const height = DEFAULT_HEIGHT;
  const model = spec.distributionModel ?? "normal";
  const padLeft = 56;
  const padRight = 28;
  const padTop = 58;
  const padBottom = 50;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  let body = renderHeader(spec.title, spec.description, width, tokens);
  body += `<rect x="${padLeft}" y="${padTop}" width="${plotW}" height="${plotH}" fill="${tokens.surface}" stroke="${tokens.border}" stroke-width="1" />`;

  if (model === "normal") {
    const mu = params.mean ?? params.mu ?? 0;
    const sigma = Math.max(0.1, params.stdDev ?? params.sigma ?? 1);
    const xMin = mu - 4 * sigma;
    const xMax = mu + 4 * sigma;
    const maxPdf = 1 / (sigma * Math.sqrt(2 * Math.PI));

    const pts: string[] = [];
    const fillPts: string[] = [`M ${padLeft} ${padTop + plotH}`];
    for (let i = 0; i <= 140; i++) {
      const x = xMin + ((xMax - xMin) * i) / 140;
      const z = (x - mu) / sigma;
      const pdf = maxPdf * Math.exp(-0.5 * z * z);
      const px = padLeft + (plotW * i) / 140;
      const py = padTop + plotH - (pdf / (maxPdf * 1.1)) * plotH;
      pts.push(`${i === 0 ? "M" : "L"} ${px.toFixed(2)} ${py.toFixed(2)}`);
      fillPts.push(`L ${px.toFixed(2)} ${py.toFixed(2)}`);
    }
    fillPts.push(`L ${padLeft + plotW} ${padTop + plotH} Z`);

    body += `<path d="${fillPts.join(" ")}" fill="${tokens.accentPrimary}" opacity="0.18" />`;
    body += `<path d="${pts.join(" ")}" fill="none" stroke="${tokens.accentPrimary}" stroke-width="2.5" />`;

    const meanX = padLeft + plotW / 2;
    body += `<line x1="${meanX}" y1="${padTop}" x2="${meanX}" y2="${padTop + plotH}" stroke="${tokens.accentSecondary}" stroke-width="1.5" stroke-dasharray="5 4" />`;
    body += `<text x="${width / 2}" y="${height - 18}" text-anchor="middle" fill="${tokens.textSecondary}" font-family="${escapeXml(tokens.fontMono)}" font-size="12">μ = ${mu.toFixed(2)}, σ = ${sigma.toFixed(2)}</text>`;
  } else if (model === "binomial") {
    const n = Math.max(1, Math.min(40, Math.round(params.n ?? params.trials ?? 10)));
    const p = Math.max(0.01, Math.min(0.99, params.p ?? params.prob ?? 0.5));
    const probs = Array.from({ length: n + 1 }, (_, k) => binomialPmf(k, n, p));
    const maxP = Math.max(...probs, 0.01);
    const barSlot = plotW / (n + 1);
    const barW = Math.max(4, barSlot * 0.72);

    for (let k = 0; k <= n; k++) {
      const bh = (probs[k] / (maxP * 1.1)) * plotH;
      const bx = padLeft + k * barSlot + (barSlot - barW) / 2;
      const by = padTop + plotH - bh;
      body += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${tokens.accentPrimary}" opacity="0.85" />`;
    }
    body += `<text x="${width / 2}" y="${height - 18}" text-anchor="middle" fill="${tokens.textSecondary}" font-family="${escapeXml(tokens.fontMono)}" font-size="12">n = ${n}, p = ${p.toFixed(2)}</text>`;
  } else {
    // exponential
    const rate = Math.max(0.05, params.rate ?? params.lambda ?? 1);
    const xMax = 5 / rate;
    const pts: string[] = [];
    const fillPts: string[] = [`M ${padLeft} ${padTop + plotH}`];
    for (let i = 0; i <= 120; i++) {
      const x = (xMax * i) / 120;
      const pdf = rate * Math.exp(-rate * x);
      const px = padLeft + (plotW * i) / 120;
      const py = padTop + plotH - (pdf / (rate * 1.1)) * plotH;
      pts.push(`${i === 0 ? "M" : "L"} ${px.toFixed(2)} ${py.toFixed(2)}`);
      fillPts.push(`L ${px.toFixed(2)} ${py.toFixed(2)}`);
    }
    fillPts.push(`L ${padLeft + plotW} ${padTop + plotH} Z`);
    body += `<path d="${fillPts.join(" ")}" fill="${tokens.accentSecondary}" opacity="0.18" />`;
    body += `<path d="${pts.join(" ")}" fill="none" stroke="${tokens.accentSecondary}" stroke-width="2.5" />`;
    body += `<text x="${width / 2}" y="${height - 18}" text-anchor="middle" fill="${tokens.textSecondary}" font-family="${escapeXml(tokens.fontMono)}" font-size="12">λ = ${rate.toFixed(2)} (mean = ${(1 / rate).toFixed(2)})</text>`;
  }

  return wrapSvg(width, height, spec.title, tokens, body);
}

function compileStepWalkthrough(
  spec: InteractiveVisualSpec,
  activeStepIndex: number,
  tokens: VisualDesignTokens
): CompiledInteractiveSvgResult {
  const width = DEFAULT_WIDTH;
  const height = DEFAULT_HEIGHT;
  const steps = spec.steps ?? [];
  const idx = steps.length > 0 ? Math.max(0, Math.min(steps.length - 1, activeStepIndex)) : 0;
  const activeStep = steps[idx];

  let body = renderHeader(spec.title, spec.description, width, tokens);

  const highlightIds = activeStep?.highlightIds ?? [];
  if (highlightIds.length > 0) {
    const selectors = highlightIds
      .flatMap((id) => {
        const safe = id.replace(/[^a-zA-Z0-9_-]/g, "");
        return [`[data-object-id="${safe}"]`, `#${safe}`];
      })
      .join(", ");
    if (selectors) {
      body += `<style>${selectors} { stroke: ${tokens.accentPrimary} !important; stroke-width: 3px !important; filter: drop-shadow(0 0 6px ${tokens.accentPrimary}); }</style>`;
    }
  }

  if (spec.baseSvg) {
    body += `<g transform="translate(24, 56)">${sanitizeFragment(spec.baseSvg)}</g>`;
  } else if (steps.length > 0) {
    const count = steps.length;
    const cardW = Math.min(132, (width - 64 - (count - 1) * 16) / count);
    const startX = (width - (count * cardW + (count - 1) * 16)) / 2;
    const cardY = 120;

    for (let i = 0; i < count; i++) {
      const s = steps[i];
      const cx = startX + i * (cardW + 16);
      const isActive = i === idx || highlightIds.includes(s.id);
      const fill = isActive ? tokens.surfaceElevated : tokens.surface;
      const stroke = isActive ? tokens.accentPrimary : tokens.border;
      const sw = isActive ? 2.5 : 1.25;

      body += `<g data-object-id="${escapeXml(s.id)}">`;
      body += `<rect x="${cx.toFixed(1)}" y="${cardY}" width="${cardW.toFixed(1)}" height="76" rx="${tokens.cornerRadius}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
      body += `<text x="${(cx + cardW / 2).toFixed(1)}" y="${cardY + 26}" text-anchor="middle" fill="${tokens.accentPrimary}" font-family="${escapeXml(tokens.fontMono)}" font-size="11" font-weight="600">Step ${i + 1}</text>`;
      body += `<text x="${(cx + cardW / 2).toFixed(1)}" y="${cardY + 48}" text-anchor="middle" fill="${tokens.textPrimary}" font-family="${escapeXml(tokens.fontSans)}" font-size="11" font-weight="500">${escapeXml(s.title.slice(0, 18))}</text>`;
      body += `</g>`;

      if (i < count - 1) {
        const ax1 = cx + cardW + 2;
        const ax2 = cx + cardW + 14;
        const ay = cardY + 38;
        body += `<line x1="${ax1.toFixed(1)}" y1="${ay}" x2="${ax2.toFixed(1)}" y2="${ay}" stroke="${tokens.textSecondary}" stroke-width="1.5" />`;
      }
    }
  }

  if (activeStep?.svgOverlay) {
    body += `<g transform="translate(24, 56)">${sanitizeFragment(activeStep.svgOverlay)}</g>`;
  }

  if (activeStep) {
    const bannerY = height - 76;
    body += `<rect x="24" y="${bannerY}" width="${width - 48}" height="58" rx="${tokens.cornerRadius}" fill="${tokens.surfaceElevated}" stroke="${tokens.border}" stroke-width="1" />`;
    body += `<text x="38" y="${bannerY + 22}" fill="${tokens.accentPrimary}" font-family="${escapeXml(tokens.fontSans)}" font-size="12" font-weight="600">Step ${idx + 1}/${steps.length}: ${escapeXml(activeStep.title)}</text>`;
    body += `<text x="38" y="${bannerY + 42}" fill="${tokens.textSecondary}" font-family="${escapeXml(tokens.fontSans)}" font-size="11">${escapeXml(activeStep.description.slice(0, 88))}</text>`;
  }

  return wrapSvg(width, height, spec.title, tokens, body);
}

/**
 * Generates a static SVG snapshot for any InteractiveVisualSpec.
 */
export function compileInteractiveFallbackSvg(
  spec: InteractiveVisualSpec,
  paramOverrides?: Record<string, number>,
  activeStepIndex = 0,
  theme: VisualThemeMode = "light"
): CompiledInteractiveSvgResult {
  const tokens = getVisualDesignTokens(theme);
  const params = resolveParams(spec, paramOverrides);

  switch (spec.kind) {
    case "function-plot":
      return compileFunctionPlot(spec, params, tokens);
    case "physics-sandbox":
      return compilePhysicsSandbox(spec, params, tokens);
    case "distribution":
      return compileDistribution(spec, params, tokens);
    case "step-walkthrough":
      return compileStepWalkthrough(spec, activeStepIndex, tokens);
  }
}
