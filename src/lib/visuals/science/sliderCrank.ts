import type { Part, Scene } from "../three/types";

// Only specialize the inline, dimensionless, single-linkage case. Leave
// physical units, additional givens and nonstandard mechanisms to planning.
export function sliderCrankDimensions(question: string) {
  if (
    !/\bslider[-– ]crank\b/i.test(question) ||
    !/\banimat(?:e|ed|ion)\b/i.test(question) ||
    /\b(?:offset|eccentric|inverted|rpm|speed|velocity|acceleration|force|compare|multiple|no|without|not|svg)\b/i.test(
      question
    )
  )
    return;
  const text = question.toLowerCase().replace(/\b3[- ]?d\b/g, "");
  if (text.match(/\d+(?:\.\d+)?/g)?.length !== 2) return;
  function dimension(noun: string) {
    const value = String.raw`(?<![\w.+−-])(\d+(?:\.\d+)?)[- ]units?\b`;
    return Number(
      text.match(new RegExp(value + " +" + noun + "\\b"))?.[1] ??
        text.match(new RegExp("\\b" + noun + "(?: length)?(?: of| is| =)? +" + value))?.[1]
    );
  }
  const radius = dimension("crank radius"),
    length = dimension("connecting[- ]rod");
  if (radius >= 0.5 && length >= 1.5 * radius && length <= 20 && length <= 10 * radius)
    return { radius, length };
}

type Dimensions = NonNullable<ReturnType<typeof sliderCrankDimensions>>;

export function sliderCrankScene({ radius: r, length: l }: Dimensions): Scene {
  const pin = ["pinX", "pinY", 0] as const;
  return {
    version: 1,
    id: "inline",
    revision: 0,
    title: "Slider-crank mechanism",
    duration: 4,
    params: { angle: 45 },
    controls: [
      {
        key: "angle",
        label: "Crank angle at t = 0",
        unit: "°",
        min: 0,
        max: 360,
        step: 1,
        initial: 45,
      },
    ],
    derived: {
      angleDeg: "angle+90*t",
      pinX: `${r}*cos(angleDeg*pi/180)`,
      pinY: `${r}*sin(angleDeg*pi/180)`,
      pistonX: `pinX+sqrt(${l}*${l}-pinY*pinY)`,
      rodLength: "sqrt((pistonX-pinX)*(pistonX-pinX)+pinY*pinY)",
    },
    objects: [
      {
        id: "crank",
        kind: "cylinder",
        at: [0, 0, 0],
        end: [...pin],
        radius: r * 0.075,
        color: "#0891b2",
        label: "Crank",
      },
      {
        id: "rod",
        kind: "cylinder",
        at: [...pin],
        end: ["pistonX", 0, 0],
        radius: r * 0.055,
        color: "#e89520",
        label: "Connecting rod",
      },
      {
        id: "piston",
        kind: "box",
        at: ["pistonX", 0, 0],
        size: [r * 0.58, r * 0.54, r * 0.45],
        color: "#64748b",
        label: "Piston",
      },
      { id: "pivot", kind: "sphere", at: [0, 0, 0], radius: r * 0.13, color: "#334155" },
      { id: "pin", kind: "sphere", at: [...pin], radius: r * 0.115, color: "#334155" },
      ...[-1, 1].map((sign, i) => ({
        id: "rail" + i,
        kind: "box" as const,
        at: [l, sign * r * 0.32, 0] as [number, number, number],
        size: [r * 2.8, r * 0.07, r * 0.5] as [number, number, number],
        color: "#94a3b8",
      })),
    ],
  };
}

// Measure the rendered linkage independently of the formula used to build it.
export function matchesLinkage(
  { radius, length }: Dimensions,
  parts: Part[],
  values: Record<string, number | string>,
  degrees: number
) {
  const crank = parts.find((p) => p.id === "crank" && p.kind === "cylinder"),
    rod = parts.find((p) => p.id === "rod" && p.kind === "cylinder"),
    piston = parts.find((p) => p.id === "piston" && p.kind === "box");
  const theta = (degrees * Math.PI) / 180;
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const point = (p: number[] | undefined, x: number, y: number) =>
    p && near(p[0], x) && near(p[1], y) && near(p[2], 0);
  return (
    crank?.end &&
    rod?.end &&
    point(crank.at, 0, 0) &&
    point(crank.end, radius * Math.cos(theta), radius * Math.sin(theta)) &&
    point(rod.at, crank.end[0], crank.end[1]) &&
    rod.end[0] > crank.end[0] &&
    point(rod.end, Number(values.pistonX), 0) &&
    point(piston?.at, rod.end[0], 0) &&
    near(Math.hypot(rod.end[0] - crank.end[0], crank.end[1]), length) &&
    near(Number(values.rodLength), length) &&
    near(Number(values.angleDeg), degrees)
  );
}
