import { buildStudyGeometry } from "./studyGeometry";
import { compile, validate } from "./core";
import type { Scene, Item, Position } from "./types";

export const builderPlanInstruction =
  'Return exactly one JSON object {"plan":[[name,...args],...]}. No JavaScript, markup, prose, or additional keys. Nested calls use the same array format. Bind via ["let","k",2].' +
  " Vectors are XYZ arrays, Y up. Reference constants or sliders by quoted name. Helpers: sphere(center,r), box(center,sizeXYZ), cylinder(start,end,r), cone(start,end,r), line(start,end), arrow(start,end), label(lastObjectText), washer(innerRadius,outerRadius,height) centered on Y, slider(name,min,max,initial) for primitive scalars, add(vector,vector), scale(vector,number), mul(number,number). Standalone: molecule(shape: linear/bent/trigonalPlanar/tetrahedral/trigonalPyramidal/octahedral), cell(bcc or fcc,edge), incline(degrees,kg), orbit(eccentricity,semiMajorAxis), text() for verbal requests, unsupported() if impossible. Examples: mark a bead at (1,2,3) radius 0.5 named P => " +
  '{"plan":[["sphere",[1,2,3],0.5],["label","P"]]}. Adjustable segment: {"plan":[["slider","x",7,9,8],["line",[0,0,0],["x",0,0]]]}. Each scene must preserve stated quantities; prefer unsupported() to inventing them.';

function fail(stage: string, reason: string): never {
  throw { stage, reason };
}
function budget(ok: boolean) {
  if (!ok) fail("budget", "Plan limit exceeded");
}
function requireType(ok: unknown, reason = "Invalid arguments"): asserts ok {
  if (!ok) fail("evaluation", reason);
}
function build(calls: unknown): Scene {
  requireType(Array.isArray(calls) && calls.length, "Expected call list");
  budget(calls.length <= 48);
  const scene: Scene = {
    version: 1,
    id: "study",
    revision: 1,
    title: "Study model",
    params: {},
    controls: [],
    objects: [],
  };
  const vars = new Map<string, number | string>();
  let ops = 0;
  function num(x: unknown) {
    requireType(
      typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 1000,
      "Expected finite number within 1000"
    );
    return x;
  }
  function scalar(x: unknown, d = 0): number | string {
    budget(d <= 10 && ++ops <= 512);
    if (typeof x === "string") {
      requireType(vars.has(x), "Unknown reference");
      return vars.get(x)!;
    }
    if (Array.isArray(x) && x[0] === "mul" && x.length === 3)
      return num(num(scalar(x[1], d + 1)) * num(scalar(x[2], d + 1)));
    return num(x);
  }
  function vector(x: unknown, d = 0): Position {
    budget(d <= 10 && ++ops <= 512);
    requireType(Array.isArray(x) && x.length === 3, "Expected XYZ");
    if (x[0] === "add" || x[0] === "scale") {
      const a = vector(x[1], d + 1);
      if (x[0] === "scale") {
        const k = num(scalar(x[2]));
        return a.map((v) => num(num(v) * k)) as Position;
      }
      const b = vector(x[2], d + 1);
      return a.map((v, i) => num(num(v) + num(b[i]))) as Position;
    }
    return x.map((v) => scalar(v)) as Position;
  }
  function positive(x: unknown) {
    const v = scalar(x);
    requireType(
      (typeof v === "number" ? v : scene.controls!.find((c) => c.key === v)!.min) > 0,
      "Positive dimension required"
    );
    return v;
  }
  function put(o: Omit<Item, "id">) {
    budget(scene.objects.length < 48);
    scene.objects.push({ ...o, id: "part" + scene.objects.length });
  }
  for (const c of calls) {
    requireType(Array.isArray(c));
    const [kind, a, b, r, start] = c;
    function count(k: number) {
      requireType(c.length === k + 1, "Wrong argument count");
    }
    switch (kind) {
      case "let":
      case "slider": {
        requireType(
          typeof a === "string" &&
            /^[A-Za-z]\w{0,19}$/.test(a) &&
            !vars.has(a) &&
            !(a in Object.prototype),
          "Invalid or duplicate name"
        );
        if (kind === "let") {
          count(2);
          vars.set(a, num(scalar(b)));
          break;
        }
        count(4);
        budget(scene.controls!.length < 4);
        requireType(num(b) < num(start) && start < num(r), "Initial must be inside range");
        vars.set(a, a);
        scene.controls!.push({
          key: a,
          label: a,
          unit: "",
          min: b,
          max: r,
          initial: start,
          step: (r - b) / 100,
        });
        break;
      }
      case "label":
        count(1);
        requireType(
          typeof a === "string" && a.length > 0 && a.length <= 60 && scene.objects.length
        );
        scene.objects.at(-1)!.label = a;
        break;
      case "sphere":
        count(2);
        put({ kind, at: vector(a), radius: positive(b) });
        break;
      case "box": {
        count(2);
        const size = vector(b);
        size.forEach(positive);
        put({ kind, at: vector(a), size });
        break;
      }
      case "line":
      case "arrow":
      case "cylinder":
      case "cone": {
        const thick = kind === "cone" || kind === "cylinder";
        count(thick ? 3 : 2);
        const at = vector(a),
          end = vector(b);
        requireType(JSON.stringify(at) !== JSON.stringify(end), "Coincident endpoints");
        put({ kind, at, end, ...(thick ? { radius: positive(r) } : {}) });
        break;
      }
      case "washer": {
        count(3);
        if ([a, b, r].some((x) => typeof x === "string" && typeof vars.get(x) === "string"))
          fail("unsupported", "Washer binding unavailable");
        const lo = num(positive(a)),
          hi = num(positive(b)),
          h = num(positive(r));
        requireType(lo < hi, "Bore must fit");
        for (const sign of [-1, 1]) {
          const rad = sign < 0 ? lo : hi,
            ring = "(" + lo + "+" + (hi - lo) + "*v)";
          for (const [radius, y] of [
            [rad, "(" + h + "*(v-0.5))"],
            [ring, (sign * h) / 2],
          ] as const)
            put({ kind: "surface", point: [radius + "*cos(2*pi*u)", y, radius + "*sin(2*pi*u)"] });
        }
        break;
      }
      case "molecule":
      case "cell":
      case "incline":
      case "orbit": {
        requireType(calls.length === 1, "Compound must stand alone");
        count(kind === "molecule" ? 1 : 2);
        const plan =
          kind === "molecule"
            ? { constructor: "molecularGeometry", parameters: { shape: a } }
            : kind === "cell"
              ? { constructor: "cubicCell", parameters: { lattice: a, edge: num(scalar(b)) } }
              : kind === "incline"
                ? {
                    constructor: "inclineForces",
                    parameters: { slopeDeg: num(scalar(a)), massKg: num(scalar(b)) },
                  }
                : {
                    constructor: "ellipticalOrbit",
                    parameters: { eccentricity: num(scalar(a)), semiMajorAxis: num(scalar(b)) },
                  };
        return buildStudyGeometry(plan).scene;
      }
      case "toggle":
        fail("unsupported", "No toggle binding");
      default:
        fail("evaluation", "Unknown builder");
    }
  }
  requireType(scene.objects.length, "Empty scene");
  const result = validate(scene);
  function geometry(s: Scene) {
    const parts = compile(s).parts;
    for (const p of parts)
      if (p.at && p.end)
        requireType(Math.hypot(...p.at.map((x, i) => x - p.end![i])) > 1e-7, "Zero length");
    return JSON.stringify(parts);
  }
  geometry(result);
  for (const c of result.controls ?? []) {
    const frames = [c.min, c.initial, c.max].map((v) =>
      geometry({ ...result, params: { ...result.params, [c.key]: v } })
    );
    if (new Set(frames).size !== 3) fail("unsupported", "Inert slider");
  }
  return result;
}
export function compileBuilderPlan(plan: unknown): {
  parsed: boolean; representation: string; scene?: Scene; diagnostic?: { stage: string; reason: string };
} {
  const parsed = true;
  try {
    let nodes = 0;
    function bound(x: unknown, depth: number) {
      budget(++nodes <= 1024 && depth <= 12);
      if (Array.isArray(x)) for (const item of x) bound(item, depth + 1);
      else requireType(typeof x === "number" || typeof x === "string", "Expected tuple or literal");
    }
    bound(plan, 0);
    if (
      Array.isArray(plan) &&
      plan.length === 1 &&
      Array.isArray(plan[0]) &&
      plan[0].length === 1 &&
      ["text", "unsupported"].includes(plan[0][0])
    )
      return { parsed, representation: String(plan[0][0]) };
    return { parsed, representation: "3d", scene: build(plan) };
  } catch (error) {
    const e = error as { stage?: unknown; reason?: unknown } | null;
    const diagnostic = typeof e?.stage === "string" && typeof e?.reason === "string"
      ? { stage: e.stage, reason: e.reason }
      : { stage: "schema", reason: "Native scene validation failed" };
    return { parsed, representation: diagnostic.stage === "unsupported" ? "unsupported" : "error", diagnostic };
  }
}

export function decodeHostedBuilderPlan(raw: string): ReturnType<typeof compileBuilderPlan> {
  if (raw.length > 6000) return { parsed: false, representation: "error" as const, diagnostic: { stage: "budget", reason: "Plan limit exceeded" } };
  let packet: unknown;
  try { packet = JSON.parse(raw); }
  catch { return { parsed: false, representation: "error" as const, diagnostic: { stage: "syntax", reason: "Malformed JSON object" } }; }
  if (!packet || typeof packet !== "object" || Array.isArray(packet) ||
      Object.keys(packet).length !== 1 || !Object.hasOwn(packet, "plan")) {
    return { parsed: false, representation: "error" as const, diagnostic: { stage: "schema", reason: "Expected a single plan field" } };
  }
  return compileBuilderPlan((packet as { plan: unknown }).plan);
}
