import {
  parseExpression,
  evaluateExpression,
  type CompiledExpression,
} from "../interactive/expression.ts";
import type { Item, Params, Part, Position, V, Frame } from "./types.ts";
import { check } from "./schema.ts";
import { add as plus, mul as scale, dot, cross, O as zero } from "./science.ts";
import {
  rotation,
  angles,
  polygon,
  differential,
  perpendicular,
  coordinationSites,
  levelSet,
  contour,
  unit,
  type Rotation,
} from "./procedural.ts";
import { sub, length } from "./science.ts";
const spin = ([x, y, z]: V, r: number): V => [
  x * Math.cos(r) + z * Math.sin(r),
  y,
  z * Math.cos(r) - x * Math.sin(r),
];
const tau = Math.PI * 2;
export function construct(items: Item[], params: Params, t: number, signal?: AbortSignal): Frame {
  const cache = new Map<string, CompiledExpression>();
  const scope = { ...params, t, i: 0, u: 0, v: 0 };
  const start = performance.now();
  let work = 150000,
    samples = 12000;
  function budget() {
    signal?.throwIfAborted();
    check(performance.now() - start < 120, "Compilation timeout");
  }
  function val(x: number | string) {
    if (typeof x === "number") return x;
    let expr = cache.get(x);
    if (!expr) {
      expr = parseExpression(x);
      cache.set(x, expr);
    }
    work -= expr.nodeCount;
    check(work >= 0, "Expression budget exceeded");
    const n = evaluateExpression(expr, scope);
    check(Number.isFinite(n) && Math.abs(n) <= 10000, "Invalid expression result: " + x);
    return n;
  }
  const vec = (a?: Position): V => (a ? (a.map(val) as V) : zero);
  const byId = new Map(items.map((o) => [o.id, o]));
  check(byId.size === items.length, "Duplicate object ID");
  const parts: Part[] = [];
  const values: Frame["values"] = {},
    checks: Frame["checks"] = {};
  interface Node {
    v?: V;
    depth: number;
    origin: V;
    turn: Rotation;
  }
  const resolved = new Map<string, Node>();
  function build(o: Item, level = 0): Node {
    check(level < 16, "Cycle or dependency too deep");
    const cached = resolved.get(o.id);
    if (cached) {
      check(cached.depth + level <= 16, "Dependency too deep");
      return cached;
    }
    let depth = 1,
      vector: V | undefined;
    let origin: V = zero,
      turn: Rotation = (p) => p;
    let mirrored: V | undefined;
    let optical: V[] | undefined;
    let centers: V[] | undefined, directions: V[] | undefined;
    const dependency = (id: string) => {
      const target = byId.get(id);
      check(
        target && target.kind !== "coordination" && !target.repeat && !target.grid,
        "Expected unambiguous reference " + id
      );
      const dep = build(target, level + 1);
      depth = Math.max(depth, dep.depth + 1);
      return dep;
    };
    if (o.parent) {
      const parent = dependency(o.parent);
      origin = parent.origin;
      turn = parent.turn;
    }
    check(o.ratio === undefined || o.kind === "refract", "Unexpected refraction ratio");
    check(!(o.velocity || o.acceleration) || o.kind === "particle", "Unexpected kinematics");
    const aligned = o.kind === "parallel" || o.kind === "perpendicular";
    const cluster = o.kind === "coordination";
    check(!o.ref || aligned || cluster, "Unexpected single reference");
    check(o.length === undefined || aligned || cluster, "Unexpected length");
    check(o.fraction === undefined || o.kind === "between", "Unexpected fraction");
    check(
      (!o.arrangement && o.degrees === undefined) || cluster,
      "Unexpected coordination geometry"
    );
    let reference: Node | undefined;
    if (aligned || cluster) {
      check(
        o.ref &&
          !o.refs &&
          !o.parent &&
          !o.end &&
          !o.repeat &&
          !o.grid &&
          !o.radial &&
          !o.step &&
          !o.size,
        "Supply one ref without parent, end, size or copies"
      );
      reference = dependency(o.ref);
      if (aligned) check(reference.v && !o.rotate, "Expected vector ref without explicit rotation");
      if (cluster)
        check(
          o.arrangement && !o.at && !o.point,
          "Supply arrangement and center ref without at or point"
        );
    } else if (o.kind === "mirror") {
      check(o.refs && !o.at && !o.parent && !o.end, "Expected point and normal references");
      const p = dependency(o.refs[0]).origin,
        axis = dependency(o.refs[1]).v;
      check(axis, "Expected plane normal");
      const n = unit(axis);
      mirrored = sub(p, scale(n, 2 * dot(n, p)));
      checks[o.id + " equal plane offsets"] = Math.abs(dot(n, plus(mirrored, p))) < 1e-8;
    } else if (["bond", "distance", "between"].includes(o.kind)) {
      check(o.refs && !o.parent && !o.at && !o.end, "Expected two world anchors");
      centers = o.refs.map((id) => dependency(id).origin);
    } else if (["cross", "add", "project", "angle", "reflect", "refract"].includes(o.kind)) {
      check(!o.parent, "Derived vectors use world coordinates");
      check(o.refs, "Missing vector references");
      const [a, b] = o.refs.map((id) => {
        const dep = dependency(id);
        check(dep.v, "Expected a vector for " + id);
        return dep.v;
      });
      if (o.kind === "project") check(dot(b, b) > 1e-12, "Projection onto zero");
      if (o.kind === "reflect" || o.kind === "refract") optical = [unit(a), unit(b)];
      else if (o.kind === "angle") directions = [a, b];
      else
        vector =
          o.kind === "cross"
            ? cross(a, b)
            : o.kind === "add"
              ? plus(a, b)
              : scale(b, dot(a, b) / dot(b, b));
      if (o.kind === "cross")
        checks[o.id + " perpendicular"] = [a, b].every(
          (v) =>
            Math.abs(dot(v, vector!)) <=
            1e-9 * Math.max(1, Math.hypot(...v) * Math.hypot(...vector!))
        );
    } else check(!o.refs, "Unexpected references");
    check(!o.grid || (!o.repeat && !o.radial && o.step), "Provide grid step without repeat");
    check(!o.vertices || o.kind === "polygon", "Unexpected vertices");
    check(!o.matrix || o.kind === "transform", "Unexpected matrix");
    check(
      o.field === undefined || ["implicit", "contour", "normal", "tangent"].includes(o.kind),
      "Unexpected field"
    );
    check(
      o.strength === undefined || ["electric", "gravity", "wire"].includes(o.kind),
      "Unexpected strength"
    );
    const count = o.grid ? o.grid.reduce((a, b) => a * b, 1) : (o.repeat ?? 1);
    check(count <= 64, "Copy budget exceeded");
    check(!o.refs || count === 1, "References require a single instance");
    const parentTurn = turn,
      parentOrigin = origin;
    if (o.kind === "group")
      check(
        count === 1 && !o.end && !o.point && !o.label && o.visible === undefined,
        "Use a single rigid frame"
      );
    check(parts.length + count <= 160, "Object budget exceeded");
    for (let i = 0; i < count; i++) {
      budget();
      if (o.kind === "arrow" || o.kind === "normal") vector = undefined;
      Object.assign(scope, { i, u: 0, v: 0, w: params.w });
      const angle = o.radial ? (tau * i) / count : 0;
      const step = vec(o.step);
      const shift: V = o.grid
        ? [
            (i % o.grid[0]) * step[0],
            (Math.floor(i / o.grid[0]) % o.grid[1]) * step[1],
            Math.floor(i / (o.grid[0] * o.grid[1])) * step[2],
          ]
        : scale(step, i);
      const place = (p: Position | undefined) => spin(plus(vec(p), shift), angle);
      const probe = (o.kind === "tangent" || o.kind === "normal") && o.point;
      if (probe)
        check(
          !o.at && !o.parent && !o.rotate && !o.repeat && !o.grid && !o.step && !o.radial,
          "Use only point for a world-space field probe"
        );
      let at = mirrored ?? centers?.[0] ?? place(probe || o.at);
      if (o.kind === "between" && centers) {
        const fraction = val(o.fraction ?? 0.5);
        check(fraction >= 0 && fraction <= 1, "Interpolation fraction outside [0,1]");
        at = plus(centers[0], scale(sub(centers[1], centers[0]), fraction));
      }
      if (reference) {
        const L = val(o.length ?? 1);
        check(L > 1e-8, "Expected positive length");
        if (cluster) {
          const sites = coordinationSites(
            o.arrangement!,
            o.degrees === undefined ? undefined : val(o.degrees)
          );
          check(parts.length + 2 * sites.length <= 160, "Object budget exceeded");
          origin = reference.origin;
          const local = rotation(vec(o.rotate));
          turn = (p) => reference!.turn(local(p));
          const radius = val(o.radius ?? 0.15 * L);
          const thickness = val(o.thickness ?? 0.045 * L);
          const visible = o.visible === undefined || val(o.visible) > 0;
          sites.forEach((site, j) => {
            const target = plus(origin, scale(turn(site), L));
            const id = j ? o.id + "-" + j : o.id;
            checks[id + " bond length"] = Math.abs(length(sub(target, origin)) - L) < 1e-8;
            if (visible)
              parts.push(
                {
                  id,
                  kind: "sphere",
                  at: target,
                  radius,
                  color: o.color ?? "#f4a529",
                  opacity: o.opacity,
                  label: j ? undefined : o.label,
                },
                {
                  id: id + "-bond",
                  kind: "cylinder",
                  at: origin,
                  end: target,
                  radius: thickness,
                  color: "#7993b5",
                  opacity: o.opacity,
                }
              );
          });
          continue;
        }
        const axis = unit(reference.v!);
        const direction =
          o.kind === "perpendicular" ? perpendicular(axis, o.point && vec(o.point)) : axis;
        vector = scale(direction, L);
        if (!o.at) at = reference.origin;
        checks[o.id + " alignment"] =
          Math.abs(dot(direction, axis) - (o.kind === "perpendicular" ? 0 : 1)) < 1e-9;
      }
      if (o.kind === "particle") {
        check(o.velocity && !o.end, "Expected initial velocity");
        const v = spin(vec(o.velocity), angle),
          a = spin(vec(o.acceleration), angle);
        const displacement = plus(scale(v, t), scale(a, (t * t) / 2));
        const final = plus(v, scale(a, t));
        at = plus(at, displacement);
        const id = i ? o.id + "-" + i : o.id;
        values[id + " speed"] = length(final);
        checks[id + " work per mass"] =
          Math.abs(dot(final, final) - dot(v, v) - 2 * dot(a, displacement)) <=
          1e-8 * Math.max(1, dot(final, final), dot(v, v));
      }
      const part: Part = {
        id: i ? o.id + "-" + i : o.id,
        kind: o.kind as Part["kind"],
        at,
        label: i ? undefined : o.label,
        color: o.color ?? (o.kind === "perpendicular" ? "#e68a19" : o.kind === "cross" ? "#0ab898" : undefined),
        opacity: o.opacity,
      };
      const local = rotation(vec(o.rotate));
      turn = (p) => parentTurn(spin(local(p), angle));
      origin = plus(parentOrigin, parentTurn(at));
      if (o.kind === "group") continue;
      if (o.rotate || angle || o.parent) part.rotate = angles(turn);
      if (o.radius !== undefined) part.radius = val(o.radius);
      if (o.thickness !== undefined) part.thickness = val(o.thickness);
      if (o.size) part.size = vec(o.size);
      if (o.end) part.end = place(o.end);
      const visible = o.visible === undefined || val(o.visible) > 0;
      if (o.kind === "arrow" || o.kind === "line") check(part.end, "Missing end");
      if (o.kind === "particle" || o.kind === "mirror") {
        part.kind = "sphere";
        part.radius ??= 0.09;
      }
      if (optical) {
        check(!o.end, "Derived optical directions have no end");
        const [incident, n] = optical;
        const cosine = -dot(incident, n);
        check(cosine >= 0, "Normal must point toward incident medium");
        if (o.kind === "reflect") {
          vector = plus(incident, scale(n, 2 * cosine));
          checks[o.id + " reflection law"] = Math.abs(dot(vector, n) - cosine) < 1e-8;
        } else {
          check(o.ratio !== undefined, "Expected incident/transmitted index ratio");
          const ratio = val(o.ratio);
          check(ratio > 0, "Expected positive ratio");
          const tangent = scale(plus(incident, scale(n, cosine)), ratio);
          const discriminant = 1 - dot(tangent, tangent);
          check(discriminant >= -1e-12, "Total internal reflection: no transmitted ray");
          vector = sub(tangent, scale(n, Math.sqrt(Math.max(0, discriminant))));
          checks[o.id + " Snell law"] =
            Math.abs(length(cross(n, vector)) - ratio * length(cross(n, incident))) < 1e-8;
        }
      }
      if (o.kind === "between") {
        part.kind = "sphere";
        part.radius ??= 0.09;
      } else if (centers) {
        part.kind = o.kind === "bond" ? "cylinder" : "line";
        part.end = centers[1];
        if (part.kind === "cylinder") part.radius ??= 0.045;
        else values[part.id + " distance"] = length(sub(part.end, at));
      }
      if (directions) {
        const a = unit(directions[0]),
          b = unit(directions[1]);
        const theta = Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
        const axis = unit(cross(cross(a, b), a)),
          r = part.radius ?? 0.4;
        values[part.id + " degrees"] = (theta * 180) / Math.PI;
        part.kind = "path";
        if (Math.abs(theta - Math.PI / 2) < 1e-8) {
          // Individual straight segments prevent spline overshoot.
          const corner = scale(plus(a, axis), r);
          part.kind = "line";
          part.at = plus(at, scale(a, r));
          part.end = plus(at, corner);
          if (visible)
            parts.push({
              ...part,
              id: part.id + "-end",
              at: part.end,
              end: plus(at, scale(axis, r)),
              label: undefined,
            });
        } else
          part.points = Array.from({ length: 25 }, (_, k) =>
            plus(
              scale(a, r * Math.cos((k * theta) / 24)),
              scale(axis, r * Math.sin((k * theta) / 24))
            )
          );
      }
      if (o.kind === "polygon" || o.kind === "plane") {
        check(o.vertices || o.kind === "plane", "Missing vertices");
        const x = (part.size?.[0] ?? 2) / 2,
          z = (part.size?.[2] ?? 2) / 2;
        polygon(
          part,
          o.vertices?.map(vec) ?? [
            [-x, 0, -z],
            [-x, 0, z],
            [x, 0, z],
            [x, 0, -z],
          ]
        );
      }
      if (o.kind === "transform") {
        check(o.matrix && part.end, "Expected matrix and input vector end");
        vector = spin(o.matrix.map((row) => dot(vec(row), vec(o.end))) as V, angle);
      }
      const sample = ([u, v, w]: V) => {
        Object.assign(scope, { u, v, w });
      };
      if (["implicit", "contour", "normal", "tangent"].includes(o.kind)) {
        check(
          o.field !== undefined && !o.end && !Object.hasOwn(params, "w"),
          "Expected field with u,v,w reserved"
        );
        const f = (p: V) => {
          sample(p);
          return val(o.field!);
        };
        samples -= o.kind === "implicit" ? 1331 : o.kind === "contour" ? 625 : probe ? 7 : 6;
        check(samples >= 0, "Sample budget exceeded");
        if (o.kind === "implicit") levelSet(part, f, budget);
        else if (o.kind === "contour") contour(part, f);
        else {
          part.rotate = vec(o.rotate);
          differential(part, f, o.kind === "tangent", probe ? at : undefined);
          if (o.kind === "tangent") part.rotate = angles(turn);
        }
      }
      if (["gravity", "wire", "electric"].includes(o.kind)) {
        check(o.strength !== undefined, "Missing physical coefficient");
        const k = val(o.strength);
        check(o.kind !== "gravity" || k > 0, "Expected positive GM");
        const r: V = o.kind === "wire" ? [at[0], 0, at[2]] : at;
        check(length(r) > 1e-8, "Singular probe position");
        vector =
          o.kind === "wire"
            ? scale(cross([0, 1, 0], r), k / dot(r, r))
            : scale(unit(r), (o.kind === "gravity" ? -k : k) / dot(r, r));
        checks[part.id + " inverse law"] =
          Math.abs(length(vector) * (o.kind === "wire" ? length(r) : dot(r, r)) - Math.abs(k)) <
          1e-7;
      }
      if (o.kind === "vectorField" || o.kind === "streamline") {
        check(o.point && !Object.hasOwn(params, "w"), "Expected field point with u,v,w reserved");
        const field = (p: V) => {
          sample(p);
          return vec(o.point);
        };
        if (o.kind === "vectorField") vector = field(at);
        else {
          samples -= 128;
          check(samples >= 0, "Sample budget exceeded");
          part.kind = "path";
          part.points = [zero];
          let p = at;
          for (let j = 0; j < 64; j++) {
            const mid = plus(p, scale(unit(field(p)), 0.025));
            p = plus(p, scale(unit(field(mid)), 0.05));
            part.points.push(sub(p, at));
          }
        }
      }
      if (o.kind === "arrow") vector = sub(part.end!, at);
      if (vector) {
        part.kind = "arrow";
        part.end = plus(at, vector);
        values["|" + part.id + "|"] = Math.hypot(...vector);
      }
      if (["curve", "tube", "surface", "revolve", "extrude"].includes(o.kind)) {
        check(o.point, "Missing point expression");
        const path = ["curve", "tube"].includes(o.kind);
        const width = path ? 80 : 24,
          height = path ? 0 : o.kind === "extrude" ? 1 : 20;
        samples -= (width + 1) * (height + 1);
        check(samples >= 0, "Sample budget exceeded");
        part.kind = path ? (o.kind === "tube" ? "tube" : "path") : "mesh";
        const points: V[] = [],
          indices: number[] = [];
        for (let y = 0; y <= height; y++) {
          budget();
          for (let x = 0; x <= width; x++) {
            scope.u = x / width;
            scope.v = y / (height || 1);
            let p = vec(o.point);
            if (o.kind === "revolve") p = spin(p, scope.v * tau);
            if (o.kind === "extrude") p = plus(p, scale(vec(o.end ?? [0, 1, 0]), scope.v));
            const n = points.length;
            points.push(p);
            if (x && y) indices.push(n - width - 2, n - 1, n, n - width - 2, n, n - width - 1);
          }
        }
        part.points = points;
        part.indices = indices;
        delete part.end;
      } else
        check(
          !o.point ||
            probe ||
            o.kind === "perpendicular" ||
            o.kind === "vectorField" ||
            o.kind === "streamline",
          "Unexpected point expression"
        );
      if (o.parent) {
        part.at = origin;
        if (part.end) part.end = plus(parentOrigin, parentTurn(part.end));
      }
      if (part.kind === "arrow") vector = sub(part.end!, part.at!);
      // Parallel cross-product operands legitimately have no drawable normal.
      // Keep the zero vector for dependencies and the readout, without an invalid mesh.
      if (o.kind === "cross" && vector && length(vector) <= 1e-8) {
        values["|" + part.id + "|"] = length(vector);
        continue;
      }
      if (visible && part.end)
        check(length(sub(part.end, part.at!)) > 1e-8, "Zero-length vector or axis " + part.id);
      if (visible) parts.push(part);
    }
    const result = { v: vector, depth, origin, turn };
    resolved.set(o.id, result);
    return result;
  }
  items.forEach((o, i) => {
    try {
      build(o);
    } catch (e) {
      signal?.throwIfAborted();
      throw Error(
        "$.objects[" +
          i +
          "] (" +
          o.id +
          "): " +
          (e instanceof Error ? e.message : "Invalid geometry")
      );
    }
  });
  return { parts, values, checks };
}
export function checkFrame(frame: Frame) {
  check(frame.parts.length > 0 && frame.parts.length <= 160, "Empty or excessive geometry");
  check(frame.parts.filter((p) => p.label).length <= 48, "Annotation budget exceeded");
  let vertices = 0,
    triangles = 0;
  const ids = new Set<string>();
  for (const p of frame.parts) {
    check(!ids.has(p.id), "Duplicate part " + p.id);
    ids.add(p.id);
    vertices += p.points?.length ?? 0;
    triangles += (p.indices?.length ?? 0) / 3;
    check(vertices <= 16000 && triangles <= 30000, "Expanded mesh budget exceeded");
    for (const v of [p.at, p.end, p.rotate, p.size, ...(p.points ?? [])])
      if (v)
        check(
          v.length === 3 && v.every((n) => Number.isFinite(n) && Math.abs(n) <= 10000),
          "Invalid coordinates " + p.id
        );
    for (const n of [p.radius, p.thickness, ...(p.size ?? [])])
      if (n !== undefined) check(n > 0 && n <= 10000, "Invalid dimensions " + p.id);
    if ((p.kind === "cone" || p.kind === "cylinder") && p.end)
      check(Math.hypot(...plus(p.end, scale(p.at ?? zero, -1))) > 1e-8, "Degenerate axis");
    if (p.points) {
      check(
        p.points.length >= 2 &&
          p.points.length <= 2000 &&
          p.points.some((q) => q.some((x, i) => x !== p.points![0][i])),
        "Degenerate path " + p.id
      );
      if (p.kind === "mesh") {
        const indices = p.indices;
        check(
          indices &&
            indices.length > 0 &&
            indices.length % 3 === 0 &&
            indices.every((i) => Number.isInteger(i) && i >= 0 && i < p.points!.length),
          "Invalid topology"
        );
        const points = p.points;
        check(
          indices.some(
            (i, k) =>
              k % 3 === 0 &&
              Math.hypot(
                ...cross(
                  plus(points[indices[k + 1]], scale(points[i], -1)),
                  plus(points[indices[k + 2]], scale(points[i], -1))
                )
              ) > 1e-12
          ),
          "Degenerate surface"
        );
      }
    }
  }
  for (const v of Object.values(frame.values))
    check(typeof v === "string" || Number.isFinite(v), "Non-finite readout");
  for (const [k, v] of Object.entries(frame.checks)) check(v, "Failed invariant: " + k);
  return frame;
}
