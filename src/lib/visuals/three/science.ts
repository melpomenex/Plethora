/** All geometry here is renderer-independent. Angles in the kernels are radians.
 * Parts are authored in the same right-handed, Y-up space as the measurements,
 * except where a demo explicitly reports a display scale. */
import type { Control, Part, V } from "./types.ts";

export const { sin, cos, sqrt, hypot, PI } = Math;
export const tau = 2 * PI,
  rad = PI / 180;
export const blue = "#4089f5",
  mint = "#0ab898",
  gold = "#f4a529",
  red = "#ed546a",
  violet = "#9769fa",
  slate = "#7993b5",
  ice = "#adceee";
export const O: V = [0, 0, 0];
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const sub = (a: V, b: V) => add(a, mul(b, -1));
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = ([x, y, z]: V, [u, v, w]: V): V => [
  y * w - z * v,
  z * u - x * w,
  x * v - y * u,
];
export const length = (a: V) => hypot(...a);
export const near = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-8 * Math.max(1, Math.abs(a), Math.abs(b));
export const polar = (a: number, r = 1): V => [r * cos(a), r * sin(a), 0];
export const xz = (a: number, r = 1, y = 0): V => [r * cos(a), y, -r * sin(a)];
export const control = (
  key: string,
  label: string,
  unit: string,
  min: number,
  max: number,
  step: number,
  initial: number,
  hint?: string
): Control => ({ key, label, unit, min, max, step, initial, hint });
export const ball = (id: string, at: V, radius: number, color: string, label?: string): Part => ({
  id,
  kind: "sphere",
  at,
  radius,
  color,
  label,
});
export const box = (id: string, at: V, size: V, color: string, opacity = 1): Part => ({
  id,
  kind: "box",
  at,
  size,
  color,
  opacity,
});
export const rod = (
  id: string,
  at: V,
  end: V,
  radius: number,
  color: string,
  label?: string
): Part => ({ id, kind: "cylinder", at, end, radius, color, label });
export const arrow = (id: string, at: V, end: V, color: string, label?: string): Part => ({
  id,
  kind: "arrow",
  at,
  end,
  color,
  label,
});
export const path = (id: string, points: V[], color: string, thickness = 0.025): Part => ({
  id,
  kind: "path",
  points,
  color,
  thickness,
});
export const sample = (steps: number, fn: (s: number) => V) =>
  Array.from({ length: steps + 1 }, (_, i) => fn(i / steps));
export const patch = (
  id: string,
  u: number,
  v: number,
  fn: (s: number, t: number) => V,
  color: string,
  opacity = 0.6
): Part => {
  const points: V[] = [],
    indices: number[] = [];
  for (let j = 0; j <= v; ++j)
    for (let i = 0; i <= u; ++i) {
      const n = points.length;
      points.push(fn(i / u, j / v));
      if (i < u && j < v) indices.push(n, n + 1, n + u + 1, n + 1, n + u + 2, n + u + 1);
    }
  return { kind: "mesh", id, points, indices, color, opacity };
};
export const cube = (id: string, frame: (p: V) => V, color: string, r = 0.022) => {
  const parts: Part[] = [];
  for (const i of [0, 1, 2])
    for (const a of [0, 1])
      for (const b of [0, 1]) {
        const at: V = [0, 0, 0];
        at[(i + 1) % 3] = a;
        at[(i + 2) % 3] = b;
        const end: V = [...at];
        end[i] = 1;
        if (length(sub(frame(end), frame(at))) > 1e-7)
          parts.push(rod(id + i + a + b, frame(at), frame(end), r, color));
      }
  return parts;
};

/** Revolve a rectangular profile to make a sleeve with a real through bore.
 * Separate vertex rows at the four profile edges preserve sharp normals. */
export function sleeve(
  id: string,
  bottom: number,
  top: number,
  bore: number,
  outer: number,
  color: string,
  label?: string
): Part {
  const points: V[] = [],
    indices: number[] = [];
  const profile = [
    [outer, bottom],
    [outer, top],
    [bore, top],
    [bore, bottom],
  ];
  const n = 36;
  for (let edge = 0; edge < 4; edge++) {
    const base = points.length;
    for (let i = 0; i < n; i++) {
      for (const [radius, y] of [profile[edge], profile[(edge + 1) % 4]])
        points.push(xz((tau * i) / n, radius, y));
      const a = base + 2 * i,
        b = base + 2 * ((i + 1) % n);
      indices.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  return { kind: "mesh", id, points, indices, color, label };
}
