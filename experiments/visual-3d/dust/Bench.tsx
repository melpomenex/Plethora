import React, { useEffect, useRef, useState } from "react";
import { suites } from "./corpus";
import { persist, type Result } from "./client";
import type { Settings } from "./protocol";
import { download } from "../../../src/lib/visuals/three/persistence";
import { generate } from "../../../src/lib/visuals/three/generation";
import { nextJob, planJobs, type Plan } from "./queue";
const slot = "dust:matrix:1";
export function Bench({
  cfg,
  models,
  busy,
  run,
  refresh,
  status,
}: {
  cfg: Settings;
  models: string[];
  busy: boolean;
  run: (action: string, cfg: Settings, text: string) => Promise<Result | undefined>;
  refresh: () => void;
  status: (s: string) => void;
}) {
  const [preset, select] = useState<keyof typeof suites>("smoke"),
    [chosen, choose] = useState<string[]>([]),
    [structured, baseline] = useState(false);
  const [plan, set] = useState<Plan | undefined>(() =>
    JSON.parse(localStorage.getItem(slot) ?? "null")
  );
  const paused = useRef(true),
    [running, mark] = useState(false);
  useEffect(
    () => () => {
      paused.current = true;
    },
    []
  );
  function checkpoint(p: Plan) {
    localStorage.setItem(slot, JSON.stringify(p));
    set({ ...p });
  }
  async function resume(p: Plan) {
    if (!paused.current || p.config.base !== cfg.base) return;
    paused.current = false;
    mark(true);
    try {
      checkpoint(p);
      while (!paused.current) {
        const job = nextJob(p);
        if (!job) break;
        const c = suites.full.find((x) => x.id === job.id)!;
        const config =
          job.model === p.config.model
            ? p.config
            : { ...p.config, model: job.model, sizeOverride: undefined, revision: undefined };
        const row = await run("generate", config, c.prompt);
        if (!row || row.error === "Cancelled") break;
        row.caseId = c.id;
        if (p.structured) {
          const res = await generate({ provider: "offline", prompt: c.prompt });
          row.structured = { scene: res.scene, ms: res.ms, message: res.message };
        }
        await persist(row);
        job.result = row.id;
        job.error = row.error;
        job.ms = row.totalMs;
        checkpoint(p);
        refresh();
      }
    } catch (e) {
      status(String(e));
    } finally {
      paused.current = true;
      mark(false);
    }
  }
  const completed = plan?.jobs.filter((j) => j.result).length ?? 0;
  return (
    <details>
      <summary>Benchmark matrix</summary>
      <select
        aria-label="Benchmark preset"
        value={preset}
        onChange={(e) => select(e.target.value as keyof typeof suites)}
      >
        {Object.entries(suites).map(([k, v]) => (
          <option key={k} value={k}>
            {k} · {v.length}
          </option>
        ))}
      </select>
      <p>Only select local models approved for this run. Each case saves immediately.</p>
      {[...new Set([cfg.model, ...models])].filter(Boolean).map((id) => (
        <div key={id}>
          <label>
            <input
              type="checkbox"
              checked={chosen.includes(id)}
              onChange={(e) =>
                choose(e.target.checked ? [...chosen, id] : chosen.filter((m) => m !== id))
              }
            />
            {id}
          </label>
        </div>
      ))}
      <label>
        <input type="checkbox" checked={structured} onChange={(e) => baseline(e.target.checked)} />{" "}
        Include offline structured generation
      </label>
      <div className="dustTools">
        <button
          disabled={busy || running || !chosen.length}
          onClick={() => resume(planJobs(cfg, preset, chosen, structured))}
        >
          Start {chosen.length * suites[preset].length} jobs
        </button>
        {running && <button onClick={() => (paused.current = true)}>Pause after job</button>}
        {plan && (
          <>
            <small>
              {completed}/{plan.jobs.length} complete · {plan.jobs.filter((j) => j.error).length}{" "}
              failed{" "}
              {completed > 0
                ? "· ~" +
                  Math.round(
                    ((plan.jobs.reduce((s, j) => s + (j.ms ?? 0), 0) / completed) *
                      (plan.jobs.length - completed)) /
                      1000
                  ) +
                  " s left"
                : ""}
            </small>
            <button
              disabled={running || busy || cfg.base !== plan.config.base || !nextJob(plan)}
              onClick={() => resume(plan)}
            >
              Resume
            </button>
            <button
              disabled={
                running || busy || cfg.base !== plan.config.base || !plan.jobs.some((j) => j.error)
              }
              onClick={() =>
                resume({
                  ...plan,
                  jobs: plan.jobs.filter((j) => j.error).map(({ id, model }) => ({ id, model })),
                })
              }
            >
              Retry failed
            </button>
            <button
              onClick={() =>
                download(new Blob([JSON.stringify(plan, null, 2)]), "dust-checkpoint.json")
              }
            >
              Partial report
            </button>
          </>
        )}
      </div>
    </details>
  );
}
