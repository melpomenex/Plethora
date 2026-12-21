import { compile, controls, duration, validate } from "./core.ts";
import { check } from "./schema.ts";
import type { Scene } from "./types.ts";

export interface Diagnostic {
  code: string;
  stage: string;
  severity: "warning" | "error";
  path: string;
  explanation: string;
  expected: string;
  actual: string;
  suggestion: string;
  automatic: boolean;
}
const reasons: [RegExp, string, string, string][] = [
  [
    /budget|timeout|too large|too complex|too deep|excessive/i,
    "performance",
    "LIMIT",
    "Reduce samples, copies, dependencies or labels",
  ],
  [/cyclic formula/i,"semantics","REFERENCE","Remove the named dependency cycle"],
  [/invalid derived/i,"math","DOMAIN","Check the named formula at this time and slider value"],
  [/invariant|inverse law/i, "science", "INVARIANT", "Recheck the quantities and assumptions"],
  [
    /expression|forbidden|unknown variable|unknown function|unexpected character|token|identifier/i,
    "expression",
    "EXPRESSION",
    "Use bounded arithmetic with declared variables",
  ],
  [
    /singular|zero|degenerate|non-finite|undefined direction/i,
    "math",
    "DOMAIN",
    "Exclude singularities or provide a nondegenerate construction",
  ],
  [
    /control|parameter|whole number|range/i,
    "interaction",
    "CONTROL",
    "Match declared ranges, units and step",
  ],
  [
    /cycle|anchor|reference|missing part|expected one vector/i,
    "semantics",
    "REFERENCE",
    "Check IDs and remove cyclic dependencies",
  ],
  [
    /objects\[|mesh|path|dimension|coordinate|geometry|topology/i,
    "geometry",
    "GEOMETRY",
    "Inspect the object's inputs and local frame",
  ],
];

/** Admission check for generated candidates. Replays are separately protected
 * by validate and per-frame checks. Samples are evidence, not a domain proof. */
export function verifyScene(
  input: unknown,
  signal?: AbortSignal
): { scene?: Scene; samples: number; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  let samples = 0,
    state = "initial state",
    path = "$";
  const start = performance.now();
  try {
    signal?.throwIfAborted();
    const scene = validate(input);
    const source = typeof input === "string" ? JSON.parse(input) : (input as Scene);
    scene.objects.forEach(({ kind }, i) => {
      const actual = source.objects[i].kind;
      if (actual !== kind)
        diagnostics.push({
          code: "NORMALIZED_KIND",
          stage: "schema",
          severity: "warning",
          path: "$.objects[" + i + "].kind",
          explanation: "Normalized a shape synonym",
          expected: kind,
          actual,
          suggestion: "Use the canonical shape name",
          automatic: true,
        });
    });
    samples++;
    const seconds = duration(scene);
    function sample(s: Scene, t: number) {
      signal?.throwIfAborted();
      check(performance.now() - start < 350, "Verification timeout");
      const frame = compile(s, t, signal);
      samples++;
      check(
        frame.parts.some((p) => !s.hidden?.includes(p.id)),
        "No visible geometry"
      );
      return frame;
    }
    if (scene.hidden?.length) sample(scene, 0);
    if (seconds) {
      path = "$.duration";
      for (const fraction of [0.25, 0.5, 0.75, 1]) {
        state = "time " + seconds * fraction;
        sample(scene, seconds * fraction);
      }
    }
    for (const [i, c] of controls(scene).entries()) {
      path = "$.params." + c.key;
      let firstSignature: string | undefined;
      let changed = false;
      const mid = c.min + Math.floor((c.max - c.min) / 2 / c.step) * c.step;
      for (const value of new Set([c.min, mid, c.max])) {
        state = c.key + "=" + value;
        const f = sample({ ...scene, params: { ...scene.params, [c.key]: value } }, seconds * 0.37);
        const signature = JSON.stringify([f.parts.filter(part => !scene.hidden?.includes(part.id)), f.values]);
        firstSignature ??= signature;
        changed ||= firstSignature !== signature;
      }
      if (!changed)
        diagnostics.push({
          code: "STATIC_CONTROL",
          stage: "interaction",
          severity: "warning",
          path: "$.controls[" + i + "]",
          explanation: "No sampled response to " + c.key,
          expected: "Visible change",
          actual: state,
          suggestion: "Check control bindings and timing",
          automatic: false,
        });
    }
    return { scene, samples, diagnostics };
  } catch (e) {
    signal?.throwIfAborted();
    const explanation = e instanceof Error ? e.message.slice(0, 300) : "Invalid input";
    const [, stage, code, suggestion] =
      e instanceof SyntaxError
        ? [null, "syntax", "JSON", "Return a single complete JSON document"]
        : (reasons.find(([r]) => r.test(explanation)) ?? [
            null,
            "schema",
            "SCHEMA",
            "Follow the published scene schema",
          ]);
    diagnostics.push({
      code,
      stage,
      severity: "error",
      path: explanation.match(/\$[.\w\[\]-]+/)?.[0] ?? path,
      explanation,
      expected: "Valid, finite scene throughout the declared domain",
      actual: state,
      suggestion,
      automatic: false,
    });
    return { samples, diagnostics: diagnostics.reverse() };
  }
}
