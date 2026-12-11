import { beforeEach, describe, expect, it } from 'vitest';
import { adaptiveNextStep, adaptiveTargets, applyAdaptiveAnswer, assessTransfer, isFreshExercise, nextAdaptiveTarget, readAdaptiveMemory, saveAdaptiveMemory,
  type TutorAttempt, type TutorMemory } from '../adaptiveLesson';
import { parseAdaptiveReasoning } from '../../ai/tasks/definitions/adaptiveStudyReasoningTask';
import type { StudyPlanDetail, StudyPlanVersionNode } from '../../../types/learningPaths';
const node = (id:string, position:number) => ({nodeId:id, title:id, position,included:true,learningObjectives:['Explain the idea'],sourceRefIds:[]}) as StudyPlanVersionNode;
const first=node('first',0), second=node('second',1), lesson=node('lesson',2), other=node('other',3);
const detail={plan:{id:'adaptive-test',revision:1},version:{id:'v',state:'published', knowledgeAuthority:{kind:'model-only'},
  nodes:[first,second,lesson,other], prerequisites:[
    {prerequisiteNodeId:'first',dependentNodeId:'lesson',support:'user'},
    {prerequisiteNodeId:'second',dependentNodeId:'lesson',support:'confirmed-concept-link'},
    {prerequisiteNodeId:'first',dependentNodeId:'other',support:'user'},
    {prerequisiteNodeId:'other',dependentNodeId:'lesson',support:'unsupported'},
  ]},sourceRefs:{}} as unknown as StudyPlanDetail;
const question={prompt:'Predict the result.',options:['One','Two','Three'],correct:0,feedback:'The principle applies.'};
const exercise={title:'Lesson',question,transfer:{...question,prompt:'Apply it to a different scenario.'},sourceIndex:-1,quote:'',hints:[{text:'Think about the idea.'}]};
const attempt:TutorAttempt={target:'first',exercise,phase:'predict',sourceId:null,note:'',needsRepair:false};
const memory=():TutorMemory=>({evidence:{},used:[],attempt:null});

describe('adaptive Study Plans',()=>{
  beforeEach(()=>localStorage.clear());
  it('uses declared supported prerequisites and places gaps ahead of unchecked targets',()=>{
    const targets=adaptiveTargets(detail,lesson);
    expect(targets.map(t=>t.nodeId)).toEqual(['first','second']);
    const m=memory();
    expect(nextAdaptiveTarget(targets,m)).toBe(first);
    m.evidence.second={status:'gap',note:'',sourceId:null,quote:''};
    expect(nextAdaptiveTarget(targets,m)).toBe(second);
  });
  it('checks a supported prerequisite chain in dependency order and ignores cycles and unlinked topics',()=>{
    const chain=structuredClone(detail);
    chain.version.prerequisites=[
      {prerequisiteNodeId:'second',dependentNodeId:'lesson',support:'user',rationale:null,sourceRefIds:[]},
      {prerequisiteNodeId:'first',dependentNodeId:'second',support:'user',rationale:null,sourceRefIds:[]},
      {prerequisiteNodeId:'lesson',dependentNodeId:'first',support:'user',rationale:null,sourceRefIds:[]},
    ];
    expect(adaptiveTargets(chain,lesson).map(t=>t.nodeId)).toEqual(['first','second']);
  });
  it('recommends the same unresolved idea, another prerequisite, then the original lesson',()=>{
    const m={...memory(),attempt:{...attempt,phase:'review' as const}};
    const evidence={note:'',quote:'',sourceId:null};
    m.evidence.first={...evidence,status:'needs-check'};
    m.evidence.second={...evidence,status:'gap'};
    expect(adaptiveNextStep([first,second],m)).toEqual({kind:'practice',target:first});
    m.evidence.first={...evidence,status:'demonstrated'};
    expect(adaptiveNextStep([first,second],m)).toEqual({kind:'check-next',target:second});
    m.evidence.second={...evidence,status:'demonstrated'};
    expect(adaptiveNextStep([first,second],m)).toEqual({kind:'continue'});
  });
  it('distinguishes a correct guess from demonstrated independent reasoning',()=>{
    const diagnosed=applyAdaptiveAnswer(attempt,true,'gap','Misconception detected');
    expect(diagnosed.attempt).toMatchObject({phase:'teach',needsRepair:true});
    expect(diagnosed.evidence.status).toBe('gap');
    expect(applyAdaptiveAnswer({...attempt,needsRepair:true},true,'unclear','Correct guess').evidence.status).toBe('gap');
    const transfer={...diagnosed.attempt,phase:'transfer' as const};
    expect(applyAdaptiveAnswer(transfer,true,'unclear','Correct choice').evidence.status).toBe('gap');
    expect(applyAdaptiveAnswer(transfer,true,'supported','Sound reasoning').evidence.status).toBe('demonstrated');
    expect(assessTransfer(false,'supported',false)).toBe('gap');
  });
  it('remembers a gap across related lessons but isolates active exercises and versions',()=>{
    const result=applyAdaptiveAnswer(attempt,true,'gap','Missing principle');
    const initial={evidence:{first:result.evidence},used:[question.prompt],attempt:result.attempt};
    expect(saveAdaptiveMemory(detail,lesson,0,adaptiveTargets(detail,lesson),initial,'first')).toBe(true);
    expect(readAdaptiveMemory(detail,lesson,0).attempt?.phase).toBe('teach');
    const next=readAdaptiveMemory(detail,other,0);
    expect(next.evidence.first.status).toBe('gap');
    expect(next.attempt).toBeNull();
    expect(isFreshExercise(exercise,next.used)).toBe(false);
    const revised={...detail,plan:{...detail.plan,revision:2}};
    expect(Object.keys(readAdaptiveMemory(revised,lesson,0).evidence)).toEqual([]);
  });
  it('rejects duplicate questions even when punctuation or casing changes',()=>{
    expect(isFreshExercise(exercise,['PREDICT the result!'])).toBe(false);
    expect(isFreshExercise({...exercise,transfer:{...question,prompt:'predict the result!'}},[])).toBe(false);
    expect(isFreshExercise(exercise,['How does it work?'])).toBe(true);
  });
  it('invalidates a source-backed exercise when its referenced material changes',()=>{
    const quote='Only the parallel component remains.';
    const libraryLesson={...lesson,sourceRefIds:['ref']};
    const library={...detail,version:{...detail.version,nodes:[libraryLesson],prerequisites:[],knowledgeAuthority:{kind:'library'}},
      sourceRefs:{ref:{status:'current',ref:{excerpt:quote,revision:'r1',excerptSha256:'h1'}}}} as unknown as StudyPlanDetail;
    const initial={...memory(),attempt:{...attempt,target:'lesson',sourceId:'ref',exercise:{...exercise,sourceIndex:0,quote}}};
    expect(saveAdaptiveMemory(library,libraryLesson,0,adaptiveTargets(library,libraryLesson),initial)).toBe(true);
    expect(readAdaptiveMemory(library,libraryLesson,0).attempt?.sourceId).toBe('ref');
    const changed=structuredClone(library);
    changed.sourceRefs.ref.ref.revision='r2';
    expect(readAdaptiveMemory(changed,libraryLesson,0).attempt).toBeNull();
  });
  it('requires an actual quote and rejects support for an objectively wrong choice',()=>{
    const input={topic:'Forces',excerpt:'',question,choice:0,reasoning:'I picked this without using the rule.',transfer:false,modelOnly:true};
    const row={verdict:'supported',reasoningQuote:'without using the rule',feedback:'This is not enough.'};
    expect(parseAdaptiveReasoning(row,{...input,choice:1})).toBeNull();
    expect(parseAdaptiveReasoning({...row,reasoningQuote:'a fabricated sentence'},input)).toBeNull();
    expect(parseAdaptiveReasoning({...row,verdict:'unclear'},input)?.verdict).toBe('unclear');
  });
});
