import type { RendererInputs } from "../types";

export interface SceneDrawContext {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  timeSec: number;
  density: number;
  staticOnly: boolean;
  paletteId?: string;
}

export interface SceneLayer {
  id: string;
  /** Layer draw callback. */
  draw: (dc: SceneDrawContext) => void;
}

export interface LayeredSceneDefinition {
  id: string;
  /** Default static time (seconds) when reduced-motion / staticOnly is active. */
  staticTimeSec?: number;
  layers: SceneLayer[];
}

/** Draw all layers of a scene in order for a given timestamp. */
export function drawLayeredSceneFrame(
  scene: LayeredSceneDefinition,
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  density: number,
  staticOnly: boolean,
  paletteId?: string
): void {
  if (width <= 0 || height <= 0) return;
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  const safeDensity = Number.isFinite(density) ? Math.max(0.1, Math.min(4, density)) : 1;
  ctx.clearRect(0, 0, width, height);
  const dc: SceneDrawContext = {
    ctx,
    width,
    height,
    timeSec: staticOnly ? (scene.staticTimeSec ?? 4.2) : safeTime,
    density: safeDensity,
    staticOnly,
    paletteId,
  };
  for (const layer of scene.layers) {
    ctx.save();
    layer.draw(dc);
    ctx.restore();
  }
}

/** Deterministic seeded PRNG (Mulberry32) for procedural scenes. */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Draw inside a perspective/skew-aligned masked viewport (used for Retro Futurism CRTs).
 */
export function withMaskedViewport(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number; skewY?: number; radius?: number },
  drawFn: (w: number, h: number) => void
): void {
  ctx.save();
  ctx.translate(rect.x, rect.y);
  if (rect.skewY) {
    ctx.transform(1, rect.skewY, 0, 1, 0, 0);
  }
  const r = rect.radius ?? 6;
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(rect.w - r, 0);
  ctx.quadraticCurveTo(rect.w, 0, rect.w, r);
  ctx.lineTo(rect.w, rect.h - r);
  ctx.quadraticCurveTo(rect.w, rect.h, rect.w - r, rect.h);
  ctx.lineTo(r, rect.h);
  ctx.quadraticCurveTo(0, rect.h, 0, rect.h - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.clip();
  drawFn(rect.w, rect.h);
  ctx.restore();
}

export function inputsToStaticOnly(inputs: RendererInputs): boolean {
  return Boolean(inputs.environment.reducedMotion || !inputs.environment.animationsEnabled);
}
