import {
  compile,
  controls,
  duration,
  patch,
  template,
  validate,
} from "../../src/lib/visuals/three/core.ts";
import type { Scene, Result3D } from "../../src/lib/visuals/three/types.ts";
import type { Case } from "./corpus.ts";

export const initial = (c: Case) =>
  c.previous
    ? { ...template(c.previous, c.id === "editing-2" ? { a: 1.2 } : {}), grid: true, axes: false }
    : undefined;

export function evaluate(c: Case, r: Result3D, previous?: Scene) {
  const attempts =
    (r.history as {
      stage: string;
      parsed?: boolean;
      valid?: boolean;
      ms: number;
      usage: Record<string, number>;
    }[]) ?? [];
  const responses = attempts.filter((a) => a.stage !== "plan");
  const repairs = responses.filter((a) => a.stage === "repair");
  const normalized = responses.some((a) => a.stage === "normalize");
  const route =
    Boolean(r.scene) === (r.representation === "3d") &&
    (c.expected==="unrated" || r.representation === c.expected || c.alternatives.includes(r.representation));
  const checks: Record<string, boolean> = {};
  const problems: string[] = [];
  let parts: number | undefined,
    schema = false;
  const evidence = {
    route,
    checks,
    problems,
    firstSchema: responses.length ? !!responses[0].valid : undefined,
    parse: responses.length ? !!responses.at(-1)?.parsed : undefined,
    normalized,
    repairs: repairs.length,
    repairMs: repairs.reduce((sum, a) => sum + a.ms, 0),
    repaired: repairs.length ? !!responses.at(-1)?.valid : undefined,
  };
  if (!r.scene) {
    return {
      ...evidence,
      category: route
        ? "correct-route"
        : r.representation === "unsupported"
          ? "unsupported"
          : r.representation === "error"
            ? responses.length && !evidence.parse
              ? "parse-or-transport"
              : "generation"
            : "wrong-route",
    };
  }
  try {
    const s = validate(r.scene),
      frame = compile(s);
    schema = true;
    parts = frame.parts.length;
    const check = (k: string, v: boolean) => {
      checks[k] = v;
      if (!v) problems.push(k);
    };
    const seconds = duration(s);
    if (seconds) for (const t of [0.1, 0.5, 0.9, 1]) compile(s, t * seconds);
    for (const [k, v] of Object.entries(frame.checks)) check("kernel." + k, v);
    if (c.anchor && s.template) check("template match", c.anchor === s.template);
    if (c.anchor && !s.template)
      Object.assign(evidence, { reviewReason: "Check equivalence to " + c.anchor });
    const near = (actual: unknown, value: number) =>
      typeof actual === "number" &&
      Math.abs(actual - value) <= c.tolerance * Math.max(1, Math.abs(value));
    const p = s.params;
    if (c.anchor === s.template && s.template) {
      switch (s.template) {
        case "cross":
          check(
            "oriented area",
            near(frame.values["Signed Y"], p.a * p.b * Math.sin((p.angle * Math.PI) / 180))
          );
          break;
        case "dot":
          check(
            "signed shadow",
            near(frame.values["Signed length"], p.b * Math.cos((p.angle * Math.PI) / 180))
          );
          break;
        case "projectile":
          check(
            "land at analytic range",
            near(
              frame.values["Range (m)"],
              (p.speed ** 2 * Math.sin((2 * p.angle * Math.PI) / 180)) / p.gravity
            )
          );
          break;
        case "spring":
          check(
            "period",
            near(frame.values["Period (s)"], 2 * Math.PI * Math.sqrt(p.mass / p.stiffness))
          );
          break;
        case "methane":
          check(
            "tetrahedral angle",
            near(frame.values["Bond angle (°)"], (Math.acos(-1 / 3) * 180) / Math.PI)
          );
          break;
        case "standing":
          check("node count", frame.values.Nodes === p.harmonic + 1);
          break;
        case "matrix":
          check("volume scale", near(frame.values.Volume, Math.abs(p.scale)));
          break;
      }
    }
    if (c.source) check("source retained", c.source === s.source);
    if (c.params)
      for (const [key, value] of Object.entries(c.params))
        check("bound " + key, Math.abs(s.params[key] - value) <= c.tolerance);
    if (previous) {
      const expected = patch(
        previous,
        c.params
          ? { param: Object.keys(c.params)[0], value: Object.values(c.params)[0] }
          : c.hidden
            ? { toggle: c.hidden }
            : c.grid !== undefined
              ? { grid: c.grid }
              : { axes: c.axes }
      );
      check("revision and unrelated state", JSON.stringify(s) === JSON.stringify(expected));
    }
    if (c.counts) {
      for (const [kind, n] of Object.entries(c.counts))
        check(kind + " count", frame.parts.filter((o) => o.kind === kind).length === n);
      const xyz = frame.parts.map((o) => o.at ?? [0, 0, 0]);
      check("distinct centers", new Set(xyz.map((p) => p.join(","))).size === xyz.length);
      if (c.id === "primitives-2")
        check(
          "cone above box",
          (frame.parts.find((o) => o.kind === "cone")?.at?.[1] ?? 0) >
            (frame.parts.find((o) => o.kind === "box")?.at?.[1] ?? 0)
        );
      if (c.id === "arrays-1" && xyz.length === 3) {
        const [a, b, d] = xyz;
        check(
          "collinear",
          a.every(
            (_, i) =>
              Math.abs(
                (b[i] - a[i]) * (d[(i + 1) % 3] - a[(i + 1) % 3]) -
                  (d[i] - a[i]) * (b[(i + 1) % 3] - a[(i + 1) % 3])
              ) < c.tolerance
          )
        );
      }
      if (c.id === "arrays-2" || c.id === "arrays-3") {
        const radii = xyz.map((p) =>
          Math.hypot(...p.map((v, i) => v - xyz.reduce((sum, q) => sum + q[i], 0) / xyz.length))
        );
        check("equal radial distances", Math.max(...radii) - Math.min(...radii) < c.tolerance);
        // In a regular polygon every vertex has the same sorted distance
        // spectrum, with two neighbors one chord length away.
        const chord = 2 * radii[0] * Math.sin(Math.PI / xyz.length);
        check(
          "regular spacing",
          xyz.every(
            (a) =>
              xyz.filter((b) => near(Math.hypot(...a.map((v, i) => v - b[i])), chord)).length === 2
          )
        );
        if (c.id === "arrays-2") {
          const colors = frame.parts.map((o) => o.color);
          check(
            "gold hue",
            colors.every((color) => {
              if (!color) return false;
              const [red, green, blue] = color
                .slice(1)
                .match(/../g)!
                .map((hex) => parseInt(hex, 16));
              return red > green && green > blue && green >= red / 2;
            })
          );
        }
      }
    }
    if (c.id === "primitives-3") {
      const mesh = frame.parts.find((o) => o.kind === "mesh");
      check(
        "saddle samples",
        !!mesh?.points?.length && mesh.points.every(([x, y, z]) => near(y, x * z))
      );
    }
    if (c.id === "arrays-3") {
      const distances = (f: typeof frame) => {
        const points = f.parts.filter((o) => o.kind === "box").map((o) => o.at ?? [0, 0, 0]);
        return Math.hypot(...(points[0] ?? []).map((v, i) => v - points[1]?.[i]));
      };
      check(
        "radius changes",
        controls(s).some(
          (k) =>
            !near(
              distances(
                compile(
                  patch(s, { param: k.key, value: s.params[k.key] === k.max ? k.min : k.max })
                )
              ),
              distances(frame)
            )
        )
      );
    }
    if (c.interactive) {
      const changed = controls(s).some((k) => {
        const next = patch(s, { param: k.key, value: s.params[k.key] === k.max ? k.min : k.max });
        return JSON.stringify(compile(next)) !== JSON.stringify(frame);
      });
      check(
        "state changes",
        changed ||
          (seconds > 0 && JSON.stringify(compile(s, 0.31 * seconds)) !== JSON.stringify(frame))
      );
    }
  } catch (e) {
    problems.push(String(e));
  }
  return {
    ...evidence,
    parts,
    schema,
    category: !route ? "wrong-route" : problems.length ? "failed-check" : "needs-review",
  };
}
