import { request, type Result } from "./client";
import { cases } from "./corpus";
import { defaults } from "./protocol";
export async function inspect(r: Result, base: string, model: string, signal: AbortSignal) {
  if (!r.capture) throw Error("Render first");
  const task = cases.find((c) => c.prompt === r.prompt);
  const prompt = JSON.stringify({
    request: r.prompt,
    task,
    parts: r.capture.parts.map((p) => p.path).slice(0, 250),
    checks: r.evaluation,
    views: ["front", "back", "left", "right", "top", "isometric"],
    instruction:
      "Review educational geometry. Return only JSON. Include missing components, geometry, relationships, intersections, science, uncertainties, corrections, confidence and score (0-100). Use string fields except numeric score and confidence. Never treat occluded details as proven.",
  });
  let response = "";
  await request(
    "review",
    { ...defaults, base, model, stream: false, tokens: 1500 },
    "",
    prompt,
    signal,
    (v) => {
      if (v.delta) response += v.delta;
    },
    r.capture.views
  );
  let report;
  try {
    report = JSON.parse(response);
  } catch {
    throw Error("Vision model did not return JSON");
  }
  if (
    typeof report?.corrections !== "string" ||
    !Number.isFinite(report.score) ||
    report.score < 0 ||
    report.score > 100
  )
    throw Error("Missing review score or corrections");
  return { report, model, base };
}
