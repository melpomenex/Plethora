import type { InteractiveVisualSpec } from "../types";
import { compileInteractiveFallbackSvg } from "../interactive/compiler";
import { sanitizeSvg } from "../svg/sanitizer";
import { measureSanitized } from "./svg";
import { requestFor } from "./request";

// Sweep one axis at a time. This intentionally makes no claim about combinations.
export function measureInteractive(
  spec: InteractiveVisualSpec,
  question: string,
  signal: AbortSignal
) {
  const params = spec.parameters ?? [],
    steps = spec.steps ?? [];
  if (params.length > 8 || steps.length > 12 || (spec.series?.length ?? 0) > 12)
    throw Error("Sample limit");
  for (const range of [spec.domain, spec.range]) {
    if (range && (!range.every(Number.isFinite) || range.length !== 2 || range[0] >= range[1]))
      throw Error("Axis range");
  }
  const sample = (overrides: Record<string, number>, step = 0) => {
    signal.throwIfAborted();
    const result = sanitizeSvg(compileInteractiveFallbackSvg(spec, overrides, step).svg);
    if (!result.valid || measureSanitized(result.sanitizedSvg).findings.length)
      throw Error("Invalid sample");
    return result.sanitizedSvg;
  };
  const opening = sample({});
  if (spec.kind === "function-plot" && !/<path\b/.test(opening)) throw Error("Empty plot");
  const endpoints = params.map((p) => {
    if (
      ![p.min, p.max, p.step, p.defaultValue].every(Number.isFinite) ||
      p.min >= p.max ||
      p.step <= 0 ||
      p.defaultValue < p.min ||
      p.defaultValue > p.max
    )
      throw Error("Control bounds");
    if (spec.physicsModel === "incline" && ["angle", "theta"].includes(p.name)) {
      if (
        p.min < 5 ||
        p.max > 75 ||
        requestFor(question).facts.some((f) => f.unit === "°" && f.value !== p.defaultValue)
      )
        throw Error("Incline range");
    }
    const lo = sample({ [p.name]: p.min }),
      hi = sample({ [p.name]: p.max });
    if (lo === hi && lo === opening && sample({ [p.name]: (p.min + p.max) / 2 }) === lo)
      throw Error("Static control");
    return [p.min, p.defaultValue, p.max];
  });
  for (let i = 1; i < steps.length; i++) sample({}, i);
  return { endpoints, steps: steps.length };
}
