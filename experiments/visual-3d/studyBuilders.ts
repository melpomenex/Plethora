import { template } from "../../src/lib/visuals/three/core";
import { textOnly } from "../../src/lib/visuals/three/inlineCatalog";
import type { Control, Item, Scene, V } from "../../src/lib/visuals/three/types";
import { verifyScene } from "../../src/lib/visuals/three/verification";
import type { StudyResult } from "./studyAnswer";

type Halogen = "F" | "Cl" | "Br" | "I";
export type StudyPlan =
  | { id: "enantiomers"; halogens: [Halogen, Halogen, Halogen] }
  | { id: "tunneling" }
  | { id: "octree" }
  | { id: "seasons" }
  | { id: "waterAirReflection" }
  | { id: "magnetic"; downward: boolean };

/** Narrow, reviewable eligibility; unfamiliar requests keep the existing generation path. */
export function studyPlan(question: string): StudyPlan | undefined {
  if (
    question.length > 1600 ||
    textOnly(question) ||
    /\b(?:2d|svg|real[- ]?time|wave\s?packet|double barrier|potential well|step potential|above the barrier|no spoilers|quiz|hint only|one[- ]sentence|derive|calculate|compute|simulate exactly|other than)\b/i.test(
      question
    ) ||
    /\b\d+(?:\.\d+)?\s*(?:eV|nm|amps?|A\b|mA|cm|mm|Hz|degrees)\b/.test(question)
  )
    return;
  if (
    /\b(?:enantiomers?|chiral(?:ity)?|mirror[- ]image)\b/i.test(question) &&
    /\b(?:carbon|C)\b/i.test(question) &&
    !/\b(?:alanine|lactic|sugar|amino|optical rotation|R\/S|absolute configuration|two stereocenters|multiple stereocenters)\b/i.test(
      question
    )
  ) {
    const has = (re: RegExp) => re.test(question);
    const options: [Halogen, RegExp][] = [
      ["F", /\bF\b|\bfluor(?:ine|o)\b/i],
      ["Cl", /\bCl\b|\bchlor(?:ine|o)\b/i],
      ["Br", /\bBr\b|\bbrom(?:ine|o)\b/i],
      ["I", /\bI(?=\s*(?:[,.)]|$))|\biod(?:ine|o)\b/],
    ];
    const halogens = options.filter(([, re]) => has(re)).map(([symbol]) => symbol);
    if (halogens.length === 3 && /\b(?:H|hydrogen)\b/i.test(question))
      return { id: "enantiomers", halogens: halogens as [Halogen, Halogen, Halogen] };
  }
  const tunnelingLanguage =
    /\b(?:tunnell?ing|tunnels? through)\b/i.test(question) ||
    (/\b(?:electron|quantum|wave\s?function)\b/i.test(question) &&
      /\bbarrier\b/i.test(question) &&
      /\b(?:below|less|lower|not enough|insufficient)\b/i.test(question) &&
      /\benergy\b/i.test(question));
  if (
    tunnelingLanguage &&
    /\b(?:quantum|wavefunction|wave function|barrier)\b/i.test(question) &&
    !/\b(?:real part|imaginary part|current density|scanning|microscope|alpha decay|fusion|resonant)\b/i.test(
      question
    )
  )
    return { id: "tunneling" };
  if (
    /\boctrees?\b/i.test(question) &&
    /\b(?:subdivid\w*|split\w*|refin\w*|octants?|eight|children|depth|point)\b/i.test(question) &&
    !/\b(?:quadtree|kd[- ]?tree|bounding volume|code|implement|full tree|all eight again)\b/i.test(
      question
    ) &&
    !/\b(?:depth|level)\s*(?:=|of|at)?\s*\d+/i.test(question)
  )
    return { id: "octree" };
  if (
    (/\b(?:seasons?|solstices?|equinox(?:es)?|axial tilt)\b/i.test(question) ||
      (/\bsummer\b/i.test(question) && /\b(?:winter|snow)\b/i.test(question))) &&
    /\b(?:earth|sun|hemisphere|canada|australia|december|june)\b/i.test(question) &&
    !/\b(?:mars|uranus|moon|eclipse|latitude of|at my location)\b/i.test(question)
  )
    return { id: "seasons" };
  if (
    /\b(?:flashlight|light|ray|beam)\b/i.test(question) &&
    /\b(?:underwater|from (?:the )?water|water[- ]to[- ]air)\b/i.test(question) &&
    /\b(?:reflect\w*|escap\w*|critical angle)\b/i.test(question) &&
    /\b(?:surface|air|escap\w*)\b/i.test(question) &&
    !/\b(?:wavelength|polarization|glass|dispersion|laser power|fresnel)\b/i.test(question) &&
    !/\b\d+(?:\.\d+)?\s*°/.test(question)
  )
    return { id: "waterAirReflection" };
  if (
    /\b(?:magnetic field|field lines|right[- ]hand rule)\b/i.test(question) &&
    /\b(?:wire|conductor)\b/i.test(question) &&
    !/\b(?:loop|coil|solenoid|two wires|finite length|bent wire|horizontal|into the page|out of the page|electron flow|alternating)\b/i.test(
      question
    )
  )
    return {
      id: "magnetic",
      downward:
        /\b(?:downward|downwards|current (?:goes |flows? |flowing |points |pointing )?down|down (?:through|the wire))\b/i.test(
          question
        ),
    };
}

const control = (
  key: string,
  label: string,
  unit: string,
  min: number,
  max: number,
  step: number,
  initial: number
): Control => ({ key, label, unit, min, max, step, initial });
const custom = (id: string, title: string, objects: Item[], controls: Control[]): Scene => ({
  version: 1,
  id,
  revision: 0,
  title,
  objects,
  controls,
  grid: false,
  axes: false,
  params: {},
});

export function enantiomerScene(halogens: [Halogen, Halogen, Halogen]): Scene {
  const h = 1 / Math.sqrt(3);
  const vertices: V[] = [
    [h, h, h],
    [-h, h, -h],
    [h, -h, -h],
    [-h, -h, h],
  ];
  const symbols = ["H", ...halogens] as const;
  const color = {
    C: "#6b7280",
    H: "#f3f4f6",
    F: "#68d391",
    Cl: "#38bdf8",
    Br: "#f97353",
    I: "#c084fc",
  };
  const objects: Item[] = [],
    sliders: Control[] = [];
  for (const [side, x] of [
    ["Left", -1.85],
    ["Right", 1.85],
  ] as const) {
    const yaw = side + "Yaw",
      pitch = side + "Pitch",
      roll = side + "Roll";
    sliders.push(
      control(yaw, side + " turn", "°", -180, 180, 1, 0),
      control(pitch, side + " tilt", "°", -180, 180, 1, 0),
      control(roll, side + " roll", "°", -180, 180, 1, 0)
    );
    objects.push(
      {
        id: side,
        kind: "group",
        at: [x, 0, 0],
        rotate: [pitch + "*pi/180", yaw + "*pi/180", roll + "*pi/180"],
      },
      {
        id: side + "C",
        kind: "sphere",
        parent: side,
        at: [0, 0, 0],
        radius: 0.24,
        color: color.C,
        label: "C",
      }
    );
    symbols.forEach((s, i) => {
      const [vx, vy, vz] = vertices[i];
      objects.push(
        {
          id: side + s,
          kind: "sphere",
          parent: side,
          at: [side === "Left" ? vx : -vx, vy, vz],
          radius: s === "H" ? 0.16 : 0.22,
          color: color[s],
          label: s,
        },
        {
          id: side + "Bond" + s,
          kind: "bond",
          refs: [side + "C", side + s],
          radius: 0.04,
          color: "#94a3b8",
        }
      );
    });
  }
  return custom("enantiomers", "Mirror-image molecules", objects, sliders);
}

/** Rectangular barrier in scaled units k = κ = 1 (E = V₀/2).
 * Density matches at both edges. Transmission is sech²(width).
 * Plot is probability density relative to the unit incident wave, not energy.
 */
export function tunnelingScene(): Scene {
  const scene = custom(
    "tunneling",
    "Quantum tunneling: probability density",
    [
      { id: "baseline", kind: "line", at: [-4, 0, 0], end: [4, 0, 0], color: "#64748b" },
      {
        id: "direction",
        kind: "arrow",
        at: [3.55, 0, 0],
        end: [4.05, 0, 0],
        label: "Position",
        color: "#94a3b8",
      },
      {
        id: "barrier",
        kind: "box",
        at: [0, 0.8, 0],
        size: ["width", 1.6, 0.85],
        opacity: 0.2,
        color: "#f59e0b",
        label: "Barrier region",
      },
      {
        id: "incoming",
        kind: "curve",
        point: ["-4+(4-width/2)*u", "0.45*trans*(ch-sh*sin(2*(-4+(4-width/2)*u+width/2)))", 0],
        color: "#60a5fa",
        thickness: 0.027,
        label: "Incident + reflected",
      },
      {
        id: "inside",
        kind: "curve",
        point: ["width*(u-0.5)", "0.45*trans*(exp(2*width*(1-u))+exp(-2*width*(1-u)))/2", 0],
        color: "#fb923c",
        thickness: 0.03,
        label: "Density falls inside",
      },
      {
        id: "outgoing",
        kind: "curve",
        point: ["width/2+(4-width/2)*u", "0.45*trans", 0],
        color: "#34d399",
        thickness: 0.03,
        label: "Transmitted density",
      },
    ],
    [control("width", "Barrier width", "scaled units", 0.4, 2.4, 0.05, 1.1)]
  );
  scene.derived = {
    ch: "(exp(2*width)+exp(-2*width))/2",
    sh: "(exp(2*width)-exp(-2*width))/2",
    trans: "4/(exp(width)+exp(-width))^2",
    TransmissionPct: "100*trans",
  };
  return scene;
}

export function vettedStudy(prompt: string): StudyResult | undefined {
  const began = performance.now(),
    plan = studyPlan(prompt);
  if (!plan) return;
  let scene: Scene, explanation: string;
  switch (plan.id) {
    case "enantiomers":
      scene = enantiomerScene(plan.halogens);
      explanation =
        "Try matching three labeled groups by turning, tilting, and rolling either molecule. The fourth still won’t line up: a rotation preserves handedness, while a reflection reverses it. The bond lengths and colors here are schematic.";
      break;
    case "tunneling":
      scene = tunnelingScene();
      explanation =
        "This plots relative probability density, not the path of a particle. Before the barrier, the incident and reflected waves interfere; inside, the density falls; beyond it, the transmitted wave has nonzero density. Increase the barrier width to see transmission drop at fixed energy.";
      break;
    case "octree":
      scene = template("octree");
      explanation =
        "Each of the three axes splits in two, giving eight children. The demo follows one point and subdivides only its occupied child at each step. Move the point to trace a different branch.";
      break;
    case "seasons": {
      scene = template("seasons");
      const december =
        /\b(?:australia|southern hemisphere)\b.{0,42}\bsummer\b|\bsummer\b.{0,42}\b(?:australia|southern hemisphere)\b|\bdecember\b/i.test(
          prompt
        );
      scene.start = /\bjune\b/i.test(prompt)
        ? 0
        : /\bseptember\b/i.test(prompt)
          ? 3
          : /\bmarch\b/i.test(prompt)
            ? 9
            : december
              ? 6
              : 0;
      explanation =
        "Earth’s axis points in nearly the same direction as Earth orbits the Sun. The hemisphere tilted toward the Sun gets more direct sunlight and longer days. Run the circular orbit with the tilt at zero to see why changing distance isn’t needed to explain opposite seasons.";
      break;
    }
    case "waterAirReflection":
      scene = template("refraction", { index: 1.33, angle: 62 });
      explanation =
        "Water’s critical angle at the air interface is about 49° measured from the surface normal, not from the surface. Above that angle only the reflected ray propagates. Lower the incidence slider below the threshold to make the transmitted ray appear.";
      break;
    case "magnetic":
      scene = template("magnetic", { current: plan.downward ? -4 : 4 });
      explanation = plan.downward
        ? "Looking from above, a downward current gives clockwise magnetic field lines. Reverse the current to see the direction flip."
        : "Looking from above, an upward current gives counterclockwise magnetic field lines. Point your right thumb along the current and your fingers curl along the field. Reverse the current to see the direction flip.";
      break;
  }
  const checked = verifyScene(scene);
  if (!checked.scene || checked.diagnostics.some((d) => d.severity === "warning")) return;
  return {
    representation: "3d",
    strategy: "vetted-study",
    scene: checked.scene,
    initialTime: scene.start,
    explanation,
    message: "Built with a vetted interactive diagram · no model call.",
    ms: performance.now() - began,
  };
}
