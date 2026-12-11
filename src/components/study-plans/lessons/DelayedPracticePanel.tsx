import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { StudyPlanDetail, StudyPlanVersionNode } from '../../../types/learningPaths';
import { runTask } from '../../../lib/ai/tasks/runTask';
import { delayedRecallGradeTask, delayedRecallTask, type RecallGrade } from '../../../lib/ai/tasks/definitions/delayedRecallTask';
import { AIError } from '../../../lib/ai/errors';
import {
  completeDelayedPractice, deferDelayedPractice, duePractice, isUncuedFreshRecall, PRACTICE_ANSWER_LIMIT, PRACTICE_CHANGED, practiceScope,
  readActiveRecall, readPractice, saveActiveRecall, type StoredRecall,
} from '../../../lib/study-plans/delayedPractice';
import { adaptiveSources, seedDelayedPracticeFromLessons } from '../../../lib/study-plans/adaptiveLesson';
import { prepareLessonHelp, verifyLessonHelpSources } from '../../../lib/study-plans/lessonHelp';
import { lessonModelApprovalKey } from '../../../lib/study-plans/lessonModelApproval';
import { usesLocalAdaptiveStream } from '../../../lib/study-plans/generation/preflight';
import { studyErrorMessage } from '../../../lib/study-plans/studyErrorMessage';
import { Button } from '../../md3/Button';
import { useDialogFocus } from '../../md3/Dialog';
import { useI18n } from '../../../lib/i18n';
import { GenerationPrivacySummary } from '../GenerationPrivacySummary';
import { readIndependentPractice, saveIndependentPractice, finishIndependentPractice, sameIndependentExercise } from '../../../lib/study-plans/independentPractice';
import { LessonReasoningTools, type LessonConfidence } from './LessonReasoningTools';
import { LessonSideQuestions } from './LessonSideQuestions';
import { recordDemonstratedReasoning } from '../../../lib/study-plans/automaticReasoningCapture';
import { ReasoningMemoryCapture, ReasoningMemoryPanel } from './ReasoningMemoryPanel';

type Prepared=Awaited<ReturnType<typeof prepareLessonHelp>>;
type Step='question'|'answer';
const routeIdentity = ({preflight:p}:Prepared) => JSON.stringify([
  p.providerId,p.model,p.generationDestination,p.maximumModelCalls,p.documentIds,
]);
const containsQuote=(excerpt:string,quote:string)=>quote.length>=16&&excerpt.replace(/\s+/g,' ').includes(quote.replace(/\s+/g,' '));

export function DelayedPracticePanel({detail}:{detail:StudyPlanDetail}) {
  const {t,locale}=useI18n();
  const [open,setOpen]=useState(false);
  const [,refresh]=useState(0);
  useEffect(()=>{
    seedDelayedPracticeFromLessons(detail);
    const sync=()=>refresh(n=>n+1);
    sync();
    window.addEventListener(PRACTICE_CHANGED,sync);
    window.addEventListener('storage',sync);
    window.addEventListener('focus',sync);
    const timer=setInterval(sync,60_000);
    return ()=>{window.removeEventListener(PRACTICE_CHANGED,sync);window.removeEventListener('storage',sync);
      window.removeEventListener('focus',sync);clearInterval(timer);};
  },[detail]);
  const rows=readPractice(detail);
  const due=duePractice(rows);
  if(!rows.length&&!open)return null;
  const resume=readActiveRecall(detail);
  const next=rows.reduce((at,item)=>Math.min(at,item.dueAt),Infinity);
  return <section className="min-w-0 space-y-2 rounded-xl border border-border bg-surface-container-low p-4" aria-label={t('studyPlans.recall.queue')}>
    <h2 className="text-sm font-semibold">{t('studyPlans.recall.title')}</h2>
    <p className="text-sm">{due.length
      ? t(due.length===1?'studyPlans.recall.dueOne':'studyPlans.recall.dueMany',{count:due.length})
      : Number.isFinite(next)?t('studyPlans.recall.later',{date:new Date(next).toLocaleDateString(locale)}):t('studyPlans.recall.none')}</p>
    {due.length>0&&<Button variant="filled" size="sm" className="min-h-11" onClick={()=>setOpen(true)}>
      {t(resume?'studyPlans.recall.resume':'studyPlans.recall.start')}</Button>}
    {open&&<DelayedPracticeDialog key={detail.version.id} detail={detail} onClose={()=>setOpen(false)}/>}
  </section>;
}

export function IndependentPracticeDialog({detail,topic,onClose}:{
  detail:StudyPlanDetail; topic:StudyPlanVersionNode; onClose:()=>void;
}) {
  return <DelayedPracticeDialog detail={detail} selectedTopic={topic} onClose={onClose} />;
}

function DelayedPracticeDialog({detail,selectedTopic,onClose}:{
  detail:StudyPlanDetail; selectedTopic?:StudyPlanVersionNode; onClose:()=>void;
}) {
  const {t,locale}=useI18n();
  const heading=useId();
  const independent=!!selectedTopic;
  const title=t(independent?'studyPlans.independent.title':'studyPlans.recall.title');
  const focus=useDialogFocus(true,onClose,undefined,{priority:110});
  const modelOnly=detail.version.knowledgeAuthority.kind==='model-only';
  const [recall,R]=useState<StoredRecall|null>(()=>selectedTopic
    ? readIndependentPractice(detail,selectedTopic)?.active??null : readActiveRecall(detail));
  const [ready,setReady]=useState(false);
  const [answer,A]=useState('');
  const [confidence,setConfidence]=useState<LessonConfidence>(undefined);
  const answerField=useRef<HTMLTextAreaElement>(null);
  const [,refreshDialog]=useState(0);
  const [error,E]=useState('');
  const [pending,P]=useState(false);
  const [sessionOnly,setSessionOnly]=useState(false);
  const [consent,C]=useState<{step:Step;prepared:Prepared}|null>(null);
  const [transfer,T]=useState(false),[cost,B]=useState(false);
  const [feedback,F]=useState<{
    result:RecallGrade; next:number|null; topic:string; criteria:string; support:string; sourceId:string|null; confidence:LessonConfidence; problem:string;
  }|null>(null);
  const controller=useRef<AbortController|null>(null);
  const advance=useRef<HTMLHeadingElement>(null);
  const initialRecall=useRef(recall);
  useEffect(()=>()=>controller.current?.abort(),[]);
  useEffect(()=>{
    const saved=initialRecall.current;
    if(!saved||modelOnly){setReady(true);return;}
    let current=true;
    void (async()=>{
      const node=detail.version.nodes.find(n=>n.nodeId===saved.topicId);
      if(!node)throw new Error('Topic changed');
      const {refs,live}=await verifyLessonHelpSources(detail.version,adaptiveSources(detail,node));
      if(!refs.some(ref=>ref.id===saved.sourceId&&containsQuote(ref.excerpt,saved.question.quote)&&
        live?.resolvedDocuments.some(doc=>doc.documentId===ref.documentId&&!doc.isAiExcluded)))throw new Error('Source changed');
    })().catch(()=>{
      if(current){
        R(null);
        if(selectedTopic)finishIndependentPractice(detail,selectedTopic,saved);
        else saveActiveRecall(detail,null);
        E(t('studyPlans.recall.sourceChanged'));
      }
    }).finally(()=>{if(current)setReady(true);});
    return()=>{current=false;};
  },[detail,modelOnly,selectedTopic,t]);
  useEffect(()=>{if(ready && (recall||feedback))advance.current?.focus();},[ready,recall,feedback]);

  function cancel(){
    controller.current?.abort();
    controller.current=null;P(false);C(null);
  }
  async function run(step:Step,confirmed=false) {
    if(controller.current||!ready)return;
    const rows=readPractice(detail);
    const due=duePractice(rows);
    const saved=step==='answer'?recall:null;
    const item=saved?due.find(row=>row.topicId===saved.topicId&&row.scope===saved.scope):due[0];
    const topic=selectedTopic??detail.version.nodes.find(n=>n.nodeId===item?.topicId);
    const scope=selectedTopic?practiceScope(detail,selectedTopic):item?.scope;
    const stored=selectedTopic&&readIndependentPractice(detail,selectedTopic);
    const written=answer.trim();
    if(!scope||!topic||(step==='answer'&&(!saved||!/[\p{L}\p{N}]/u.test(written))))return;
    if(stored && (step==='answer'
      ? !sameIndependentExercise(stored.active,saved) : !!stored.active)){
      E(t('studyPlans.independent.stateChanged'));return;
    }
    const call=new AbortController();
    controller.current=call;P(true);E('');
    try {
      const task=step==='question'?delayedRecallTask:delayedRecallGradeTask;
      const sources=adaptiveSources(detail,topic);
      const inspected=await prepareLessonHelp(detail.version,sources,undefined,task);
      if(call.signal.aborted)return;
      let prepared=inspected;
      if(!inspected.preflight.featureAllowed){
        if(!confirmed||consent?.step!==step||routeIdentity(consent.prepared)!==routeIdentity(inspected)){
          T(false);B(false);C({step,prepared:inspected});return;
        }
        prepared=await prepareLessonHelp(detail.version,sources,{route:inspected.route,transfer,cost,signal:call.signal},task);
      }
      if(call.signal.aborted||!prepared.preflight.featureAllowed)return;
      setSessionOnly(!prepared.approvalStored);
      C(null);
      const local=usesLocalAdaptiveStream(prepared.route);
      const options={provider:prepared.route.provider,signal:call.signal,
        ...(local?{timeoutMs:240_000,maxOutputTokens:step==='question'?950:750}:{})};
      if(step==='question'){
        const excerpts=prepared.excerpts.map(e=>e.slice(0,local?650:1600));
        const cueTerms=[topic.title,topic.conceptLabel??''];
        const seenPrompts=[...(stored?stored.prompts:[]),...rows.flatMap(r=>r.prompts)];
        const {output}=await runTask(delayedRecallTask,{topic:topic.title,objective:topic.learningObjectives[0]??'',excerpts,modelOnly,
          variation:Math.floor(Math.random()*1_000_000),cueTerms,seenPrompts},options);
        if(call.signal.aborted)return;
        if('insufficient' in output||!isUncuedFreshRecall(output,cueTerms,seenPrompts)){
          E(t('studyPlans.recall.notFresh'));return;
        }
        const source=modelOnly?null:prepared.sourceRefs[output.sourceIndex];
        if(modelOnly?output.sourceIndex!==-1:(!source||!containsQuote(excerpts[output.sourceIndex]??'',output.quote))){
          E(t('studyPlans.recall.sourceChanged'));return;
        }
        const current={topicId:topic.nodeId,scope,sourceId:source?.id??null,question:output};
        if(!(selectedTopic?saveIndependentPractice(detail,selectedTopic,current):saveActiveRecall(detail,current))){
          E(t(independent?'studyPlans.independent.saveError':'studyPlans.recall.saveError'));return;
        }
        R(current);A('');F(null);setConfidence(undefined);
      } else if(saved) {
        if(!modelOnly&&!prepared.sourceRefs.some(ref=>ref.id===saved.sourceId&&containsQuote(ref.excerpt,saved.question.quote))){
          E(t('studyPlans.recall.blocked'));return;
        }
        const {output}=await runTask(delayedRecallGradeTask,{topic:topic.title,question:saved.question,answer:written,modelOnly},options);
        if(call.signal.aborted)return;
        const next=selectedTopic?null:completeDelayedPractice(detail,saved,output.verdict==='supported');
        if (selectedTopic && output.verdict==='supported') {
          void recordDemonstratedReasoning(detail,topic,0,{
            verdict:output.verdict,sourceId:saved.sourceId,quote:saved.question.quote,evidence:output.reasoningQuote,answer:written,
          });
        }
        if(selectedTopic?!finishIndependentPractice(detail,selectedTopic,saved):next===null){
          E(t(independent?'studyPlans.independent.saveError':'studyPlans.recall.saveError'));return;
        }
        F({result:output,next,topic:topic.title,criteria:saved.question.expected,support:saved.question.quote,
          sourceId:saved.sourceId,confidence,problem:saved.question.prompt});R(null);A('');
        setConfidence(undefined);
      }
    } catch(e) {
      if(!call.signal.aborted){
        C(null);
        const fallback=e instanceof AIError&&e.code==='timeout'?t(independent?'studyPlans.independent.timeout':'studyPlans.recall.timeout'):
          e instanceof AIError&&e.category==='InvalidStructuredOutput'?t('studyPlans.recall.notFresh'):
          t(independent?'studyPlans.independent.requestError':'studyPlans.recall.requestError');
        E(studyErrorMessage(e,fallback));
      }
    } finally {
      if(controller.current===call){controller.current=null;P(false);}
    }
  }

  const due=duePractice(readPractice(detail));
  function defer(){
    const item=recall ? due.find(row=>row.topicId===recall.topicId&&row.scope===recall.scope) : due[0];
    if(!item||!deferDelayedPractice(detail,item)){E(t('studyPlans.recall.saveError'));return;}
    R(null);A('');E('');F(null);C(null);
    // If the first question was blocked, no state was previously set. A
    // notice also forces a render of the next due topic in that case.
    refreshDialog(n=>n+1);
  }
  return createPortal(<div className="adaptive-dialog-layer bg-black/50" onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
    <div role="dialog" aria-modal="true" aria-labelledby={heading} ref={focus} tabIndex={-1}
      className="adaptive-dialog-panel study-plans-dialog-wide study-plans-visual-dialog max-w-xl p-4 sm:p-6 space-y-3 break-words">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={heading} className="text-lg font-semibold">{title}</h2>
        <Button variant="text" size="sm" className="min-h-11" onClick={onClose}>{t(independent?'studyPlans.independent.close':'studyPlans.recall.close')}</Button>
      </header>
      {independent&&<p className="text-sm text-muted-foreground">{t('studyPlans.independent.description',{topic:selectedTopic.title})}</p>}
      {modelOnly&&<p className="text-sm text-muted-foreground">{t('studyPlans.recall.unverified')}</p>}
      {error&&<p role="alert" className="text-sm">{error}</p>}
      {!ready&&<p role="status">{t('studyPlans.recall.checkSource')}</p>}
      {feedback&&<section className="space-y-2 text-sm" aria-label={t('studyPlans.recall.feedback')}>
        <h3 tabIndex={-1} ref={advance} className="font-semibold">{t(feedback.result.verdict==='supported'?'studyPlans.recall.supported':
          independent?'studyPlans.independent.needsPractice':'studyPlans.recall.needsReview')}</h3>
        <blockquote className="border-s-2 border-border ps-2">{feedback.result.reasoningQuote}</blockquote>
        <p><strong>{feedback.topic}</strong>: {feedback.result.feedback}</p>
        {independent&&feedback.confidence!==undefined&&feedback.confidence<=0.3&&feedback.result.verdict==='supported'&&
          <p>{t('studyPlans.independent.lowConfidence')}</p>}
        {independent&&feedback.confidence!==undefined&&feedback.confidence>=0.9&&feedback.result.verdict==='gap'&&
          <p>{t('studyPlans.independent.highConfidence')}</p>}
        {feedback.next!==null ? <p>{t('studyPlans.recall.scheduled',{date:new Date(feedback.next).toLocaleDateString(locale)})}</p>
          : <details><summary className="cursor-pointer font-medium">{t('studyPlans.independent.criteria')}</summary>
              <p className="mt-2">{feedback.criteria}</p>
              {feedback.support&&<blockquote className="mt-2 border-s-2 border-border ps-2">{feedback.support}</blockquote>}
            </details>}
        {selectedTopic&&<LessonSideQuestions detail={detail} node={selectedTopic}
          sessionId={'independent:'+selectedTopic.nodeId} stepId={feedback.problem+':feedback'} hintOnly={false}
          context={feedback.problem+'\n'+feedback.result.feedback} />}
        {selectedTopic&&<ReasoningMemoryPanel detail={detail} node={selectedTopic} objectiveIndex={0}/>}
        {selectedTopic&&feedback.result.verdict==='supported'&&feedback.sourceId&&
          <ReasoningMemoryCapture detail={detail} node={selectedTopic} objectiveIndex={0} sourceId={feedback.sourceId}
            quote={feedback.support} initialClaim={feedback.criteria} initialReasoning={feedback.result.reasoningQuote}/>}
      </section>}
      {ready&&recall&&<form onSubmit={e=>{e.preventDefault();void run('answer');}} className="space-y-2 min-w-0">
        <h3 tabIndex={-1} ref={advance} className="text-base font-semibold">{recall.question.prompt}</h3>
        <label className="block space-y-1">
          <span>{t('studyPlans.recall.answer')}</span>
          <textarea ref={answerField} value={answer} onChange={e=>A(e.target.value)} maxLength={PRACTICE_ANSWER_LIMIT} rows={3}
            readOnly={pending||!!consent} className="block w-full min-w-0 rounded border border-border bg-background p-2 text-base"/>
        </label>
        {independent&&<LessonReasoningTools text={answer} setText={A} inputRef={answerField} resetKey={recall.question.prompt}
          active={!pending&&!consent} requireOnDevice={!modelOnly} maxLength={PRACTICE_ANSWER_LIMIT}
          confidence={confidence} onConfidence={setConfidence} />}
        {!consent&&<Button type="submit" variant="filled" className="min-h-11 w-full sm:w-auto"
          disabled={pending||!/[\p{L}\p{N}]/u.test(answer)}>{t('studyPlans.recall.check')}</Button>}
      </form>}
      {ready&&!recall&&!consent&&<div>
        {(independent||due.length>0) ? <Button variant="filled" className="min-h-11 w-full sm:w-auto" disabled={pending}
          onClick={()=>void run('question')}>{t(independent
            ? feedback?'studyPlans.independent.next':'studyPlans.independent.generate'
            : feedback?'studyPlans.recall.next':'studyPlans.recall.generate')}</Button>
          : <p>{t('studyPlans.recall.finished')}</p>}
      </div>}
      {!independent && due.length>0 && !pending && !consent && (recall||error) &&
        <Button variant="text" className="min-h-11" onClick={defer}>{t('studyPlans.recall.defer')}</Button>}
      {sessionOnly&&<p role="status">{t('studyPlans.adaptiveGraph.sessionOnly')}</p>}
      {consent&&<div className="space-y-2">
        <GenerationPrivacySummary preflight={consent.prepared.preflight} purpose={consent.step==='answer'?'recall-answer':'recall'}
          rememberLessonModel={!!lessonModelApprovalKey(consent.prepared.preflight)} cloudDisclosureAccepted={transfer}
          onCloudDisclosureChange={T} costConsentAccepted={cost} onCostConsentChange={B} disabled={pending}/>
        <Button variant="filled" className="min-h-11" disabled={pending||(consent.prepared.preflight.sendsSourceOffDevice&&!transfer)||
          (consent.prepared.preflight.billable&&!cost)} onClick={()=>void run(consent.step,true)}>{t('studyPlans.recall.continue')}</Button>
        <Button variant="text" className="min-h-11" onClick={cancel}>{t('studyPlans.recall.cancel')}</Button>
      </div>}
      {pending&&<div className="flex flex-wrap items-center gap-2"><p role="status">{t('studyPlans.recall.waiting')}</p>
        <Button variant="text" className="min-h-11" onClick={cancel}>{t(independent?'studyPlans.recall.cancel':'studyPlans.recall.cancelReview')}</Button></div>}
    </div>
  </div>,document.body);
}
