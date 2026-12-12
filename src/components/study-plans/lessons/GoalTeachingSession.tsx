import {useEffect, useRef, useState} from 'react';
import { AssistantResponseContent } from '../../common/AssistantResponseContent';
import {useI18n} from '../../../lib/i18n';
import {freeformGoalTask,runFreeformGoal} from '../../../lib/ai/tasks/definitions/freeformGoalTask';
import {GOAL_ANSWER_MAX,GOAL_MATERIAL_MAX,GOAL_MAX,GOAL_REVISION_MAX,readGoalSession,saveGoalSession,reviseGoalSession,
  type GoalRoute,type GoalSession} from '../../../lib/study-plans/freeformGoalLesson';
import {performStudyAiPreflight,type StudyPreflightResult} from '../../../lib/study-plans/generation/preflight';
import {hasLessonModelApproval,lessonModelApprovalKey,saveLessonModelApproval} from '../../../lib/study-plans/lessonModelApproval';
import {studyErrorMessage} from '../../../lib/study-plans/studyErrorMessage';
import {Button} from '../../md3/Button';
import {GenerationPrivacySummary} from '../GenerationPrivacySummary';

const scope='standalone';
type Request={goal:string;material:string;revision?:string;previous?:GoalRoute;activeStep?:string;completed?:number};
type Draft={request:Request;route:GoalRoute};
type Gate={request:Request;prepared:StudyPreflightResult};
const authScope='freeform-goal-v1' as const;
const routeKey=(p:StudyPreflightResult)=>JSON.stringify([p.preflight.model,p.preflight.providerId,p.preflight.generationDestination,
  p.preflight.billable,p.preflight.maximumModelCalls]);
const inputClass='block w-full min-w-0 rounded-lg border border-border bg-background p-2 text-base';
const buttonClass='min-h-11 max-w-full whitespace-normal';

export function GoalTeachingSession(){
  const {t}=useI18n();
  const tr=(key:string,fallback:string,vars?:Record<string,string|number>)=>t('studyPlans.freeformGoal.'+key,fallback,vars);
  const [session,S]=useState(()=>readGoalSession(scope));
  const [goal,G]=useState(''),[material,M]=useState(''),[revision,V]=useState('');
  const [draft,D]=useState<Draft|null>(null),[gate,C]=useState<Gate|null>(null);
  const [transfer,T]=useState(false),[cost,B]=useState(false),[pending,P]=useState(false);
  const [error,E]=useState(''),[saveError,SE]=useState(false),[confirmClear,K]=useState(false);
  const [answer,A]=useState(()=>session?.answer??'');
  const [repair,R]=useState(false);
  const [repairAnswer,RA]=useState('');
  const running=useRef<AbortController|null>(null);
  useEffect(()=>()=>running.current?.abort(),[]);
  const step=session?.route.steps[session.step];
  const route=draft?.route??session?.route;

  function cancel(){
    running.current?.abort();running.current=null;C(null);P(false);
  }
  function store(value:GoalSession|null){
    S(value);SE(!saveGoalSession(scope,value));
  }
  async function generate(request:Request,confirmed=false){
    if(!request.goal.trim()||running.current)return;
    const call=new AbortController();running.current=call;P(true);E('');
    try{
      const params={primaryTask:freeformGoalTask,documents:[],sourceExcerptCount:request.material?1:0,plannedModelSteps:1};
      const inspect=await performStudyAiPreflight({...params,inspectOnly:true});
      if(call.signal.aborted)return;
      const key=lessonModelApprovalKey(inspect.preflight,authScope);
      const remembered=!!key&&hasLessonModelApproval(key);
      let prepared=inspect;
      if(!inspect.preflight.featureAllowed){
        if(!remembered&&(!confirmed||!gate||routeKey(gate.prepared)!==routeKey(inspect))){
          C({request,prepared:inspect});T(false);B(false);return;
        }
        prepared=await performStudyAiPreflight({...params,routeOverride:inspect.route,
          cloudDisclosureAccepted:remembered||transfer,costConsentAccepted:remembered||cost});
      }
      if(call.signal.aborted)return;
      if(!prepared.preflight.featureAllowed||routeKey(prepared)!==routeKey(inspect)){
        C(null);E(tr('changed','The model route changed. Request the lesson again.'));return;
      }
      C(null);
      if(key&&confirmed&&transfer&&(!prepared.preflight.billable||cost))saveLessonModelApproval(key);
      const {output}=await runFreeformGoal(request,{provider:prepared.route.provider,signal:call.signal});
      if(call.signal.aborted)return;
      D({request,route:output});
    }catch(cause){
      if(!call.signal.aborted)E(studyErrorMessage(cause,tr('failed','No usable route was returned. Try changing the goal or providing more specific material.')));
    }finally{
      if(running.current===call){running.current=null;P(false);}
    }
  }

  return <details onToggle={e=>{
    if(e.currentTarget!==e.target||!e.currentTarget.open||running.current||draft||gate)return;
    const latest=readGoalSession(scope);
    if(JSON.stringify(latest)!==JSON.stringify(session)&&!saveError){S(latest);A(latest?.answer??'');R(false);RA('');}
  }} className="min-w-0 rounded-xl border border-border bg-surface-container-low p-3 text-sm [overflow-wrap:anywhere]">
    <summary className="min-h-11 cursor-pointer font-semibold">{session
      ?tr('resume','Resume teaching session')
      :tr('title','Teach me something new')}</summary>
    <section aria-label={tr('region','Standalone teaching session')} className="space-y-3">
      <p>{tr('local','This session stays on this device and does not change Study Plans or grades. No library documents are attached automatically.')}</p>
      {!session&&!draft&&!gate&&<div className="space-y-2">
        <label className="block space-y-1">
          <span>{tr('goal','What do you want to learn?')}</span>
          <input className={inputClass} value={goal} maxLength={GOAL_MAX} disabled={pending} onChange={e=>G(e.target.value)}/>
        </label>
        <label className="block space-y-1">
          <span>{tr('material','Supporting material (optional, pasted text)')}</span>
          <textarea className={inputClass} value={material} rows={3} maxLength={GOAL_MATERIAL_MAX} disabled={pending} onChange={e=>M(e.target.value)}/>
        </label>
        <p className="text-muted-foreground">{tr('sourceWarning','Pasted text is not verified against your library or its privacy settings. Only paste material you intend to share with the chosen model. Without a passage, the route uses unverified model knowledge.')}</p>
        <Button className={buttonClass} size="sm" variant="filled" disabled={!goal.trim()||pending}
          onClick={()=>void generate({goal:goal.trim(),material:material.trim()})}>{tr('draft','Draft a route')}</Button>
      </div>}
      {error&&<p role="alert">{error}</p>}
      {saveError&&<p role="status">{tr('saveError','The session could not be saved on this device.')}</p>}
      {pending&&<p role="status">{tr('waiting','Preparing the teaching route…')} <Button type="button" size="sm" variant="text" onClick={cancel}>{tr('cancel','Cancel request')}</Button></p>}
      {gate&&<div className="space-y-2">
        <GenerationPrivacySummary preflight={gate.prepared.preflight} purpose="freeform-goal"
          cloudDisclosureAccepted={transfer} onCloudDisclosureChange={T} costConsentAccepted={cost} onCostConsentChange={B} disabled={pending}/>
        <p>{tr('approval','This approval applies only to free-form planning on this model. Your practice answers are not sent.')}</p>
        <Button className={buttonClass} size="sm" variant="filled" disabled={pending||(gate.prepared.preflight.sendsSourceOffDevice&&!transfer)||
          (gate.prepared.preflight.billable&&!cost)} onClick={()=>void generate(gate.request,true)}>{tr('approve','Continue with this model')}</Button>
        <Button className={buttonClass} size="sm" variant="text" onClick={cancel}>{tr('cancel','Cancel request')}</Button>
      </div>}
      {route&&!gate&&<section aria-label={tr('outline','Lesson route')} className="space-y-2 rounded-lg border border-border p-3">
        <h3 className="font-semibold">{route.title}</h3>
        <p className="text-muted-foreground">{(draft?.request.material??session?.material)
          ?tr('pasted','Based on your pasted material. Quotes are checked against that text.')
          :tr('unverified','Uses model knowledge, not verified against a source.')}</p>
        <ol className="list-decimal space-y-1 pl-5">{route.steps.map((item,i)=><li key={i}>
          <span>{item.title}</span>
          {item.depends.length>0&&<span className="block text-muted-foreground">{tr('depends','Builds on: {names}',{names:item.depends.map(j=>route.steps[j].title).join(', ')})}</span>}
          {!draft&&session?.completedWork[i]&&<details><summary>{tr('previousWork','My completed work')}</summary>
            <p className="whitespace-pre-wrap">{session.completedWork[i]}</p></details>}
          {draft&&item.quote&&<details><summary>{tr('quote','Supporting passage')}</summary><blockquote>{item.quote}</blockquote></details>}
        </li>)}</ol>
        <label className="block space-y-1">
          <span>{tr('revise','What should change in this route?')}</span>
          <input className={inputClass} value={revision} disabled={pending} maxLength={GOAL_REVISION_MAX} onChange={e=>V(e.target.value)}/>
        </label>
        <Button className={buttonClass} size="sm" variant="text" disabled={pending||!revision.trim()||session?.step===5} onClick={()=>{
          const source=draft?.request??session;
          if(source)void generate({goal:source.goal,material:source.material,revision:revision.trim(),previous:route,activeStep:step?.title,completed:session?.step});
        }}>{tr('requestRevision','Draft revision')}</Button>
        {draft&&<div className="flex flex-wrap gap-2">
          <Button className={buttonClass} size="sm" variant="filled" disabled={pending} onClick={()=>{
            const updated=reviseGoalSession(session,draft.request.goal,draft.request.material,draft.route);
            store(updated);
            D(null);A(updated.answer);V('');R(false);RA('');
          }}>{session?tr('replace','Accept revised route'):tr('accept','Accept route and begin')}</Button>
          <Button className={buttonClass} size="sm" variant="text" disabled={pending} onClick={()=>{D(null);V('');}}>
            {tr('discard','Discard draft')}</Button>
        </div>}
      </section>}
      {!draft&&!gate&&session&&step&&<section aria-label={tr('practice','Independent step practice')} className="min-w-0 space-y-2 rounded-lg border border-border p-3">
        <p>{tr('step','Step {current} of {total}',{current:session.step+1,total:session.route.steps.length})}</p>
        <h3 className="font-semibold">{step.title}</h3>
        <AssistantResponseContent content={step.explanation} markdown={false} />
        {step.quote&&<details><summary>{tr('quote','Supporting passage')}</summary><blockquote>{step.quote}</blockquote></details>}
        <label className="block space-y-1">
          <span>{step.prompt}</span>
          <textarea className={inputClass} value={answer} rows={3} maxLength={GOAL_ANSWER_MAX} readOnly={session.revealed||pending}
            onChange={e=>A(e.target.value)}/>
        </label>
        {!session.revealed&&<>
          {!!answer.trim()&&<Button size="sm" variant="text" className={buttonClass} disabled={pending}
            onClick={()=>store({...session,answer})}>{tr('save','Save my draft')}</Button>}
          <Button size="sm" variant="filled" className={buttonClass} disabled={!answer.trim()||pending}
            onClick={()=>store({...session,answer:answer.trim(),revealed:true})}>{tr('reveal','Compare with reference answer')}</Button>
        </>}
        {session.revealed&&<div className="space-y-2">
          <p className="font-medium">{tr('reference','Reference answer (self-check, not a grade)')}</p>
          <p>{step.solution}</p>
          {repair&&<div className="space-y-2">
            <p role="status">{tr('repair','Compare the first step where your reasoning differs. Revisit the explanation above, then write that step in your own words.')}</p>
            <label className="block space-y-1">
              <span>{tr('repairLabel','My corrected reasoning')}</span>
              <textarea className={inputClass} rows={2} maxLength={GOAL_ANSWER_MAX} value={repairAnswer}
                onChange={e=>RA(e.target.value)} />
            </label>
            <Button className={buttonClass} size="sm" variant="text" disabled={!repairAnswer.trim()||pending}
              onClick={()=>{const revised=repairAnswer.trim();store({...session,answer:revised});A(revised);RA('');R(false);}}>
              {tr('saveRepair','Save my correction')}</Button>
          </div>}
          <div className="flex flex-wrap gap-2">
            <Button className={buttonClass} size="sm" variant="filled" disabled={pending} onClick={()=>{
              store({...session,step:session.step+1,answer:'',revealed:false,completedWork:[...session.completedWork,session.answer]});A('');R(false);RA('');
            }}>{tr('continue','Finish this step')}</Button>
            <Button className={buttonClass} size="sm" variant="text" disabled={pending} onClick={()=>R(true)}>{tr('review','I need to review this idea')}</Button>
          </div>
        </div>}
      </section>}
      {!draft&&!gate&&session&&!step&&<p role="status">{tr('done','All steps are complete. You can revise this route or start over.')}</p>}
      {session&&!gate&&<div className="flex flex-wrap gap-2">
        {confirmClear?<><span>{tr('confirm','Delete this local route and its progress?')}</span>
          <Button className={buttonClass} size="sm" variant="text" onClick={()=>{store(null);D(null);A('');R(false);RA('');K(false);}}>{tr('delete','Delete session')}</Button>
          <Button className={buttonClass} size="sm" variant="text" onClick={()=>K(false)}>{tr('keep','Keep session')}</Button></>
          :<Button className={buttonClass} size="sm" variant="text" disabled={pending} onClick={()=>K(true)}>{tr('startOver','Start over')}</Button>}
      </div>}
    </section>
  </details>;
}
