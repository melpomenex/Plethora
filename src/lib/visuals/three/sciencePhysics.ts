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
  gold,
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
  tau,
  xz,
} from "./science.ts";

const subject = "Mechanics";
const gravity = control(
  "gravity",
  "Gravity",
  "m/s²",
  1.5,
  15,
  0.01,
  9.81,
  "Try 1.62 for approximate lunar gravity."
);
export function launch(speed: number, angle: number, g: number) {
  const vx = speed * cos(angle * rad),
    vy = speed * sin(angle * rad),
    flight = (2 * vy) / g;
  const position = (t: number): V => [vx * t, vy * t - 0.5 * g * t * t, 0];
  return { vx, vy, flight, position };
}
export function elastic(a: number, b: number, v: number) {
  return { u: ((a - b) * v) / (a + b), w: (2 * a * v) / (a + b) };
}
export const mu = 398600.436,
  earth = 6371;
export function orbit(altitude: number, speed: number) {
  const r = earth + altitude,
    vc = sqrt(mu / r),
    ve = sqrt((2 * mu) / r);
  const energy = (speed * speed) / 2 - mu / r;
  // Signed eccentricity aligns the polar axis with the launch point,
  // which is apoapsis when speed < vc. Clip at impact or four initial radii.
  const e = (speed ** 2 * r) / mu - 1;
  const collision = e < 0 && (r * (1 + e)) / (1 - e) <= earth;
  const clipped = e > 0.6;
  const limit = collision ? earth : 4 * r;
  const end =
    collision || clipped
      ? Math.acos(Math.max(-1, Math.min(1, ((r * (1 + e)) / limit - 1) / e)))
      : tau;
  const radius = (a: number) => (r * (1 + e)) / (1 + e * cos(a));
  const state = collision
    ? "Surface impact"
    : near(speed, vc)
      ? "Circular"
      : near(speed, ve)
        ? "Parabolic escape"
        : energy < 0
          ? "Elliptic"
          : "Hyperbolic escape";
  return { r, vc, ve, energy, e, end, radius, state };
}
export const mechanics: Demo[] = [
  {
    id: "projectile",
    title: "Projectile motion",
    subject,
    accuracy: "quantitative",
    keywords: ["projectile", "ballistic trajectory", "launch angle", "parabolic flight"],
    objective: "Separate horizontal motion from the fall under gravity.",
    description:
      "Trace the gold ball along the blue parabola. Its velocity tilts downward, but the horizontal component stays constant.",
    equation: "x = vₓt   ·   y = vᵧ₀t − gt²/2",
    assumptions:
      "Flat ground, no drag. Uniform gravity. Playback covers one flight in six seconds, then holds the impact point. Arrows show scaled velocity and gravity.",
    controls: [
      control("speed", "Launch speed", "m/s", 1, 50, 0.1, 12),
      control("angle", "Launch angle", "°", 5, 85, 1, 35),
      gravity,
    ],
    duration: 6,
    sample: ({ speed, angle, gravity: g }, time) => {
      const { vx, vy, flight, position } = launch(speed, angle, g),
        t = flight * Math.min(time / 6, 1),
        p = position(t),
        v: V = [vx, vy - g * t, 0];
      const range = vx * flight,
        h = (vy * vy) / (2 * g),
        scale = Math.max(h, range);
      return {
        parts: [
          path(
            "flight",
            sample(80, (s) => position(s * flight)),
            blue,
            0.008 * scale
          ),
          box(
            "ground",
            [range / 2, -0.02 * scale, 0],
            [range + 0.15 * scale, 0.04 * scale, 0.19 * scale],
            slate,
            0.55
          ),
          ball("ball", p, 0.023 * scale, gold),
          {
            ...arrow("velocity", p, add(p, mul(v, (0.18 * scale) / speed)), mint, "Velocity"),
            thickness: (0.003 * scale * length(v)) / speed,
          },
          {
            ...arrow("gravity", p, add(p, [0, -0.09 * scale, 0]), red, "Gravity"),
            thickness: 0.002 * scale,
          },
        ],
        values: {
          "Flight time (s)": t,
          "Range (m)": range,
          "Peak (m)": h,
          "Height (m)": p[1],
          "Vertical speed (m/s)": v[1],
        },
        checks: {
          ground: near(position(flight)[1], 0),
          energy: near(length(v) ** 2 / 2 + g * p[1], speed ** 2 / 2),
          range: near(range, (speed ** 2 * sin(2 * angle * rad)) / g),
        },
      };
    },
    lesson: {
      predict: "Will a steeper launch always travel farther?",
      explore: "Keep speed fixed. Compare 30°, 45° and 60° using the range readout.",
      explain:
        "Steeper launches stay aloft longer but lose horizontal speed. Range is proportional to sin(2θ).",
      try: "Reach the longest possible range for the current speed and gravity.",
      assess: (p, f) => near(Number(f.values["Range (m)"]), p.speed ** 2 / p.gravity),
      success: "The two effects balance at 45° on level ground.",
      retry: "Look halfway between complementary angles with equal ranges.",
    },
  },
  {
    id: "spring",
    title: "Spring and mass",
    subject,
    accuracy: "quantitative",
    keywords: ["spring", "hooke", "harmonic oscillator", "spring mass"],
    objective: "See potential energy turn into kinetic energy and back.",
    description:
      "The coil changes length around the equilibrium marker. The red arrow always points back toward that marker.",
    equation: "x = A cos(ωt)   ·   ω = √(k/m)   ·   F = −kx",
    assumptions:
      "Ideal massless spring on a frictionless track, released from rest. The force arrow is normalized to the peak for each run.",
    controls: [
      control("mass", "Mass", "kg", 0.5, 5, 0.1, 1),
      control("stiffness", "Spring constant", "N/m", 1, 32, 0.1, 8),
      control("amplitude", "Amplitude", "m", 0.1, 1.2, 0.1, 0.8),
    ],
    duration: 14,
    sample: ({ mass: m, stiffness: k, amplitude: a }, t) => {
      const w = sqrt(k / m),
        x = a * cos(w * t),
        v = -a * w * sin(w * t),
        K = (m * v * v) / 2,
        U = (k * x * x) / 2;
      const parts: Part[] = [
        box("wall", [-2.55, 0, 0], [0.1, 0.9, 0.9], slate),
        box("track", [0, -0.36, 0], [5.2, 0.1, 0.92], slate, 0.5),
        box("equilibrium", [0, -0.3, 0], [0.035, 0.02, 0.92], red),
        box("mass", [x, 0, 0], [0.6, 0.6, 0.6], blue),
        {
          kind: "tube",
          id: "coil",
          thickness: 0.032,
          color: gold,
          points: sample(150, (s) => [
            -2.5 + (x + 2.2) * s,
            0.19 * cos(8 * tau * s),
            0.19 * sin(8 * tau * s),
          ]),
        },
      ];
      if (Math.abs(x / a) > 0.01)
        parts.push(arrow("force", [x, 0.5, 0], [x - x / a, 0.5, 0], red, "Force"));
      return {
        parts,
        values: { "Period (s)": tau / w, "Force (N)": -k * x, "Kinetic (J)": K, "Elastic (J)": U },
        checks: { energy: near(K + U, (k * a * a) / 2), restoring: -k * x * x <= 0 },
      };
    },
    lesson: {
      predict: "What happens to the period if the mass quadruples?",
      explore: "Compare 1 kg and 4 kg with the same spring. Then change amplitude.",
      explain:
        "Period grows with the square root of mass. The starting displacement changes the energy but leaves this ideal period unchanged.",
      try: "Adjust the spring and mass for a period between 1.98 and 2.02 seconds.",
      assess: (_, f) => Math.abs(Number(f.values["Period (s)"]) - 2) <= 0.02,
      success: "The ratio of stiffness to mass is close to π² per second squared.",
      retry: "A stiffer spring gives a shorter period. Try 1 kg and about 10 N/m.",
    },
  },
  {
    id: "pendulum",
    title: "Small-angle pendulum",
    subject,
    accuracy: "approximate",
    keywords: ["pendulum", "small angle oscillation"],
    objective: "Relate pendulum length and gravity to the swing period.",
    description:
      "The gold bob follows the arc while a vertical marker identifies its lowest point.",
    equation: "θ = θ₀ cos(t√(g/L))   ·   T ≈ 2π√(L/g)",
    assumptions:
      "Linearized angular motion up to 12°, fixed pivot, no damping or air drag. The arc uses exact trigonometry.",
    controls: [
      control("length", "String length", "m", 0.3, 3, 0.01, 1.4),
      control("angle", "Release angle", "°", 2, 12, 0.5, 12),
      gravity,
    ],
    duration: 10,
    sample: ({ length: L, angle, gravity: g }, t) => {
      const w = sqrt(g / L),
        a = angle * rad * cos(w * t),
        point = (a: number): V => [L * sin(a), -L * cos(a), 0],
        p = point(a);
      return {
        parts: [
          box("support", O, [0.85 * L, 0.07 * L, 0.24 * L], slate),
          rod("string", O, p, 0.009 * L, blue),
          rod("plumb", O, [0, -L, 0], 0.004 * L, slate),
          ball("bob", p, 0.06 * L, gold),
          path(
            "arc",
            sample(32, (s) => point((s * 2 - 1) * angle * rad)),
            mint,
            0.009 * L
          ),
        ],
        values: {
          "Period (s)": tau / w,
          "Angle (°)": a / rad,
          "Height above low point (m)": L + p[1],
        },
        checks: { fixedLength: near(length(p), L), turningPoints: Math.abs(a) <= angle * rad },
      };
    },
  },
  {
    id: "collision",
    title: "Elastic collision",
    subject,
    accuracy: "quantitative",
    keywords: ["collision", "momentum", "elastic impact"],
    objective: "Find when the incoming ball bounces back.",
    description:
      "Blue A strikes stationary gold B after one second. Compare each final velocity and the total momentum.",
    equation: "uₐ = (mₐ − mᵦ)v/(mₐ + mᵦ)   ·   uᵦ = 2mₐv/(mₐ + mᵦ)",
    assumptions:
      "Perfectly elastic, head-on collision with instantaneous contact. Equal radii regardless of mass. Arrows show signed momentum with a shared scale relative to the incident momentum.",
    controls: [
      control("massA", "Mass A", "kg", 0.5, 5, 0.1, 1),
      control("massB", "Mass B", "kg", 0.5, 5, 0.1, 2),
      control("speed", "Incoming speed", "m/s", 1, 4, 0.1, 2),
    ],
    duration: 2,
    sample: ({ massA: a, massB: b, speed: v }, t) => {
      const { u, w } = elastic(a, b, v),
        x = -0.25 + (t - 1) * (t < 1 ? v : u),
        y = 0.25 + Math.max(0, t - 1) * w;
      const pA = t < 1 ? a * v : a * u,
        pB = t < 1 ? 0 : b * w;
      const parts: Part[] = [
        box("track", [v / 2, -0.3, 0], [3 * v + 1, 0.1, 0.85], slate, 0.55),
        ball("a", [x, 0, 0], 0.25, blue, "A"),
        ball("b", [y, 0, 0], 0.25, gold, "B"),
      ];
      if (Math.abs(pA) > 1e-8)
        parts.push(arrow("momentumA", [x, 0.41, 0], [x + pA / (a * v), 0.41, 0], blue));
      if (pB > 0) parts.push(arrow("momentumB", [y, 0.41, 0], [y + pB / (a * v), 0.41, 0], gold));
      return {
        parts,
        values: {
          "Final A (m/s)": u,
          "Final B (m/s)": w,
          "A momentum (kg m/s)": pA,
          "B momentum (kg m/s)": pB,
          "Total (kg m/s)": pA + pB,
          "Kinetic (J)": (a * u * u + b * w * w) / 2,
        },
        checks: {
          momentum: near(a * u + b * w, a * v),
          energy: near(a * u * u + b * w * w, a * v * v),
          separation: y - x >= 0.5 - 1e-9,
        },
      };
    },
    lesson: {
      predict: "Which mass combination stops the incoming ball?",
      explore: "Scrub across one second with A lighter, then heavier, than B.",
      explain:
        "Conserving both energy and momentum fixes the outgoing velocities. Only a lighter incoming ball rebounds.",
      try: "Transfer all kinetic energy to B.",
      assess: (_, f) => near(Number(f.values["Final A (m/s)"]), 0),
      success: "Equal masses exchange velocities in a head-on elastic impact.",
      retry: "Make the two masses more alike.",
    },
  },
  {
    id: "orbit",
    title: "Orbit or escape?",
    subject,
    accuracy: "quantitative",
    keywords: ["orbit", "satellite", "escape velocity", "gravitational trajectory"],
    objective: "Distinguish orbital speed from escape speed using energy.",
    description:
      "A satellite launches tangentially. Gold marks its predicted path, and the faint ring shows a circular orbit at the same altitude.",
    equation: "ε = v²/2 − μ/r   ·   vₑ = √(2μ/r)",
    assumptions:
      "Spherical Earth (6371 km), two-body vacuum. Path ends at impact, one orbit or four launch radii. One display unit equals one Earth radius. Satellite and speed arrow enlarged.",
    controls: [
      control("altitude", "Altitude", "km", 100, 6000, 1, 1200),
      control("speed", "Tangential speed", "km/s", 4, 13, 0.01, 8.2),
    ],
    sample: ({ altitude, speed }) => {
      const { r, vc, ve, energy, e, end, radius, state } = orbit(altitude, speed),
        p = xz(0, r / earth);
      const points = sample(160, (s) => xz(s * end, radius(s * end) / earth));
      return {
        parts: [
          ball("earth", O, 1, blue, "Earth"),
          ball("satellite", p, 0.044, gold),
          arrow("velocity", p, add(p, [0, 0, -speed / 14]), mint, "Velocity"),
          path(
            "circular",
            sample(120, (s) => xz(s * tau, r / earth)),
            slate,
            0.007
          ),
          path("trajectory", points, gold, 0.016),
        ],
        values: {
          Trajectory: state,
          "Circular (km/s)": vc,
          "Escape (km/s)": ve,
          "Energy (km²/s²)": energy,
          Eccentricity: Math.abs(e),
        },
        checks: {
          start: near(radius(0), r),
          outside: points.every((p) => length(p) >= 1 - 1e-8),
          energy: near(e * e, 1 + 2 * energy * ((r * speed) / mu) ** 2),
        },
      };
    },
    lesson: {
      predict: "Does any speed above circular speed let the satellite escape?",
      explore: "Increase speed gradually from circular toward escape and compare energy.",
      explain:
        "A fast elliptical path may leave the displayed region while its energy remains negative. Escape requires nonnegative specific energy.",
      try: "Launch onto an escape path.",
      assess: (_, f) => Number(f.values["Energy (km²/s²)"]) >= 0,
      success: "The launch energy now suffices to reach arbitrarily large distances in this model.",
      retry: "Check the escape speed rather than relying on where the plotted curve ends.",
    },
  },
  {
    id: "standing",
    title: "Standing waves",
    subject,
    accuracy: "quantitative",
    keywords: ["standing wave", "vibrating string", "harmonics", "string resonance"],
    objective: "Count fixed nodes to identify a string harmonic.",
    description:
      "The markers remain still while neighboring loops move oppositely. The thin curves trace the extremes of motion.",
    equation: "y = A sin(nπx/L) cos(2πft)   ·   f = nv/(2L)",
    assumptions:
      "Ideal fixed string, L = 6 m and v = 3 m/s. Transverse displacement exaggerated for visibility.",
    controls: [control("harmonic", "Harmonic", "count", 1, 6, 1, 3)],
    duration: 4,
    sample: ({ harmonic }, t) => {
      const n = Math.round(harmonic),
        f = n / 4;
      const line = (a: number) => sample(144, (s) => [6 * s - 3, a * sin(n * PI * s), 0]);
      const nodes = sample(n, (s) => [6 * s - 3, 0, 0]);
      return {
        parts: [
          path("upper", line(1), slate, 0.01),
          path("lower", line(-1), slate, 0.01),
          path("string", line(cos(tau * f * t)), mint, 0.045),
          ...nodes.map((p, i) => ball("node" + i, p, 0.086, gold)),
        ],
        values: { "Frequency (Hz)": f, "Wavelength (m)": 12 / n, Nodes: n + 1 },
        checks: {
          speed: near((f * 12) / n, 3),
          fixed: nodes.every(([x]) => near(sin((n * PI * (x + 3)) / 6), 0)),
        },
      };
    },
  },
];
