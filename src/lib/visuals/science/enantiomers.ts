import { compile, controls } from "../three/core";
import type { Part, Scene, V } from "../three/types";
import { verifyScene } from "../three/verification";
import { enantiomerScene, studyPlan } from "./builders";
import { mediumFor } from "./request";

const idealAngle = Math.acos(-1 / 3) * 180 / Math.PI;
export type MirrorPair = Extract<NonNullable<ReturnType<typeof studyPlan>>, { id: "enantiomers" }>;

export function requestedMirrorPair(question: string): MirrorPair | undefined {
  if (!["auto", "3d"].includes(mediumFor(question)) || /\b(?:instead|replace|change|same as|above|previous|like before|different from|using my|from (?:this|the) (?:text|file|image|passage)|bond lengths?|label colors?|axis|axes|animation|animate|quiz|hint only|derive|calculate|energy|orbitals?|reaction|dipole|unlabeled|without labels|only (?:one|a single)|additional|add (?:a|an|another)|nitrogen|oxygen|selenium|sulfur|phosphorus|silicon|methyl|ethyl|deuterium|double bond|any other|not tetrahedral)\b/i.test(question)) return;
  if (!/\b(?:draw|create|show|build|visuali[sz]e|diagram|model|rotate|render)\b/i.test(question))
    return;
  // Bind a stated tetrahedral angle instead of treating it as an arbitrary parameter.
  const angle = /(?<![\w.])([+-]?\d+(?:\.\d+)?)\s*(?:°|-?\s*degrees?\b)/gi;
  if ([...question.matchAll(angle)].some((m) => Math.abs(Number(m[1]) - idealAngle) > 0.08)) return;
  const normalized = question.replace(angle, "")
    .replace(/\b3[- ]?d\b/gi, "").replace(/\b2\s+(?=mirror[- ]image|enantiomers?)/gi, "two ");
  if (/\d/.test(normalized)) return;
  const plan = studyPlan(normalized);
  return plan?.id === "enantiomers" ? plan : undefined;
}
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const close = (a: V, b: V) => Math.hypot(...sub(a, b)) < 1e-7;
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function mirrorPairGeometry(parts: Part[], plan: MirrorPair) {
  const atoms = parts.filter(p => p.kind === "sphere" && p.at);
  const bonds = parts.filter(p => p.kind === "cylinder" && p.at && p.end);
  if (atoms.length !== 10 || bonds.length !== 8) return;
  const centers = atoms.filter(p => p.label === "C");
  if (centers.length !== 2 || close(centers[0].at!, centers[1].at!)) return;
  const used = new Set<Part>();
  const result: Array<{ center: V; ligandPositions: V[]; angleDegrees: number; handedness: number }> = [];
  for (const c of centers) {
    const origin = c.at!;
    const endpoints = bonds.flatMap(b => close(b.at!, origin) ? [b.end!] : close(b.end!, origin) ? [b.at!] : []);
    if (endpoints.length !== 4) return;
    const ligandPositions: V[] = [];
    for (const label of ["H", ...plan.halogens]) {
      const matches = atoms.filter(a => a.label === label && endpoints.some(e => close(e, a.at!)));
      if (matches.length !== 1 || used.has(matches[0])) return;
      used.add(matches[0]);
      ligandPositions.push(matches[0].at!);
    }
    const vec = ligandPositions.map(p => sub(p, origin));
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const denominator = Math.hypot(...vec[i]) * Math.hypot(...vec[j]);
      if (denominator < 1e-10 || Math.abs(dot(vec[i], vec[j]) / denominator + 1 / 3) > 1e-5) return;
    }
    const handedness = dot(sub(vec[0], vec[3]), cross(sub(vec[1], vec[3]), sub(vec[2], vec[3])));
    if (Math.abs(handedness) < 1e-6) return;
    result.push({ center: origin, ligandPositions, angleDegrees: idealAngle, handedness: Math.sign(handedness) });
  }
  return result[0].handedness !== result[1].handedness ? result : undefined;
}

export function verifiedMirrorScene(plan: MirrorPair, signal: AbortSignal): Scene | undefined {
  const proposed = enantiomerScene(plan.halogens);
  const { scene } = verifyScene(proposed, signal);
  if (!scene) return;
  const inspect = (candidate: Scene) => mirrorPairGeometry(compile(candidate, 0, signal).parts, plan);
  const original = inspect(scene);
  if (!original) return;
  for (const control of controls(scene)) {
    const moved = inspect({ ...scene, params: { ...scene.params, [control.key]: 60 } });
    if (!moved || moved.some((p, i) => p.handedness !== original[i].handedness || !close(p.center, original[i].center)))
      return;
    if (moved.filter((p, i) => p.ligandPositions.some((v, j) => !close(v, original[i].ligandPositions[j]))).length !== 1)
      return;
  }
  return scene;
}
