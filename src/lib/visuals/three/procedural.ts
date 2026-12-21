import { add, sub, mul, cross, length, dot, O } from "./science.ts";
import { check } from "./schema.ts";
import type { V, Part, Item } from "./types.ts";

export const proceduralGuide = `Y up. Group: {"id":"wheel","kind":"group","rotate":[0,"t",0]}; parent:"wheel" gives rigid local frame. Use grid:[nx,ny,nz] with step:[dx,dy,dz] instead of repeat (≤64 copies). bond/distance refs two centers; angle refs two vectors. transform multiplies end by 3x3 row matrix. polygon needs convex local vertices. plane spans XZ. implicit: field "u^2+v^2+w^2-1" zero set on local [-2,2]^3. contour intersects it with v=0. normal/tangent sample field gradient at local origin, or use point instead of at for world coordinates on field=0. vectorField and streamline require point e.g. ["-w",0,"u"] evaluated at (u,v,w)=XYZ starting at at. gravity/electric/wire arrows at probe at, strength is signed coefficient GM, kQ, or μ₀I/(2π); source at origin, wire +Y. Avoid singularities. particle requires velocity, optional constant acceleration. reflect/refract refs incident vector and normal pointing toward source, at hit point; refract needs ratio n1/n2. mirror refs point and plane normal through origin. parallel/perpendicular ref one arrow ID, length defaults to 1, optional perpendicular point guides direction. cross refs two arrows. between refs two centers, fraction 0..1 defaults to midpoint. coordination ref center ID creates ideal equal bonds of length 1 (override length), arrangement linear|trigonalPlanar|tetrahedral|trigonalBipyramidal|octahedral or bent|trigonalPyramidal with required bond angle degrees. Use focus array of important part IDs.`;

export type Rotation = (p: V) => V;
export function rotation([a, b, c]: V): Rotation {
  const [x, y, z] = [a, b, c].map(Math.sin);
  const [l, m, n] = [a, b, c].map(Math.cos);
  return ([i, j, k]) => {
    const p = n * i - z * j,
      q = z * i + n * j,
      r = m * k - y * p;
    return [m * p + y * k, l * q - x * r, x * q + l * r];
  };
}
// Intrinsic XYZ, identical to the renderer. At gimbal lock choose Z=0.
export function angles(f: Rotation): V {
  const i = f([1, 0, 0]),
    j = f([0, 1, 0]),
    k = f([0, 0, 1]);
  const b = Math.asin(Math.min(1, Math.max(-1, k[0])));
  return Math.abs(k[0]) > 1 - 1e-12
    ? [Math.atan2(j[2], j[1]), b, 0]
    : [Math.atan2(-k[1], k[2]), b, Math.atan2(-j[0], i[0])];
}
export function unit(p: V): V {
  check(length(p) > 1e-10, "Undefined direction at zero");
  return mul(p, 1 / length(p));
}

export function polygon(part: Part, points: V[]) {
  const origin = points[0];
  const n = unit(cross(sub(points[1], origin), sub(points[2], origin)));
  check(
    points.every((p) => Math.abs(dot(sub(p, origin), n)) < 1e-7),
    "Non-planar polygon"
  );
  const indices: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    check(
      length(sub(a, b)) > 1e-8 && points.every((p) => dot(cross(sub(b, a), sub(p, a)), n) >= -1e-8),
      "Expected ordered convex vertices"
    );
    if (i > 1) indices.push(0, i - 1, i);
  }
  Object.assign(part, { kind: "mesh", points, indices });
}

type Field = (p: V) => number;
export function differential(p: Part, f: Field, tangent: boolean, probe?: V) {
  const h = 1e-4;
  const center = probe ? f(probe) : 0;
  const gradient: V = [0, 0, 0];
  const disagreement: V = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const d: V = [0, 0, 0];
    d[i] = h;
    const high = f(add(probe ?? O, d));
    const low = f(sub(probe ?? O, d));
    gradient[i] = (high - low) / (2 * h);
    if (probe) disagreement[i] = (high - center + (low - center)) / h;
  }
  if (probe) {
    check(Math.abs(center) <= 1e-7 * length(gradient), "Expected point on the field zero set");
    check(
      length(disagreement) < 0.01 * length(gradient),
      "Field gradient is unstable or undefined at point"
    );
  }
  const n = unit(gradient);
  if (!tangent) {
    p.kind = "arrow";
    p.end = add(p.at!, rotation(p.rotate ?? O)(n));
    return;
  }
  const a = unit(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])),
    b = cross(n, a);
  polygon(p, [add(a, b), sub(b, a), mul(add(a, b), -1), sub(a, b)]);
}

/** March six tetrahedra per cube, sharing interpolated edge vertices. The
 * piecewise-linear approximation can miss features smaller than a cell. */
export function levelSet(part: Part, f: Field, tick: () => void) {
  const n = 10,
    size = n + 1,
    layer = size * size;
  const nodes: V[] = [],
    values: number[] = [];
  const points: V[] = [],
    indices: number[] = [],
    edges = new Map<number, number>();
  const coord = (i: number) => (4 * i) / n - 2;
  for (let z = 0; z <= n; z++) {
    tick();
    for (let y = 0; y <= n; y++)
      for (let x = 0; x <= n; x++) {
        const p: V = [coord(x), coord(y), coord(z)];
        nodes.push(p);
        values.push(f(p));
      }
  }
  function edge(a: number, b: number) {
    if (values[b] === 0) a = b;
    else if (values[a] === 0) b = a;
    const key = Math.min(a, b) * nodes.length + Math.max(a, b);
    if (edges.has(key)) return edges.get(key)!;
    const t = a === b ? 0 : values[a] / (values[a] - values[b]);
    check(points.length < 2000, "Implicit vertex budget exceeded");
    edges.set(key, points.length);
    return points.push(add(nodes[a], mul(sub(nodes[b], nodes[a]), t))) - 1;
  }
  function triangle(a: number, b: number, c: number, positive: number) {
    const normal = cross(sub(points[b], points[a]), sub(points[c], points[a]));
    if (length(normal) < 1e-12) return;
    if (dot(normal, sub(nodes[positive], points[a])) < 0) indices.push(a, c, b);
    else indices.push(a, b, c);
  }
  const steps = [1, size, layer];
  for (let z = 0; z < n; z++) {
    tick();
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const start = x + size * y + layer * z,
          end = start + 1 + size + layer;
        for (const a of steps)
          for (const b of steps)
            if (a !== b) {
              const tetra = [start, start + a, start + a + b, end];
              const inside = tetra.filter((i) => values[i] < 0);
              if (!inside.length || inside.length === 4) continue;
              const outside = tetra.filter((i) => values[i] >= 0);
              if (inside.length === 2) {
                const [i, j] = inside,
                  [k, l] = outside;
                triangle(edge(i, k), edge(i, l), edge(j, k), k);
                triangle(edge(j, k), edge(i, l), edge(j, l), l);
              } else {
                const [one, many] = inside.length === 1 ? [inside, outside] : [outside, inside];
                triangle(
                  edge(one[0], many[0]),
                  edge(one[0], many[1]),
                  edge(one[0], many[2]),
                  outside[0]
                );
              }
            }
      }
  }
  Object.assign(part, { kind: "mesh", points, indices });
}

/** Triangulated XZ slice. A thin coplanar strip for each crossing avoids
 * spurious connections between separate contour components. */
export function contour(part: Part, f: Field) {
  const points: V[] = [],
    indices: number[] = [];
  const grid = Array.from({ length: 25 }, (_, i) =>
    Array.from({ length: 25 }, (_, j) => {
      const p: V = [i / 6 - 2, 0, j / 6 - 2];
      return { p, v: f(p) };
    })
  );
  for (let i = 1; i < 25; i++)
    for (let j = 1; j < 25; j++) {
      const a = grid[i - 1][j - 1],
        b = grid[i][j];
      for (const c of [grid[i - 1][j], grid[i][j - 1]]) {
        const cuts: V[] = [];
        for (const [u, v] of [
          [a, b],
          [b, c],
          [c, a],
        ])
          if (u.v < 0 !== v.v < 0) cuts.push(add(u.p, mul(sub(v.p, u.p), u.v / (u.v - v.v))));
        if (!cuts.length || length(sub(cuts[1], cuts[0])) < 1e-8) continue;
        const d = mul(unit(cross([0, 1, 0], sub(cuts[1], cuts[0]))), part.thickness ?? 0.012);
        const n = points.length;
        check(n < 2000, "Contour vertex budget exceeded");
        points.push(add(cuts[0], d), sub(cuts[0], d), add(cuts[1], d), sub(cuts[1], d));
        indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
      }
    }
  Object.assign(part, { kind: "mesh", points, indices });
}

// Project a preferred direction onto the normal plane. With no preference,
// the least aligned coordinate axis gives a well-conditioned basis.
export function perpendicular(axis: V, hint?: V): V {
  const n = unit(axis);
  const axes: V[] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const guide = hint
    ? unit(hint)
    : axes.reduce((a, b) => (Math.abs(dot(a, n)) <= Math.abs(dot(b, n)) ? a : b));
  const normal = cross(n, guide);
  check(length(normal) > 1e-9, "Perpendicular point must not be parallel to ref");
  return unit(cross(normal, n));
}

/** Ideal unit bond vectors. Angles for bent/pyramidal arrangements are molecule specific. */
export function coordinationSites(shape: NonNullable<Item["arrangement"]>, degrees?: number): V[] {
  const axial: V[] = [
    [0, 1, 0],
    [0, -1, 0],
  ];
  const ring = (count: number, y = 0) => {
    const radius = Math.sqrt(1 - y * y);
    return Array.from({ length: count }, (_, i): V => {
      const a = (i * 2 * Math.PI) / count;
      return [radius * Math.cos(a), y, radius * Math.sin(a)];
    });
  };
  if (shape === "bent" || shape === "trigonalPyramidal") {
    const limit = shape === "bent" ? 180 : 120;
    check(
      degrees !== undefined && degrees > 0 && degrees < limit,
      shape + " requires degrees between 0 and " + limit + " exclusive"
    );
    const angle = (degrees * Math.PI) / 180;
    if (shape === "bent") return ring(2, Math.cos(angle / 2));
    // Adjacent azimuths differ by 120°, so cos(angle) = y² - (1-y²)/2.
    return ring(3, Math.sqrt((1 + 2 * Math.cos(angle)) / 3));
  }
  check(degrees === undefined, "Fixed ideal arrangement cannot override degrees");
  switch (shape) {
    case "linear":
      return axial;
    case "trigonalPlanar":
      return ring(3);
    case "tetrahedral":
      return [axial[0], ...ring(3, -1 / 3)];
    case "trigonalBipyramidal":
      return [...axial, ...ring(3)];
    case "octahedral":
      return [...axial, ...ring(4)];
  }
}
