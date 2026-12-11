import { beforeEach, describe, expect, it } from 'vitest';
import type { StudyPlanDetail, StudyPlanVersionNode } from '../../../types/learningPaths';
import { lessonSideTask, parseLessonSideAnswer, type LessonSideInput } from '../../ai/tasks/definitions/lessonSideTask';
import { lessonSideThreadId, readLessonSideThread, saveLessonSideThread, sideHistoryForModel } from '../lessonSideThread';

const node={nodeId:'force',title:'Force',sourceRefIds:[] as string[]} as StudyPlanVersionNode;
const plan={plan:{id:'physics',revision:1},version:{id:'v1',state:'draft',knowledgeAuthority:{kind:'library'}},sourceRefs:{}} as unknown as StudyPlanDetail;
const quote='The net component along the slope determines acceleration.';
const exchange={question:'How should I start?',reply:'Try splitting gravity into components.',quote,sourceTitle:'Physics notes'};
const input:LessonSideInput={context:'What happens on a smooth tilted ramp?',question:'Could you give a nudge?',excerpts:[quote],
  history:[],sourceBacked:true,hintOnly:true};

describe('step-specific lesson side questions',()=>{
  beforeEach(()=>localStorage.clear());
  it('restores on the same step but not a different phase, session or material revision',()=>{
    const id=lessonSideThreadId(plan,node,'lesson','predict-1');
    expect(saveLessonSideThread(id,[exchange])).toBe(true);
    expect(readLessonSideThread(id)).toEqual([exchange]);
    for(const [d,session,step] of [
      [plan,'lesson','apply-1'],[plan,'other','predict-1'],[{...plan,plan:{...plan.plan,revision:2}},'lesson','predict-1'],
    ] as const)expect(readLessonSideThread(lessonSideThreadId(d,node,session,step))).toEqual([]);
    expect(saveLessonSideThread(id,[])).toBe(true);
    expect(readLessonSideThread(id)).toEqual([]);
  });
  it('includes only two bounded side exchanges and does not attach their source quotes',()=>{
    const history=sideHistoryForModel([exchange,{...exchange,question:'x'.repeat(700)},exchange]);
    expect(history).toHaveLength(2);
    expect(history[0].question).toHaveLength(400);
    expect(history[0]).not.toHaveProperty('quote');
  });
  it('instructs an unanswered-step hint and accepts only an exact allowed citation or insufficient evidence',()=>{
    expect(lessonSideTask.buildInput(input).text).toContain('never the solution');
    expect(parseLessonSideAnswer({reply:exchange.reply,source:0,quote},input)).toEqual({reply:exchange.reply,source:0,quote});
    expect(parseLessonSideAnswer({reply:exchange.reply,source:1,quote},input)).toBeNull();
    expect(parseLessonSideAnswer({reply:exchange.reply,source:0,quote:'Unverified fabricated quote.'},input)).toBeNull();
    expect(parseLessonSideAnswer({insufficient:true},input)).toEqual({insufficient:true});
    expect(parseLessonSideAnswer({reply:exchange.reply,source:-1,quote:''},{...input,sourceBacked:false})).not.toBeNull();
  });
});
