import type { StudyPlanDetail, StudyPlanVersionNode } from '../../types/learningPaths';
import type { StudyPlanLesson } from '../../api/study-lessons';

export type TopicDisposition = 'skip' | 'review';
export interface LessonContinuity {
  last: string | null;
  topics: Record<string, TopicDisposition>;
}
const EMPTY = (): LessonContinuity => ({ last: null, topics: Object.create(null) });

export function continuityKey(detail: StudyPlanDetail): string {
  return 'plethora.lesson-continuity.v1:' + JSON.stringify([
    detail.plan.id, detail.version.id, detail.version.state, detail.plan.revision,
  ]);
}

function nodeSnapshot(detail: StudyPlanDetail, node: StudyPlanVersionNode): string {
  return JSON.stringify([
    node.title, node.conceptId, node.conceptLabel, node.summary, node.learningObjectives, detail.version.knowledgeAuthority,
    node.sourceRefIds.map(id => [id, detail.sourceRefs[id]?.status, detail.sourceRefs[id]?.ref?.revision,
      detail.sourceRefs[id]?.ref?.excerptSha256]),
    detail.version.sourceScope?.resolvedDocuments.map(doc => [doc.documentId, doc.revision]),
  ]);
}

export function loadContinuity(detail: StudyPlanDetail): LessonContinuity {
  const state = EMPTY();
  try {
    const saved = JSON.parse(localStorage.getItem(continuityKey(detail)) ?? 'null');
    if (!saved || !Array.isArray(saved.rows)) return state;
    const valid = new Map(detail.version.nodes.filter(node => node.included)
      .map(node => [node.nodeId, node]));
    for (const row of saved.rows) {
      if (!Array.isArray(row) || row.length !== 3 || typeof row[0] !== 'string') continue;
      const [id, snapshot, disposition] = row;
      const node = valid.get(id);
      if (!node || nodeSnapshot(detail, node) !== snapshot) continue;
      if (disposition === 'skip' || disposition === 'review') state.topics[id] = disposition;
      if (saved.last === id) state.last = id;
    }
  } catch { /* Private mode, unavailable storage, or an old/invalid entry. */ }
  return state;
}

export function saveContinuity(detail: StudyPlanDetail, state: LessonContinuity): boolean {
  try {
    const rows = detail.version.nodes.filter(node => node.included &&
      (state.last === node.nodeId || Object.hasOwn(state.topics, node.nodeId)))
      .map(node => [node.nodeId, nodeSnapshot(detail, node), state.topics[node.nodeId] ?? null]);
    localStorage.setItem(continuityKey(detail), JSON.stringify({ last: state.last, rows }));
    return true;
  } catch { return false; }
}

export function continuationTopic(
  detail: StudyPlanDetail, nodes: StudyPlanVersionNode[], state: LessonContinuity,
): StudyPlanVersionNode | undefined {
  const eligible = nodes.filter(node => node.included && !Object.hasOwn(state.topics, node.nodeId)
    && !['completed', 'skipped'].includes(detail.activityByNodeId[node.nodeId]));
  return eligible.find(node => node.nodeId === state.last) ?? eligible[0];
}

const draftKey = (lesson: StudyPlanLesson) => 'plethora.lesson-draft.v1:' + lesson.id;
function draftScope(detail: StudyPlanDetail, lesson: StudyPlanLesson): string | undefined {
  const topic = detail.version.nodes.find(node => node.included && node.nodeId === lesson.nodeId);
  if (topic && detail.version.id === lesson.planVersionId && detail.plan.id === lesson.planId) {
    return JSON.stringify([continuityKey(detail), lesson.nodeId, lesson.revision, lesson.objectiveIndex, nodeSnapshot(detail, topic)]);
  }
}

export function readLessonDraft(detail: StudyPlanDetail, lesson: StudyPlanLesson): string {
  try {
    const scope = draftScope(detail, lesson);
    const saved = JSON.parse(localStorage.getItem(draftKey(lesson)) ?? 'null');
    if (scope && scope === saved?.scope && typeof saved.draft === 'string') return saved.draft.slice(0, 12000);
  } catch { /* Existing native checkpoint stays available. */ }
  return lesson.answerDraft;
}

export function rememberLessonDraft(detail: StudyPlanDetail, lesson: StudyPlanLesson, draft: string): void {
  try {
    const scope = draftScope(detail, lesson);
    if (scope) localStorage.setItem(draftKey(lesson), JSON.stringify({ scope, draft: draft.slice(0, 12000) }));
  } catch { /* The native Save progress route remains available. */ }
}
