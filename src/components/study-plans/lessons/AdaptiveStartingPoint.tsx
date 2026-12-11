import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { StudyPlanDetail, StudyPlanVersionNode } from '../../../types/learningPaths';
import { ADAPTIVE_REASONING_LIMIT, adaptiveStudyReasoningTask, runAdaptiveStudyReasoning } from '../../../lib/ai/tasks/definitions/adaptiveStudyReasoningTask';
import { adaptiveStartingPointTask, hasExactVisualSource, runVisualLesson } from '../../../lib/ai/tasks/definitions/visualLessonTask';
import {
  adaptiveNextStep, adaptiveSources, adaptiveTargets, applyAdaptiveAnswer, isFreshExercise, MAX_REMEMBERED_PROMPTS,
  nextAdaptiveTarget, readAdaptiveMemory, saveAdaptiveMemory, withoutReasoning, type TutorMemory,
} from '../../../lib/study-plans/adaptiveLesson';
import { LESSON_GOAL_LIMIT, matchLessonGoal } from '../../../lib/study-plans/lessonReplanning';
import { recordLessonPractice } from '../../../lib/study-plans/delayedPractice';
import { prepareLessonHelp, verifyLessonHelpSources } from '../../../lib/study-plans/lessonHelp';
import { AIError } from '../../../lib/ai/errors';
import { usesLocalAdaptiveStream } from '../../../lib/study-plans/generation/preflight';
import { studyErrorMessage } from '../../../lib/study-plans/studyErrorMessage';
import { GenerationPrivacySummary } from '../GenerationPrivacySummary';
import { LessonIllustration } from './LessonIllustration';
import { hasAnyLessonModelApproval, forgetLessonModelApprovals, lessonModelApprovalKey } from '../../../lib/study-plans/lessonModelApproval';
import { loadAdaptiveLinks, graphQuoteMatches, type AdaptiveGraphLink } from '../../../lib/study-plans/graph/adaptation';
import { t, useI18n } from '../../../lib/i18n';
import { LessonReasoningTools, type LessonConfidence } from './LessonReasoningTools';
import { recordDemonstratedReasoning } from '../../../lib/study-plans/automaticReasoningCapture';
import { ReasoningMemoryCapture } from './ReasoningMemoryPanel';
import { LessonSideQuestions } from './LessonSideQuestions';
import { Button } from '../../md3/Button';

type Action = 'generate' | 'next' | 'revisit' | 'evaluate' | 'quick';
type Prepared = Awaited<ReturnType<typeof prepareLessonHelp>>;
function displayRoute(prepared:Prepared) {
  const p=prepared.preflight;
  return JSON.stringify([p.model,p.providerId,p.generationDestination,p.sendsSourceOffDevice,p.billable,p.maximumModelCalls,p.documentIds]);
}

type StartingPointProps = {
  detail:StudyPlanDetail; node:StudyPlanVersionNode; objective:number; onReturn:()=>void;
};

export function AdaptiveStartingPoint(props:StartingPointProps) {
  const { detail } = props;
  const scope = useMemo(()=>({ detail, links:loadAdaptiveLinks(detail) }),[detail]);
  const [verified,setVerified] = useState<{scope:typeof scope;links:AdaptiveGraphLink[]}|null>(null);
  const needsVerification=detail.version.knowledgeAuthority.kind==='library' && scope.links.length>0;
  useEffect(()=>{
    if(!needsVerification)return;
    let current=true;
    const refs = Object.fromEntries(scope.links.flatMap(link=>link.sourceId && detail.sourceRefs[link.sourceId]
      ? [[link.sourceId,detail.sourceRefs[link.sourceId]]] : []));
    void verifyLessonHelpSources(detail.version,refs).then(({refs,live})=>{
      if(!current)return;
      const available = new Set(live?.resolvedDocuments.filter(doc=>!doc.isAiExcluded).map(doc=>doc.documentId));
      setVerified({scope,links:scope.links.filter(link=>refs.some(ref=>ref.id===link.sourceId &&
        available.has(ref.documentId) && graphQuoteMatches(link.quote,ref.excerpt)))});
    }).catch(()=>{ if(current)setVerified({scope,links:[]}); });
    return ()=>{current=false;};
  },[scope,detail,needsVerification]);
  if(needsVerification&&verified?.scope!==scope)return <p role="status">{t('studyPlans.adaptiveGraph.verifying')}</p>;
  return <AdaptiveStartingPointCore {...props} personalLinks={needsVerification?verified!.links:scope.links}/>;
}

function AdaptiveStartingPointCore({detail,node,objective,onReturn,personalLinks}:StartingPointProps&{personalLinks:AdaptiveGraphLink[]}) {
  const { t } = useI18n();
  const formId=useId();
  const bridgeId=useId();
  const stepHeading=useRef<HTMLHeadingElement>(null);
  const reasoningInput=useRef<HTMLTextAreaElement>(null);
  const modelOnly=detail.version.knowledgeAuthority.kind==='model-only';
  const targets=useMemo(()=>adaptiveTargets(detail,node,personalLinks),[detail,node,personalLinks]);
  const [memory,M]=useState(()=>readAdaptiveMemory(detail,node,objective,targets));
  const [ready,R]=useState(!memory.attempt || modelOnly);
  const [pending,P]=useState(false), [err,E]=useState(''), [storageError,SE]=useState(false);
  const [consent,C]=useState<{ action:Action; prepared:Prepared }|null>(null);
  const [sessionOnly,setSessionOnly]=useState(false);
  const [savedApproval,setSavedApproval]=useState(hasAnyLessonModelApproval);
  const [workingModel,setWorkingModel]=useState('');
  const [transfer,T]=useState(false), [cost,B]=useState(false);
  const [choice,Q]=useState<number|null>(null), [reason,F]=useState('');
  const [goal,setGoal]=useState(''), [goalFocus,setGoalFocus]=useState<string|null>(null);
  const [bridgeChoice,setBridgeChoice]=useState<number|null>(null);
  const [captureReasoning,setCaptureReasoning]=useState<string|undefined>();
  const [confidence,setConfidence]=useState<LessonConfidence>();
  const [confidenceFeedback,setConfidenceFeedback]=useState<'gap'|'practice'|null>(null);
  const active=useRef<AbortController|null>(null);
  const initialAttempt=useRef(memory.attempt);
  useEffect(()=>()=>active.current?.abort(),[]);
  const attempt=memory.attempt;
  useEffect(()=>{
    if(attempt?.phase && ready) stepHeading.current?.focus();
  },[attempt?.phase,attempt?.target,ready]);
  const matches=useMemo(()=>matchLessonGoal(targets,goal),[targets,goal]);
  const focus=targets.find(n=>n.nodeId===goalFocus);
  const next=focus??nextAdaptiveTarget(targets,memory);
  const target=targets.find(n=>n.nodeId===attempt?.target);
  const recommendation = attempt?.phase==='review' ? adaptiveNextStep(targets,memory) : null;
  const question=attempt?.phase==='transfer'?attempt.exercise.transfer:attempt?.exercise.question;
  const candidate=next??target;

  function cancelCheck() {
    active.current?.abort();
    active.current=null;
    P(false);
    C(null);
    setWorkingModel('');
  }

  function store(nextMemory:TutorMemory, rememberTarget?:string){
    M(nextMemory);
    SE(!saveAdaptiveMemory(detail,node,objective,targets,nextMemory,rememberTarget));
  }
  useEffect(()=>{
    const saved=initialAttempt.current;
    if (!saved||modelOnly) return;
    let current=true;
    const savedTarget=targets.find(t=>t.nodeId===saved.target);
    void (async () => {
      if (!savedTarget) throw new Error('Prerequisite unavailable');
      const sources=adaptiveSources(detail,savedTarget);
      const {refs,live}=await verifyLessonHelpSources(detail.version,sources);
      if (!refs.some(r=>r.id===saved.sourceId && containsQuote(r.excerpt,saved.exercise.quote) &&
        live?.resolvedDocuments.some(d=>d.documentId===r.documentId && !d.isAiExcluded))) throw new Error('Source changed');
    })().then(()=>{
      if(current) R(true);
    }).catch(()=>{
      if(!current)return;
      M(previous=>({...previous,attempt:null,evidence:Object.create(null)}));
      E('The saved check could not be verified against its source. Generate a new check from current material.');
      R(true);
    });
    return()=>{current=false;};
  },[detail,targets,modelOnly]);

  async function checkBridge() {
    if(!attempt?.bridge||!target||bridgeChoice===null||active.current) return;
    const controller=new AbortController();
    active.current=controller;
    P(true);E('');
    try {
      const {refs,live}=await verifyLessonHelpSources(detail.version,adaptiveSources(detail,target));
      if(controller.signal.aborted)return;
      if(!refs.some(ref=>ref.id===attempt.sourceId && containsQuote(ref.excerpt,attempt.bridge!.quote) &&
        live?.resolvedDocuments.some(doc=>doc.documentId===ref.documentId&&!doc.isAiExcluded))) {
        throw new Error('The supporting passage changed.');
      }
      store({...memory,attempt:{...attempt,bridgeAnswer:bridgeChoice}});
    } catch {
      if(controller.signal.aborted)return;
      store({...memory,attempt:{...attempt,bridge:undefined,bridgeAnswer:undefined}});
      E(t('studyPlans.lessonReplanning.stale'));
    } finally {
      if(active.current===controller){active.current=null;P(false);}
    }
  }

  async function run(action:Action, confirmed=false) {
    if(active.current||!ready) return;
    const generating=action==='generate'||action==='next'||action==='revisit';
    const topic=action==='next' ? (recommendation && 'target' in recommendation ? recommendation.target : undefined)
      : action==='generate' ? next : target;
    const submitted=reason.trim();
    if(!topic|| (!generating && (!attempt||!question||choice===null))) return;
    if(action==='evaluate'&&!/[\p{L}\p{N}]/u.test(submitted))return;
    const controller=new AbortController();
    active.current=controller; P(true); E('');
    const sources=adaptiveSources(detail,topic);
    const grading=action==='evaluate';
    try {
      if (action==='quick' && attempt && question && choice!==null) {
        // A deterministic check does not resolve a model or transfer any data.
        if(!modelOnly){
          const {refs,live}=await verifyLessonHelpSources(detail.version,sources);
          if(!refs.some(ref=>ref.id===attempt.sourceId && containsQuote(ref.excerpt,attempt.exercise.quote) &&
            live?.resolvedDocuments.some(d=>d.documentId===ref.documentId && !d.isAiExcluded))){
            throw new Error('The supporting passage has changed. Reopen this lesson to refresh its sources.');
          }
        }
        if(controller.signal.aborted)return;
        const correct=choice===question.correct;
        saveAnswer(correct,withoutReasoning(correct), undefined);
        return;
      }
      const task=grading?adaptiveStudyReasoningTask:adaptiveStartingPointTask;
      const inspected=await prepareLessonHelp(detail.version,sources,undefined,task);
      if(controller.signal.aborted)return;
      let prepared=inspected;
      if(!inspected.preflight.featureAllowed){
        if(!confirmed || consent?.action!==action || displayRoute(consent.prepared)!==displayRoute(inspected)){
          C({action,prepared:inspected}); T(false); B(false); return;
        }
        prepared=await prepareLessonHelp(detail.version,sources,{route:inspected.route,transfer,cost,signal:controller.signal},task);
      }
      if(controller.signal.aborted)return;
      C(null);
      setSessionOnly(!prepared.approvalStored);
      setSavedApproval(hasAnyLessonModelApproval());
      if(!prepared.preflight.featureAllowed)throw new Error('The model request was not authorized.');
      const local = usesLocalAdaptiveStream(prepared.route);
      const requestOptions = {provider:prepared.route.provider,signal:controller.signal,
        ...(local ? {timeoutMs:240_000,maxOutputTokens:grading?800:1400} : {})};
      setWorkingModel(prepared.preflight.model?.name ?? '');
      if(generating){
        // Keep prompt and retry headroom on a small local context. Excerpt
        // order and offsets remain aligned with the verified source refs.
        const excerpts=prepared.excerpts.map(e=>e.slice(0,local?650:1600));
        const {output}=await runVisualLesson({ topic:topic.title, excerpts, modelOnly,
          context:{objective:topic.learningObjectives[topic.nodeId===node.nodeId?objective:0]},
          adaptive:{variation:Math.floor(Math.random()*1_000_000),revisit:Object.hasOwn(memory.evidence,topic.nodeId)} },
        requestOptions);
        if(controller.signal.aborted)return;
        const sourceId='insufficient' in output || modelOnly || !hasExactVisualSource(output,excerpts)
          ? null : prepared.sourceRefs[output.sourceIndex]?.id;
        if('insufficient' in output || !isFreshExercise(output,memory.used) ||
          (modelOnly?output.sourceIndex!==-1:!sourceId)){
          E('The model did not return two fresh, usable problems for this prerequisite. Try again or return to the lesson.'); return;
        }
        Q(null);F('');setBridgeChoice(null);setCaptureReasoning(undefined);setConfidence(undefined);setConfidenceFeedback(null);
        store({...memory,used:[...memory.used,output.question.prompt,output.transfer.prompt].slice(-MAX_REMEMBERED_PROMPTS),
          attempt:{target:topic.nodeId,exercise:output,phase:'predict',note:'',sourceId:sourceId??null,needsRepair:memory.evidence[topic.nodeId]?.status==='gap'}},topic.nodeId);
      }else if(attempt&&question&&choice!==null){
        // Reverify that the exact supporting excerpt is still in the freshly authorized scope.
        if(!modelOnly&&!prepared.sourceRefs.some(ref=>ref.id===attempt.sourceId && containsQuote(ref.excerpt.slice(0,4000),attempt.exercise.quote))){
          throw new Error('The supporting passage has changed. Reopen this lesson to refresh its sources.');
        }
        const {output}=await runAdaptiveStudyReasoning({ topic:topic.title, excerpt:attempt.exercise.quote,
          question, choice, reasoning:submitted, transfer:attempt.phase==='transfer',modelOnly,
          otherPrompt:attempt.phase==='transfer'?attempt.exercise.question.prompt:attempt.exercise.transfer.prompt },
        requestOptions);
        if(controller.signal.aborted)return;
        saveAnswer(choice===question.correct,output.verdict,output);
      }
    }catch(error){
      if(!controller.signal.aborted) E(adaptiveErrorMessage(error,grading));
    }finally{if(active.current===controller){active.current=null;if(!controller.signal.aborted){P(false);setWorkingModel('');}}}

    function saveAnswer(correct:boolean,verdict:Parameters<typeof applyAdaptiveAnswer>[2],
      evaluated:Awaited<ReturnType<typeof runAdaptiveStudyReasoning>>['output']|undefined){
      if (!attempt||!question||!topic)return;
      const note=evaluated?.feedback??(correct?'Your choice was correct. A choice alone does not show the reasoning.':'This answer suggests the prerequisite needs another look.');
      const result=applyAdaptiveAnswer(attempt,correct,verdict,note,evaluated?.visual,evaluated?.bridge);
      setBridgeChoice(null);
      setConfidenceFeedback(confidence!==undefined&&confidence>=0.9&&result.evidence.status==='gap'?'gap'
        : confidence!==undefined&&confidence<=0.5&&result.evidence.status==='demonstrated'?'practice':null);
      setConfidence(undefined);
      setCaptureReasoning(result.evidence.status==='demonstrated'?evaluated?.reasoningQuote:undefined);
      if (attempt.phase==='transfer' && result.evidence.status==='demonstrated' && evaluated?.reasoningQuote) {
        void recordDemonstratedReasoning(detail,topic,topic.nodeId===node.nodeId?objective:0,{
          verdict:'supported',sourceId:attempt.sourceId,quote:attempt.exercise.quote,evidence:evaluated.reasoningQuote,answer:submitted,
        });
      }
      store({...memory,attempt:result.attempt,evidence:{...memory.evidence,[topic.nodeId]:result.evidence}},topic.nodeId);
      if(!recordLessonPractice(detail,topic,result.evidence.status,[attempt.exercise.question.prompt,attempt.exercise.transfer.prompt])) {
        SE(true);
      }
      Q(null);F('');
    }
  }

  const asking=attempt?.phase==='predict'||attempt?.phase==='transfer';
  const evidence=target&&memory.evidence[target.nodeId];
  const bridge=attempt?.bridge;
  const bridgePanel=bridge && attempt && (attempt.phase==='teach'||attempt.phase==='review') ? (
    <section aria-label={t('studyPlans.lessonReplanning.bridge')} className="min-w-0 space-y-2 rounded-xl border border-border p-3 [overflow-wrap:anywhere]">
      <h4 className="font-semibold">{t('studyPlans.lessonReplanning.bridge')}: {bridge.concept}</h4>
      <p>{t('studyPlans.lessonReplanning.bridgeScope')}</p>
      <p>{bridge.explanation}</p>
      <details><summary>{t('studyPlans.lessonReplanning.source')}</summary><blockquote>{bridge.quote}</blockquote></details>
      {attempt.bridgeAnswer===undefined ? (
        <fieldset disabled={pending||!!consent} className="min-w-0 space-y-2">
          <legend className="max-w-full [overflow-wrap:anywhere]">{bridge.question.prompt}</legend>
          {bridge.question.options.map((option,i)=><label className="flex min-h-11 items-center gap-2 rounded border border-border px-2 py-1.5" key={option}>
            <input className="shrink-0" type="radio" name={bridgeId} checked={bridgeChoice===i} onChange={()=>setBridgeChoice(i)}/>
            <span className="min-w-0 [overflow-wrap:anywhere]">{option}</span>
          </label>)}
          <div className="flex flex-wrap gap-2">
            <Button variant="tonal" size="sm" className="min-h-11 max-w-full whitespace-normal" disabled={bridgeChoice===null}
              onClick={()=>void checkBridge()}>{t('studyPlans.lessonReplanning.checkBridge')}</Button>
            <Button variant="text" size="sm" className="min-h-11 max-w-full whitespace-normal" onClick={()=>{
              setBridgeChoice(null);store({...memory,attempt:{...attempt,bridge:undefined}});
            }}>{t('studyPlans.lessonReplanning.skipBridge')}</Button>
          </div>
        </fieldset>
      ) : <p role="status"><strong>{t(attempt.bridgeAnswer===bridge.question.correct
        ?'studyPlans.lessonReplanning.bridgeCorrect':'studyPlans.lessonReplanning.bridgeIncorrect')}</strong> {bridge.question.feedback}</p>}
    </section>
  ) : null;
  return <div className="min-w-0 space-y-3 break-words">
    {modelOnly&&<p className="text-muted-foreground">AI knowledge only · this check is not verified against a source.</p>}
    {!ready&&<p role="status">Checking the saved source…</p>}
    {err&&<p role="alert">{err}</p>}
    {sessionOnly&&<p role="status">{t('studyPlans.adaptiveGraph.sessionOnly')}</p>}
    {storageError&&<p role="status">This device could not save the check. It may not resume after reopening.</p>}
    {ready&&(!attempt||attempt.phase==='review')&&<div className="space-y-2">
      {attempt?.phase==='review'&&<section aria-label="Transfer result" className="space-y-2">
        <h3 ref={stepHeading} tabIndex={-1} className="font-semibold">{evidence?.status==='demonstrated'?'Understanding demonstrated in this problem':'Keep this prerequisite in practice'}</h3>
        <p>{attempt.note}</p><p>{attempt.exercise.transfer.feedback}</p>
        {bridgePanel}
        {target&&evidence?.status==='demonstrated'&&attempt.sourceId&&attempt.exercise.quote&&
          <ReasoningMemoryCapture detail={detail} node={target} objectiveIndex={target.nodeId===node.nodeId?objective:0}
            sourceId={attempt.sourceId} quote={attempt.exercise.quote}
            initialClaim={attempt.note} initialReasoning={captureReasoning}/>}
      </section>}
      {recommendation && !consent && <div className="space-y-2">
        <p>{recommendation.kind==='practice' ? 'Try a fresh problem on the same idea before building on it.'
          : recommendation.kind==='check-next' ? <>Next prerequisite: <strong>{recommendation.target.title}</strong></>
          : 'Go back to the original lesson and apply what you just practiced.'}</p>
        <Button variant="filled" size="sm" className="min-h-11 w-full sm:w-auto" disabled={pending}
          onClick={()=>recommendation.kind==='continue'?onReturn():void run('next')}>
          {recommendation.kind==='continue'?'Continue to the lesson'
            : recommendation.kind==='check-next'?'Check next prerequisite'
            : recommendation.target.nodeId===node.nodeId?'Practice this idea':'Practice this prerequisite'}
        </Button>
      </div>}
      {!attempt && targets.length>1 && !consent && <details className="min-w-0 rounded-lg border border-border p-3 [overflow-wrap:anywhere]">
        <summary className="min-h-11 cursor-pointer font-medium">{t('studyPlans.lessonReplanning.goal')}</summary>
        <p>{t('studyPlans.lessonReplanning.goalScope')}</p>
        <label className="block space-y-1">
          <span>{t('studyPlans.lessonReplanning.goalLabel')}</span>
          <input className="block min-h-11 w-full min-w-0 rounded border border-border bg-background p-2 text-base"
            type="text" maxLength={LESSON_GOAL_LIMIT} value={goal}
            disabled={pending} onChange={event=>{setGoal(event.target.value);setGoalFocus(null);}} />
        </label>
        {goal.trim()&&matchList()}
        {focus&&<p role="status">{t('studyPlans.lessonReplanning.nextFocus',{title:focus.title})}</p>}
      </details>}
      {!attempt && (candidate ? <div>
        <p>{memory.evidence[candidate.nodeId]?.status==='gap'?'Revisit a gap':candidate.nodeId===node.nodeId?'Check this topic':'Check a prerequisite'}: <strong>{candidate.title}</strong></p>
        {!consent&&<Button variant="tonal" size="sm" className="min-h-11 w-full sm:w-auto" disabled={pending}
          onClick={()=>void run('generate')}>{memory.used.length?'Generate a fresh check':'Generate starting-point check'}</Button>}
      </div> : <p>No current source supports a diagnostic for this lesson. You can still keep studying.</p>)}
    </div>}
    {ready&&asking&&attempt&&question&&<form className="min-w-0 space-y-3" onSubmit={e=>{
      e.preventDefault(); void run(/[\p{L}\p{N}]/u.test(reason)?'evaluate':'quick');
    }}>
      <p className="text-xs text-muted-foreground">{attempt.phase==='predict'?'1 of 3 · Predict':'3 of 3 · Apply'}</p>
      <h3 ref={stepHeading} tabIndex={-1} className="font-semibold">{attempt.phase==='predict'?'Make a prediction':'Try a new problem on your own'}</h3>
      <fieldset disabled={pending||!!consent} className="min-w-0 space-y-2">
        <legend className="max-w-full break-words">{question.prompt}</legend>
        {attempt.phase==='predict'&&attempt.exercise.visual&&<LessonIllustration visual={attempt.exercise.visual}/>}
        {question.options.map((option,i)=><label className="flex min-h-11 cursor-pointer items-center gap-2 rounded border border-border px-2 py-1.5" key={option}>
          <input className="shrink-0" type="radio" name={formId} checked={choice===i} onChange={()=>Q(i)}/><span className="min-w-0 break-words">{option}</span></label>)}
        <label className="block space-y-1">
          <span>Why? (optional)</span>
          <textarea className="block w-full rounded border border-border bg-background p-2 text-base sm:text-sm" rows={2} value={reason}
            ref={reasoningInput} maxLength={ADAPTIVE_REASONING_LIMIT} onChange={e=>F(e.target.value)}/>
        </label>
      </fieldset>
      <LessonReasoningTools text={reason} setText={F} inputRef={reasoningInput}
        resetKey={JSON.stringify([attempt.target,attempt.phase,question.prompt])} active={!pending&&!consent}
        requireOnDevice={!modelOnly} maxLength={ADAPTIVE_REASONING_LIMIT}
        confidence={confidence} onConfidence={setConfidence}/>
      {!consent&&<div className="flex flex-wrap gap-2">
        <button type="submit" className="min-h-11 w-full rounded bg-primary px-3 py-2 sm:w-auto text-primary-foreground disabled:opacity-50"
          disabled={pending||choice===null}>{attempt.phase==='transfer'?'Check transfer answer':'Check prediction'}</button>
        {reason.trim()&&<Button variant="text" size="sm" disabled={pending||choice===null} onClick={()=>void run('quick')}>Check choice only</Button>}
      </div>}
    </form>}
    {ready&&attempt?.phase==='teach'&&<section className="space-y-2" aria-label="Prerequisite explanation">
      <p className="text-xs text-muted-foreground">2 of 3 · Explain</p>
      <h3 ref={stepHeading} tabIndex={-1} className="font-semibold">{attempt.needsRepair?'Let’s work through the missing idea':'Why this works'}</h3>
      <p>{attempt.note}</p><p>{attempt.exercise.question.feedback}</p>
      {(attempt.repairVisual??attempt.exercise.hints.find(h=>h.visual)?.visual??attempt.exercise.visual) && <LessonIllustration
        visual={(attempt.repairVisual??attempt.exercise.hints.find(h=>h.visual)?.visual??attempt.exercise.visual)!}/>}
      {attempt.exercise.quote&&<details><summary>Supporting source: {attempt.sourceId&&detail.sourceRefs[attempt.sourceId]?.ref.documentTitle||'linked passage'}</summary><blockquote>{attempt.exercise.quote}</blockquote></details>}
      {bridgePanel}
      <Button variant="filled" size="sm" className="min-h-11 w-full sm:w-auto" disabled={pending||!!consent}
        onClick={()=>{setBridgeChoice(null);store({...memory,attempt:{...attempt,phase:'transfer',bridge:undefined,bridgeAnswer:undefined}});}}>Try a variation</Button>
    </section>}
    {ready&&confidenceFeedback&&<div className="space-y-1">
      <p className="text-sm text-muted-foreground" role="status">
        {t('studyPlans.lessonReplanning.confidence.'+confidenceFeedback)}
      </p>
      {confidenceFeedback==='practice'&&attempt?.phase==='review'&&!consent&&
        <Button variant="tonal" size="sm" className="min-h-11 max-w-full whitespace-normal" disabled={pending}
          onClick={()=>void run('revisit')}>{t('studyPlans.lessonReplanning.confidence.tryAnother')}</Button>}
    </div>}
    {ready&&attempt&&question&&target&&<LessonSideQuestions detail={detail} node={target}
      sessionId={JSON.stringify(['adaptive',node.nodeId,objective])}
      stepId={JSON.stringify([attempt.target,attempt.phase,attempt.exercise.question.prompt,bridge?.question.prompt??null])}
      context={asking?question.prompt: bridge&&attempt.bridgeAnswer===undefined?bridge.question.prompt
        : [attempt.note,attempt.phase==='review'?attempt.exercise.transfer.feedback:attempt.exercise.question.feedback,
          bridge&&attempt.bridgeAnswer!==undefined?bridge.question.feedback:''].filter(Boolean).join('\n')}
      hintOnly={asking||Boolean(bridge&&attempt.bridgeAnswer===undefined)}/>}
    {consent&&<div className="space-y-2">
      <GenerationPrivacySummary rememberLessonModel={!!lessonModelApprovalKey(consent.prepared.preflight)} preflight={consent.prepared.preflight} purpose={consent.action==='evaluate'?'passage-reasoning':'lesson'}
        cloudDisclosureAccepted={transfer} onCloudDisclosureChange={T}
        costConsentAccepted={cost} onCostConsentChange={B} disabled={pending}/>
      {(consent.action==='generate'||consent.action==='next'||consent.action==='revisit') && <p>Prior questions and saved reasoning notes stay on this device.</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="filled" size="sm" disabled={pending||(consent.prepared.preflight.sendsSourceOffDevice&&!transfer)||
          (consent.prepared.preflight.billable&&!cost)} onClick={()=>void run(consent.action,true)}>Continue with this model</Button>
        <Button variant="text" size="sm" disabled={pending} onClick={()=>C(null)}>Cancel model request</Button>
      </div>
    </div>}
    {pending&&<div className="flex flex-wrap items-center gap-2">
      <p role="status">{workingModel? `Waiting for ${workingModel}…` : 'Preparing the check…'}</p>
      <Button variant="text" size="sm" onClick={cancelCheck}>Cancel check</Button>
    </div>}
    {recommendation?.kind!=='continue' && <Button variant="text" size="sm" className="min-h-11" onClick={onReturn}>
      {recommendation ? 'Continue without another check' : 'Keep studying'}
    </Button>}
    {savedApproval && <Button variant="text" size="sm" disabled={pending || !!consent} onClick={()=>{
      setSavedApproval(false);
      setSessionOnly(false);
      if(!forgetLessonModelApprovals()) E("Approval won’t be reused this session, but could not be removed from storage.");
    }}>Forget saved lesson model approvals</Button>}
  </div>;
  function matchList() {
    if(!matches.length)return <p role="status">{t('studyPlans.lessonReplanning.noMatch')}</p>;
    return <ul className="space-y-1">{matches.map(match=><li key={match.nodeId}>
      <Button variant="text" size="sm" className="min-h-11 max-w-full whitespace-normal text-left" disabled={pending}
        aria-pressed={goalFocus===match.nodeId}
        onClick={()=>setGoalFocus(match.nodeId===goalFocus?null:match.nodeId)}>{match.title}</Button>
    </li>)}</ul>;
  }
}
function containsQuote(excerpt:string,quote:string) {
  return quote.length>=16 && excerpt.replace(/\s+/g,' ').includes(quote.replace(/\s+/g,' '));
}

function adaptiveErrorMessage(error: unknown, grading: boolean) {
  if (error instanceof AIError) {
    const failure = error.completion?.terminalFailureKind;
    if (error.code === 'timeout' || failure === 'timeout') return 'The model did not finish in time. If a local model is busy, wait for it to finish or try another configured model.';
    if (error.category === 'InputTooLarge') return 'This check does not fit the model’s context or output settings. Try a model with a larger context or output limit.';
    if (failure === 'output-limit' || failure === 'reasoning-only') return 'The model ran out of output before it finished the check. Try a larger output limit or another model.';
    if (error.category === 'InvalidStructuredOutput') return 'The model sent a reply Plethora could not turn into a check. Try again or use another configured model.';
    if (error.category === 'SafetyBlocked') return 'The model declined this request. You can keep studying without this check.';
    return 'The model could not complete the check. Check the configured provider’s connection and try again.';
  }
  return studyErrorMessage(error,grading
    ? 'Could not check your reasoning. You can still check the selected answer without sending it.'
    : 'Could not open this check. Verify your model and sources, or return to the lesson.');
}
