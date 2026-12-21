import { it, expect, describe } from "vitest";
import { seededRandom } from "../../../test/bench-support.ts";
import { demos } from "./demos.ts";
import { template, validate, compile, patch } from "./core.ts";
import { cross, dot, length, mul, sub } from "./science.ts";
import { launch, elastic, mu, earth, orbit } from "./sciencePhysics.ts";
import type { Params, V } from "./types.ts";

const seed = 0x53b29a;
const solutions: Record<string, [Params, Params]> = {
  cross: [{ angle: 90 }, { angle: -90 }],
  dot: [{ angle: 0 }, { angle: 90 }],
  matrix: [{ scale: 1 }, { scale: -1 }],
  descent: [{ rate: 2 }, { rate: 1 }],
  projectile: [{ angle: 35 }, { angle: 45 }],
  spring: [{ stiffness: 8 }, { stiffness: 9.9 }],
  collision: [{ massA: 1 }, { massA: 2 }],
  orbit: [{ speed: 8 }, { speed: 12 }],
  refraction: [{ angle: 15 }, { angle: 50 }],
  water: [{ angle: 180 }, { angle: 104.5 }],
  projection: [{ distance: 4 }, { distance: 4, focal: 1 }],
  arm: [{ elbow: 180 }, { shoulder: 90, elbow: 0 }],
  seasons: [{ tilt: 30 }, { tilt: 0 }],
};

describe("deterministic educational contracts", () => {
  it("covers at least eight subject areas and eight guided activities", () => {
    expect(new Set(demos.map((d) => d.subject)).size).toBeGreaterThanOrEqual(8);
    expect(new Set(demos.map((d) => d.id)).size).toBe(demos.length);
    expect(demos.length).toBeGreaterThanOrEqual(24);
    expect(demos.filter((d) => d.lesson).length).toBeGreaterThanOrEqual(8);
  });
  for (const [index, d] of demos.entries()) {
    it(d.id + " responds to every control, replays and stays within bounds", () => {
      const scene = template(d.id),
        initial = compile(scene);
      expect(Object.keys(initial.checks).length).toBeGreaterThan(0);
      expect(initial.parts.length).toBeGreaterThan(0);
      expect(compile(validate(JSON.stringify(scene)))).toEqual(initial);
      if (d.duration) expect(compile(scene, d.duration * 0.329).parts).not.toEqual(initial.parts);
      for (const c of d.controls) {
        const low = patch(scene, { param: c.key, value: c.min });
        const high = patch(scene, { param: c.key, value: c.max });
        // The same release position can lead to different trajectories.
        const later = (d.duration ?? 0) * 0.739;
        expect(compile(low, later).parts, c.key).not.toEqual(compile(high, later).parts);
        expect(compile(patch(low, { param: c.key, value: c.initial }))).toEqual(initial);
        expect(scene.params[c.key]).toBe(c.initial);
        expect(() => patch(scene, { param: c.key, value: c.max + c.step })).toThrow();
      }
      const rand = seededRandom(seed + index);
      for (let i = 0; i < 100; i++) {
        const params: Params = {};
        for (const c of d.controls) {
          const k = Math.floor(rand() * (1 + Math.round((c.max - c.min) / c.step)));
          params[c.key] = Math.min(c.max, c.min + k * c.step);
        }
        const time = rand() * (d.duration ?? 0);
        try {
          const f = compile(template(d.id, params), time);
          if (f.parts.length > 120 || Object.values(f.checks).includes(false))
            throw Error("Invariant or budget");
          for (const part of f.parts)
            if (part.at && part.end && length(sub(part.at, part.end)) < 1e-9)
              throw Error("Degenerate " + part.id);
        } catch (err) {
          throw Error(JSON.stringify({ seed: seed + index, i, params, time }) + " " + String(err));
        }
      }
    });
    if (d.lesson)
      it(d.id + " distinguishes a misconception from a satisfying state", () => {
        for (const [i, params] of solutions[d.id].entries()) {
          const scene = template(d.id, params);
          expect(d.lesson!.assess(scene.params, compile(scene))).toBe(i === 1);
        }
      });
  }
});

it("arbitrary 3D vectors preserve orthogonality, orientation and area over 3000 seeded trials", () => {
  const rand = seededRandom(seed);
  function vector(): V {
    const scale = 10 ** (rand() * 16 - 8);
    return mul([rand() - 0.5, rand() - 0.5, rand() - 0.5], scale);
  }
  for (let i = 0; i < 3000; i++) {
    const a = vector(),
      b = i % 7 === 0 ? mul(a, 2) : vector(),
      c = cross(a, b),
      scale = length(a) * length(b);
    const error =
      Math.max(
        Math.abs(dot(c, a)) / length(a),
        Math.abs(dot(c, b)) / length(b),
        length(sub(c, mul(cross(b, a), -1)))
      ) / scale;
    if (error > 1e-12 || Math.abs(dot(c, c) + dot(a, b) ** 2 - scale ** 2) > 1e-12 * scale ** 2)
      throw Error(JSON.stringify({ i, seed, a, b, c, error }));
  }
  expect(cross([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
  expect(cross([0, 0, 0], [1, 1, 1])).toEqual([0, 0, 0]);
});

it("conserves energy and momentum over 2000 seeded impact, projectile and orbit configurations", () => {
  const rand = seededRandom(seed);
  let maxDrift = 0;
  for (let i = 0; i < 2000; i++) {
    const a = 0.5 + rand() * 4.5,
      b = 0.5 + rand() * 4.5,
      v = 1 + rand() * 3;
    const { u, w } = elastic(a, b, v);
    const g = 1.5 + rand() * 13.5,
      l = launch(v, 5 + rand() * 80, g);
    const altitude = 100 + rand() * 5900,
      speed = 4 + rand() * 9;
    const o = orbit(altitude, speed),
      h = o.r * speed,
      theta = rand() * o.end,
      r = o.radius(theta);
    // The polar velocity has transverse component h/r and radial component μe sin(θ)/h.
    const reconstructed = ((h / r) ** 2 + ((mu * o.e * Math.sin(theta)) / h) ** 2) / 2 - mu / r;
    maxDrift = Math.max(maxDrift, Math.abs(reconstructed - o.energy));
    if (
      Math.abs(a * u + b * w - a * v) > 1e-10 ||
      Math.abs(a * u * u + b * w * w - a * v * v) > 1e-10 ||
      Math.abs(l.position(l.flight)[1]) > 1e-10 ||
      r < earth - 1e-6 ||
      o.state.includes("escape") !== o.energy >= 0 ||
      maxDrift > 1e-10
    )
      throw Error(JSON.stringify({ i, seed, a, b, v, g, altitude, speed, theta, maxDrift }));
  }
  expect(maxDrift).toBeLessThan(1e-10);
});
it("preserves geometric and physical boundary cases", () => {
  const read = (id: string, p: Params = {}, t = 0) => compile(template(id, p), t).values;
  expect(read("mobius", {}, 6)["Normal Y"]).toBeCloseTo(-1);
  expect(read("mobius", {}, 12)["Normal Y"]).toBeCloseTo(1);
  expect(read("matrix", { scale: 0 }).Volume).toBe(0);
  expect(read("cross", { angle: 180 }).Area).toBeCloseTo(0);
  expect(read("refraction", { angle: 30, index: 2 })["Transmitted (°)"]).toBeCloseTo(90, 4);
  expect(read("refraction", { angle: 30.1, index: 2 })["Transmitted (°)"]).toBe("None");
  expect(read("methane")["Bond angle (°)"]).toBeCloseTo(109.4712, 4);
  expect([0, 1, 2].map((type) => read("crystal", { type })["Atoms / cell"])).toEqual([1, 2, 4]);
  expect(read("dna", { pairs: 6 })["Green 3′→5′"]).toBe("TCAGTC");
  expect(read("seasons", {}, 6)["Solar declination (°)"]).toBeCloseTo(-23.5);
  expect(read("seasons", {}, 3)["Solar declination (°)"]).toBeCloseTo(0);
  expect(read("crank", {}, 0)["Slider X (cm)"]).toBeCloseTo(4.2);
  expect(read("crank", {}, 1)["Slider X (cm)"]).toBeCloseTo(1.8);
  expect(read("wave", { wavelength: 1 })["Frequency (MHz)"]).toBeCloseTo(299.792458, 6);
  expect(read("magnetic", { current: -1, distance: 1 })["Field (µT)"]).toBeCloseTo(20);
  expect(read("standing", { harmonic: 3 }).Nodes).toBe(4);
  const o = orbit(400, 7.67);
  expect(orbit(400, o.vc).state).toBe("Circular");
  expect(orbit(400, o.ve).state).toBe("Parabolic escape");
  expect(orbit(400, 5).state).toBe("Surface impact");
});

it("distinguishes instability and tests the rendered momentum and separation geometry", () => {
  const unstable = compile(template("descent", { rate: 2.05 }), 6).values;
  expect(unstable["Final loss"]).toBeGreaterThan(Number(unstable["Initial loss"]));
  const rebound = compile(template("collision"), 1.5);
  const a = rebound.parts.find((p) => p.id === "momentumA")!,
    b = rebound.parts.find((p) => p.id === "momentumB")!;
  expect(a.end![0] - a.at![0]).toBeLessThan(0);
  expect(a.end![0] - a.at![0] + (b.end![0] - b.at![0])).toBeCloseTo(1);
  for (let n = 6; n <= 22; n++) {
    const bases = (open: number) =>
      compile(template("dna", { open, pairs: n })).parts.filter((p) => p.id.startsWith("base"));
    const closed = bases(0),
      open = bases(100);
    for (let i = 0; i < n; i++) {
      const gap = (p: typeof open) => length(sub(p[2 * i].end!, p[2 * i + 1].end!));
      expect(gap(open)).toBeGreaterThanOrEqual(gap(closed) - 1e-12);
    }
  }
});
