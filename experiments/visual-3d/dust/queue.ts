import type { Settings } from "./protocol";
import { suites } from "./corpus.ts";
type Job = { id: string; model: string; result?: string; error?: string; ms?: number };
export type Plan = { config: Settings; structured: boolean; jobs: Job[] };
export function planJobs(
  config: Settings,
  suite: keyof typeof suites,
  models: string[],
  structured: boolean
): Plan {
  return {
    config,
    structured,
    jobs: suites[suite].flatMap((c) => [...new Set(models)].map((model) => ({ id: c.id, model }))),
  };
}
export const nextJob = (p: Plan) => p.jobs.find((j) => !j.result);
