import { sliderCrankDimensions } from "./sliderCrank.ts";
export const scenePlanPrefix = /^\s*\[scene-plan\]\s*/i;

export type Origin = "student" | "source" | "default" | "assumption" | "derived" | "unknown";
export type Fact = {
  origin: Origin;
  value: number;
  unit: "A" | "m" | "°" | "scalar";
  key: string;
  reference?: "surface" | "normal";
};
export type Medium = "text" | "table" | "svg" | "flat" | "graph" | "3d" | "auto";
export interface ScienceRequest {
  question: string;
  objective: string;
  medium: Medium;
  required: boolean;
  facts: Fact[];
  ambiguities: string[];
  controls: string[];
  comparison: boolean;
  animation: boolean;
  entities: string[];
  relations: string[];
  assumptions: string[];
  evidence: string[];
}
const words = "zero one two three four five six seven eight nine ten".split(" ");
export function normalizeUnits(q: string) {
  return q
    .replace(/−/g, "-")
    .replace(
      /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten)\b(?=\s*(?:amp(?:ere)?s?\b|degrees?\b|met(?:re|er)s?\b|°))/gi,
      (w) => String(words.indexOf(w.toLowerCase()))
    )
    .replace(/\b(?:amp(?:ere)?s?)\b/gi, "A")
    .replace(/\bmet(?:er|re)s?\b/gi, "m")
    .replace(/\bdegrees?\b/gi, "°")
    .replace(
      /(?:\|([ab])\|\s*=|magnitude of ([ab]) (?:is|=)|([ab]) has length)\s*(zero|one|two|three|four|five|six|seven|eight|nine|ten|[+\d.e-]+)/gi,
      (_, a, b, c, v) =>
        (a || b || c) + "=" + (words.includes(v.toLowerCase()) ? words.indexOf(v.toLowerCase()) : v)
    );
}
export function mediumFor(q: string): Medium {
  if (
    /\b(?:text[- ]only|only text|no (?:diagrams?|visuals?|pictures?)|without (?:any |a )?(?:picture|diagram|visual)|in words|solo texto|sin diagramas?|nur text|texte uniquement|sans schéma)\b|仅文字|純文字/i.test(
      q
    )
  )
    return "text";
  if (/\b(?:use|make|in|as|only) (?:a )?table\b|\btable only\b/i.test(q)) return "table";
  if (/\b(?:svg[- ]only|only svg|(?:draw|use|make|as|in) (?:an? )?svg)\b/i.test(q)) return "svg";
  if (/\b(?:use|make|draw|show) (?:a )?(?:graph|plot)\b/i.test(q)) return "graph";
  if (/\b(?:(?:no|without|avoid|not|sin|kein) 3[- ]?d|2[- ]?d|flat diagram)\b/i.test(q))
    return "flat";
  if (/\b3[- ]?d\b/i.test(q) || sliderCrankDimensions(q)) return "3d";
  if (
    /\b(?:ray diagram|circuit schematic|free[- ]body diagram|flowchart|timeline|concept map)\b/i.test(
      q
    )
  )
    return "flat";
  if (
    /^\s*(?:define\b|what is (?:an? )?[^?]{1,48}\??$)/i.test(q) &&
    !/show|draw|diagram|visual/i.test(q)
  )
    return "text";
  return "auto";
}
export function requestFor(question: string, source = ""): ScienceRequest {
  if (typeof question !== "string" || typeof source !== "string") throw Error("Invalid question");
  const medium = mediumFor(question),
    facts: Fact[] = [],
    ambiguities: string[] = [];
  for (const [origin, raw] of [
    ["student", question],
    ["source", source],
  ] as const) {
    const q = normalizeUnits(raw.slice(0, 16000));
    for (const m of q.matchAll(
      /(?<![\w.])([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*(mA\b|A\b|cm\b|m\b|°)/g
    )) {
      const unit = m[2],
        n = Number(m[1]),
        tail = q.slice(m.index! + m[0].length);
      if (!Number.isFinite(n)) {
        ambiguities.push("range");
        continue;
      }
      if (unit.endsWith("A"))
        facts.push({
          origin,
          key: "current",
          value:
            (/^\s*(?:down|downward|downwards)\b/i.test(tail) ? -Math.abs(n) : n) /
            (unit === "mA" ? 1000 : 1),
          unit: "A",
        });
      else if (unit === "°")
        facts.push({
          origin,
          key: "angle",
          value: n,
          unit: "°",
          reference: /^\s*(?:(?:relative to|to|from|with) (?:the )?)?surface\b(?! normal)/i.test(
            tail
          )
            ? "surface"
            : "normal",
        });
      else facts.push({ origin, key: "length", value: n / (unit === "cm" ? 100 : 1), unit: "m" });
    }
    for (const m of q.matchAll(/\b([AB])\s*=\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/gi))
      if (Number.isFinite(+m[2]))
        facts.push({ origin, key: m[1].toUpperCase(), value: +m[2], unit: "scalar" });
  }
  for (const k of new Set(facts.map((f) => f.key)))
    if (new Set(facts.filter((f) => f.key === k).map((f) => f.value)).size > 1) ambiguities.push(k);
  return {
    question,
    objective: question.trim(),
    medium,
    required:
      ["svg", "graph"].includes(medium) ||
      (medium === "3d" && !!sliderCrankDimensions(question)) ||
      (/\b(draw|show|make|visualize|render|interactive|diagram|model)\b/i.test(question) &&
        medium !== "text" &&
        medium !== "table"),
    facts,
    ambiguities,
    controls: question.match(/\b(slider|rotate|adjust|vary|swap)\b/gi) ?? [],
    comparison: /compare|versus|\bvs\b/i.test(question),
    animation: /animate|animation/i.test(question),
    entities: question.match(/\b(BCC|FCC|earth|sun|water|air|lens|wire)\b/gi) ?? [],
    relations: question.match(/\b(parallel|perpendicular|normal|opposite|toward|away)\b/gi) ?? [],
    assumptions: [],
    evidence: ["geometry", "labels", ...(facts.length ? ["quantities"] : [])],
  };
}
export function incidence(q: string) {
  const f = requestFor(q).facts.find((f) => f.unit === "°");
  return f && (f.reference === "surface" ? 90 - f.value : f.value);
}
export function lattice(q: string) {
  const matches = [
    ...q.matchAll(
      /\b(bcc|body[- ]cent(?:er|re)ed cubic|fcc|face[- ]cent(?:er|re)ed cubic|simple cubic)\b/gi
    ),
  ];
  const chosen =
    matches.find((m) =>
      /(?:start|open|begin)(?:ing)? (?:with |at |on )?$/i.test(q.slice(0, m.index))
    ) ?? matches[0];
  return chosen ? (/^b/i.test(chosen[0]) ? 1 : /^f/i.test(chosen[0]) ? 2 : 0) : undefined;
}
