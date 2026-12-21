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
  cross,
  cube,
  dot,
  gold,
  ice,
  length,
  mint,
  mul,
  near,
  path,
  rad,
  red,
  rod,
  sample,
  sin,
  slate,
  sqrt,
  sub,
  tau,
  violet,
  xz,
} from "./science.ts";

const fields = "Fields and optics",
  chem = "Chemistry",
  bio = "Biology";
export const natural: Demo[] = [
  {
    id: "refraction",
    title: "Total internal reflection",
    subject: fields,
    accuracy: "quantitative",
    keywords: ["refraction", "snell", "total internal reflection", "critical angle"],
    objective: "Find the incidence angle where the transmitted ray disappears.",
    description:
      "The gold ray approaches air from inside a denser material. Measure angles from the vertical normal. The red ray stays in the material.",
    equation: "n sin θᵢ = sin θₜ   ·   θc = asin(1/n)",
    assumptions:
      "Air index 1. Ray lengths and brightness do not encode power. Evanescent fields omitted.",
    controls: [
      control("angle", "Incidence", "°", 1, 89, 0.1, 33),
      control("index", "Material index", "", 1.1, 2.5, 0.01, 1.5),
    ],
    sample: ({ angle, index }) => {
      const s = sin(angle * rad),
        c = cos(angle * rad),
        q = index * s,
        tir = q > 1 + 1e-12,
        b = Math.asin(Math.min(1, q));
      const parts: Part[] = [
        box("medium", [0, -1.1, 0], [5.2, 2.2, 1.3], blue, 0.23),
        rod("normal", [0, -2.3, 0], [0, 2.3, 0], 0.012, slate),
        arrow("in", [-2 * s, -2 * c, 0], O, gold),
        arrow("reflected", O, [2 * s, -2 * c, 0], red, "Reflected"),
      ];
      if (!tir) parts.push(arrow("out", O, [2 * sin(b), 2 * cos(b), 0], mint, "Transmitted"));
      return {
        parts,
        values: {
          "Critical angle (°)": Math.asin(1 / index) / rad,
          "Transmitted (°)": tir ? "None" : b / rad,
          Regime: tir ? "Total reflection" : "Transmission possible",
        },
        checks: { snell: tir ? angle * rad > Math.asin(1 / index) : near(sin(b), q) },
      };
    },
    lesson: {
      predict: "Can the outgoing ray bend beyond 90°?",
      explore: "Raise incidence gradually until the transmitted ray grazes the boundary.",
      explain:
        "Beyond the critical angle Snell’s law would require a sine above one. No propagating transmitted ray is possible.",
      try: "Produce total internal reflection.",
      assess: (_, f) => f.values.Regime === "Total reflection",
      success: "The ray remains in the denser medium.",
      retry: "Increase incidence from the normal or increase the material index.",
    },
  },
  {
    id: "wave",
    title: "Electromagnetic plane wave",
    subject: fields,
    accuracy: "quantitative",
    keywords: ["plane wave", "electromagnetic wave", "polarization"],
    objective: "Connect field orientation to propagation direction.",
    description:
      "Blue electric and gold magnetic fields oscillate in phase. Their cross product points along the green propagation arrow.",
    equation: "E = E₀ cos(kx − ωt)   ·   B = E/c   ·   f = c/λ",
    assumptions:
      "Vacuum plane wave. Each field scaled to its own peak. One playback second represents one nanosecond.",
    controls: [control("wavelength", "Wavelength", "m", 1, 4, 0.1, 2.5)],
    duration: 10,
    sample: ({ wavelength: w }, t) => {
      const c = 0.299792458,
        f = c / w,
        y = (x: number) => cos(tau * (x / w - f * t));
      const parts: Part[] = [
        path(
          "electric",
          sample(160, (s) => [6 * s, y(6 * s), 0]),
          blue
        ),
        path(
          "magnetic",
          sample(160, (s) => [6 * s, 0, y(6 * s)]),
          gold
        ),
        arrow("direction", O, [6.5, 0, 0], mint, "Travel"),
      ];
      for (let i = 0; i <= 18; i++) {
        const x = i / 3,
          h = y(x);
        if (Math.abs(h) > 0.04)
          parts.push(
            arrow("E" + i, [x, 0, 0], [x, h, 0], blue),
            arrow("B" + i, [x, 0, 0], [x, 0, h], gold)
          );
      }
      // Check displayed displacements at every sampled position, including nodes.
      const travel = parts[2].end!;
      const transverse = parts[0].points!.every((p,i) => {
        const q = parts[1].points![i];
        const from: V = [p[0],0,0];
        const E = sub(p,from), B = sub(q,from);
        return near(dot(E,B),0) && near(dot(E,travel),0) && near(dot(B,travel),0)
          && near(length(E),length(B)) && dot(cross(E,B),travel) >= 0;
      });
      return {
        parts,
        values: { "Frequency (MHz)": 1000 * f, "Period (ns)": 1 / f, "E/E₀ at x=0": y(0) },
        checks: { speed: near(f * w, c), direction: transverse },
      };
    },
  },
  {
    id: "magnetic",
    title: "Magnetic field of a wire",
    subject: fields,
    accuracy: "quantitative",
    keywords: ["magnetic field around a wire", "straight wire", "ampere"],
    objective: "Predict the direction and strength of the field around a straight wire.",
    description:
      "Curl your right fingers around the current direction. Each ring shows a field line, and its arrows follow the curl.",
    equation: "|B| = μ₀ |I|/(2πr)",
    assumptions:
      "Infinite straight wire in vacuum. μ₀ approximated as 4π × 10⁻⁷ H/m. Arrows show direction only. Display units are centimetres.",
    controls: [
      control("current", "Current", "A", -10, 10, 0.1, 4),
      control("distance", "Probe distance", "cm", 0.5, 3, 0.1, 1.5),
    ],
    sample: ({ current: i, distance: r }) => {
      const parts: Part[] = [
        rod("wire", [0, -2, 0], [0, 2, 0], 0.13, gold),
        ball("probe", [r, 0, 0], 0.09, red, "Probe"),
      ];
      if (i !== 0) {
        parts.push(
          arrow("current", [0, -Math.sign(i), 0], [0, 2.8 * Math.sign(i), 0], gold, "Current")
        );
        for (let k = 1; k <= 3; k++) {
          const radius = (k * r) / 3;
          parts.push(
            path(
              "ring" + k,
              sample(64, (s) => xz(s * tau, radius)),
              k === 3 ? blue : slate,
              0.01
            )
          );
          for (let j = 0; j < 6; j++) {
            const a = (tau * j) / 6,
              p = xz(a, radius);
            parts.push(
              arrow(
                "field" + k + "x" + j,
                p,
                add(p, xz(a + PI / 2, 0.3 * radius * Math.sign(i))),
                mint
              )
            );
          }
        }
      }
      const B = (20 * Math.abs(i)) / r;
      return {
        parts,
        values: { "Field (µT)": B, "Probe direction": i === 0 ? "None" : i > 0 ? "−Z" : "+Z" },
        checks: { ampere: near((B * 1e-6 * tau * r) / 100, 4e-7 * PI * Math.abs(i)) },
      };
    },
  },
  {
    id: "water",
    title: "Water bond angle",
    subject: chem,
    accuracy: "schematic",
    keywords: ["water", "h2o", "bond angle", "bent molecule"],
    objective: "Reconstruct the bent geometry of water.",
    description:
      "The arc measures the angle between two equal O–H bonds. Violet lobes mark the two lone pairs on oxygen. The green arrow shows net polarity toward the negative end (chemistry convention). Compare a hypothetical straight arrangement with the approximate molecular angle.",
    equation: "d(H,H) = 2L sin(θ/2)",
    assumptions:
      "Idealized equal bonds of unit length. The offset arrow sums two unit bond dipoles, with no absolute dipole calibration. Off-target angles are hypothetical deformations. Lone-pair markers are conceptual and fixed. Sizes and energies are not modeled.",
    controls: [control("angle", "H–O–H angle", "°", 60, 180, 0.5, 104.5)],
    sample: ({ angle }) => {
      const a = (angle * rad) / 2,
        p: V = [sin(a), cos(a), 0],
        q: V = [-sin(a), cos(a), 0],
        net = mul(add(p, q), -1),
        tail: V = [0, cos(a), 0.71];
      return {
        parts: [
          ball("oxygen", O, 0.32, red, "O δ−"),
          ...(angle < 180 ? [arrow("polarity", tail, add(tail, net), mint, "Net toward δ−")] : []),
          ball("left", p, 0.2, ice, "H δ+"),
          ball("right", q, 0.2, ice, "H δ+"),
          rod("first", O, p, 0.065, slate),
          rod("second", O, q, 0.065, slate),
          ...[-1, 1].map(
            (s): Part => ({
              kind: "sphere",
              id: "pair" + s,
              at: [0, -0.25, s * 0.37],
              size: [0.26, 0.31, 0.62],
              rotate: [s * 0.59, 0, 0],
              color: violet,
              opacity: 0.53,
              label: s === 1 ? "Lone pair" : undefined,
            })
          ),
          path(
            "angle",
            sample(40, (s) => [0.53 * sin((s * 2 - 1) * a), 0.53 * cos((s * 2 - 1) * a), 0]),
            gold,
            0.017
          ),
        ],
        values: {
          "Net / bond dipole": angle === 180 ? 0 : length(net),
          "H–H / O–H": length(sub(p, q)),
          "Offset from 104.5°": angle - 104.5,
        },
        checks: {
          dipole: near(length(net), 2 * cos(a)),
          angle: near(dot(p, q), cos(2 * a)),
          chord: near(length(sub(p, q)), 2 * sin(a)),
        },
      };
    },
    lesson: {
      predict: "Which pair of atoms gets closer as the angle decreases?",
      explore: "Start at 180° and bend the bonds. Track the H–H distance.",
      explain:
        "At fixed bond length the hydrogen atoms are the endpoints of a chord. The bent reference reflects water’s two lone pairs on oxygen.",
      try: "After trying the straight shape, restore the approximate 104.5° angle.",
      assess: (_, f) => f.values["Offset from 104.5°"] === 0,
      success: "The two hydrogen atoms are now about 1.58 bond lengths apart.",
      retry: "Use the angle at the central atom.",
    },
  },
  {
    id: "methane",
    title: "Tetrahedral methane",
    subject: chem,
    accuracy: "schematic",
    keywords: ["methane", "tetrahedral", "ch4"],
    objective: "Verify that every pair of C–H bonds makes the same angle.",
    description:
      "Rotate the tetrahedron to see the four hydrogen atoms alternate across space. The thin edges connect neighbors for comparison.",
    equation: "cos θ = −1/3",
    assumptions:
      "Ideal tetrahedral symmetry. Length is an illustrative scale factor. Thin edges are guides, not chemical bonds.",
    controls: [control("length", "Bond scale", "", 0.7, 1.5, 0.05, 1)],
    sample: ({ length: L }) => {
      const H = (
        [
          [1, 1, 1],
          [1, -1, -1],
          [-1, 1, -1],
          [-1, -1, 1],
        ] as V[]
      ).map((p) => mul(p, L / sqrt(3)));
      const parts: Part[] = [ball("carbon", O, 0.24, slate, "C")];
      let equal = true;
      H.forEach((p, i) => {
        parts.push(
          ball("H" + i, p, 0.155, ice),
          rod("bond" + i, O, p, 0.052, blue, "C–H " + (i + 1))
        );
        for (let j = 0; j < i; j++) {
          parts.push(rod("edge" + i + j, p, H[j], 0.009, gold));
          equal &&= near(dot(p, H[j]), (-L * L) / 3);
        }
      });
      return {
        parts,
        values: {
          "Bond angle (°)": Math.acos(dot(H[0], H[1]) / L ** 2) / rad,
          "H–H distance": length(sub(H[0], H[1])),
        },
        checks: { sixAngles: equal, fourLengths: H.every((p) => near(length(p), L)) },
      };
    },
  },
  {
    id: "crystal",
    title: "Cubic unit cells",
    subject: chem,
    accuracy: "schematic",
    keywords: ["crystal", "lattice", "body centered cubic", "face centered cubic", "bcc", "fcc"],
    objective: "Count the atomic contributions inside one cubic cell.",
    description:
      "Each blue corner site belongs to eight neighboring cubes. A gold face site is shared by two cells. The green body site belongs to one cell.",
    equation: "N = Ncorner/8 + Nface/2 + Nbody",
    assumptions:
      "Simple cubic, BCC and FCC compared by site occupancy. Full markers indicate shared sites. Marker radii do not represent packing fractions.",
    controls: [
      control("spacing", "Edge length", "nm", 0.2, 0.8, 0.01, 0.4),
      control("type", "0 simple · 1 BCC · 2 FCC", "count", 0, 2, 1, 2),
    ],
    sample: ({ spacing: L, type }) => {
      const frame = (p: V) => mul(sub(p, [0.5, 0.5, 0.5]), L);
      const parts = cube("cell", frame, slate, 0.011 * L);
      for (let i = 0; i < 8; i++)
        parts.push(ball("corner" + i, frame([i & 1, (i >> 1) & 1, (i >> 2) & 1]), L * 0.14, blue));
      if (type === 1) parts.push(ball("body", O, 0.17 * L, mint));
      if (type === 2)
        for (let i = 0; i < 6; i++) {
          const p: V = [0, 0, 0];
          p[i % 3] = i < 3 ? L / 2 : -L / 2;
          parts.push(ball("face" + i, p, 0.14 * L, gold));
        }
      const atoms = parts
        .filter((p) => p.kind === "sphere")
        .reduce((n, p) => n + 0.5 ** p.at!.filter((x) => x !== 0).length, 0);
      return {
        parts,
        values: {
          Lattice: ["Simple", "BCC", "FCC"][type],
          "Atoms / cell": atoms,
          "Atoms / nm³": atoms / L ** 3,
        },
        checks: { sharing: atoms === [1, 2, 4][type] },
      };
    },
  },
  {
    id: "dna",
    title: "Antiparallel DNA",
    subject: bio,
    accuracy: "schematic",
    keywords: ["dna", "double helix", "base pair", "antiparallel"],
    objective: "Trace complementary bases along oppositely directed strands.",
    description:
      "Follow the blue backbone upward from 5′ to 3′. Its partner runs downward from 5′ to 3′. Open the upper rungs to separate the strands.",
    equation: "A ↔ T   ·   G ↔ C",
    assumptions:
      "Illustrative repeating sequence and right-handed twist of 10.5 pairs per turn. Grooves, hydrogen bond counts and unwinding mechanics omitted.",
    controls: [
      control("pairs", "Base pairs", "count", 6, 22, 1, 16),
      control("open", "Separation", "%", 0, 100, 1, 0),
    ],
    sample: ({ pairs: n, open }) => {
      const at = (s: number, side: number): V => {
        const a = (tau * (n - 1) * s) / 10.5;
        // Separate along each base-pair axis. A fixed global translation
        // would drive one backbone through the other at half a turn.
        const r = 1 + open * 0.014 * Math.max(0, 2 * s - 1) ** 2;
        return xz(a, side * r, (n - 1) * (s - 0.5) * 0.32);
      };
      const parts: Part[] = [];
      for (const side of [1, -1]) {
        const id = side > 0 ? "A" : "B",
          color = side > 0 ? blue : mint;
        parts.push({
          kind: "tube",
          id,
          // Include every base attachment exactly in the backbone polyline.
          points: sample(Math.ceil(96 / (n - 1)) * (n - 1), (s) => at(s, side)),
          thickness: 0.064,
          color,
        });
        for (const s of [0, 1])
          parts.push(ball(id + s, at(s, side), 0.105, color, (s === 0) === side > 0 ? "5′" : "3′"));
      }
      const bases = "AGTC",
        colors = [gold, red, violet, ice];
      for (let i = 0; i < n; i++) {
        const s = i / (n - 1),
          a = xz((tau * i) / 10.5, 0.97);
        for (const side of [1, -1]) {
          const index = (i + (side === 1 ? 0 : 2)) % 4,
            p = at(s, side);
          parts.push(
            rod(
              "base" + i + bases[index],
              p,
              sub(p, mul(a, side)),
              0.063,
              colors[index],
              i === n - 1 ? bases[index] : undefined
            )
          );
        }
      }
      const strand = (offset: number) =>
        Array.from({ length: n }, (_, i) => parts[6 + i * 2 + offset].id.slice(-1)).join("");
      const first = strand(0),
        second = strand(1);
      return {
        parts,
        values: { "Blue 5′→3′": first, "Green 3′→5′": second },
        checks: {
          partners: Array.from(first).every((base, i) =>
            ["AT", "TA", "CG", "GC"].includes(base + second[i])
          ),
          opposite: parts[1].label !== parts[4].label,
          separated: Array.from({ length: n }, (_, i) =>
            length(sub(parts[6 + i * 2].at!, parts[7 + i * 2].at!))
          ).every((d) => d >= 2 - 1e-9),
        },
      };
    },
  },
  {
    id: "membrane",
    title: "Lipid bilayer",
    subject: bio,
    accuracy: "schematic",
    keywords: ["lipid", "cell membrane", "bilayer", "phospholipid"],
    objective: "Identify which parts of a lipid face water.",
    description:
      "Blue polar heads face the water on each side. The paired gold tails point inward toward each other. Increase the spacing to inspect a single molecule.",
    equation: "2 leaflets × 12 heads × 2 tails = 48 tails",
    assumptions:
      "A small ordered patch without proteins or thermal motion. Spacing changes the drawing only.",
    controls: [control("spacing", "Head spacing", "", 0.5, 1, 0.05, 0.65)],
    sample: ({ spacing }) => {
      const parts: Part[] = [];
      for (let i = 0; i < 24; i++) {
        const s = i < 12 ? 1 : -1,
          x = ((i % 4) - 1.5) * spacing,
          z = ((Math.floor(i / 4) % 3) - 1) * spacing;
        parts.push(ball("head" + i, [x, s, z], 0.185, blue, i === 0 ? "Head" : undefined));
        for (const d of [-1, 1])
          parts.push(
            rod(
              "tail" + i + "x" + d,
              [x + d * 0.08, 0.91 * s, z],
              [x + d * 0.11, 0.08 * s, z + 0.05],
              0.044,
              gold,
              i === 23 && d === 1 ? "Tail" : undefined
            )
          );
      }
      return {
        parts,
        values: { Heads: 24, Tails: 48 },
        checks: {
          inward: parts.filter((p) => p.end).every((p) => Math.abs(p.at![1]) > Math.abs(p.end![1])),
        },
      };
    },
  },
];
