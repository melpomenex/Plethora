import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudyPlanDetail, StudyPlanVersionNode } from '../../../types/learningPaths';
import type { StudySourceRefV1, StudySourceScopeV1 } from '../../../types/studySource';
import { validateReasoningBridge } from '../../ai/tasks/definitions/reasoningBridgeTask';
import { recordDemonstratedReasoning } from '../automaticReasoningCapture';
import { prepareReasoningBridge } from '../reasoningBridge';
import { forgetReasoning, readReasoningRecords, reasoningCandidates, saveReasoning, setReasoningReuse,
  setCapturePreference, capturePreference, removeCapturedReasoning, revokeCapturedCrossPlanReuse, projectReasoningGraph } from '../reasoningMemory';
import { performStudyAiPreflight, validatePreflightUnchanged, type StudyPreflightResult } from '../generation/preflight';
import { verifyLessonHelpSources } from '../lessonHelp';
import { runTask } from '../../ai/tasks/runTask';

vi.mock('../../ai/tasks/runTask',()=>({runTask:vi.fn()}));
vi.mock('../../../components/study-plans/results/AttemptSourceAction',()=>({AttemptSourceAction:()=>null}));
vi.mock('../lessonHelp',()=>({verifyLessonHelpSources:vi.fn()}));
vi.mock('../generation/preflight',()=>({performStudyAiPreflight:vi.fn(),validatePreflightUnchanged:vi.fn()}));

const earlierQuote='The normal force is perpendicular to the contact surface.';
const nextQuote='When a block rests on an incline gravity has a downslope component.';
const objective='Explain the acceleration of a block on an incline';
const ref = (id:string, documentId:string, excerpt:string, extractId?:string): StudySourceRefV1 => ({
  schemaVersion:1,id,documentId,excerpt,revision:'r1',revisionKind:'content-hash',
  excerptSha256:'fixture:'+id,documentTitle:'Mechanics',sourceType:'pdf',capturedAt:'2026-12-11',extractId,
});
const prior=ref('old','mechanics',earlierQuote);
const current=ref('new','mechanics',nextQuote);
const oldNode={nodeId:'n1',title:'Normal force',included:true,learningObjectives:['Explain the normal force'],sourceRefIds:['old']} as StudyPlanVersionNode;
const laterNode={nodeId:'n2',title:'Inclines',included:true,learningObjectives:[objective],sourceRefIds:['new']} as StudyPlanVersionNode;

function fixture(id='course1') {
  const scope:StudySourceScopeV1 = {
    schemaVersion:1,selected:{documentIds:['mechanics'],extractIds:[],collectionIds:[],tagIds:[]},
    resolvedDocuments:[{documentId:'mechanics',title:'Mechanics',sourceType:'pdf',revision:'r1',
      revisionKind:'content-hash',extractIds:[],isAiExcluded:false,isLocalOnly:false}],
    frozenAt:'2026-12-11',indexCompleteness:'complete',limitations:[],
  };
  const detail = {
    plan:{id},version:{id:'v1',nodes:[oldNode,laterNode],knowledgeAuthority:{kind:'library'},prerequisites:[],sourceScope:scope},
    sourceRefs:{old:{ref:prior,status:'current',navigation:'unavailable'},new:{ref:current,status:'current',navigation:'unavailable'}},
  } as unknown as StudyPlanDetail;
  return {detail,scope};
}
const note={claim:'The normal force cannot oppose a tangential force.',premises:['Resolve the forces in axes normal and parallel to the plane.'],allowOtherPlans:false};
const seed = (f=fixture(),allowOtherPlans=false) => {
  expect(saveReasoning(f.detail,oldNode,0,prior,f.scope,{...note,allowOtherPlans},earlierQuote)).toBe(true);
  return readReasoningRecords()[0];
};
const mockRoute = (allowed=true) => ({
  preflight:{providerId:'openrouter',generationDestination:{sendsOffDevice:true,billable:true},sendsSourceOffDevice:true,
    billable:true,maximumModelCalls:2,featureAllowed:allowed},
  route:{provider:{id:'openrouter'}},
}) as unknown as StudyPreflightResult;
beforeEach(()=>{
  localStorage.clear();vi.clearAllMocks();
  vi.mocked(verifyLessonHelpSources).mockImplementation(async (version,sources)=>({
    refs:Object.values(sources).map(row=>row.ref), live:version.sourceScope,
  }));
  vi.mocked(performStudyAiPreflight).mockImplementation(async input=>{
    if (input.documents.some(doc=>doc.isAiExcluded||doc.isLocalOnly)) throw new Error('private route blocked');
    return mockRoute(!input.inspectOnly);
  });
});

describe('reasoning memory',()=>{
  it('saves a claim, premises, original lesson and an exact source quote only after a valid explicit save',()=>{
    const {detail,scope}=fixture();
    expect(readReasoningRecords()).toEqual([]);
    expect(saveReasoning(detail,oldNode,0,prior,scope,note,'invented supporting quote')).toBe(false);
    expect(saveReasoning(detail,oldNode,0,prior,scope,{...note,premises:[]},earlierQuote)).toBe(false);
    expect(saveReasoning(detail,oldNode,0,prior,scope,note,earlierQuote)).toBe(true);
    const rows=readReasoningRecords();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({...note,originPlanId:'course1',originVersionId:'v1',originTopicId:'n1',
      source:{documentId:'mechanics',revision:'r1',quote:earlierQuote,localOnly:false}});
    expect(reasoningCandidates(detail,laterNode,rows).map(row=>row.record.claim)).toEqual([note.claim]);
    expect(performStudyAiPreflight).not.toHaveBeenCalled();
  });

  it('requires cross-plan opt-in and allows deletion or immediate revocation',()=>{
    const record=seed();
    const target=fixture('course2');
    expect(reasoningCandidates(target.detail,laterNode,readReasoningRecords())).toHaveLength(0);
    expect(setReasoningReuse(record.id,true)).toBe(true);
    expect(reasoningCandidates(target.detail,laterNode,readReasoningRecords())).toHaveLength(1);
    expect(setReasoningReuse(record.id,false)).toBe(true);
    expect(reasoningCandidates(target.detail,laterNode,readReasoningRecords())).toHaveLength(0);
    expect(forgetReasoning(record.id)).toBe(true);
    expect(readReasoningRecords()).toHaveLength(0);
  });

  it('requires a current matching anchor, including when another extract from the same book exists',()=>{
    const f=fixture(); seed(f,true);
    const target=fixture('course2');
    target.detail.sourceRefs.old={...target.detail.sourceRefs.old,ref:{...prior,extractId:'different-extract'}};
    expect(reasoningCandidates(target.detail,laterNode,readReasoningRecords())).toHaveLength(0);
    f.scope.resolvedDocuments[0].revision='r2';
    expect(reasoningCandidates(f.detail,laterNode,readReasoningRecords())).toHaveLength(0);
  });
});

describe('reasoning connection',()=>{
  it('previews the exact narrow payload and does not reuse ordinary tutoring approval',async()=>{
    const old=fixture();
    const record=seed(old,true);
    const f=fixture('later course');
    const prepared=await prepareReasoningBridge(f.detail,laterNode,0,record.id);
    expect(prepared.payload).toEqual({claim:note.claim,premises:note.premises,priorQuote:earlierQuote,
      topic:'Inclines',objective,currentPassage:nextQuote});
    expect(Object.keys(prepared.payload)).not.toContain('originPlanId');
    expect(prepared.preflight.featureAllowed).toBe(false);
    expect(performStudyAiPreflight).toHaveBeenCalledOnce();
    expect(performStudyAiPreflight).toHaveBeenLastCalledWith(expect.objectContaining({inspectOnly:true,plannedModelSteps:1}));
    const result=await prepareReasoningBridge(f.detail,laterNode,0,record.id,{prepared,transfer:true,cost:true});
    expect(result.preflight.featureAllowed).toBe(true);
    expect(performStudyAiPreflight).toHaveBeenLastCalledWith(expect.objectContaining({cloudDisclosureAccepted:true,costConsentAccepted:true}));
  });

  it('rechecks live privacy on confirmation, and will not release a revoked note or local-only source',async()=>{
    const record=seed(fixture(),true);
    const f=fixture('course2');
    const prepared=await prepareReasoningBridge(f.detail,laterNode,0,record.id);
    const consent={prepared,transfer:true,cost:true};
    f.scope.resolvedDocuments[0].isLocalOnly=true;
    await expect(prepareReasoningBridge(f.detail,laterNode,0,record.id,consent)).rejects.toThrow('private route blocked');
    f.scope.resolvedDocuments[0].isLocalOnly=false;
    setReasoningReuse(record.id,false);
    await expect(prepareReasoningBridge(f.detail,laterNode,0,record.id,consent)).rejects.toThrow('source_changed');
  });

  it('only accepts an exact current quote and never mistakes the stored note for source evidence',async()=>{
    const f=fixture();const record=seed(f);
    const {payload}=await prepareReasoningBridge(f.detail,laterNode,0,record.id);
    expect(validateReasoningBridge({connection:'It relates.',tryNext:'How?',quote:earlierQuote},payload)).toBeNull();
    expect(validateReasoningBridge({connection:'It relates.',tryNext:'How?',quote:nextQuote},payload)).not.toBeNull();
    expect(validateReasoningBridge({insufficient:true},payload)).toEqual({insufficient:true});
  });
});

describe('lesson reasoning controls',()=>{
  it('lets the learner opt in after transfer and explicitly prepare a note in a later lesson only dispatching after approval',async()=>{
    const { createElement:h } = await import('react');
    const { render,screen,fireEvent,waitFor,cleanup,within } = await import('@testing-library/react');
    const { ReasoningMemoryCapture,ReasoningMemoryPanel } = await import('../../../components/study-plans/lessons/ReasoningMemoryPanel');
    const f=fixture();
    try {
      const capture=render(h(ReasoningMemoryCapture,{detail:f.detail,node:oldNode,objectiveIndex:0,sourceId:'old',
        quote:earlierQuote,initialClaim:note.claim}));
      expect(readReasoningRecords()).toHaveLength(0);
      fireEvent.click(screen.getByText('Save what you learned'));
      fireEvent.change(screen.getByLabelText('Reasoning steps (one per line)'),{target:{value:note.premises.join('\n')}});
      fireEvent.click(screen.getByText('Save reasoning on this device'));
      await waitFor(()=>expect(readReasoningRecords()).toHaveLength(1));
      capture.unmount();

      render(h(ReasoningMemoryPanel,{detail:f.detail,node:laterNode,objectiveIndex:0}));
      expect(screen.queryByText(note.claim)).toBeNull();
      fireEvent.click(screen.getByText('Reasoning from earlier lessons'));
      expect(await screen.findByRole('heading',{name:note.claim})).toBeTruthy();
      fireEvent.click(screen.getByText('Reasoning graph',{exact:true}));
      fireEvent.click(screen.getByRole('button',{name:new RegExp(note.claim.replace(/\.$/,''))}));
      expect(screen.getByRole('region',{name:'Graph idea and evidence'})).toBeTruthy();
      fireEvent.click(screen.getByRole('button',{name:'View evidence 1'}));
      expect(document.activeElement?.tagName).toBe('ARTICLE');
      expect(performStudyAiPreflight).not.toHaveBeenCalled();
      fireEvent.click(screen.getByText('Connect to this lesson'));
      expect(await screen.findByRole('region',{name:'Approve reasoning connection'})).toBeTruthy();
      expect((screen.getByRole('button',{name:'Generate connection'}) as HTMLButtonElement).disabled).toBe(true);
      expect(performStudyAiPreflight).toHaveBeenCalledOnce();
      expect(performStudyAiPreflight).toHaveBeenLastCalledWith(expect.objectContaining({inspectOnly:true}));
      expect(runTask).not.toHaveBeenCalled();
      vi.mocked(runTask).mockResolvedValue({output:{connection:'Normal and parallel components have different effects.',
        tryNext:'Which component points along the incline?',quote:nextQuote}} as Awaited<ReturnType<typeof runTask>>);
      const disclosure=screen.getByRole('region',{name:'Approve reasoning connection'});
      for(const checkbox of within(disclosure).getAllByRole('checkbox')) fireEvent.click(checkbox);
      fireEvent.click(within(disclosure).getByRole('button',{name:'Generate connection'}));
      expect(await screen.findByText('Which component points along the incline?')).toBeTruthy();
      expect(runTask).toHaveBeenCalledOnce();
      expect(runTask).toHaveBeenCalledWith(expect.objectContaining({id:'study-reasoning-bridge'}),
        expect.objectContaining({claim:note.claim,premises:note.premises,priorQuote:earlierQuote,currentPassage:nextQuote}),
        expect.objectContaining({provider:expect.objectContaining({id:'openrouter'})}));
    } finally { cleanup(); }
  });
});


describe('automatic, local reasoning graph',()=>{
  const evidence='The component parallel to the plane is not canceled.';
  const demonstration={verdict:'supported' as const,sourceId:'old',quote:earlierQuote,evidence,
    answer:'Here is the reasoning. '+evidence+' This unrelated sentence must not be saved.'};
  it('defaults to off and retains only a literal supported part after separate opt-in',async()=>{
    const f=fixture();
    expect(await recordDemonstratedReasoning(f.detail,oldNode,0,demonstration)).toBe(false);
    expect(verifyLessonHelpSources).not.toHaveBeenCalled();
    expect(setCapturePreference(f.detail.plan.id,{enabled:true,otherPlans:false})).toBe(true);
    expect(await recordDemonstratedReasoning(f.detail,oldNode,0,{...demonstration,verdict:'gap'})).toBe(false);
    expect(await recordDemonstratedReasoning(f.detail,oldNode,0,{...demonstration,evidence:'Invented by the grader.'})).toBe(false);
    expect(await recordDemonstratedReasoning(f.detail,oldNode,0,demonstration)).toBe(true);
    expect(await recordDemonstratedReasoning(f.detail,oldNode,0,demonstration)).toBe(true);
    expect(readReasoningRecords()).toHaveLength(1);
    expect(readReasoningRecords()[0]).toMatchObject({claim:earlierQuote,premises:[evidence],
      allowOtherPlans:false,method:'automatic'});
    expect(JSON.stringify(readReasoningRecords())).not.toContain('unrelated');
    expect(performStudyAiPreflight).not.toHaveBeenCalled();
    expect(runTask).not.toHaveBeenCalled();
  });

  it('checks revocation while awaiting sources, and avoids writing excluded or stale notes',async()=>{
    const f=fixture();
    setCapturePreference(f.detail.plan.id,{enabled:true,otherPlans:false});
    vi.mocked(verifyLessonHelpSources).mockImplementationOnce(async (version,sources)=>{
      setCapturePreference(f.detail.plan.id,{enabled:false,otherPlans:false});
      return {refs:Object.values(sources).map(row=>row.ref),live:version.sourceScope};
    });
    expect(await recordDemonstratedReasoning(f.detail,oldNode,0,demonstration)).toBe(false);
    setCapturePreference(f.detail.plan.id,{enabled:true,otherPlans:false});
    f.scope.resolvedDocuments[0].isAiExcluded=true;
    expect(await recordDemonstratedReasoning(f.detail,oldNode,0,demonstration)).toBe(false);
    f.scope.resolvedDocuments[0].isAiExcluded=false;
    f.scope.resolvedDocuments[0].revision='r2';
    expect(await recordDemonstratedReasoning(f.detail,oldNode,0,demonstration)).toBe(false);
    expect(readReasoningRecords()).toEqual([]);
  });

  it('requires a separate plan reuse grant and preserves manual notes after deleting automatic entries',async()=>{
    const f=fixture();seed(f,true);
    const other=fixture('other course');
    setCapturePreference(f.detail.plan.id,{enabled:true,otherPlans:true});
    await recordDemonstratedReasoning(f.detail,oldNode,0,demonstration);
    expect(reasoningCandidates(other.detail,laterNode,readReasoningRecords())).toHaveLength(2);
    setCapturePreference(f.detail.plan.id,{enabled:true,otherPlans:false});
    expect(reasoningCandidates(other.detail,laterNode,readReasoningRecords())).toHaveLength(1);
    revokeCapturedCrossPlanReuse(f.detail.plan.id);
    setCapturePreference(f.detail.plan.id,{enabled:true,otherPlans:true});
    expect(reasoningCandidates(other.detail,laterNode,readReasoningRecords())).toHaveLength(1);
    expect(removeCapturedReasoning(f.detail.plan.id)).toBe(true);
    expect(capturePreference(f.detail.plan.id).enabled).toBe(true);
    expect(readReasoningRecords()).toHaveLength(1);
    expect(readReasoningRecords()[0].claim).toBe(note.claim);
  });

  it('merges exact text and repeated edge evidence without inventing semantic links or cycles',()=>{
    const graph=projectReasoningGraph([
      {id:'1',premises:['One premise','One premise'],claim:'Common proposition'},
      {id:'2',premises:['   One premise  '],claim:'Common proposition'},
      {id:'3',premises:['Common proposition'],claim:'A conclusion'},
      {id:'4',premises:['A conclusion'],claim:'One premise'},
      {id:'5',premises:['Different wording'],claim:'A conclusion'},
    ]);
    expect(graph.nodes.map(node=>node.text)).toEqual(['Common proposition','One premise','A conclusion','Different wording']);
    expect(graph.edges.map(edge=>[edge.from,edge.to,[...edge.evidence]])).toEqual([
      ['One premise','Common proposition',['1','2']],
      ['Common proposition','A conclusion',['3']],
      ['Different wording','A conclusion',['5']],
    ]);
  });
});
