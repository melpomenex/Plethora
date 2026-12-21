import type { Candidate } from "../../src/lib/visuals/three/refinement.ts";
import type { Result3D } from "../../src/lib/visuals/three/types.ts";
import type { Case } from "./corpus.ts";
import type { evaluate } from "./bench-evaluate.ts";

export const arms = {
  A: "Generator only",
  B: "Capability retrieval",
  C: "Retrieval + validation retry",
  D: "One review cycle",
  E: "Three review cycles",
  F: "Five review cycles",
  G: "Independent critic",
  H: "Targeted edits",
  I: "Two candidates",
  J: "Adaptive",
};
export type Arm = keyof typeof arms;
export function plan(arm: Arm, rounds: number) {
  return {
    retrieval: arm !== "A",
    repairs: ["A", "B"].includes(arm) ? 0 : 1,
    rounds: { A: 0, B: 0, C: 0, D: 1, E: 3, F: 5, G: 3, H: 3, I: 1, J: rounds }[arm],
    fullReplacement: "DEFG".includes(arm),
    compete: arm === "I",
  };
}

type Assessment = ReturnType<typeof evaluate>;
export type Attempt = {
  id: string;
  model: string;
  critic?: string;
  trial: number;
  arm: Arm;
  question: Case;
  ms: number;
  generationCost?: number;
  reviewCost?: number;
  result: Result3D;
  assessment: Assessment;
  first: Assessment;
  candidates: Candidate[];
  stop: string;
  rounds: number;
};
export type Reviews = Record<string, { visual?: boolean; science?: boolean }>;
export function reportMatrix(rows: Attempt[], reviews: Reviews, threshold = 90) {
  const ratio = (n: number, d: number) => (d ? n / d : null);
  const skipped=rows.filter(r=>r.result.strategy==="skip").length;
  rows=rows.filter(r=>r.result.strategy!=="skip");
  const groups = new Map<string, Attempt[]>();
  for (const row of rows) {
    for (const name of [
      "all",
      "arm " + row.arm + " / " + row.model + " / " + (row.critic ?? "none") + " / " + row.rounds,
      "subject " + row.question.subject,
      "difficulty " + row.question.difficulty,
    ]) {
      const list = groups.get(name) ?? [];
      list.push(row);
      groups.set(name, list);
    }
  }
  const verdict = (a: Attempt, first: boolean) => {
    if(first&&a.first.firstSchema===false)return false;
    const c = first
      ? a.candidates[0]
      : a.candidates
          .slice()
          .reverse()
          .find((x) => x.accepted);
    if (!c) return;
    const v = reviews[c.id];
    if (!v || v.visual === undefined || v.science === undefined) return;
    return v.visual && v.science && (first ? a.first : a.assessment).category === "needs-review";
  };
  const summaries = Array.from(groups, ([name, items]) => {
    const rated = items.filter(
      (x) => x.question.expected !== "unrated" && x.result.strategy !== "skip"
    );
    const latency = items.map((x) => x.ms).sort((a, b) => a - b);
    const mean = latency.reduce((a, b) => a + b, 0) / items.length;
    const variance = ratio(
      latency.reduce((sum, n) => sum + (n - mean) ** 2, 0),
      items.length - 1
    );
    const percentile = (p: number) => latency[Math.ceil(p * items.length) - 1];
    const rate = (vs: (boolean | undefined)[]) =>
      ratio(vs.filter(Boolean).length, vs.filter((x) => x !== undefined).length);
    const sum = (k: "generationCost" | "reviewCost") =>
      items.some((x) => x[k] === undefined) ? null : items.reduce((n, x) => n + x[k]!, 0);
    const generation = sum("generationCost"),
      review = sum("reviewCost");
    const cost = generation === null || review === null ? null : generation + review;
    const acceptance = items.map((a) => verdict(a, false)),
      accepted = acceptance.filter(Boolean).length;
    const failed = items.filter((a) => a.first.firstSchema === false || verdict(a, true) === false);
    const recovered = failed.filter((a) => verdict(a, false)).length;
    const pairs = items.flatMap((a) =>
      a.candidates.filter(
        (c) =>
          c.score !== undefined &&
          reviews[c.id]?.visual !== undefined &&
          reviews[c.id]?.science !== undefined
      )
    );
    const judgments = (first: boolean, key: "science" | "visual") =>
      rate(
        items.map((a) => {
          const c = first
            ? a.candidates[0]
            : a.candidates
                .slice()
                .reverse()
                .find((x) => x.accepted);
          if (!c || (first && a.first.firstSchema === false)) return;
          if ((first ? a.first : a.assessment).category !== "needs-review") return false;
          return reviews[c.id]?.[key];
        })
      );
    return {
      name,
      count: items.length,
      route: rate(rated.map((a) => a.assessment.route)),
      falsePositives: rate(
        rated.filter((a) => a.question.expected !== "3d").map((a) => !!a.result.scene)
      ),
      falseNegatives: rate(
        rated.filter((a) => a.question.expected === "3d").map((a) => !a.result.scene)
      ),
      firstJSON: rate(
        items.map(
          (a) =>
            (a.result.history?.[0] as { parsed?: boolean })?.parsed ??
            (a.first.firstSchema === false ? false : undefined)
        )
      ),
      firstCompiled: rate(items.map((a) => a.first.firstSchema)),
      firstVisual: judgments(true, "visual"),
      finalVisual: judgments(false, "visual"),
      firstScience: judgments(true, "science"),
      finalScience: judgments(false, "science"),
      reviewed: acceptance.filter((v) => v !== undefined).length,
      accepted,
      incorrect: rate(acceptance.map((v) => (v === undefined ? undefined : !v))),
      recovery: rate(failed.map((a) => verdict(a, false))),
      regression: rate(
        items
          .filter((a) => verdict(a, true))
          .map((a) => (verdict(a, false) === undefined ? undefined : !verdict(a, false)))
      ),
      calibrationPairs: pairs.length,
      criticAgreement: rate(
        pairs.map((c) => c.score! >= threshold === (reviews[c.id].visual && reviews[c.id].science))
      ),
      cycles:
        items.reduce((n, x) => n + x.candidates.filter((c) => c.patch).length, 0) / items.length,
      latencyVarianceMs2: variance,
      medianMs: percentile(0.5),
      p95Ms: percentile(0.95),
      generation,
      review,
      costPerAccepted: cost === null ? null : ratio(cost, accepted),
      costPerRecovery: cost === null ? null : ratio(cost, recovered),
    };
  });
  const paired = rows.flatMap((row, i) =>
    rows
      .slice(0, i)
      .filter((x) => x.question.id === row.question.id && row.trial === x.trial)
      .map((x) => ({
        a: x.id,
        b: row.id,
        deltaMs: row.ms - x.ms,
        aAccepted: verdict(x, false),
        bAccepted: verdict(row, false),
      }))
  );
  return { skipped, summaries, paired };
}
