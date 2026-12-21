import type { Demo, Part, V } from "./types.ts";
import {
  O,
  add,
  arrow,
  ball,
  blue,
  control,
  cos,
  cross,
  cube,
  dot,
  gold,
  length,
  mint,
  mul,
  near,
  patch,
  path,
  rad,
  red,
  rod,
  sample,
  sin,
  slate,
  sub,
  tau,
  violet,
  xz,
} from "./science.ts";

const subject = "Mathematics";
const vectorControls = [
  control("a", "Length A", "", 0.5, 4, 0.1, 1.8),
  control("b", "Length B", "", 0.5, 4, 0.1, 1.5),
  control(
    "angle",
    "Directed angle",
    "°",
    -180,
    180,
    1,
    65,
    "Positive angles sweep from +X toward −Z."
  ),
];
function vectors(a: number, b: number, angle: number) {
  const u: V = [a, 0, 0],
    v = xz(rad * angle, b),
    sum = add(u, v);
  const parts: Part[] = [
    arrow("a", O, u, red, "A"),
    arrow("b", O, v, blue, "B"),
    ball("origin", O, 0.055, slate),
  ];
  if (Math.abs(sin(angle * rad)) > 1e-7) {
    parts.push(
      patch("area", 1, 1, (s, t) => add(mul(u, s), mul(v, t)), mint, 0.22),
      rod("shiftA", v, sum, 0.012, red),
      rod("shiftB", u, sum, 0.012, blue)
    );
  }
  return { u, v, parts, sum };
}
export const math: Demo[] = [
  {
    id: "cross",
    title: "Cross product",
    subject,
    accuracy: "exact",
    keywords: ["cross product", "vector product", "right hand rule", "parallelogram area"],
    objective: "Connect the area swept by two vectors to a third, perpendicular vector.",
    description:
      "Curl your right fingers from red A toward blue B along the shorter turn. Your thumb follows the gold vector. A vanishing area leaves no normal direction.",
    equation: "|A × B| = |A| |B| |sin θ|",
    assumptions: "Dimensionless inputs in the XZ plane. The normal uses the same display scale.",
    controls: vectorControls,
    sample: ({ a, b, angle }) => {
      const { u, v, parts } = vectors(a, b, angle),
        n: V = Math.abs(angle) === 180 ? O : cross(u, v);
      if (length(n) > 1e-7) parts.push(arrow("normal", O, n, gold, "A × B"));
      return {
        parts,
        values: { "Signed Y": n[1], Area: length(n), "A · B": dot(u, v) },
        checks: {
          perpendicular: near(dot(n, u), 0) && near(dot(n, v), 0),
          orientation: near(n[1], a * b * sin(angle * rad)),
        },
      };
    },
    lesson: {
      predict: "How does the normal change if B passes through A?",
      explore: "Sweep the angle from +90° through zero to −90°. View from the side.",
      explain:
        "The base stays fixed while signed height changes sign. The normal flips at zero area.",
      try: "Make the area maximal for the current lengths, with the normal pointing down.",
      assess: (p, f) => near(Number(f.values["Signed Y"]), -p.a * p.b),
      success: "At −90° the signed height is −|B|, so the normal points along −Y.",
      retry: "Look for a right angle and a negative Y component.",
    },
  },
  {
    id: "dot",
    title: "Signed projection",
    subject,
    accuracy: "exact",
    keywords: ["dot product", "scalar product", "vector projection", "orthogonal vectors"],
    objective: "Read the signed shadow of B along A.",
    description:
      "The turquoise segment runs from the origin to the foot of the perpendicular. A shadow behind the origin gives a negative dot product.",
    equation: "A · B = |A| |B| cos θ",
    assumptions: "Dimensionless vectors. A always has positive length.",
    controls: vectorControls,
    sample: ({ a, b, angle }) => {
      const { u, v, parts } = vectors(a, b, angle),
        d = dot(u, v),
        foot = mul(u, d / dot(u, u));
      parts.push(ball("foot", foot, 0.075, mint, "Foot"));
      if (length(foot) > 1e-7) parts.push(rod("projection", O, foot, 0.05, mint));
      if (length(sub(v, foot)) > 1e-7) parts.push(rod("drop", v, foot, 0.016, gold));
      return {
        parts,
        values: { "A · B": d, "Signed length": foot[0] },
        checks: {
          residual: near(dot(sub(v, foot), u), 0),
          projection: near(foot[0], b * cos(angle * rad)),
        },
      };
    },
    lesson: {
      predict: "Can two nonzero vectors have zero dot product?",
      explore: "Turn B until the foot crosses the origin.",
      explain: "Only the component along A contributes to the product.",
      try: "Make A and B orthogonal.",
      assess: (_, f) => near(Number(f.values["A · B"]), 0),
      success: "The shadow vanishes even though each vector has length.",
      retry: "Place the foot directly at the origin.",
    },
  },
  {
    id: "addition",
    title: "Vector addition",
    subject,
    accuracy: "exact",
    keywords: ["vector addition", "sum of vectors", "parallelogram law"],
    objective: "Construct a displacement by walking two consecutive vectors.",
    description:
      "Move a copy of B to the tip of A. The gold diagonal connects the start to the final position.",
    equation: "|A + B|² = |A|² + |B|² + 2 A · B",
    assumptions: "Dimensionless free vectors in the XZ plane. Collinear edges overlap.",
    controls: vectorControls,
    sample: ({ a, b, angle }) => {
      const { u, v, sum, parts } = vectors(a, b, angle);
      if (length(sum) > 1e-7) parts.push(arrow("sum", O, sum, gold, "A + B"));
      return {
        parts,
        values: { Resultant: length(sum), X: sum[0], Z: sum[2] },
        checks: {
          diagonal: near(dot(sum, sum), a * a + b * b + 2 * dot(u, v)),
          commutes: near(length(sub(sum, add(v, u))), 0),
        },
      };
    },
  },
  {
    id: "matrix",
    title: "Shear and determinant",
    subject,
    accuracy: "exact",
    keywords: ["matrix transformation", "shear", "determinant", "unit cube"],
    objective: "Distinguish a shear from a change of volume.",
    description:
      "The thin frame is a unit cube. The new edge directions determine the volume and handedness of the thick frame.",
    equation: "T(x,y,z) = (sx + hy, y, z)   ·   det T = s",
    assumptions:
      "Upper triangular linear map in unit coordinates. At zero scale the cube collapses into a plane.",
    controls: [
      control("scale", "X scale", "", -2, 2, 0.1, 1.3),
      control("shear", "Shear h", "", -2, 2, 0.1, 0.6),
    ],
    sample: ({ scale, shear }) => {
      const T = ([x, y, z]: V): V => [scale * x + shear * y, y, z];
      const det = dot(cross(T([1, 0, 0]), T([0, 1, 0])), T([0, 0, 1]));
      return {
        parts: [
          ...cube("unit", (p) => p, slate, 0.009),
          ...cube("map", T, blue),
          patch("face", 1, 1, (u, v) => T([1, u, v]), gold),
        ],
        values: {
          Determinant: det,
          Volume: Math.abs(det),
          Orientation: det === 0 ? "Collapsed" : det > 0 ? "Preserved" : "Reversed",
        },
        checks: { tripleProduct: near(det, scale) },
      };
    },
    lesson: {
      predict: "Can a leaning cube keep its original volume?",
      explore: "Change shear while keeping the X scale fixed.",
      explain: "Shear slides parallel slices sideways without changing their area or spacing.",
      try: "Restore unit volume while reversing orientation.",
      assess: (_, f) => near(Number(f.values.Determinant), -1),
      success: "A determinant of −1 reverses handedness but preserves volume.",
      retry: "A negative X scale reverses orientation. Its magnitude sets volume.",
    },
  },
  {
    id: "tangent",
    title: "Tangent to a saddle",
    subject,
    accuracy: "exact",
    keywords: ["tangent plane", "partial derivatives", "saddle surface", "surface normal"],
    objective: "Use two partial slopes to reconstruct the local plane.",
    description:
      "Move the gold point around the saddle. The arrow stays normal to the tangent plane as the two slopes change.",
    equation: "y = (x² − z²)/4   ·   n = (−x/2, 1, z/2)",
    assumptions: "Exact derivatives, sampled surface over a finite square.",
    controls: [
      control("x", "X coordinate", "", -1.5, 1.5, 0.1, 1),
      control("z", "Z coordinate", "", -1.5, 1.5, 0.1, 0.5),
    ],
    sample: ({ x, z }) => {
      const y = (x * x - z * z) / 4,
        n: V = [-x / 2, 1, z / 2],
        p: V = [x, y, z];
      return {
        parts: [
          patch(
            "saddle",
            24,
            24,
            (u, v) => {
              const a = 5 * u - 2.5,
                b = 5 * v - 2.5;
              return [a, (a * a - b * b) / 4, b];
            },
            blue
          ),
          patch(
            "tangent",
            1,
            1,
            (u, v) => add(p, [2 * u - 1, x * (u - 0.5) - z * (v - 0.5), 2 * v - 1]),
            mint
          ),
          ball("contact", p, 0.085, gold),
          arrow("normal", p, add(p, n), red, "Normal"),
        ],
        values: { Height: y, "∂y/∂x": x / 2, "∂y/∂z": -z / 2 },
        checks: {
          tangentX: near(dot(n, [1, x / 2, 0]), 0),
          tangentZ: near(dot(n, [0, -z / 2, 1]), 0),
        },
      };
    },
  },
  {
    id: "descent",
    title: "Gradient descent",
    subject,
    accuracy: "exact",
    keywords: ["gradient descent", "loss landscape", "learning rate"],
    objective: "Find a step size that reduces loss quickly without bouncing.",
    description:
      "Each bead is an iterate. A marker advances through the updates. Step sizes above two amplify oscillation along the steeper Z axis.",
    equation: "L = x²/4 + z²/2   ·   pₖ₊₁ = pₖ − η∇L",
    assumptions:
      "Twelve exact-gradient steps. The lines join discrete samples and may leave the surface.",
    controls: [control("rate", "Learning rate η", "", 0.05, 2.05, 0.05, 1.7)],
    duration: 6,
    sample: ({ rate }, t) => {
      const position = (x: number, z: number): V => [x, (x * x) / 4 + (z * z) / 2, z];
      const points = Array.from({ length: 13 }, (_, i) =>
        position(2 * (1 - rate / 2) ** i, 1.6 * (1 - rate) ** i)
      );
      const step = Math.min(12, Math.floor(t * 2)),
        extent = Math.max(2, Math.abs(points[12][2]));
      const parts: Part[] = [
        patch("bowl", 26, 26, (s, t) => position(4.6 * s - 2.3, extent * (2 * t - 1)), blue, 0.44),
        ball("current", points[step], 0.108, mint, "Step " + step),
      ];
      points.forEach((p, i) => {
        parts.push(ball("point" + i, p, 0.06, i === 12 ? red : gold));
        if (i && length(sub(points[i - 1], p)) > 1e-6)
          parts.push(rod("join" + i, points[i - 1], p, 0.02, gold));
      });
      return {
        parts,
        values: {
          "Initial loss": points[0][1],
          "Current loss": points[step][1],
          "Final loss": points[12][1],
        },
        checks: {
          gradientSteps: points.every(
            ([x, , z], i) =>
              !i ||
              (near(x, points[i - 1][0] - (rate * points[i - 1][0]) / 2) &&
                near(z, points[i - 1][2] - rate * points[i - 1][2]))
          ),
          stability:
            rate <= 2
              ? points.every((p, i) => !i || p[1] <= points[i - 1][1] + 1e-9)
              : Math.abs(points[12][2]) > Math.abs(points[0][2]),
        },
      };
    },
    lesson: {
      predict: "Does a larger learning rate always reach the minimum faster?",
      explore: "Compare the last bead at rates 0.2, 1 and 2.",
      explain:
        "The Z coordinate is multiplied by 1 − η each step. At η = 2 it alternates sign without shrinking.",
      try: "Bring the final loss below 0.001.",
      assess: (_, f) => Number(f.values["Final loss"]) < 0.001,
      success: "Both coordinates shrink enough within twelve updates.",
      retry: "Try rates nearer one to damp the Z oscillation.",
    },
  },
  {
    id: "mobius",
    title: "One-sided ribbon",
    subject,
    accuracy: "exact",
    keywords: ["mobius", "möbius", "orientation reversal", "one-sided surface"],
    objective: "Follow a local normal through two turns of a Möbius strip.",
    description:
      "The marker returns to the same point after one lap with reversed orientation. A second lap restores the original direction.",
    equation: "r = 2 + w cos(θ/2)   ·   y = w sin(θ/2)",
    assumptions:
      "The sampled strip uses a half twist. The marker follows the centerline at one lap per six seconds.",
    controls: [control("width", "Half width", "", 0.2, 1, 0.05, 0.72)],
    duration: 12,
    sample: ({ width }, t) => {
      const point = (a: number, w: number) => xz(a, 2 + w * cos(a / 2), w * sin(a / 2));
      const a = (t * tau) / 6,
        p = point(a, 0),
        n = xz(a, -sin(a / 2), cos(a / 2));
      return {
        parts: [
          patch("band", 72, 6, (s, u) => point(s * tau, (2 * u - 1) * width), violet, 0.8),
          path(
            "edge",
            sample(144, (s) => point(2 * tau * s, width)),
            mint
          ),
          ball("marker", p, 0.08, gold),
          arrow("normal", p, add(p, n), gold, "Normal"),
        ],
        values: { Laps: t / 6, "Normal Y": n[1] },
        checks: {
          unit: near(length(n), 1),
          across: near(dot(n, sub(point(a, 1), p)), 0),
          along: near(dot(n, [-sin(a), 0, -cos(a)]), 0),
        },
      };
    },
  },
];
