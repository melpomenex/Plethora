import { describe, expect, it } from 'vitest';
import type { StudyPlanVersionNode } from '../../../types/learningPaths';
import { parseAdaptiveReasoning } from '../../ai/tasks/definitions/adaptiveStudyReasoningTask';
import { applyAdaptiveAnswer, type TutorAttempt } from '../adaptiveLesson';
import { LESSON_GOAL_LIMIT, matchLessonGoal, parseLessonConceptBridge } from '../lessonReplanning';

const excerpt='The normal force balances the perpendicular component of gravity. The parallel component remains.';
const bridge={
  concept:'Force perpendicular to a surface', quote:'The normal force balances the perpendicular component of gravity.',
  explanation:'The push from a surface acts perpendicular to it.',
  question:{prompt:'On a level table, which way does the surface push?',options:['Up','Down','Sideways'],correct:0,feedback:'The contact force points away from the surface.'},
};
const question={prompt:'Predict the result on the ramp.',options:['One','Two','Three'],correct:0,feedback:'The principle applies.'};
const transfer={...question,prompt:'Apply the rule to a sled on a bank.'};

describe('lesson-local replanning',()=>{
  it('accepts a single well-formed bridge only with a literal quote and a distinct short exercise',()=>{
    expect(parseLessonConceptBridge(bridge,excerpt,[question.prompt,transfer.prompt])).toEqual(bridge);
    expect(parseLessonConceptBridge({...bridge,quote:'A superficially similar passage.'},excerpt,[])).toBeUndefined();
    expect(parseLessonConceptBridge({...bridge,question:{...bridge.question,prompt:transfer.prompt.toLowerCase()+'!'}},excerpt,[transfer.prompt])).toBeUndefined();
    expect(parseLessonConceptBridge({...bridge,question:{...bridge.question,options:['x','X!','z']}},excerpt,[])).toBeUndefined();
    expect(parseLessonConceptBridge({...bridge,explanation:'X'.repeat(341)},excerpt,[])).toBeUndefined();
    expect(parseLessonConceptBridge({...bridge,concept:'<iframe>'},excerpt,[])).toBeUndefined();
  });
  it('does not let a malformed optional bridge break the base judgment or release unverified bridges',()=>{
    const input={topic:'Forces',excerpt,question,choice:0,reasoning:'Gravity has no components.',transfer:false,modelOnly:false,otherPrompt:transfer.prompt};
    const result={verdict:'gap',reasoningQuote:'Gravity has no components.',feedback:'Consider the component in each direction.',bridge};
    expect(parseAdaptiveReasoning(result,input)?.bridge).toEqual(bridge);
    expect(parseAdaptiveReasoning(result,{...input,modelOnly:true})).toMatchObject({verdict:'gap',bridge:undefined});
    expect(parseAdaptiveReasoning({...result,bridge:{...bridge,quote:'This quote was hallucinated.'}},input)).toMatchObject({verdict:'gap',bridge:undefined});
    expect(parseAdaptiveReasoning({...result,verdict:'supported'},input)).toMatchObject({verdict:'supported',bridge:undefined});
  });
  it('keeps a bridge as an extra step and judges independent transfer separately',()=>{
    const attempt:TutorAttempt={target:'force',exercise:{title:'Force',question,transfer,hints:[{text:'Check the slope'}],
      sourceIndex:0,quote:excerpt}, phase:'predict',note:'',sourceId:'verified',needsRepair:false};
    const gap=applyAdaptiveAnswer(attempt,true,'gap','Wrong reason',undefined,bridge);
    expect(gap.evidence.status).toBe('gap');
    expect(gap.attempt).toMatchObject({phase:'teach',bridge});
    const afterBridge={...gap.attempt,bridgeAnswer:bridge.question.correct,phase:'transfer' as const};
    expect(applyAdaptiveAnswer(afterBridge,true,'unclear','Guess').evidence.status).toBe('gap');
    expect(applyAdaptiveAnswer(afterBridge,true,'supported','Applied the principle to a novel case')).toMatchObject({
      evidence:{status:'demonstrated'},attempt:{phase:'review',bridge:undefined,bridgeAnswer:undefined},
    });
  });
  it('only previews bounded matches from eligible nodes without mutating order or retaining the original input',()=>{
    const asNode=(nodeId:string,title:string,learningObjectives:string[])=>({nodeId,title,learningObjectives}) as StudyPlanVersionNode;
    const nodes=[asNode('gravity','Direction of gravity',[]),asNode('normal','Normal force',['Resolve perpendicular components']),
      asNode('other','Slope angle',['Apply the normal relation']),asNode('cjk','法線力',[])];
    expect(matchLessonGoal(nodes,'Please help me understand NORMAL force').map(node=>node.nodeId)).toEqual(['normal','other']);
    expect(matchLessonGoal(nodes,'Explain perpendicular components').map(node=>node.nodeId)).toEqual(['normal']);
    expect(matchLessonGoal(nodes,'法線力を理解したい').map(node=>node.nodeId)).toEqual(['cjk']);
    expect(matchLessonGoal(nodes,'Help me understand the other unrelated topic')).toEqual([]);
    expect(matchLessonGoal(nodes,'x'.repeat(LESSON_GOAL_LIMIT)+' normal force')).toEqual([]);
    expect(nodes[0].nodeId).toBe('gravity');
  });
});
