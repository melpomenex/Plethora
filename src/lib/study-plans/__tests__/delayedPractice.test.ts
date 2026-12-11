import { beforeEach, describe, expect, it } from 'vitest';
import type { StudyPlanDetail, StudyPlanVersionNode } from '../../../types/learningPaths';
import {
  completeDelayedPractice, deferDelayedPractice, duePractice, isUncuedFreshRecall, PRACTICE_DAY,
  practiceScope, readActiveRecall, readPractice, recordLessonPractice, saveActiveRecall,
} from '../delayedPractice';
import { parseRecallGrade } from '../../ai/tasks/definitions/delayedRecallTask';

const a={nodeId:'a',title:'Normal force',conceptLabel:'Force components',learningObjectives:['Explain a change in direction'],sourceRefIds:[],included:true} as StudyPlanVersionNode;
const b={...a,nodeId:'b',title:'Gravity',conceptLabel:'Weight'};
const plan={plan:{id:'retention-test'},version:{id:'rev1',state:'published',nodes:[a,b],knowledgeAuthority:{kind:'model-only'}},sourceRefs:{}} as unknown as StudyPlanDetail;
const now=2_000_000_000_000;
const question={prompt:'A cart coasts down a smooth ramp. In what direction will its velocity change, and why?',expected:'Acceleration points down the ramp, along the net force.',sourceIndex:-1,quote:''};
const active={topicId:a.nodeId,scope:practiceScope(plan,a)!,sourceId:null,question};

describe('delayed mixed Study Plan practice',()=>{
  beforeEach(()=>localStorage.clear());
  it('schedules unique ideas, keeps the earliest deadline, and only exposes them when due',()=>{
    expect(recordLessonPractice(plan,a,'gap',['Previous practice question'],now)).toBe(true);
    recordLessonPractice(plan,a,'demonstrated',[],now+9);
    recordLessonPractice(plan,b,'demonstrated',[],now);
    const rows=readPractice(plan);
    expect(duePractice(rows,now+PRACTICE_DAY-1)).toEqual([]);
    expect(duePractice(rows,now+PRACTICE_DAY).map(x=>x.topicId)).toEqual(['a']);
    expect(duePractice(rows,now+3*PRACTICE_DAY).map(x=>x.topicId)).toEqual(['a','b']);
  });
  it('resumes exactly one saved problem and spaces supported recall but resets a subsequent gap',()=>{
    recordLessonPractice(plan,a,'gap',[],now);
    const due=now+PRACTICE_DAY;
    expect(saveActiveRecall(plan,active)).toBe(true);
    expect(readActiveRecall(plan,due)).toEqual(active);
    expect(completeDelayedPractice(plan,active,true,due)).toBe(due+3*PRACTICE_DAY);
    expect(readActiveRecall(plan,due)).toBeNull();
    expect(completeDelayedPractice(plan,active,true,due)).toBeNull();
    const next=due+3*PRACTICE_DAY;
    saveActiveRecall(plan,active);
    expect(completeDelayedPractice(plan,active,false,next)).toBe(next+PRACTICE_DAY);
    expect(readPractice(plan)[0].streak).toBe(0);
  });
  it('defers a blocked problem without changing its streak, and lets the next idea surface',()=>{
    recordLessonPractice(plan,a,'gap',[],now);
    recordLessonPractice(plan,b,'gap',[],now);
    const at=now+PRACTICE_DAY;
    const due=duePractice(readPractice(plan),at);
    expect(saveActiveRecall(plan,active)).toBe(true);
    expect(deferDelayedPractice(plan,due[0],at)).toBe(true);
    expect(readActiveRecall(plan,at)).toBeNull();
    expect(duePractice(readPractice(plan),at).map(row=>row.topicId)).toEqual(['b']);
    expect(readPractice(plan).find(row=>row.topicId==='a')).toMatchObject({streak:0,dueAt:at+PRACTICE_DAY});
  });
  it('does not carry evidence through changed objectives or version or replace a live schedule during migration',()=>{
    recordLessonPractice(plan,a,'gap',[],now);
    recordLessonPractice(plan,a,'gap',[],now+3,true);
    expect(readPractice(plan)[0].dueAt).toBe(now+PRACTICE_DAY);
    const revised={...plan,version:{...plan.version,nodes:[{...a,learningObjectives:['Different principle']},b]}};
    expect(readPractice(revised)).toEqual([]);
    expect(readPractice({...plan,version:{...plan.version,id:'rev2'}})).toEqual([]);
  });
  it('rejects verbatim cues and repeats and does not accept fabricated reasoning evidence',()=>{
    expect(isUncuedFreshRecall(question,[a.title,a.conceptLabel],[])).toBe(true);
    expect(isUncuedFreshRecall({...question,prompt:'How do FORCE components explain the cart?'},[a.conceptLabel],[])).toBe(false);
    expect(isUncuedFreshRecall({...question,prompt:'请用牛顿第二定律解释运动。'},['牛顿第二定律'],[])).toBe(false);
    expect(isUncuedFreshRecall(question,[],[question.prompt.toUpperCase()])).toBe(false);
    const answer='The net force points down the ramp. The perpendicular forces are balanced.';
    expect(parseRecallGrade({verdict:'supported',evidenceIndex:5,feedback:'Good.'},answer)).toBeNull();
    expect(parseRecallGrade({verdict:'supported',evidenceIndex:1,feedback:'You noticed why the force remains along the ramp.'},answer)).toMatchObject({verdict:'supported',reasoningQuote:'The perpendicular forces are balanced.'});
  });
});
