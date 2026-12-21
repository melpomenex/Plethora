/**
 * Portable Learning Lifecycle: Study Plans (DAG cycle guard), Exams,
 * Scoped Lexical Search, AI Egress Admission, and Language/Media Fallbacks.
 *
 * Implements docs/pwa-production/learning.md §10 (Workstream 10).
 */

import { createPwaCommandError } from "./errors";

export interface StudyPlanNodeSpec {
  id: string;
  title: string;
  dependsOn: string[];
}

export interface StudyPlanVersion {
  planId: string;
  version: number;
  nodes: StudyPlanNodeSpec[];
  publishedAt: number;
}

export interface StudyPlanRecord {
  planId: string;
  revision: number;
  draftNodes: StudyPlanNodeSpec[];
  publishedVersion: StudyPlanVersion | null;
}

/**
 * Detect cycles in a study plan dependency graph (DFS 3-color).
 */
export function hasStudyPlanCycle(nodes: readonly StudyPlanNodeSpec[]): boolean {
  const byId = new Map<string, StudyPlanNodeSpec>();
  for (const n of nodes) byId.set(n.id, n);

  const state = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
  function dfs(id: string): boolean {
    const s = state.get(id) ?? 0;
    if (s === 1) return true;
    if (s === 2) return false;
    state.set(id, 1);
    const node = byId.get(id);
    if (node) {
      for (const dep of node.dependsOn) {
        if (dfs(dep)) return true;
      }
    }
    state.set(id, 2);
    return false;
  }

  for (const n of nodes) {
    if (dfs(n.id)) return true;
  }
  return false;
}

export class StudyPlanLifecycleManager {
  private readonly plans = new Map<string, StudyPlanRecord>();
  private readonly examAttempts = new Map<
    string,
    { attemptId: string; planVersion: number; answers: Record<string, string>; graded: boolean; score?: number }
  >();

  createPlan(planId: string, nodes: StudyPlanNodeSpec[]): StudyPlanRecord {
    if (hasStudyPlanCycle(nodes)) {
      throw createPwaCommandError({
        code: "invalid",
        command: "create_study_plan",
        feature: "F46",
        retryable: false,
        messageKey: "pwa.learning.study_plan_cycle_detected",
      });
    }
    const rec: StudyPlanRecord = {
      planId,
      revision: 1,
      draftNodes: nodes.map((n) => ({ ...n, dependsOn: [...n.dependsOn] })),
      publishedVersion: null,
    };
    this.plans.set(planId, rec);
    return rec;
  }

  saveDraft(planId: string, expectedRevision: number, nodes: StudyPlanNodeSpec[]): StudyPlanRecord {
    const existing = this.plans.get(planId);
    if (!existing) {
      throw createPwaCommandError({
        code: "invalid",
        command: "save_study_plan_draft",
        feature: "F46",
        retryable: false,
        messageKey: "pwa.learning.study_plan_not_found",
      });
    }
    if (existing.revision !== expectedRevision) {
      throw createPwaCommandError({
        code: "conflict",
        command: "save_study_plan_draft",
        feature: "F46",
        retryable: true,
        messageKey: "pwa.learning.stale_revision",
      });
    }
    if (hasStudyPlanCycle(nodes)) {
      throw createPwaCommandError({
        code: "invalid",
        command: "save_study_plan_draft",
        feature: "F46",
        retryable: false,
        messageKey: "pwa.learning.study_plan_cycle_detected",
      });
    }
    const updated: StudyPlanRecord = {
      ...existing,
      revision: existing.revision + 1,
      draftNodes: nodes.map((n) => ({ ...n, dependsOn: [...n.dependsOn] })),
    };
    this.plans.set(planId, updated);
    return updated;
  }

  publishPlan(planId: string, nowMs = Date.now()): StudyPlanVersion {
    const existing = this.plans.get(planId);
    if (!existing) {
      throw createPwaCommandError({
        code: "invalid",
        command: "publish_study_plan",
        feature: "F46",
        retryable: false,
        messageKey: "pwa.learning.study_plan_not_found",
      });
    }
    if (hasStudyPlanCycle(existing.draftNodes)) {
      throw createPwaCommandError({
        code: "invalid",
        command: "publish_study_plan",
        feature: "F46",
        retryable: false,
        messageKey: "pwa.learning.study_plan_cycle_detected",
      });
    }
    const nextVer = (existing.publishedVersion?.version ?? 0) + 1;
    const published: StudyPlanVersion = {
      planId,
      version: nextVer,
      nodes: existing.draftNodes.map((n) => ({ ...n, dependsOn: [...n.dependsOn] })),
      publishedAt: nowMs,
    };
    this.plans.set(planId, { ...existing, publishedVersion: published });
    return published;
  }

  getPlan(planId: string): StudyPlanRecord | undefined {
    return this.plans.get(planId);
  }

  startOrResumeExamAttempt(attemptId: string, planVersion: number) {
    const existing = this.examAttempts.get(attemptId);
    if (existing) return existing;
    const created = { attemptId, planVersion, answers: {}, graded: false };
    this.examAttempts.set(attemptId, created);
    return created;
  }

  submitExamAnswer(attemptId: string, questionId: string, answer: string): void {
    const attempt = this.examAttempts.get(attemptId);
    if (!attempt || attempt.graded) return;
    attempt.answers[questionId] = answer;
  }

  gradeExamAttemptOnce(attemptId: string, scorer: (answers: Record<string, string>) => number): number {
    const attempt = this.examAttempts.get(attemptId);
    if (!attempt) {
      throw createPwaCommandError({
        code: "invalid",
        command: "grade_exam_attempt",
        feature: "F49",
        retryable: false,
        messageKey: "pwa.learning.attempt_not_found",
      });
    }
    if (attempt.graded && typeof attempt.score === "number") {
      return attempt.score;
    }
    attempt.score = scorer(attempt.answers);
    attempt.graded = true;
    return attempt.score;
  }
}

/**
 * Owner-scoped lexical search index that filters excluded/local-only documents
 * BEFORE indexing and retrieval.
 */
export class ScopedLexicalIndex {
  private readonly docs = new Map<string, { owner: string; docId: string; text: string; excluded: boolean }>();

  indexDocument(owner: string, docId: string, text: string, excluded: boolean): void {
    const key = `${owner}:${docId}`;
    if (excluded) {
      this.docs.delete(key);
      return;
    }
    this.docs.set(key, { owner, docId, text, excluded: false });
  }

  search(owner: string, query: string, limit = 20): Array<{ docId: string; snippet: string }> {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ docId: string; snippet: string }> = [];
    for (const entry of this.docs.values()) {
      if (entry.owner !== owner || entry.excluded) continue;
      const idx = entry.text.toLowerCase().indexOf(q);
      if (idx !== -1) {
        results.push({
          docId: entry.docId,
          snippet: entry.text.slice(Math.max(0, idx - 20), idx + q.length + 40),
        });
        if (results.length >= limit) break;
      }
    }
    return results;
  }
}

export interface AiEgressAdmissionRequest {
  task: string;
  provider: string;
  model: string;
  sourceExcluded: boolean;
  hasConsent: boolean;
  isOnline: boolean;
}

export function admitAiEgress(req: AiEgressAdmissionRequest): { admitted: true } | { admitted: false; code: string } {
  if (req.sourceExcluded) {
    return { admitted: false, code: "source_excluded" };
  }
  if (!req.hasConsent) {
    return { admitted: false, code: "consent_required" };
  }
  if (!req.isOnline) {
    return { admitted: false, code: "offline" };
  }
  return { admitted: true };
}
