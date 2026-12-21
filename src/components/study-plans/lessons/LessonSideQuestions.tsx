import { useEffect, useId, useRef, useState } from 'react';
import { AssistantResponseContent } from '../../common/AssistantResponseContent';
import type { StudyPlanDetail, StudyPlanVersionNode } from '../../../types/learningPaths';
import { runLessonSideAnswer, lessonSideTask } from '../../../lib/ai/tasks/definitions/lessonSideTask';
import { adaptiveSources } from '../../../lib/study-plans/adaptiveLesson';
import { usesLocalAdaptiveStream } from '../../../lib/study-plans/generation/preflight';
import { prepareLessonHelp } from '../../../lib/study-plans/lessonHelp';
import { lessonSideThreadId, readLessonSideThread, saveLessonSideThread, sideHistoryForModel } from '../../../lib/study-plans/lessonSideThread';
import { studyErrorMessage } from '../../../lib/study-plans/studyErrorMessage';
import { t, useI18n } from '../../../lib/i18n';
import { Button } from '../../md3/Button';
import { GenerationPrivacySummary } from '../GenerationPrivacySummary';

interface Props {
  detail:StudyPlanDetail; node:StudyPlanVersionNode;
  sessionId:string; stepId:string; context:string; hintOnly:boolean;
}
type Prepared=Awaited<ReturnType<typeof prepareLessonHelp>>;
const approvalScope='lesson-side-v1' as const;
const tr=(name:string)=>t('studyPlans.sideQuestion.'+name);
function fingerprint(p:Prepared) {
  const a=p.preflight;
  return JSON.stringify([a.providerId,a.model,a.generationDestination,a.billable,a.maximumModelCalls,
    p.sourceRefs.map(r=>[r.id,r.revision,r.excerptSha256])]);
}

export function LessonSideQuestions(p:Props) {
  if(p.detail.version.knowledgeAuthority.kind==='manual' ||
    (p.detail.version.knowledgeAuthority.kind==='library'&&!Object.keys(adaptiveSources(p.detail,p.node)).length))return null;
  const key=lessonSideThreadId(p.detail,p.node,p.sessionId,p.stepId);
  return <SideConversation key={key} threadId={key} {...p}/>;
}

function SideConversation({detail,node,context,hintOnly,threadId}:Props&{threadId:string}) {
  useI18n();
  const inputId=useId();
  const [visible,setVisible]=useState(false);
  const [turns,setTurns]=useState(()=>readLessonSideThread(threadId));
  const [draft,setDraft]=useState('');
  const [status,setStatus]=useState('');
  const [error,setError]=useState('');
  const [pending,setPending]=useState(false);
  const [consent,setConsent]=useState<Prepared|null>(null);
  const [transfer,T]=useState(false),[cost,C]=useState(false);
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>active.current?.abort(),[]);
  const sourceBacked=detail.version.knowledgeAuthority.kind==='library';

  function cancel() {
    active.current?.abort();
    active.current=null;
    setPending(false);
    setConsent(null);
  }

  async function send(approved=false) {
    const question=draft.trim();
    if(!question||active.current)return;
    const controller=new AbortController();
    active.current=controller;
    setPending(true);setError('');setStatus('');
    try {
      const sources=adaptiveSources(detail,node);
      const inspect=await prepareLessonHelp(detail.version,sources,undefined,lessonSideTask,approvalScope);
      if(controller.signal.aborted)return;
      let prep=inspect;
      if(!inspect.preflight.featureAllowed) {
        if(!approved||!consent||fingerprint(consent)!==fingerprint(inspect)){
          T(false);C(false);setConsent(inspect);return;
        }
        prep=await prepareLessonHelp(detail.version,sources,{route:inspect.route,transfer,cost,signal:controller.signal},lessonSideTask,approvalScope);
      }
      if(controller.signal.aborted)return;
      if(!prep.preflight.featureAllowed||fingerprint(prep)!==fingerprint(inspect)) {
        setConsent(null);setError(tr('changed'));return;
      }
      setConsent(null);
      const local=usesLocalAdaptiveStream(prep.route);
      const excerpts=prep.excerpts.slice(0,3).map(s=>s.slice(0,local?420:800));
      const {output}=await runLessonSideAnswer({question,context,hintOnly,sourceBacked,
        history:sideHistoryForModel(turns),excerpts},
        {provider:prep.route.provider,signal:controller.signal,...(local?{timeoutMs:180_000,maxOutputTokens:650}:{})});
      if(controller.signal.aborted)return;
      // An insufficient result does not create a fabricated answer/history entry.
      if('insufficient' in output){setStatus(tr('insufficient'));return;}
      const source=prep.sourceRefs[output.source];
      const updated=[...turns,{question,reply:output.reply,quote:output.quote,sourceTitle:source?.documentTitle?.slice(0,180)??''}].slice(-8);
      setTurns(updated);setDraft('');
      const durable=saveLessonSideThread(threadId,updated);
      if(!durable||!prep.approvalStored)setStatus(tr('sessionOnly'));
    }catch(cause){
      if(!controller.signal.aborted)setError(studyErrorMessage(cause,tr('failed')));
    }finally{
      if(active.current===controller){active.current=null;setPending(false);}
    }
  }

  return <section aria-label={tr('label')} className="min-w-0 space-y-3 rounded-xl border border-border p-3 text-sm [overflow-wrap:anywhere]">
    <Button variant="text" size="sm" aria-expanded={visible} className="min-h-11 max-w-full whitespace-normal"
      onClick={()=>{if(visible)cancel();setVisible(!visible);}}>{visible?tr('hide'):tr('label')}{!visible&&turns.length>0?` (${turns.length})`:''}</Button>
    {visible&&<>
      <p className="text-muted-foreground">{tr('description')}</p>
      {!sourceBacked&&<p className="text-muted-foreground">{tr('unverified')}</p>}
      {turns.length>0&&<ol aria-live="polite" className="max-h-60 space-y-3 overflow-y-auto">
        {turns.map((r,i)=><li key={i} className="rounded-lg border border-border p-3">
          <p className="mb-1 whitespace-pre-wrap font-medium">{r.question}</p>
          <AssistantResponseContent content={r.reply} markdown={false} allowSpatial={!hintOnly} />
          {r.quote&&<details className="mt-2"><summary className="cursor-pointer">{r.sourceTitle||tr('source')}</summary><blockquote>{r.quote}</blockquote></details>}
        </li>)}
      </ol>}
      {error&&<p role="alert">{error}</p>}
      {status&&<p role="status">{status}</p>}
      <label className="block space-y-1" htmlFor={inputId}>
        <span>{tr('prompt')}</span>
        <textarea id={inputId} value={draft} readOnly={pending||!!consent} onChange={e=>setDraft(e.target.value)}
          maxLength={900} rows={2} className="block w-full min-w-0 rounded-lg border border-border bg-background p-2 text-base"/>
      </label>
      {consent&&<GenerationPrivacySummary preflight={consent.preflight} purpose="lesson-side"
        cloudDisclosureAccepted={transfer} onCloudDisclosureChange={T} costConsentAccepted={cost} onCostConsentChange={C} disabled={pending}/>}
      <div className="flex flex-wrap items-center gap-2">
        {consent?<Button variant="filled" size="sm" className="min-h-11 max-w-full whitespace-normal"
          disabled={pending||(consent.preflight.sendsSourceOffDevice&&!transfer)||(consent.preflight.billable&&!cost)}
          onClick={()=>void send(true)}>{tr('confirm')}</Button>:
          <Button variant="tonal" size="sm" className="min-h-11 max-w-full whitespace-normal" disabled={!draft.trim()||pending}
            onClick={()=>void send()}>{tr('ask')}</Button>}
        {(pending||consent)&&<Button variant="text" size="sm" className="min-h-11" onClick={cancel}>{tr('cancel')}</Button>}
        {!!turns.length&&!pending&&!consent&&<Button variant="text" size="sm" className="min-h-11 max-w-full whitespace-normal" onClick={()=>{
          if(saveLessonSideThread(threadId,[])){setTurns([]);setStatus('');setError('');}
          else setError(tr('clearFailed'));
        }}>{tr('clear')}</Button>}
        {pending&&<p role="status">{tr('waiting')}</p>}
      </div>
    </>}
  </section>;
}
