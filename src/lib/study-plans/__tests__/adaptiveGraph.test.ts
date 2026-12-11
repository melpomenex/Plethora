import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlanPrerequisite, StudyPlanDetail, StudyPlanVersionNode } from '../../../types/learningPaths';
import { parseAdaptiveGraph } from '../../ai/tasks/definitions/adaptiveGraphTask';
import { adaptiveTargets, nextAdaptiveTarget, readAdaptiveMemory, saveAdaptiveMemory } from '../adaptiveLesson';
import { adaptivePrerequisites, changeAdaptiveLink, discoveryCandidates, loadAdaptiveLinks, type AdaptiveGraphLink } from '../graph/adaptation';
import { forgetLessonModelApprovals, hasLessonModelApproval, lessonModelApprovalKey, saveLessonModelApproval } from '../lessonModelApproval';
import type { StudyAiPreflight } from '../generation/types';

const node=(id:string,position:number) => ({nodeId:id,title:id,position,included:true,learningObjectives:[`Explain ${id}`],sourceRefIds:[]}) as StudyPlanVersionNode;
const quote = 'Gravity can be resolved into components parallel and perpendicular to the slope.';
const link = (from:string,to:string,sourceId:string|null=null):AdaptiveGraphLink=>({
  prerequisiteNodeId:from,dependentNodeId:to,rationale:'It is needed to understand the next application.',sourceId,quote:sourceId?quote:'',
});
const authored=(from:string,to:string):PlanPrerequisite=>({
  prerequisiteNodeId:from,dependentNodeId:to,rationale:null,support:'user',sourceRefIds:[],
});
const fixture=()=>({plan:{id:'PLAN',revision:1},version:{id:'V1',state:'published',knowledgeAuthority:{kind:'model-only'},
  nodes:[node('first',0),node('second',1),node('third',2),node('fourth',3)],prerequisites:[authored('first','second')]},
  sourceRefs:{}}) as unknown as StudyPlanDetail;

describe('adaptive graph overlay',()=>{
  beforeEach(()=>localStorage.clear());
  it('preserves authored edges and refuses duplicate, self, excluded, dangling and mixed-graph cycles',()=>{
    const detail=fixture();
    detail.version.nodes[3].included=false;
    expect(changeAdaptiveLink(detail,link('second','third'),true)).toBe(true);
    for(const bad of [link('first','second'),link('second','third'),link('third','first'),link('first','first'),
      link('fourth','third'),link('unknown','third')]) {
      expect(changeAdaptiveLink(detail,bad,true)).toBe(false);
    }
    expect(detail.version.prerequisites).toEqual([authored('first','second')]);
    expect(adaptivePrerequisites(detail)).toHaveLength(2);
    expect(changeAdaptiveLink(detail,link('second','third'),false)).toBe(true);
    expect(adaptivePrerequisites(detail)).toEqual(detail.version.prerequisites);
  });

  it('routes through the stored link and reuses an actual gap from a different lesson',()=>{
    const detail=fixture();
    const [first,second,third,fourth] = detail.version.nodes;
    saveAdaptiveMemory(detail,fourth,0,[second],{used:[],attempt:null,evidence:{
      second:{status:'gap',sourceId:null,quote:'',note:'Remediation needed'},
    }},'second');
    expect(adaptiveTargets(detail,third)).toEqual([third]);
    expect(changeAdaptiveLink(detail,link('second','third'),true)).toBe(true);
    const next=adaptiveTargets(detail,third);
    expect(next).toEqual([first,second]);
    expect(nextAdaptiveTarget(next,readAdaptiveMemory(detail,third,0))).toBe(second);
    const changed=structuredClone(detail);
    changed.plan.revision+=1;
    expect(loadAdaptiveLinks(changed)).toEqual([]);
    expect(adaptiveTargets(changed,changed.version.nodes[2])).toEqual([changed.version.nodes[2]]);
  });

  it('rejects stale and fabricated quotes and withholds candidate titles grounded outside approved docs',()=>{
    const detail=fixture();
    detail.version.knowledgeAuthority={kind:'library'} as StudyPlanDetail['version']['knowledgeAuthority'];
    const [,second,third,fourth]=detail.version.nodes;
    detail.sourceRefs={
      ref:{status:'current',ref:{documentId:'safe',excerpt:quote,revision:'r1',excerptSha256:'h1'}},
      restricted:{status:'current',ref:{documentId:'restricted',excerpt:quote,revision:'r9',excerptSha256:'h9'}},
    } as unknown as StudyPlanDetail['sourceRefs'];
    second.sourceRefIds=third.sourceRefIds=['ref'];
    fourth.sourceRefIds=['ref','restricted'];
    expect(discoveryCandidates(detail,third,new Set(['safe']),[])).toEqual([second]);
    expect(changeAdaptiveLink(detail,{...link('second','third','ref'),quote:'A different unverified excerpt.'},true)).toBe(false);
    expect(changeAdaptiveLink(detail,link('second','third','ref'),true)).toBe(true);
    detail.sourceRefs.ref.status='stale';
    expect(loadAdaptiveLinks(detail)).toEqual([]);
  });

  it('accepts only bounded structured proposals with literal quotes and valid candidates',()=>{
    const input={title:'Ramp',objective:'Explain acceleration',candidates:['Force'],excerpts:[quote],modelOnly:false};
    const proposal={candidate:0,source:0,quote,rationale:'The setup relies on splitting gravity into components.'};
    expect(parseAdaptiveGraph({links:[proposal,proposal]},input)).toEqual([proposal]);
    expect(parseAdaptiveGraph({links:[proposal,proposal,proposal,proposal]},input)).toBeNull();
    expect(parseAdaptiveGraph({links:[{...proposal,candidate:1}]},input)).toBeNull();
    expect(parseAdaptiveGraph({links:[{...proposal,quote:'A made up quote from this source.'}]},input)).toBeNull();
    expect(parseAdaptiveGraph({links:[{...proposal,source:-1,quote:''}]},input)).toBeNull();
    expect(parseAdaptiveGraph({links:[]},input)).toEqual([]);
  });
});

describe('approval scope and durable fallback',()=>{
  const model={provider:'OpenRouter',configId:'same-profile',id:'meta/muse-ember-1.1:free',endpointHash:'trusted-endpoint'};
  const preflight={model,billable:true,sendsSourceOffDevice:true,maximumModelCalls:2} as StudyAiPreflight;
  beforeEach(()=>{vi.restoreAllMocks();forgetLessonModelApprovals();});
  it('shares the unmodified lesson fingerprint across starting point and mixed review but not graph or a changed model',()=>{
    const tutoring=lessonModelApprovalKey(preflight)!;
    expect(saveLessonModelApproval(tutoring)).toBe(true);
    expect(hasLessonModelApproval(lessonModelApprovalKey({...preflight,documentIds:['other-allowed-document']})!)).toBe(true);
    expect(hasLessonModelApproval(lessonModelApprovalKey(preflight,'adaptive-graph-v1')!)).toBe(false);
    expect(hasLessonModelApproval(lessonModelApprovalKey({...preflight,model:{...preflight.model!,endpointHash:'new'}})!)).toBe(false);
    expect(hasLessonModelApproval(lessonModelApprovalKey({...preflight,model:{...preflight.model!,id:'different'}})!)).toBe(false);
    expect(lessonModelApprovalKey({...preflight,maximumModelCalls:3})).toBeNull();
  });
  it('reuses an in-session approval when persistent writes are refused and revokes it on request',()=>{
    vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('quota');});
    const tutoring=lessonModelApprovalKey(preflight)!;
    expect(saveLessonModelApproval(tutoring)).toBe(false);
    expect(hasLessonModelApproval(tutoring)).toBe(true);
    forgetLessonModelApprovals();
    expect(hasLessonModelApproval(tutoring)).toBe(false);
  });
});
