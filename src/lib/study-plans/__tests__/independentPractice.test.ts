import { beforeEach, describe, expect, it } from 'vitest';
import type { StudyPlanDetail, StudyPlanVersionNode } from '../../../types/learningPaths';
import { practiceScope, readPractice, recordLessonPractice, type StoredRecall } from '../delayedPractice';
import { finishIndependentPractice, readIndependentPractice, saveIndependentPractice } from '../independentPractice';

const first={nodeId:'a',title:'Normal force',conceptLabel:'Normal force',learningObjectives:['Explain gravity on a slope'],included:true,sourceRefIds:[]} as StudyPlanVersionNode;
const second={...first,nodeId:'b',title:'Gravity'};
const detail={
  plan:{id:'plan'},version:{id:'draft',state:'draft',knowledgeAuthority:{kind:'model-only'},nodes:[first,second]},
  activityByNode:{a:'not-started'},sourceRefs:{},
} as unknown as StudyPlanDetail;
const problem=(node:StudyPlanVersionNode):StoredRecall=>({
  topicId:node.nodeId,scope:practiceScope(detail,node)!,sourceId:null,
  question:{prompt:'A puck glides down an icy bank. Predict its acceleration.',expected:'Gravity acts down the slope.',quote:'',sourceIndex:-1},
});

describe('independent exercise repository',()=>{
  beforeEach(()=>localStorage.clear());

  it('resumes exactly the chosen topic without modifying scheduled practice or curriculum activity',()=>{
    recordLessonPractice(detail,first,'gap',['Past scheduled problem'],1);
    const schedule=readPractice(detail), exercise=problem(first);
    expect(saveIndependentPractice(detail,first,exercise)).toBe(true);
    expect(readIndependentPractice(detail,first)?.active).toEqual(exercise);
    expect(readIndependentPractice(detail,second)?.active).toBeNull();
    expect(finishIndependentPractice(detail,first,exercise)).toBe(true);
    expect(readIndependentPractice(detail,first)).toEqual({scope:exercise.scope,prompts:[exercise.question.prompt],active:null});
    expect(readPractice(detail)).toEqual(schedule);
    expect(detail).toMatchObject({activityByNode:{a:'not-started'}});
  });

  it('refuses a second active writer and does not clear a stale exercise',()=>{
    const exercise=problem(first);
    expect(saveIndependentPractice(detail,first,exercise)).toBe(true);
    expect(saveIndependentPractice(detail,first,exercise)).toBe(false);
    expect(finishIndependentPractice(detail,first,{...exercise,question:{...exercise.question,prompt:'An unrelated scenario'}})).toBe(false);
    expect(readIndependentPractice(detail,first)?.active).toEqual(exercise);
  });

  it('rejects a changed scope, deleted topic or different plan version',()=>{
    const exercise=problem(first);
    saveIndependentPractice(detail,first,exercise);
    expect(readIndependentPractice(detail,{...first,title:'A different topic'})?.active).toBeNull();
    expect(readIndependentPractice(detail,{...first,included:false})).toBeNull();
    expect(readIndependentPractice({...detail,version:{...detail.version,id:'other'}},first)?.active).toBeNull();
  });
});
