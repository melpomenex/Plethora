import type { StudyPlanDetail, StudyPlanVersionNode } from '../../types/learningPaths';
import { parseRecallQuestion, practiceScope, type StoredRecall } from './delayedPractice';

type PracticeState = { scope: string; prompts: string[]; active: StoredRecall | null };
const MAX_TOPICS = 40;
const MAX_PROMPTS = 8;
const keyFor = (detail: StudyPlanDetail) =>
  'plethora.independent-practice.v1:' + JSON.stringify([detail.plan.id, detail.version.id]);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

/** Only this topic's existing question and short prompt history are retained.
 * Submitted/unsubmitted answers, grades and review intervals are never stored here. */
function raw(detail: StudyPlanDetail): Array<[string, unknown]> {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(keyFor(detail)) ?? 'null');
    return Array.isArray(data)
      ? data.filter((entry): entry is [string, unknown] =>
          Array.isArray(entry) && entry.length === 2 && typeof entry[0] === 'string')
          .slice(-MAX_TOPICS)
      : [];
  } catch { return []; }
}

export function readIndependentPractice(detail: StudyPlanDetail, node: StudyPlanVersionNode): PracticeState | null {
  const scope = practiceScope(detail,node);
  if (!scope) return null;
  const empty = { scope, prompts: [], active: null };
  const stored = raw(detail).find(row => row[0] === node.nodeId)?.[1];
  if (!isRecord(stored) || stored.scope !== scope) return empty;
  const prompts = Array.isArray(stored.prompts)
    ? stored.prompts.filter((item): item is string => typeof item === 'string' && item.length <= 450).slice(-MAX_PROMPTS)
    : [];
  const current = stored.active;
  if (!isRecord(current) || current.scope !== scope || current.topicId !== node.nodeId) return { ...empty, prompts };
  const question = parseRecallQuestion(current.question);
  const sourceId = current.sourceId;
  if (!question || (question.sourceIndex === -1
    ? sourceId !== null || detail.version.knowledgeAuthority.kind !== 'model-only'
    : typeof sourceId !== 'string' || detail.version.knowledgeAuthority.kind !== 'library' ||
      !node.sourceRefIds.includes(sourceId) || detail.sourceRefs[sourceId]?.status !== 'current')) {
    return { ...empty, prompts };
  }
  return { scope, prompts, active: { scope, topicId: node.nodeId, sourceId: sourceId as string|null, question } };
}

function write(detail:StudyPlanDetail,node:StudyPlanVersionNode,state:PracticeState) {
  try {
    const rows = raw(detail).filter(row => row[0] !== node.nodeId);
    localStorage.setItem(keyFor(detail),JSON.stringify([...rows,[node.nodeId,state]].slice(-MAX_TOPICS)));
    return true;
  } catch { return false; }
}

export function saveIndependentPractice(detail:StudyPlanDetail,node:StudyPlanVersionNode,question:StoredRecall) {
  const current=readIndependentPractice(detail,node);
  if (!current || current.active || current.scope!==question.scope || question.topicId!==node.nodeId) return false;
  return write(detail,node,{
    ...current, active:question, prompts:[...current.prompts,question.question.prompt].slice(-MAX_PROMPTS),
  });
}

export function sameIndependentExercise(a:StoredRecall|null,b:StoredRecall|null):boolean {
  if(!a||!b)return a===b;
  return a.scope===b.scope && a.topicId===b.topicId && a.sourceId===b.sourceId &&
    a.question.prompt===b.question.prompt && a.question.expected===b.question.expected &&
    a.question.sourceIndex===b.question.sourceIndex && a.question.quote===b.question.quote;
}

export function finishIndependentPractice(detail:StudyPlanDetail,node:StudyPlanVersionNode,question:StoredRecall) {
  const current=readIndependentPractice(detail,node);
  // Do not clear an exercise replaced in another window while this request ran.
  if (!current?.active || !sameIndependentExercise(current.active,question)) return false;
  return write(detail,node,{...current,active:null});
}
