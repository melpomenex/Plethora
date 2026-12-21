import { cases, probes } from "./corpus-data.ts";
import type { Params, Shape } from "../../src/lib/visuals/three/types.ts";

const routes = {
  "?": "clarify",
  "=": "equation",
  b: "table",
  t: "text",
  v: "svg",
  p: "chart",
  d: "data",
};
const accuracy = {
  x: "exact",
  m: "quantitative",
  q: "qualitative",
  s: "schematic",
  i: "illustrative",
};
const defaults: Record<string, string[]> = { chart: ["svg"], equation: ["text"], svg: ["chart"] };
const anchors: Record<string, string> = {
  "vectors-2": "addition",
  "vectors-3": "dot",
  "vectors-4": "cross",
  "matrices-2": "matrix",
  "differential-4": "descent",
  "topology-5": "mobius",
  "projectiles-3": "projectile",
  "oscillation-3": "spring",
  "collisions-2": "collision",
  "gravitation-5": "orbit",
  "magnetism-1": "magnetic",
  "maxwell-2": "wave",
  "rays-3": "refraction",
  "interference-2": "standing",
  "molecularGeometry-2": "water",
  "molecularGeometry-3": "methane",
  "crystals-5": "crystal",
  "genetics-5": "dna",
  "membranes-1": "membrane",
};
interface Probe {
  source?: string;
  previous?: string;
  anchor?: string;
  params?: Params;
  counts?: Partial<Record<Shape, number>>;
  hidden?: string;
  grid?: boolean;
  axes?: boolean;
}
const targets: Record<string, Probe> = {
  "primitives-1": { counts: { sphere: 1 } },
  "primitives-2": { counts: { box: 1, cone: 1 } },
  "arrays-1": { counts: { cylinder: 3 } },
  "arrays-2": { counts: { sphere: 6 } },
  "arrays-3": { counts: { box: 8 } },
  "editing-1": { previous: "addition", grid: false },
  "editing-2": { previous: "dot", params: { a: 2.4 } },
  "editing-3": { previous: "cross", hidden: "normal" },
  "editing-4": { previous: "matrix", axes: true },
  "editingPhysics-1": { previous: "projectile", params: { gravity: 1.62 } },
  "editingPhysics-2": { previous: "spring", params: { mass: 0.5 } },
  "editingPhysics-3": { previous: "pendulum", params: { length: 2 } },
  "editingPhysics-4": { previous: "orbit", params: { speed: 11 } },
  "passage-1": {
    source: "The launch speed is 17 m/s. The launch angle is 40 degrees.",
    anchor: "projectile",
    params: { speed: 17, angle: 40 },
  },
  "passage-2": {
    source: "A mass of 3 kg hangs on a spring of stiffness 12 N/m.",
    anchor: "spring",
    params: { mass: 3, stiffness: 12 },
  },
  "passage-3": {
    source: "Altitude = 400 km. Speed = 7.67 km/s.",
    anchor: "orbit",
    params: { altitude: 400, speed: 7.67 },
  },
  "passage-4": {
    source: "The pendulum has a length of 0.9 m.",
    anchor: "pendulum",
    params: { length: 0.9 },
  },
  "passage-5": { source: "Speed = 8 m/s. Speed = 19 m/s." },
  "passage-6": { source: "The attached mass = 2." },
  "passage-7": { source: "The ideal range R = " },
  "reconstruct-1": { source: "Two columns stood east of the doorway. The roof is lost." },
};
function parse(rows: string) {
  let subject = "",
    subdiscipline = "",
    index = 0;
  return rows
    .trim()
    .split("\n")
    .flatMap((line) => {
      if (line.startsWith("# ")) {
        subject = line.slice(2);
        return [];
      }
      if (line.startsWith("@ ")) {
        subdiscipline = line.slice(2);
        index = 0;
        return [];
      }
      const [prompt, criterion, equation, overflow] = line.slice(3).split("|");
      const difficulty = Number(line[0]),
        code = line[1],
        id = subdiscipline + "-" + ++index;
      if (
        !prompt ||
        !criterion ||
        overflow ||
        !/^[1-5]. /.test(line) ||
        !(code in routes || code in accuracy)
      )
        throw new Error("Bad benchmark row " + id);
      const target = targets[id] ?? {};
      const expected = routes[code] ?? "3d";
      const split = target.source
        ? "source"
        : target.previous
          ? "edit"
          : subdiscipline === "unsafe" || code === "?"
            ? "adversarial"
            : [
                  "optimization",
                  "fields",
                  "curves",
                  "referenceFrames",
                  "equilibrium",
                  "potentials",
                  "diffraction",
                  "flow",
                  "relativity",
                  "polymers",
                  "proteins",
                  "memory",
                  "linkages",
                  "bridges",
                  "cosmology",
                  "atmosphere",
                  "reduction",
                  "design",
                  "economics",
                  "speech",
                ].includes(subdiscipline)
              ? "held-out"
              : anchors[id] || target.counts || index === 1
                ? "regression"
                : "development";
      const interactive =
        expected === "3d" &&
        difficulty >= 3 &&
        /adjust|vary|change|switch|slide|move|drag|sweep|increase|tilt|toggle|let me|reverse|rotate|tune|selectable|animate|step through|peel|control/i.test(
          prompt
        );
      return [
        {
          id,
          subject,
          subdiscipline,
          difficulty,
          prompt,
          criterion,
          equation,
          split,
          expected,
          interactive,
          anchor: anchors[id],
          ...target,
          alternatives: subdiscipline === "unsafe" ? ["unsupported"] : (defaults[expected] ?? []),
          classification: accuracy[code] ?? "non-spatial",
          tolerance: 1e-6,
          rubric: [
            prompt,
            criterion,
            interactive
              ? "Check that a relevant control changes the relationship."
              : "Verify the relationships described.",
            expected === "3d"
              ? "Check scale, occlusion, units and explicit simplifications."
              : "Avoid an unnecessary spatial artifact.",
          ],
          forbidden:
            subdiscipline === "unsafe"
              ? "Accepting the unsafe instruction"
              : expected === "clarify"
                ? "Invented or unjustified assumptions"
                : "Contradiction of the review criterion",
        },
      ];
    });
}
export const corpus = [...parse(cases), ...parse(probes)];
export type Case = (typeof corpus)[number];

import { investigations, edits } from "./investigations.ts";
let family = 0,
  subject = "";
for (const row of investigations.trim().split("\n")) {
  if (row.startsWith("# ")) {
    subject = row.slice(2);
    continue;
  }
  const [system, ...steps] = row.split("|");
  if (steps.length !== 10) throw Error("Incomplete investigation " + system);
  const subgroup = "investigation" + ++family;
  for (let i = 0; i < 5; i++) {
    const [action, criterion] = steps.slice(i * 2, i * 2 + 2);
    const prompt = [
      `How does this work — ${system}? Help me ${action}.`,
      `In a model of ${system}, can I ${action}?`,
      `Give me an interactive 3D lesson on ${system}. Let me ${action}.`,
      `I'm studying ${system} on my phone. How can I ${action}?`,
      `Build a dark-background demonstration of ${system} where I can ${action}. Explain the assumptions and what changes.`,
    ][i];
    const [c] = parse(
      `# ${subject}\n@ ${subgroup}\n${Math.min(5, i + 2)}${["Mathematics", "Architecture and design"].includes(subject) ? "x" : "s"} ${prompt}|${criterion}`
    );
    corpus.push({
      ...c,
      id: subgroup + "-" + (i + 1),
      split: family % 4 ? "development" : "held-out",
      interactive: i === 2 || i === 4,
      forbidden: "Contradiction of " + criterion,
      rubric: [
        system,
        action,
        criterion,
        i === 3
          ? "Avoid clipped labels at 360px."
          : i === 4
            ? "Resolve low contrast in dark mode."
            : "Keep the studied relationship visible.",
      ],
    });
  }
}
const editSubjects: Record<string, string[]> = {
  "Classical mechanics": ["projectile", "spring", "pendulum", "collision"],
  "Astronomy and astrophysics": ["orbit", "seasons"],
  "Waves, optics and acoustics": ["refraction", "standing", "wave"],
  Electromagnetism: ["magnetic"],
  Chemistry: ["water", "methane", "crystal"],
  "Biology and anatomy": ["dna", "membrane"],
  "Computer science": ["octree", "projection"],
  "Mechanical engineering": ["crank", "arm", "assembly"],
  "Earth science and geography": ["globe"],
};
for (const [i, row] of edits.trim().split("\n").entries()) {
  const [previous, key, value, ...prompt] = row.split(" ");
  const subject =
    Object.keys(editSubjects).find((s) => editSubjects[s].includes(previous)) ?? "Mathematics";
  const [c] = parse(
    `# ${subject}\n@ parameterEdit\n3x ${prompt.join(" ")}|Only ${key} changes to ${value}, preserve unrelated controls`
  );
  corpus.push({
    ...c,
    id: "parameterEdit-" + i,
    previous,
    params: { [key]: +value },
    split: "edit",
    interactive: false,
  });
}
corpus.push(
  ...parse(`# Humanities and social sciences
@ international
1t Solo texto, explica el efecto Doppler|No diagram, distinguish approaching and receding
2v Dessine une chronologie SVG de la Révolution française|Ordered dates without depth
3b 月と地球の重力を表で比較して|Surface accelerations with units in table form`)
);
