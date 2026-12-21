import { contradictions, type RelationCode } from "./relations";
import type { ValidationReport } from "../types";

type Point = [number, number];
type Transform = (p: Point) => Point;
function transform(raw: string): Transform {
  const ops: Transform[] = [];
  if (raw.length > 1024) throw Error();
  for (const m of raw.matchAll(/([A-Za-z]+)\s*\(([^()]*)\)/g)) {
    const args = m[2]
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (!args.every(Number.isFinite)) throw Error();
    const [a, b, c, d, e, f] = args;
    if (m[1] === "matrix" && args.length === 6)
      ops.push(([x, y]) => [a * x + c * y + e, b * x + d * y + f]);
    else if (m[1] === "translate" && args.length <= 2) ops.push(([x, y]) => [x + a, y + (b ?? 0)]);
    else if (m[1] === "scale" && args.length <= 2) ops.push(([x, y]) => [x * a, y * (b ?? a)]);
    else if (m[1] === "rotate" && [1, 3].includes(args.length)) {
      const cos = Math.cos((a * Math.PI) / 180),
        sin = Math.sin((a * Math.PI) / 180),
        u = b ?? 0,
        v = c ?? 0;
      ops.push(([x, y]) => [u + cos * (x - u) - sin * (y - v), v + sin * (x - u) + cos * (y - v)]);
    } else throw Error();
  }
  if (raw.replace(/[A-Za-z]+\s*\([^()]*\)/g, "").replace(/[\s,]/g, "")) throw Error();
  return (p) => ops.reduceRight((v, op) => op(v), p);
}
export type Finding = {
  code: RelationCode | "GRAVITY_DIRECTION" | "OFFSCREEN_LABEL" | "OPEN_CIRCUIT" | "CLIPPED_ARROW";
  index: number;
  observed: number;
  expected: number;
  tolerance: number;
  blocking: true;
};
export type Measurement = {
  version: 1;
  scope: "partial" | "unsupported" | "unavailable";
  findings: Finding[];
  lines: number;
  labels: number;
};
export function measureSanitized(svg: string, question = ""): Measurement {
  const result: Measurement = {
    version: 1,
    scope: "unsupported",
    findings: [],
    lines: 0,
    labels: 0,
  };
  if (!svg || svg.length > 262144 || typeof DOMParser === "undefined") {
    result.scope = "unavailable";
    return result;
  }
  const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
  if (root.localName !== "svg") return result;
  const view = root
    .getAttribute("viewBox")
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  const outside = ([x, y]: Point) =>
    view?.length === 4 &&
    (x < view[0] || y < view[1] || x > view[0] + view[2] || y > view[1] + view[3]);
  const nodes = root.querySelectorAll("line,text");
  if (nodes.length > 1024) return result;
  const marks: { id: string; at: Point; end: Point }[] = [];
  const wires: Point[][] = [];
  const fail = (
    code: Finding["code"],
    index: number,
    observed: number,
    expected = 0,
    tolerance = 0
  ) => {
    if (result.findings.length < 12)
      result.findings.push({ code, index, observed, expected, tolerance, blocking: true });
  };
  nodes.forEach((node, i) => {
    if (node.closest("defs,marker,symbol,clipPath,mask")) return;
    try {
      const chain: Transform[] = [];
      for (let el: Element | null = node; el; el = el.parentElement) {
        if (
          (el.localName === "svg" && el !== root) ||
          chain.length > 32 ||
          el.hasAttribute("style")
        )
          return;
        if (el.hasAttribute("transform")) chain.push(transform(el.getAttribute("transform")!));
      }
      const point = (suffix: string) => {
        const p = chain.reduce((v, op) => op(v), [
          Number(node.getAttribute("x" + suffix)),
          Number(node.getAttribute("y" + suffix)),
        ] as Point);
        if (!p.every(Number.isFinite)) throw Error();
        return p;
      };
      if (node.localName === "text") {
        if (node.hasAttribute("dx") || node.hasAttribute("dy")) return;
        result.labels++;
        if (outside(point(""))) fail("OFFSCREEN_LABEL", i, 1);
        return;
      }
      let a = point("1"),
        b = point("2");
      result.lines++;
      if (/^wire(?:[-_]|\d|$)/i.test(node.id)) wires.push([a, b]);
      const start = node.hasAttribute("marker-start"),
        end = node.hasAttribute("marker-end");
      if (start && !end) [a, b] = [b, a];
      if (node.id) marks.push({ id: node.id, at: a, end: b });
      if (start === end) return;
      if (outside(a) || outside(b)) fail("CLIPPED_ARROW", i, 1);
      if (/^(?:gravity|weight|mg)(?:[-_]|$)/i.test(node.id)) {
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const cosine = length ? (b[1] - a[1]) / length : 0;
        if (cosine < 0.999) fail("GRAVITY_DIRECTION", i, cosine, 1, 0.001);
      }
    } catch {
      /* Unsupported coordinate syntax remains unmeasured. */
    }
  });
  // Explicit closed wire networks connect at coincident endpoints only. A crossing is not a node.
  if (root.id === "closed-circuit" && wires.length > 1 && wires.length <= 128) {
    wires.forEach((wire, i) => {
      if (
        wire.some(
          ([x, y]) =>
            !wires.some(
              (other, j) => i !== j && other.some(([u, v]) => Math.hypot(u - x, v - y) < 1e-5)
            )
        )
      )
        fail("OPEN_CIRCUIT", i, 1);
    });
  }
  for (const code of contradictions(marks, question)) fail(code, -1, 1);
  if (result.lines || result.labels) result.scope = "partial";
  return result;
}
export function attachMeasurements(report: ValidationReport, svg: string): ValidationReport {
  const science = measureSanitized(svg);
  return {
    ...report,
    science,
    scientificallyChecked:
      science.findings.length > 0 || report.issues.some((i) => i.category === "scientific"),
    ...(science.findings.length
      ? {
          status: "invalid" as const,
          issues: [
            ...report.issues,
            ...science.findings.map((f) => ({
              code: f.code,
              severity: "error" as const,
              category: "scientific" as const,
              suggestion: "Correct the measured geometry before publishing.",
            })),
          ],
        }
      : {}),
  };
}
export function blocked(report: ValidationReport) {
  return (
    !report.structuralValid ||
    report.status === "invalid" ||
    report.issues.some((i) => i.severity === "error" && i.category === "scientific")
  );
}
