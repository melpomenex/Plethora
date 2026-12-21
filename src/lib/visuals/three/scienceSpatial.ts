import type { Demo, Part, V } from "./types.ts";
import {
  O,
  PI,
  add,
  arrow,
  ball,
  blue,
  box,
  control,
  cos,
  cube,
  dot,
  gold,
  ice,
  length,
  mint,
  mul,
  near,
  path,
  polar,
  rad,
  red,
  rod,
  sample,
  sin,
  slate,
  sleeve,
  sqrt,
  sub,
  tau,
  violet,
  xz,
} from "./science.ts";
const computing = "Computer science",
  engineering = "Engineering",
  earth = "Earth and space";
export const spatial: Demo[] = [
  {
    id: "octree",
    title: "Octree subdivision",
    subject: computing,
    accuracy: "exact",
    keywords: ["octree", "spatial subdivision"],
    objective: "Trace one point through a cubic spatial index.",
    description:
      "Each split divides the selected cube into eight equal children. Follow the red point into its final green cell.",
    equation: "Side = 1/2ᵈ   ·   possible leaves = 8ᵈ",
    assumptions:
      "Only the occupied branch is refined. Boundary ties choose the upper half. Coordinates in the unit cube.",
    controls: [
      control("depth", "Depth", "count", 1, 5, 1, 2),
      control("x", "Point X", "", 0, 0.99, 0.01, 0.68),
      control("y", "Point Y", "", 0, 0.99, 0.01, 0.23),
      control("z", "Point Z", "", 0, 0.99, 0.01, 0.36),
    ],
    sample: ({ depth, x, y, z }) => {
      const p: V = [x, y, z],
        low: V = [0, 0, 0],
        parts: Part[] = [ball("point", p, 0.015, red, "Query")];
      let size = 1,
        address = "";
      for (let i = 0; i < depth; i++) {
        const center = add(low, mul([1, 1, 1], size * 0.5));
        parts.push(...cube("box" + i + "x", (v) => add(low, mul(v, size)), slate, size * 0.006));
        let code = 0;
        for (let j = 0; j < 3; j++) {
          const widths: V = [size, size, size];
          widths[j] = size * 0.004;
          parts.push(box("split" + i + j, center, widths, [blue, gold, violet][j], 0.1));
          if (p[j] >= center[j]) {
            low[j] = center[j];
            code += 1 << j;
          }
        }
        address += code;
        size /= 2;
      }
      parts.push(
        box("leaf", add(low, [size / 2, size / 2, size / 2]), [size, size, size], mint, 0.52)
      );
      return {
        parts,
        values: { "Octant path": address, "Cell side": size, "Possible leaves": 8 ** depth },
        checks: {
          contains: p.every((n, i) => n >= low[i] && n < low[i] + size),
          volume: near(size ** 3 * 8 ** depth, 1),
        },
      };
    },
  },
  {
    id: "projection",
    title: "Perspective projection",
    subject: computing,
    accuracy: "exact",
    keywords: ["perspective projection", "pinhole camera", "camera coordinates"],
    objective: "Explain why distant objects project to smaller images.",
    description:
      "Sight lines from the eye through the green window reach the corners of the gold rectangle. Compare their intersections as depth changes.",
    equation: "(u,v) = (fx/z, fy/z)",
    assumptions:
      "Virtual image plane in front of the eye at the origin, +Z forward. All distances in scene units.",
    controls: [
      control("distance", "Object depth", "", 3, 8, 0.1, 4),
      control("focal", "Plane depth f", "", 0.5, 2.5, 0.1, 1.6),
    ],
    sample: ({ distance: d, focal: f }) => {
      const rect = (z: number, r: number): V[] => [
        [-r, -0.7 * r, z],
        [r, -0.7 * r, z],
        [r, 0.7 * r, z],
        [-r, 0.7 * r, z],
      ];
      const p = rect(d, 1),
        q = rect(f, f / d);
      const parts: Part[] = [
        ball("eye", O, 0.1, blue, "Eye"),
        box("window", [0, 0, f], [2.2, 1.6, 0.014], mint, 0.2),
      ];
      p.forEach((v, i) =>
        parts.push(
          rod("ray" + i, O, v, 0.012, slate),
          rod("object" + i, v, p[(i + 1) % 4], 0.038, gold),
          rod("image" + i, q[i], q[(i + 1) % 4], 0.024, mint)
        )
      );
      return {
        parts,
        values: { Magnification: f / d, "Image width": (2 * f) / d },
        checks: { collinear: p.every((v, i) => near(length(sub(mul(v, f / d), q[i])), 0)) },
      };
    },
    lesson: {
      predict: "How does projected width change when distance doubles?",
      explore: "Set the window depth to one. Move the object from depth three to six.",
      explain:
        "The image and object form similar triangles with the eye. Their widths scale with depth from the eye.",
      try: "Make the image one quarter the object width.",
      assess: (_, f) => near(Number(f.values.Magnification), 0.25),
      success: "Object depth is four times window depth.",
      retry: "Divide window depth by object depth.",
    },
  },
  {
    id: "arm",
    title: "Robot arm kinematics",
    subject: engineering,
    accuracy: "quantitative",
    keywords: ["robot arm", "robotic arm", "forward kinematics", "two link"],
    objective: "Distinguish a local elbow angle from an absolute orientation.",
    description:
      "The blue arm carries the elbow. The gold link rotates relative to the blue one. The pale circle marks the outer reach.",
    equation: "p = 2(cos α, sin α) + 1.5(cos(α + β), sin(α + β))",
    assumptions:
      "Planar rigid links of 2 and 1.5 m. No joint collisions or torque limits. Markers enlarged.",
    controls: [
      control("shoulder", "Shoulder α", "°", -180, 180, 1, 55),
      control("elbow", "Elbow β", "°", -180, 180, 1, -80),
    ],
    sample: ({ shoulder, elbow }) => {
      const a = polar(shoulder * rad, 2),
        b = add(a, polar((shoulder + elbow) * rad, 1.5));
      return {
        parts: [
          path(
            "limit",
            sample(96, (s) => polar(tau * s, 3.5)),
            slate
          ),
          rod("arm", O, a, 0.14, blue),
          rod("forearm", a, b, 0.115, gold),
          ball("base", O, 0.23, slate),
          ball("joint", a, 0.19, ice),
          ball("tool", b, 0.16, mint, "Tool"),
        ],
        values: { "X (m)": b[0], "Y (m)": b[1], "Reach (m)": length(b) },
        checks: {
          links: near(length(a), 2) && near(length(sub(a, b)), 1.5),
          cosineLaw: near(dot(b, b), 6.25 + 6 * cos(elbow * rad)),
        },
      };
    },
    lesson: {
      predict: "Can rotating just the shoulder increase the reach?",
      explore: "Vary shoulder angle first and watch the reach. Then straighten the elbow.",
      explain:
        "Shoulder rotation moves the whole assembly. Only the angle between links changes the distance to the tool.",
      try: "Place the tool vertically above the base at full extension.",
      assess: (_, f) => near(Number(f.values["Y (m)"]), 3.5),
      success: "Both links point upward and their lengths add.",
      retry: "Straighten the elbow, then rotate from the base.",
    },
  },
  {
    id: "crank",
    title: "Slider and crank",
    subject: engineering,
    accuracy: "quantitative",
    keywords: ["piston", "crankshaft", "slider crank"],
    objective: "Convert uniform rotation into reciprocating motion.",
    description:
      "Follow the crank pin around its circle. The connecting rod tilts to keep the slider between the two guide rails.",
    equation: "x = r cos θ + √(L² − r² sin² θ)",
    assumptions:
      "Planar pin joints, L = 3 cm, constant 30 rpm. The guide runs through the crank center. No friction or combustion.",
    controls: [control("radius", "Crank radius", "cm", 0.4, 1.8, 0.1, 1.2)],
    duration: 4,
    sample: ({ radius: r }, t) => {
      const a = polar(PI * t, r),
        x = a[0] + sqrt(9 - a[1] ** 2),
        p: V = [x, 0, 0];
      return {
        parts: [
          rod("wheel", [0, 0, -0.38], [0, 0, -0.2], r, blue),
          rod("crank", O, a, 0.09, slate),
          rod("rod", a, p, 0.075, gold),
          box("slider", p, [0.62, 0.66, 0.55], mint),
          ball("pin", a, 0.15, red, "Pin"),
          ball("pivot", O, 0.16, slate),
          ...[-1, 1].map((s) => box("guide" + s, [3, s * 0.4, 0], [4.4, 0.1, 0.55], slate)),
        ],
        values: { "Stroke (cm)": 2 * r, "Slider X (cm)": x, "Crank angle (°)": (t * 180) % 360 },
        checks: { rodLength: near(length(sub(p, a)), 3), bounds: Math.abs(x - 3) <= r + 1e-9 },
      };
    },
  },
  {
    id: "assembly",
    title: "Exploded shaft assembly",
    subject: engineering,
    accuracy: "illustrative",
    keywords: ["exploded view", "exploded assembly", "shaft", "spacer"],
    objective: "Identify a shared axis in a stack of machine parts.",
    description:
      "Pull the two collars and their spacers apart to inspect the central rotor and shaft.",
    equation: "Stack span = 1.6 + 4g",
    assumptions:
      "Illustrative concentric parts with a common bore. Gap is a display offset in arbitrary units. The shaft remains fixed.",
    controls: [control("gap", "Exploded gap g", "", 0, 1.2, 0.05, 0.55)],
    sample: ({ gap: g }) => {
      const parts: Part[] = [
        rod("shaft", [0, -1.3, 0], [0, 1.3, 0], 0.14, slate, "Shaft"),
        sleeve("rotor", -0.3, 0.3, 0.16, 1.3, blue, "Rotor"),
      ];
      for (const s of [-1, 1]) {
        const spacer = s * (0.375 + g),
          collar = s * (0.625 + 2 * g);
        parts.push(
          sleeve("spacer" + s, spacer - 0.075, spacer + 0.075, 0.16, 0.75, gold),
          sleeve("collar" + s, collar - 0.175, collar + 0.175, 0.16, 0.45, mint)
        );
      }
      const rings = parts.slice(1);
      const y = rings.flatMap((p) => p.points!.map((v) => v[1]));
      return {
        parts,
        values: { "Stack span": 1.6 + 4 * g, Components: parts.length },
        checks: {
          clearance: rings.every((p) => p.points!.every(([x, , z]) => Math.hypot(x, z) > 0.14)),
          span: near(Math.max(...y) - Math.min(...y), 1.6 + 4 * g),
        },
      };
    },
  },
  {
    id: "seasons",
    startFraction(question) {
      if (/\bjune\b/i.test(question)) return 0;
      if (/\bseptember\b/i.test(question)) return 0.25;
      if (/\bmarch\b/i.test(question)) return 0.75;
      if (/\bdecember\b|\bsouthern (?:summer|hemisphere)\b|\baustral(?:ia|ian)\b/i.test(question)) return 0.5;
    },
    title: "Axial tilt and seasons",
    subject: earth,
    accuracy: "schematic",
    keywords: ["seasons", "axial tilt", "solstice", "equinox"],
    objective: "Explain the annual change in the latitude receiving overhead sunlight.",
    description:
      "The north pole points in a fixed direction as Earth travels around the Sun. The red marker is the subsolar point.",
    equation: "sin δ = sin ε cos θ",
    assumptions:
      "Circular orbit, fixed axial tilt and parallel rays at Earth. θ starts at northern summer solstice. Sizes exaggerated and one year compressed into twelve seconds.",
    controls: [control("tilt", "Axial tilt ε", "°", 0, 45, 0.1, 23.5)],
    duration: 12,
    sample: ({ tilt }, t) => {
      const a = (t * tau) / 12,
        e = tilt * rad,
        p = xz(a, 3),
        n: V = [-sin(e), cos(e), 0],
        sun = mul(p, -1 / 3),
        delta = Math.asin(dot(n, sun));
      return {
        parts: [
          ball("sun", O, 0.69, gold, "Sun"),
          path(
            "orbit",
            sample(96, (s) => xz(s * tau, 3)),
            slate
          ),
          ball("earth", p, 0.52, blue),
          path("terminator",sample(64,s=> add(p, [0.525*sin(a)*cos(tau*s),0.525*sin(tau*s),0.525*cos(a)*cos(tau*s)])),slate,0.012),
          arrow("axis", add(p, mul(n, -0.8)), add(p, mul(n, 0.95)), mint, "North"),
          ball("subsolar", add(p, mul(sun, 0.52)), 0.064, red),
          path(
            "equator",
            sample(64, (s) =>
              add(p, [
                0.53 * cos(tau * s) * cos(e),
                0.53 * cos(tau * s) * sin(e),
                -0.53 * sin(tau * s),
              ])
            ),
            ice,
            0.014
          ),
          arrow("light", mul(p, 0.26), mul(p, 0.78), gold),
        ],
        values: { "Solar declination (°)": delta / rad, "Year (%)": (100 * t) / 12 },
        checks: {
          tilt: near(n[1], cos(e)),
          latitude: near(sin(delta), sin(e) * cos(a)),
          distance: near(length(p), 3),
        },
      };
    },
    lesson: {
      predict: "Will seasons from axial tilt disappear if Earth stays at constant distance?",
      explore: "Play one orbit with tilt 23.5°. Compare solar declination after six seconds.",
      explain:
        "The dot product of the north axis and the direction to the Sun changes sign after half an orbit despite constant distance.",
      try: "Make the Sun stay over the equator for the whole year.",
      assess: (p) => near(p.tilt, 0),
      success: "An upright axis remains perpendicular to sunlight throughout this circular orbit.",
      retry: "Remove the tilt. Passing through an equinox works for only an instant.",
    },
  },
  {
    id: "globe",
    title: "Latitude and longitude",
    subject: earth,
    accuracy: "exact",
    keywords: ["latitude", "longitude", "spherical coordinates"],
    objective: "Locate a surface point by intersecting a parallel with a meridian.",
    description:
      "The green parallel shrinks toward either pole. The gold meridian passes through both poles.",
    equation: "p = R (cos φ cos λ, sin φ, −cos φ sin λ)",
    assumptions:
      "Spherical Earth of radius 6371 km. Latitude positive north, longitude positive east from +X. The poles have no unique longitude.",
    controls: [
      control("latitude", "Latitude φ", "°", -90, 90, 1, 35),
      control("longitude", "Longitude λ", "°", -180, 180, 1, 30),
    ],
    sample: ({ latitude, longitude }) => {
      const a = latitude * rad,
        b = longitude * rad,
        loc = (x: number, y: number) => xz(y, 2 * cos(x), 2 * sin(x)),
        p = loc(a, b);
      const parts: Part[] = [
        ball("globe", O, 1.96, blue),
        path(
          "equator",
          sample(96, (s) => loc(0, tau * s)),
          slate
        ),
        path(
          "meridian",
          sample(64, (s) => loc(PI * (s - 0.5), b)),
          gold
        ),
        ball("location", p, 0.095, red, "Point"),
        arrow("north", [0, 1.95, 0], [0, 2.7, 0], ice, "North"),
      ];
      if (Math.abs(cos(a)) > 1e-6)
        parts.push(
          path(
            "parallel",
            sample(96, (s) => loc(a, tau * s)),
            mint,
            0.04
          )
        );
      return {
        parts,
        values: {
          "Parallel radius (km)": 6371 * cos(a),
          "Northing from equator along meridian (km)": 6371 * a,
        },
        checks: { sphere: near(length(p), 2), latitude: near(Math.asin(p[1] / 2), a) },
      };
    },
  },
];
