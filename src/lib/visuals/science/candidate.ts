import { sliderCrankDimensions, sliderCrankScene } from "./sliderCrank";
import { encode } from "../three/answer";
import { knownScienceRepair } from "./repairs";
import { vettedStudy } from "./builders";
import { requestFor } from "./request";

// These are proposals only. Re-parse the serialized scene and measure it before delivery.
export function replacement(question: string) {
  const r = requestFor(question);
  const crank = sliderCrankDimensions(question);
  if (
    crank &&
    r.medium === "3d" &&
    !r.ambiguities.length &&
    !r.comparison &&
    question.length <= 1600
  )
    return (
      `The piston slides along the positive x-axis. For crank angle θ measured counterclockwise from +x, its position is x = ${crank.radius} cos θ + √(${crank.length}² − (${crank.radius} sin θ)²) units. This keeps the pin-to-piston distance at ${crank.length} units. Set the starting angle at time zero, then press Play. Watch angleDeg and pistonX for the current angle in degrees and position in units.\n\n` +
      encode(sliderCrankScene(crank))
    );
  if (
    r.medium !== "3d" ||
    r.ambiguities.length ||
    r.animation ||
    r.comparison ||
    question.length > 1600
  )
    return;
  if (
    /\b(?:except|instead|custom|dataset|real[- ]time|multiple|derive|wavelength|mass|temperature|frequency)\b/i.test(
      question
    )
  )
    return;
  const numeric =
    question.replace(/\b3[- ]?d\b/gi, "").match(/[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?/gi) ?? [];
  if (numeric.length > r.facts.length && !(/\b2f\b/i.test(question) && numeric.length === 1))
    return;
  if (/\b(?:magnetic|current|wire|seasons|tilt)\b/i.test(question)) return; // Ground these through the catalog instead.
  const exact =
    (/cross product/i.test(question) &&
      r.facts.length === 2 &&
      r.facts.every((f) => f.unit === "scalar")) ||
    (/air/i.test(question) &&
      /water/i.test(question) &&
      r.facts.length === 1 &&
      r.facts[0].unit === "°");
  if (r.facts.length && !exact) return;
  const candidate =
    knownScienceRepair(question) ??
    (!numeric.length && !r.facts.length ? vettedStudy(question) : undefined);
  if (!candidate?.scene || !candidate.explanation) return;
  return candidate.explanation + "\n\n" + encode(candidate.scene);
}
