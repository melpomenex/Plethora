import { compile } from "./core.ts";
import { verifyScene } from "./verification.ts";
import type { Control, Frame, Item, Scene, V } from "./types.ts";

const shapes = ["linear", "bent", "trigonalPlanar", "tetrahedral", "trigonalPyramidal", "octahedral"] as const;
type MolecularShape = (typeof shapes)[number];
interface ConstructorParameters {
  molecularGeometry: { shape: MolecularShape; bondAngleDeg?: number };
  cubicCell: { lattice: "bcc" | "fcc"; edge?: number };
  inclineForces: { slopeDeg?: number; massKg?: number };
  ellipticalOrbit: { eccentricity?: number; semiMajorAxis?: number; inclinationDeg?: number };
}
export type StudyGeometryPlan = {
  [K in keyof ConstructorParameters]: { constructor: K; parameters: ConstructorParameters[K] };
}[keyof ConstructorParameters];
export type BuiltGeometry = { scene: Scene; explanation: string };

const number = (minimum: number, maximum: number) => ({ type: "number", minimum, maximum });
const variants = {
  molecularGeometry: {
    required: ["shape"],
    properties: { shape: { type: "string", enum: shapes }, bondAngleDeg: number(70, 140) },
  },
  cubicCell: {
    required: ["lattice"],
    properties: { lattice: { type: "string", enum: ["bcc", "fcc"] }, edge: number(1.4, 4) },
  },
  inclineForces: {
    required: [],
    properties: { slopeDeg: number(10, 65), massKg: number(1, 5) },
  },
  ellipticalOrbit: {
    required: [],
    properties: {
      eccentricity: number(0, 0.8),
      semiMajorAxis: number(2, 4),
      inclinationDeg: number(0, 80),
    },
  },
};
export const CONSTRUCTOR_IDS = Object.keys(variants) as (keyof ConstructorParameters)[];
export const constructorPlanSchema = {
  anyOf: CONSTRUCTOR_IDS.map((id) => ({
    type: "object",
    properties: {
      constructor: { const: id },
      parameters: { type: "object", additionalProperties: false, ...variants[id] },
    },
    required: ["constructor", "parameters"],
    additionalProperties: false,
  })),
};

function object(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
    ![null, Object.prototype].includes(Object.getPrototypeOf(input))) {
    throw new Error("Expected a plain constructor object");
  }
  if (Reflect.ownKeys(input).some((key) => typeof key !== "string" ||
    !Object.hasOwn(Object.getOwnPropertyDescriptor(input, key)!, "value") ||
    !Object.getOwnPropertyDescriptor(input, key)!.enumerable)) {
    throw new Error("Unexpected constructor property");
  }
  return input as Record<string, unknown>;
}

export function parseStudyGeometryPlan(input: unknown): StudyGeometryPlan {
  const plan = object(input);
  if (Object.keys(plan).length !== 2 || !Object.hasOwn(plan, "constructor") ||
    typeof plan.constructor !== "string" || !Object.hasOwn(variants, plan.constructor) ||
    !Object.hasOwn(plan, "parameters")) {
    throw new Error("Unknown or malformed geometry constructor");
  }
  const params = object(plan.parameters);
  const definition = variants[plan.constructor as keyof ConstructorParameters];
  for (const key of definition.required) {
    if (!Object.hasOwn(params, key)) throw new Error("Missing parameter: " + key);
  }
  for (const [key, value] of Object.entries(params)) {
    if (!Object.hasOwn(definition.properties, key)) throw new Error("Unexpected parameter: " + key);
    const rule = (definition.properties as Record<string, ReturnType<typeof number> | {
      type: string; enum: readonly string[];
    }>)[key];
    if ("enum" in rule ? typeof value !== "string" || !rule.enum.includes(value) :
      typeof value !== "number" || !Number.isFinite(value) || value < rule.minimum || value > rule.maximum) {
      throw new Error("Invalid parameter: " + key);
    }
  }
  if (plan.constructor === "molecularGeometry" && Object.hasOwn(params, "bondAngleDeg") &&
    params.shape !== "bent" && params.shape !== "trigonalPyramidal") {
    throw new Error("Only bent and pyramidal models expose a variable bond angle");
  }
  if (params.shape === "trigonalPyramidal" && typeof params.bondAngleDeg === "number" &&
    params.bondAngleDeg > 119) {
    throw new Error("Pyramidal bond angles must remain below 120 degrees");
  }
  return { constructor: plan.constructor, parameters: { ...params } } as StudyGeometryPlan;
}

const slider = (key: string, label: string, unit: string, min: number, max: number,
  step: number, initial: number): Control => ({ key, label, unit, min, max, step, initial });
const scene = (id: string, title: string, controls: Control[], objects: Item[]): Scene => ({
  version: 1, id, revision: 0, title, params: {}, controls, objects, axes: false, grid: false,
});
const light = "#94a3b8";
const cyan = "#38bdf8";
const orange = "#f59e0b";
const rad = (value: number) => value * Math.PI / 180;
const plus = (a: V, b: V): V => a.map((v, i) => v + b[i]) as V;
const minus = (a: V, b: V): V => a.map((v, i) => v - b[i]) as V;
const dot = (a: V, b: V) => a.reduce((s, v, i) => s + v * b[i], 0);
const norm = (v: V) => Math.hypot(...v);
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;
const A = "bondAngle*pi/180";

function molecule(p: ConstructorParameters["molecularGeometry"]): BuiltGeometry {
  const d = 1 / Math.sqrt(3);
  const planar = (j: number): V => [Math.cos(j * 2 * Math.PI / 3), 0, Math.sin(j * 2 * Math.PI / 3)];
  const title = {
    linear: "Linear", bent: "Bent", trigonalPlanar: "Trigonal planar", tetrahedral: "Tetrahedral",
    trigonalPyramidal: "Trigonal pyramidal", octahedral: "Octahedral",
  }[p.shape] + " coordination geometry";
  const r = (pos: V): Item["at"] => pos.map((x) => x + "*bondLength") as Item["at"];
  const directions: NonNullable<Item["at"]>[] = ({
    linear: [[-1, 0, 0], [1, 0, 0]].map((vec) => r(vec as V)),
    bent: [
      ["-sin(" + A + "/2)*bondLength", "cos(" + A + "/2)*bondLength", 0],
      ["sin(" + A + "/2)*bondLength", "cos(" + A + "/2)*bondLength", 0],
    ],
    trigonalPlanar: [0, 1, 2].map((j) => r(planar(j))),
    tetrahedral: ([[d, d, d], [-d, d, -d], [d, -d, -d], [-d, -d, d]] as V[]).map(r),
    trigonalPyramidal: [0, 1, 2].map((j) => {
      const [x, , z] = planar(j);
      return [x + "*sqrt(1-height^2)*bondLength", "-height*bondLength",
        z + "*sqrt(1-height^2)*bondLength"] as Item["at"];
    }),
    octahedral: ([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as V[]).map(r),
  }[p.shape]) as NonNullable<Item["at"]>[];
  const controls = [slider("bondLength", "Bond length", "relative", 0.8, 1.8, 0.05, 1.15)];
  const firstAngle = p.bondAngleDeg ?? (p.shape === "bent" ? 104.5 : 107);
  if (p.shape === "bent" || p.shape === "trigonalPyramidal")
    controls.push(slider("bondAngle", "Bond angle", "°", 70, p.shape === "bent" ? 140 : 119, 0.5, firstAngle));
  const parts: Item[] = [{ id: "center", kind: "sphere", at: [0, 0, 0], radius: 0.22, label: "Center", color: orange }];
  for (const [i, at] of directions.entries()) {
    const id = "ligand" + i;
    parts.push({ id, kind: "sphere", at, radius: 0.15, label: "Ligand " + (i + 1), color: cyan },
      { id: "bond" + i, kind: "bond", refs: ["center", id], radius: 0.045, color: light });
  }
  const diagram = scene("studyMolecule", title, controls, parts);
  if (p.shape === "trigonalPyramidal") diagram.derived = { height: "sqrt((cos(" + A + ")+0.5)/1.5)" };
  return { scene: diagram,
    explanation: "This is an idealized arrangement of ligand sites, not a molecular structure prediction. Bond sizes and colors are schematic." };
}

function cell(p: ConstructorParameters["cubicCell"]): BuiltGeometry {
  const f = (n: number) => n === 0 ? 0 : n + "*edge/2";
  const corners: V[] = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) corners.push([x, y, z]);
  const edgePoints = (v: V) => v.map(f) as NonNullable<Item["at"]>;
  const sites: V[] = p.lattice === "bcc" ? [[0, 0, 0]] : [
    [-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1],
  ];
  const objects: Item[] = [];
  for (const [i, point] of corners.entries()) {
    objects.push({ id: "corner" + i, kind: "sphere", at: edgePoints(point), radius: "0.058*edge", color: cyan,
      ...(i === 0 ? { label: "Corner sites" } : {}) });
    for (let j = i + 1; j < corners.length; j++) {
      if (corners[j].filter((x, k) => x !== point[k]).length === 1) {
        objects.push({ id: "edge" + i + "to" + j, kind: "line", at: edgePoints(point), end: edgePoints(corners[j]),
          thickness: 0.018, color: light });
      }
    }
  }
  for (const [i, point] of sites.entries()) objects.push({ id: "site" + i, kind: "sphere",
    at: edgePoints(point), radius: "0.067*edge", color: orange,
    ...(i === 0 ? { label: p.lattice === "bcc" ? "Body center" : "Face centers" } : {}) });
  const diagram = scene("studyCell", p.lattice === "bcc" ? "Body-centered cubic unit cell" : "Face-centered cubic unit cell",
    [slider("edge", "Cell edge", "relative", 1.4, 4, 0.05, p.edge ?? 2.6)], objects);
  return { scene: diagram, explanation: p.lattice === "bcc"
    ? "Eight corners contribute one lattice site in total; the body center contributes another. Spheres mark sites, not to-scale atomic radii."
    : "Eight corners contribute one lattice site in total; six shared faces contribute three more. Spheres mark sites, not to-scale atomic radii." };
}

function incline(p: ConstructorParameters["inclineForces"]): BuiltGeometry {
  const s = "slope*pi/180", w = "0.044*9.81*mass";
  const diagram = scene("studyIncline", "Forces on a frictionless incline", [
    slider("slope", "Ramp angle", "°", 10, 65, 1, p.slopeDeg ?? 30),
    slider("mass", "Mass", "kg", 1, 5, 0.1, p.massKg ?? 2),
  ], [
    { id: "ramp", kind: "group", at: [0, 0, 0], rotate: [0, 0, s] },
    { id: "board", kind: "box", parent: "ramp", at: [0, -0.1, 0], size: [3.7, 0.2, 1.45], color: light, opacity: 0.34 },
    { id: "block", kind: "box", parent: "ramp", at: [0, 0.31, 0], size: [0.66, 0.62, 0.72], color: cyan },
    { id: "gravity", kind: "arrow", at: ["-0.31*sin(" + s + ")", "0.31*cos(" + s + ")", 0],
      end: ["-0.31*sin(" + s + ")", "0.31*cos(" + s + ")-" + w, 0], color: "#f87171", label: "Weight" },
    { id: "normal", kind: "arrow", parent: "ramp", at: [0, 0.31, 0], end: [0, "0.31+" + w + "*cos(" + s + ")", 0],
      color: "#34d399", label: "Normal force" },
    { id: "net", kind: "arrow", parent: "ramp", at: [0, 0.31, 0], end: ["-" + w + "*sin(" + s + ")", 0.31, 0],
      color: orange, label: "Net downhill force" },
  ]);
  diagram.derived = { WeightN: "9.81*mass", NormalN: "WeightN*cos(" + s + ")", NetN: "WeightN*sin(" + s + ")" };
  return { scene: diagram,
    explanation: "With no friction, the normal force cancels the component of weight perpendicular to the ramp. The remaining net force points downhill. This is a force snapshot while the block remains in contact, not a motion simulation; arrow lengths share one scale." };
}

function orbit(p: ConstructorParameters["ellipticalOrbit"]): BuiltGeometry {
  const a = "eccentricAngle*pi/180";
  const polar = (theta: string): NonNullable<Item["at"]> => [
    "axis*(cos(" + theta + ")-ecc)", "minor*sin(" + theta + ")*sin(tilt*pi/180)",
    "minor*sin(" + theta + ")*cos(tilt*pi/180)",
  ];
  const diagram = scene("studyOrbit", "An elliptical orbit and its foci", [
    slider("ecc", "Eccentricity", "", 0, 0.8, 0.01, p.eccentricity ?? 0.48),
    slider("axis", "Semimajor axis", "relative", 2, 4, 0.1, p.semiMajorAxis ?? 2.6),
    slider("tilt", "Inclination", "°", 0, 80, 1, p.inclinationDeg ?? 18),
    slider("eccentricAngle", "Eccentric anomaly (not time)", "°", 0, 360, 2, 45),
  ], [
    { id: "orbit", kind: "curve", at: [0, 0, 0], point: polar("2*pi*u"), color: cyan, thickness: 0.028 },
    { id: "body", kind: "sphere", at: polar(a), radius: 0.17, color: cyan, label: "Orbiting body" },
    { id: "focus", kind: "sphere", at: [0, 0, 0], radius: 0.2, color: orange, label: "Central body • focus" },
    { id: "focusTwo", kind: "sphere", at: ["-2*axis*ecc", 0, 0], visible: "ecc", radius: 0.07, color: light,
      label: "Empty focus" },
  ]);
  diagram.derived = { minor: "axis*sqrt(1-ecc^2)", periapsis: "axis*(1-ecc)", apoapsis: "axis*(1+ecc)" };
  return { scene: diagram,
    explanation: "This ideal two-body orbit places the central body at one focus, not at the center. The second focus is a geometric point. The position slider moves through eccentric anomaly, not uniform elapsed time; the circle has coincident foci." };
}

export function buildStudyGeometry(input: unknown): BuiltGeometry {
  const plan = parseStudyGeometryPlan(input);
  const built = plan.constructor === "molecularGeometry" ? molecule(plan.parameters) :
    plan.constructor === "cubicCell" ? cell(plan.parameters) :
      plan.constructor === "inclineForces" ? incline(plan.parameters) : orbit(plan.parameters);
  const checked = verifyScene(built.scene);
  if (!checked.scene || checked.diagnostics.length)
    throw new Error(checked.diagnostics.map((d) => d.explanation).join("; ") || "Invalid geometry");
  const measured = verifyStudyGeometry(plan, checked.scene);
  if (!measured.passed)
    throw new Error(measured.checks.filter((row) => !row.passed).map((row) => row.details).join("; ") ||
      "Scientific geometry checks did not pass");
  return { scene: checked.scene, explanation: built.explanation };
}

type ScienceCheck = { id: string; passed: boolean; details: string };
export interface GeometryVerification { passed: boolean; checks: ScienceCheck[] }

/** Measure compiled geometry, not constructor claims or Scene.derived values. */
export function verifyStudyGeometry(input: unknown, diagram: Scene): GeometryVerification {
  const checks: ScienceCheck[] = [];
  const check = (id: string, details: string, pass: boolean) => {
    const old = checks.find((x) => x.id === id);
    if (!old) checks.push({ id, details, passed: pass });
    else old.passed &&= pass;
  };
  const point = (frame: Frame, id: string, end = false): V => {
    const part = frame.parts.find((p) => p.id === id && !diagram.hidden?.includes(p.id));
    const value = end ? part?.end : part?.at;
    if (!value) throw new Error("Missing rendered point " + id);
    return value;
  };
  try {
    const plan = parseStudyGeometryPlan(input);
    const samples = [{ ...diagram.params }];
    for (const { key, min, max } of diagram.controls ?? []) {
      for (const value of [min, (min + max) / 2, max]) samples.push({ ...diagram.params, [key]: value });
      // Eccentric anomaly spans a full revolution; the interval endpoints coincide.
      if (key === "eccentricAngle")
        for (const value of [90, 270]) samples.push({ ...diagram.params, [key]: value });
    }
    const bind = (key: string, target: number) => near(samples[0][key], target);
    if (plan.constructor === "molecularGeometry") {
      check("requested-angle", "Opening angle honors requested degrees", bind("bondAngle", plan.parameters.bondAngleDeg ??
        (plan.parameters.shape === "bent" ? 104.5 : 107)) || !["bent", "trigonalPyramidal"].includes(plan.parameters.shape));
    } else if (plan.constructor === "cubicCell") {
      check("requested-edge", "Opening edge equals requested length", bind("edge", plan.parameters.edge ?? 2.6));
    } else if (plan.constructor === "inclineForces") {
      check("requested-settings", "Opening slope and mass match requested units",
        bind("slope", plan.parameters.slopeDeg ?? 30) && bind("mass", plan.parameters.massKg ?? 2));
    } else {
      check("requested-settings", "Opening eccentricity, axis, and inclination match",
        bind("ecc", plan.parameters.eccentricity ?? 0.48) && bind("axis", plan.parameters.semiMajorAxis ?? 2.6) &&
        bind("tilt", plan.parameters.inclinationDeg ?? 18));
    }
    for (const values of samples) {
      const frame = compile({ ...diagram, params: values });
      if (plan.constructor === "molecularGeometry") {
        const expectedCounts = { linear: 2, bent: 2, trigonalPlanar: 3, tetrahedral: 4, trigonalPyramidal: 3, octahedral: 6 };
        const count = expectedCounts[plan.parameters.shape];
        const center = point(frame, "center");
        const ligands = [...Array(count).keys()].map((i) => minus(point(frame, "ligand" + i), center));
        check("site-count", "Exactly the expected distinct ligand sites and connecting bonds",
          frame.parts.filter((part) => /^ligand\d+$/.test(part.id)).length === count &&
          frame.parts.filter((part) => /^bond\d+$/.test(part.id)).length === count &&
          ligands.every((vec, i) => norm(minus(point(frame, "bond" + i), center)) < 1e-6 &&
            norm(minus(minus(point(frame, "bond" + i, true), center), vec)) < 1e-6));
        check("bond-lengths", "All site distances follow the bond length", ligands.every((v) => near(norm(v), values.bondLength)));
        const observed: number[] = [];
        for (let i = 0; i < count; i++) for (let j = 0; j < i; j++)
          observed.push(dot(ligands[i], ligands[j]) / (norm(ligands[i]) * norm(ligands[j])));
        const expected = plan.parameters.shape === "octahedral" ? [...Array(3).fill(-1), ...Array(12).fill(0)] :
          observed.map(() => ({ linear: -1, bent: Math.cos(rad(values.bondAngle)), trigonalPyramidal: Math.cos(rad(values.bondAngle)),
            trigonalPlanar: -0.5, tetrahedral: -1 / 3 }[plan.parameters.shape as Exclude<MolecularShape, "octahedral">]));
        check("bond-angle-spectrum", "Pairwise bond-angle spectrum matches coordination geometry",
          observed.sort((x, y) => x - y).every((x, i) => near(x, expected[i])));
      } else if (plan.constructor === "cubicCell") {
        const edge = values.edge;
        const sites = frame.parts.filter((p) => /^site\d+$/.test(p.id));
        const corners = frame.parts.filter((p) => /^corner\d+$/.test(p.id));
        const hash = (coords: V) => coords.map((x) => x.toFixed(6)).join(":");
        const cornerKeys = new Set(corners.map((x) => hash(point(frame, x.id))));
        check("cube-corners", "All eight unique corners lie at signed half-edge coordinates",
          corners.length === 8 && cornerKeys.size === 8 &&
          corners.every((x) => point(frame, x.id).every((v) => near(Math.abs(v), edge / 2))));
        const edges = frame.parts.filter((p) => /^edge\d+to\d+$/.test(p.id)).map((p) =>
          [point(frame, p.id), point(frame, p.id, true)] as [V, V]);
        check("cube-edges", "All twelve unique grid edges join adjacent corners",
          edges.length === 12 && new Set(edges.map((ab) => ab.map(hash).sort().join("|"))).size === 12 &&
          edges.every(([a, b]) => cornerKeys.has(hash(a)) && cornerKeys.has(hash(b)) &&
            near(norm(minus(b, a)), edge)));
        check("lattice-site-positions", "Sites distinguish face centers from the body center",
          plan.parameters.lattice === "bcc" ?
            sites.length === 1 && near(norm(point(frame, sites[0].id)), 0) :
            sites.length === 6 && new Set(sites.map((x) => hash(point(frame, x.id)))).size === 6 &&
            sites.every((site) => {
              const x = point(frame, site.id);
              return x.filter((v) => near(v, 0)).length === 2 && near(norm(x), edge / 2);
            }));
      } else if (plan.constructor === "inclineForces") {
        const vector = (id: string) => minus(point(frame, id, true), point(frame, id));
        const [g, n, net] = [vector("gravity"), vector("normal"), vector("net")];
        const a = rad(values.slope), downhill: V = [-Math.cos(a), -Math.sin(a), 0];
        const unitNormal: V = [-Math.sin(a), Math.cos(a), 0];
        check("weight", "Weight points down and scales with mass", near(norm(minus(g, [0, -0.044 * 9.81 * values.mass, 0])), 0));
        check("normal", "Normal is outward and cancels perpendicular weight", dot(n, unitNormal) > 0 &&
          near(dot(n, downhill), 0) && near(dot(plus(g, n), unitNormal), 0));
        check("net", "Displayed net force equals the vector sum, pointing downhill",
          dot(net, downhill) > 0 && near(dot(net, unitNormal), 0) && near(norm(minus(plus(g, n), net)), 0));
      } else {
        const curve = frame.parts.find((x) => x.id === "orbit" && !diagram.hidden?.includes(x.id));
        const center = point(frame, "focus");
        const secondFocus: V = [center[0] - 2 * values.axis * values.ecc, center[1], center[2]];
        const body = point(frame, "body");
        const sum = (p: V) => norm(minus(p, center)) + norm(minus(p, secondFocus));
        check("ellipse-foci", "The path and planet satisfy the constant two-focus distance",
          !!curve?.points && curve.points.length > 15 &&
          curve.points.every((p) => near(sum(plus(p, curve.at ?? [0, 0, 0])), 2 * values.axis)) &&
          near(sum(body), 2 * values.axis) && (values.ecc === 0 ||
            near(norm(minus(point(frame, "focusTwo"), secondFocus)), 0)));
        const offPlane = (p: V) => Math.cos(rad(values.tilt)) * (p[1] - center[1]) -
          Math.sin(rad(values.tilt)) * (p[2] - center[2]);
        check("orbital-plane", "Inclination tilts the whole orbit and not just the marker",
          !!curve?.points && curve.points.every((p) => near(offPlane(plus(p, curve.at ?? [0, 0, 0])), 0)) &&
          near(offPlane(body), 0));
        if (values.eccentricAngle === 0 || values.eccentricAngle === 360) check("periapsis",
          "The marker begins its anomaly cycle at the near apsis", near(norm(minus(body, center)), values.axis * (1 - values.ecc)));
        if (values.eccentricAngle === 180) check("apoapsis",
          "At half a revolution the marker reaches the far apsis", near(norm(minus(body, center)), values.axis * (1 + values.ecc)));
      }
    }
  } catch (e) {
    check("geometry", e instanceof Error ? e.message : "Unable to inspect geometry", false);
  }
  return { passed: checks.length > 0 && checks.every((c) => c.passed), checks };
}
