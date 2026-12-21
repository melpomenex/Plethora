import { useState } from "react";
import { download } from "../../src/lib/visuals/three/persistence";
import { reportMatrix, type Attempt, type Reviews } from "./matrix";
import type { Scene } from "../../src/lib/visuals/three/types";

export function Comparison({
  rows,
  open,
  secret,
}: {
  rows: Attempt[];
  open: (row: Attempt, s: Scene) => void;
  secret: string;
}) {
  const [subject, filter] = useState(""),
    [blind, mask] = useState(false),
    [query, search] = useState("");
  const [reviews, vote] = useState<Reviews>({}),
    [threshold, setThreshold] = useState(90);
  function report() {
    const summary = reportMatrix(rows, reviews, threshold);
    const attempts = rows.map(({ result, ...row }) => ({
      ...row,
      result: {
        ...result,
        raw: undefined,
        history: (result.history as { raw?: string }[])?.map(({ raw, ...a }) => a),
      },
    }));
    const json = JSON.stringify(
      { threshold, ...summary, reviews, attempts },
      (_, v) => (typeof v === "string" && secret ? v.replaceAll(secret, "[redacted]") : v),
      2
    );
    download(new Blob([json], { type: "application/json" }), "spatial-matrix.json");
  }
  const visible = rows.filter(
    (a) =>
      (!subject || a.question.subject === subject) &&
      (!query ||
        [
          a.question.prompt,
          a.stop,
          a.assessment.category,
          ...a.assessment.problems,
          ...a.candidates.map((c) => c.feedback + " " + c.reason),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()))
  );
  return (
    <details open>
      <summary>Attempts · {rows.length}</summary>
      <label>
        <input type="checkbox" checked={blind} onChange={(e) => mask(e.target.checked)} />
        Hide model and verdict
      </label>
      <label>
        Subject
        <select value={subject} onChange={(e) => filter(e.target.value)}>
          <option value="">All</option>
          {Array.from(new Set(rows.map((a) => a.question.subject)), (s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <input
        placeholder="Filter by failure or prompt"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {!blind && (
        <>
          <label>
            Calibration threshold {threshold}
            <input type="range" value={threshold} onChange={(e) => setThreshold(+e.target.value)} />
          </label>
          <button onClick={report}>Export run JSON</button>
          <details>
            <summary>Paired run summary</summary>
            <pre>{JSON.stringify(reportMatrix(rows, reviews, threshold).summaries, null, 2)}</pre>
          </details>
        </>
      )}
      {visible.map((a) => (
        <article key={a.id}>
          <b>{a.question.prompt}</b>
          <p>{a.question.criterion}</p>
          {!blind && (
            <p>
              {a.model} · {a.arm} · trial {a.trial} · {a.critic ?? "no vision"} · {a.stop} ·{" "}
              {Math.round(a.ms)} ms · generation USD {a.generationCost ?? "?"} / review{" "}
              {a.reviewCost ?? "?"} · {a.assessment.category} {a.assessment.problems.join(", ")}{" "}
              {a.result.message}
            </p>
          )}
          <div style={{ display: "flex", overflowX: "auto", gap: 8 }}>
            {a.candidates.map((c, i) => (
              <div style={{ minWidth: "min(95%, 320px)" }} key={c.id}>
                {c.image && (
                  <img loading="lazy" width="100%" src={c.image} alt={"Candidate " + (i + 1)} />
                )}
                <button onClick={() => open(a, c.scene)}>Open result</button>
                {(["visual", "science"] as const).map((k) => (
                  <label key={k}>
                    {k}
                    <select
                      value={String(reviews[c.id]?.[k] ?? "")}
                      onChange={(e) =>
                        vote({
                          ...reviews,
                          [c.id]: {
                            ...reviews[c.id],
                            [k]: e.target.value ? e.target.value === "true" : undefined,
                          },
                        })
                      }
                    >
                      <option value="">Unrated</option>
                      <option value="true">Pass</option>
                      <option value="false">Fail</option>
                    </select>
                  </label>
                ))}
                {!blind && (
                  <>
                    <p>
                      {c.reason} · {c.score ?? "unscored"} · {Math.round(c.ms)} ms
                    </p>
                    <details>
                      <summary>Feedback, patch and scene</summary>
                      <pre>{JSON.stringify({ ...c, image: undefined }, null, 2)}</pre>
                    </details>
                  </>
                )}
              </div>
            ))}
          </div>
        </article>
      ))}
    </details>
  );
}
