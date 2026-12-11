import { beforeEach, describe, expect, it } from 'vitest';
import type { StudyPlanDetail, StudyPlanVersionNode } from '../../../types/learningPaths';
import type { StudyPlanLesson } from '../../../api/study-lessons';
import { continuationTopic, loadContinuity, readLessonDraft, rememberLessonDraft, saveContinuity } from '../lessonContinuity';

function planFixture(): StudyPlanDetail {
  const nodes = ['n1', 'n2', 'n3'].map((nodeId, i) => ({
    nodeId, included: true, title: `Topic ${i + 1}`, learningObjectives: ['Explain the idea'], sourceRefIds: [],
  })) as StudyPlanVersionNode[];
  return {
    plan: { id: 'p1', revision: 2 },
    version: { id: 'v1', state: 'published', nodes, knowledgeAuthority: { kind: 'model-only' } },
    activityByNodeId: {},
    sourceRefs: {},
  } as StudyPlanDetail;
}

describe('Study Plan lesson continuity', () => {
  beforeEach(() => localStorage.clear());
  it('prefers the last unflagged, unfinished lesson and never modifies plan activity', () => {
    const plan = planFixture();
    plan.activityByNodeId.n1 = 'completed';
    const state = { last: 'n2', topics: { n2: 'review' as const } };
    expect(saveContinuity(plan, state)).toBe(true);
    expect(continuationTopic(plan, plan.version.nodes, loadContinuity(plan))?.nodeId).toBe('n3');
    expect(plan.activityByNodeId).toEqual({ n1: 'completed' });
    expect(continuationTopic(plan, plan.version.nodes, { ...state, topics: {} })?.nodeId).toBe('n2');
  });
  it('does not reuse another revision, changed objective, or excluded topic', () => {
    const plan = planFixture();
    saveContinuity(plan, { last: 'n3', topics: { n1: 'skip', n2: 'review' } });
    const changed = structuredClone(plan);
    changed.version.nodes[0].learningObjectives = ['Compare a different idea'];
    changed.version.nodes[1].included = false;
    expect(loadContinuity(changed)).toEqual({ last: 'n3', topics: {} });
    expect(loadContinuity({ ...plan, plan: { ...plan.plan, revision: 3 } })).toEqual({last:null, topics:{}});
    expect(loadContinuity({ ...plan, version: { ...plan.version, id: 'new-draft', state: 'draft' } })).toEqual({last:null, topics:{}});
  });
  it('restores current unsaved text, including deletion, without overriding a newer saved checkpoint', () => {
    const plan = planFixture();
    const lesson = {
      id: 'l1', planId: plan.plan.id, planVersionId: plan.version.id,
      nodeId: 'n1', objectiveIndex: 0, revision: 1, answerDraft: 'native checkpoint',
    } as StudyPlanLesson;
    rememberLessonDraft(plan, lesson, '');
    expect(readLessonDraft(plan, lesson)).toBe('');
    expect(readLessonDraft(plan, {...lesson, revision: 2, answerDraft: 'later save'})).toBe('later save');
    expect(readLessonDraft(plan, {...lesson, nodeId: 'n2'})).toBe('native checkpoint');
  });
});
