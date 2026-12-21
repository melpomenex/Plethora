import { Vector3 } from "three";
import { cases } from "./corpus.ts";
import type { Result } from "./client";
export const rubric = {
  version: 1,
  weights: {
    accuracy: 30,
    completeness: 20,
    spatial: 15,
    visual: 10,
    usefulness: 10,
    interaction: 10,
    efficiency: 5,
  },
};
export function score(
  grades: Partial<Record<keyof typeof rubric.weights, number>>,
  critical: boolean,
  weights = rubric.weights
) {
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  if (!total || Object.values(weights).some((w) => !Number.isFinite(w) || w < 0))
    throw Error("Invalid weights");
  let earned = 0,
    known = 0;
  for (const [k, w] of Object.entries(weights)) {
    const grade = grades[k as keyof typeof grades];
    if (grade === undefined) continue;
    if (!Number.isFinite(grade) || grade < 0 || grade > 1) throw Error("Invalid grade");
    known += w;
    earned += grade * w;
  }
  return {
    version: rubric.version,
    coverage: known / total,
    points: critical ? 0 : (100 * earned) / total,
    verdict: critical
      ? "Rejected"
      : known < total || grades.accuracy !== 1
        ? "Requires review"
        : earned >= 0.9 * total
          ? "Pass"
          : "Below threshold",
  };
}
export function evaluate(r: Result) {
  const parts = r.capture?.parts ?? [],
    names = (re: RegExp) => parts.filter((p) => re.test(p.name.toLowerCase()));
  const task = cases.find((c) => c.prompt === r.prompt);
  const checks: Record<string, boolean> = {};
  const measurements: Record<string, number> = {};
  const center = (p: (typeof parts)[number]) => new Vector3().fromArray(p.center);
  if (/water molecule/i.test(r.prompt)) {
    const h = names(/^(hydrogen|h)([ ._-]?\d+)?$/),
      o = names(/^(oxygen|o)([ ._-]?\d+)?$/);
    if (h.length && o.length) {
      checks.atomInventory = h.length === 2 && o.length === 1;
      if (checks.atomInventory) {
        const [u, v] = h.map((p) => center(p).sub(center(o[0])));
        measurements.angle = (u.angleTo(v) * 180) / Math.PI;
        checks.bent = Math.abs(measurements.angle - 104.5) <= 2;
        checks.equalLengths = Math.abs(u.length() - v.length()) <= 0.03 * u.length();
      }
    }
  }
  if (/bearing/i.test(r.prompt) && /\b(eight|8)\b/i.test(r.prompt)) {
    const balls = names(/^ball([ ._-]?\d+)?$/);
    if (balls.length) {
      checks.count = balls.length === 8;
      if (checks.count) {
        const mid = balls.reduce((s, p) => s.add(center(p)), new Vector3()).divideScalar(8);
        const offsets = balls.map((p) => center(p).sub(mid));
        const x = offsets[0].clone().normalize(),
          z = offsets
            .map((v) => x.clone().cross(v))
            .sort((a, b) => b.length() - a.length())[0]
            .normalize(),
          y = z.clone().cross(x);
        const angles = offsets.map((v) => Math.atan2(y.dot(v), x.dot(v))).sort((a, b) => a - b);
        checks.planarRing = offsets.every(
          (v) =>
            Math.abs(v.dot(z)) < 0.02 * v.length() &&
            Math.abs(v.length() / offsets[0].length() - 1) < 0.03
        );
        checks.spacing = angles.every(
          (v, i) => Math.abs((angles[i + 1] ?? angles[0] + 2 * Math.PI) - v - Math.PI / 4) < 0.035
        );
      }
    }
  }
  if (
    /sphere resting on top/i.test(r.prompt) &&
    names(/^cube$/).length === 1 &&
    names(/^(ball|sphere)$/).length === 1
  ) {
    const a = names(/^cube$/)[0],
      b = names(/^(ball|sphere)$/)[0];
    checks.support =
      [0, 2].every((i) => Math.abs(a.center[i] - b.center[i]) <= a.size[i] / 2) &&
      Math.abs(b.center[1] - a.center[1] - (a.size[1] + b.size[1]) / 2) < 0.02 * a.size[1];
  }
  const inventory = Object.entries(task?.counts ?? {}).map(([name, expected]) => ({
    name,
    expected,
    matchingLabels: parts.filter((p) =>
      p.name.toLowerCase().replaceAll("_", " ").includes(name.replace(/s$/, ""))
    ).length,
  }));
  const technical = !!r.capture && !r.error;
  const failed = !technical || Object.values(checks).includes(false);
  return {
    technical,
    checks,
    measurements,
    inventory,
    scientific: failed
      ? "Rejected"
      : Object.keys(checks).length
        ? "Partially verified"
        : "Unverifiable",
    ...score({}, failed),
  };
}
