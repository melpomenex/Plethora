import { requestFor, incidence } from "./request";
import { template, validate } from "../three/core";
import { textOnly } from "../three/inlineCatalog";
import type { Item, Control, Scene, V } from "../three/types";
import type { StudyResult } from "./result";
import { tunnelingScene } from "./builders";

export function scienceOpeningView(scene: Scene) {
  return scene.template === "refraction" ||
    ["airWater", "lensTwoF", "junePolar", "tunneling"].includes(scene.id)
    ? ("Front" as const)
    : undefined;
}

const axisColor = "#8392a6",
  gold = "#e6a133",
  teal = "#31b899",
  red = "#e95f75",
  blue = "#5493ec";
const zero: V = [0, 0, 0];
const line = (id: string, at: V, end: V, color = axisColor, label?: string): Item => ({
  id,
  kind: "line",
  at,
  end,
  color,
  ...(label ? { label } : {}),
});
const ray = (id: string, at: V, end: V, color: string, label?: string): Item => ({
  id,
  kind: "arrow",
  at,
  end,
  color,
  ...(label ? { label } : {}),
});
const dot = (id: string, at: V, color: string, label: string): Item => ({
  id,
  kind: "sphere",
  at,
  radius: 0.09,
  color,
  label,
});
const base = (id: string, title: string, objects: Item[], controls: Control[] = []): Scene => ({
  version: 1,
  id,
  revision: 0,
  title,
  objects,
  controls,
  params: {},
  axes: false,
  grid: false,
});
const slider = (
  key: string,
  label: string,
  min: number,
  max: number,
  initial: number,
  unit = "°"
): Control => ({ key, label, min, max, initial, unit, step: unit === "°" ? 1 : 0.05 });
function result(input: Scene, explanation: string): StudyResult {
  return {
    scene: validate(input),
    representation: "3d",
    strategy: "study-science-correction",
    message: "",
    explanation,
  };
}
/** Conservative exact examples, used as repair candidates only, never as critic verdicts. */
export function knownScienceRepair(q: string): StudyResult | undefined {
  if (
    textOnly(q) ||
    /\b(?:derive|quiz|hint only|without visuals|use my data|use the figure|compare with|two barriers|double barrier|infinite height|delta barrier)\b/i.test(
      q
    )
  )
    return;
  if (
    /\b(?:bcc|body[- ]cent(?:er|re)ed\s+cubic)\b/i.test(q) &&
    !/\b(?:fcc|face[- ]cent(?:er|re)ed|packing fraction|reciprocal|diffraction|nearest.neighbor)\b/i.test(
      q
    )
  )
    return result(
      template("crystal", { type: 1 }),
      "Eight corner sites each contribute one eighth of an atom, and the body center contributes one whole atom. A body-centered cubic cell therefore contains two atoms by shared-site counting."
    );
  if (
    /(?:cross product|cross\s+B|cross\s+A|×)/i.test(q) &&
    /\b(?:swap|swapping|both|reverse)\b/i.test(q) &&
    /\b(?:parallel|angle)\b/i.test(q)
  ) {
    const both = q.match(/length\s+(\d+(?:\.\d+)?)\s+and\s+(?:length\s+)?(\d+(?:\.\d+)?)/i);
    const facts = requestFor(q).facts;
    const [a, b] = both
      ? [+both[1], +both[2]]
      : ["A", "B"].map((key) => facts.find((f) => f.key === key)?.value);
    if (a === undefined || b === undefined) return;
    if (a <= 0 || b <= 0 || a > 10 || b > 10) return;
    return result(
      base(
        "crossSwap",
        "Opposite cross products",
        [
          ray("a", zero, [a, 0, 0], blue, "A"),
          {
            id: "b",
            kind: "arrow",
            at: zero,
            end: [b + "*cos(theta*pi/180)", 0, "-" + b + "*sin(theta*pi/180)"],
            color: red,
            label: "B",
          },
          { id: "ab", kind: "cross", refs: ["a", "b"], color: teal, label: "A × B" },
          { id: "ba", kind: "cross", refs: ["b", "a"], color: gold, label: "B × A" },
        ],
        [slider("theta", "Angle between A and B", 0, 180, 60)]
      ),
      "Swapping the operands reverses the normal without changing its magnitude. Both magnitudes are " +
        a * b +
        " × sin(θ) for 0° through 180°: zero when parallel or antiparallel, and " +
        a * b +
        " at 90°."
    );
  }
  if (
    /\b(?:underwater|from water|water[- ]to[- ]air)\b/i.test(q) &&
    /\b(?:light|ray|beam|flashlight)\b/i.test(q) &&
    /\b(?:air|critical|escap\w*|get out|disappear\w*)\b/i.test(q)
  ) {
    const a = incidence(q) ?? 60;
    if (a < 1 || a > 89) return;
    return result(
      template("refraction", { index: 1.333, angle: a }),
      "For light traveling from water into air the critical angle is about 48.6° to the normal. Below it a transmitted ray can leave the water; above it only the reflected ray propagates. The incidence control measures the angle to the normal."
    );
  }
  const air = /\bair\b.{0,28}\b(?:into|to|enters?)\b.{0,12}\bwater\b/i.test(q);
  const inc = q.match(/\b(\d+(?:\.\d+)?)\s*(?:degrees?\b|°)/i);
  if (
    air &&
    inc &&
    /normal|surface/i.test(q) &&
    !/\b(?:wavelength|polariz\w*|critical)\b/i.test(q)
  ) {
    const a = (incidence(q)! * Math.PI) / 180;
    if (a <= 0 || a >= Math.PI / 2) return;
    const b = Math.asin(Math.sin(a) / 1.333);
    return result(
      base("airWater", "Refraction from air into water", [
        {
          id: "water",
          kind: "box",
          at: [0, -1, 0],
          size: [5, 2, 1.5],
          color: blue,
          opacity: 0.24,
          label: "Water",
        },
        line("surfaceBoundary", [-2.5, 0, 0], [2.5, 0, 0], blue, "Air–water surface"),
        line("normal", [0, -2, 0], [0, 2, 0], axisColor, "Normal"),
        dot("airLabel", [-1.9, 1.35, 0], gold, "Air"),
        ray("incoming", [-2 * Math.sin(a), 2 * Math.cos(a), 0], zero, gold, "Incident from air"),
        ray("refracted", zero, [2 * Math.sin(b), -2 * Math.cos(b), 0], teal, "Refracted in water"),
      ]),
      "Snell’s law gives a transmitted angle of about " +
        ((b * 180) / Math.PI).toFixed(1) +
        "° for " +
        inc[1] +
        "° incidence. The ray bends toward the normal because water has a higher refractive index than air."
    );
  }
  if (
    /\bthin converging lens\b/i.test(q) &&
    /twice the focal length|\b2\s*f\b/i.test(q) &&
    /principal rays?/i.test(q)
  ) {
    return result(
      base("lensTwoF", "Thin converging lens: object at 2f", [
        line("opticalAxis", [-3, 0, 0], [3, 0, 0]),
        line("lens", [0, -1.6, 0], [0, 1.6, 0], blue, "Lens"),
        ray("object", [-2, 0, 0], [-2, 1, 0], blue, "Object at −2f"),
        ray("image", [2, 0, 0], [2, -1, 0], red, "Image at +2f"),
        dot("nearFocus", [-1, 0, 0], axisColor, "−f"),
        dot("farFocus", [1, 0, 0], axisColor, "+f"),
        line("parallelIn", [-2, 1, 0], [0, 1, 0], gold),
        line("parallelOut", [0, 1, 0], [2, -1, 0], gold),
        line("centerRay", [-2, 1, 0], [2, -1, 0], teal),
        line("focusIn", [-2, 1, 0], [0, -1, 0], "#a981de"),
        line("focusOut", [0, -1, 0], [2, -1, 0], "#a981de"),
      ]),
      "A thin converging lens forms a real, inverted image of equal size at twice the focal distance. The parallel ray bends through the far focus, the central ray goes straight, and the ray through the near focus emerges parallel to the axis."
    );
  }
  if (
    /\b(?:barrier|tunnell?ing)\b/i.test(q) &&
    /\b(?:zero[- ]width|width.{0,16}zero)\b/i.test(q) &&
    /\bfinite\b/i.test(q)
  ) {
    const s = tunnelingScene();
    s.controls![0] = slider("width", "Barrier width", 0, 2.4, 1.1, "scaled units");
    s.objects = s.objects.map((o) =>
      o.id === "barrier"
        ? { ...o, size: ["max(width,0.001)", 1.6, 0.85], visible: "width" }
        : o.id === "inside"
          ? { ...o, visible: "width" }
          : o
    );
    s.derived = { ...s.derived, ReflectionPct: "100*(1-trans)" };
    return result(
      s,
      "For a fixed finite barrier height, reducing width to zero eliminates reflection and gives unit transmission. The curves show the steady probability density, not a particle’s path. At zero width they join as a constant line."
    );
  }
  if (
    /\bjune\b/i.test(q) &&
    /midnight sun|arctic|antarctica/i.test(q) &&
    /day[- ]night|terminator/i.test(q)
  ) {
    const tilt = (23.44 * Math.PI) / 180,
      pole: V = [Math.sin(tilt), Math.cos(tilt), 0];
    const opp: V = pole.map((x) => -x) as V;
    return result(
      base("junePolar", "June solstice: light at the poles", [
        { id: "sun", kind: "sphere", at: [3, 0, 0], radius: 0.57, color: gold, label: "Sun" },
        {
          id: "day",
          kind: "surface",
          point: ["cos(pi*v/2)", "sin(pi*v/2)*cos(2*pi*u)", "sin(pi*v/2)*sin(2*pi*u)"],
          color: "#61b5f5",
        },
        {
          id: "night",
          kind: "surface",
          point: ["-cos(pi*v/2)", "sin(pi*v/2)*cos(2*pi*u)", "sin(pi*v/2)*sin(2*pi*u)"],
          color: "#203554",
        },
        {
          id: "terminator",
          kind: "curve",
          point: [0, "cos(2*pi*u)", "sin(2*pi*u)"],
          color: "#b4c8e2",
          label: "Terminator · x = 0",
          thickness: 0.027,
        },
        line("axis", opp.map((x) => 1.3 * x) as V, pole.map((x) => 1.3 * x) as V, axisColor),
        dot("north", pole.map((x) => 1.06 * x) as V, teal, "North Pole · sunlit"),
        dot("south", opp.map((x) => 1.06 * x) as V, red, "South Pole · dark"),
        ray("sunlight", [2.35, 0, 0], [1.15, 0, 0], gold, "Sunlight"),
      ]),
      "At the June solstice the North Pole is tilted toward sunlight and stays on the lit side; the South Pole stays on the dark side. The boundary is perpendicular to sunlight and does not pass through either pole at the solstice. The colored pole markers sit just above the globe for visibility; sizes and separations are schematic."
    );
  }
}
