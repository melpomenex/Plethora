import { useEffect, useId, useRef, useState } from 'react';
import type { StudyPlanDetail, StudyPlanVersionNode } from '../../../types/learningPaths';
import type { StudySourceRefV1 } from '../../../types/studySource';
import { useI18n } from '../../../lib/i18n';
import {
  CLAIM_LIMIT, REASONING_CAPTURE_KEY, REASONING_MEMORY_CHANGE, REASONING_MEMORY_KEY, STEPS_LIMIT, STEP_LIMIT, authorizedDocument,
  capturePreference, removeCapturedReasoning, revokeCapturedCrossPlanReuse, setCapturePreference,
  forgetReasoning, matchesReasoningSource, readReasoningRecords, reasoningCandidates, saveReasoning,
  setReasoningReuse, type ReasoningCandidate,
} from '../../../lib/study-plans/reasoningMemory';
import { prepareReasoningBridge, type PreparedReasoningBridge } from '../../../lib/study-plans/reasoningBridge';
import { reasoningBridgeTask, type ReasoningBridge } from '../../../lib/ai/tasks/definitions/reasoningBridgeTask';
import { verifyLessonHelpSources } from '../../../lib/study-plans/lessonHelp';
import { studyErrorMessage } from '../../../lib/study-plans/studyErrorMessage';
import { runTask } from '../../../lib/ai/tasks/runTask';
import { Button } from '../../md3/Button';
import { ReasoningGraph } from './ReasoningGraph';
import { AttemptSourceAction } from '../results/AttemptSourceAction';
import { GenerationPrivacySummary } from '../GenerationPrivacySummary';

type LessonContext = { detail: StudyPlanDetail; node: StudyPlanVersionNode; objectiveIndex: number };
const field = 'block w-full min-w-0 rounded border border-border bg-background px-2 py-2 text-base sm:text-sm';

export function ReasoningMemoryCapture({ detail,node,objectiveIndex,sourceId,quote,initialClaim,initialReasoning }:
  LessonContext & { sourceId: string; quote: string; initialClaim: string; initialReasoning?: string }) {
  const { t } = useI18n();
  const [claim, setClaim] = useState(initialClaim.slice(0,CLAIM_LIMIT));
  const [steps, setSteps] = useState(initialReasoning?.slice(0,STEP_LIMIT) ?? '');
  const [crossPlan, setCrossPlan] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const attempt = useRef<AbortController|null>(null);
  const key = useId();
  useEffect(() => () => attempt.current?.abort(), []);
  const resolution = detail.sourceRefs[sourceId];
  if (detail.version.knowledgeAuthority.kind !== 'library' || resolution?.status !== 'current' ||
      !node.sourceRefIds.includes(sourceId) || quote.trim().length < 16) return null;

  const premises = steps.split(/\n+/u).map(step=>step.trim()).filter(Boolean);
  const valid = claim.trim() && premises.length > 0 && premises.length <= STEPS_LIMIT &&
    premises.every(step=>step.length <= STEP_LIMIT);
  async function save() {
    if (attempt.current || !valid || !resolution) return;
    const controller = new AbortController();
    attempt.current = controller;
    setBusy(true); setMessage('');
    try {
      const { refs,live } = await verifyLessonHelpSources(detail.version,{ [sourceId]:resolution });
      if (controller.signal.aborted) return;
      const ref = refs.find(row=>row.id===sourceId && authorizedDocument(live,row));
      if (!live || !ref) throw new Error('study_generation.error.source_changed');
      const ok = saveReasoning(detail,node,objectiveIndex,ref,live,
        {claim:claim.trim(),premises,allowOtherPlans:crossPlan},quote);
      setMessage(ok
        ? t('studyPlans.reasoning.saved','Saved to reasoning memory on this device.')
        : t('studyPlans.reasoning.saveFailed','Could not save this reasoning with its current source.'));
    } catch (cause) {
      if(!controller.signal.aborted) setMessage(studyErrorMessage(cause,t('studyPlans.reasoning.saveFailed','Could not save this reasoning with its current source.')));
    } finally {
      if (attempt.current === controller) { attempt.current = null; setBusy(false); }
    }
  }
  return <details className="rounded border border-border p-3">
    <summary className="min-h-9 cursor-pointer font-semibold">{t('studyPlans.reasoning.capture','Save what you learned')}</summary>
    <div className="min-w-0 space-y-3">
      <p>{t('studyPlans.reasoning.captureCopy','Write a reusable idea and the steps that make it true. This is a study note, not a grade. It stays on this device.')}</p>
      <label className="block" htmlFor={key+'-claim'}>{t('studyPlans.reasoning.claim','Claim')}</label>
      <textarea id={key+'-claim'} className={field} rows={2} value={claim} maxLength={CLAIM_LIMIT} readOnly={busy} onChange={e=>setClaim(e.target.value)}/>
      <label className="block" htmlFor={key+'-steps'}>{t('studyPlans.reasoning.steps','Reasoning steps (one per line)')}</label>
      <textarea id={key+'-steps'} className={field} rows={3} value={steps} maxLength={STEPS_LIMIT*(STEP_LIMIT+1)}
        aria-invalid={premises.length>STEPS_LIMIT || premises.some(step=>step.length>STEP_LIMIT)}
        readOnly={busy} onChange={e=>setSteps(e.target.value)}/>
      {premises.length>STEPS_LIMIT || premises.some(step=>step.length>STEP_LIMIT)
        ? <p role="status">{t('studyPlans.reasoning.shortSteps','Use up to six short steps.')}</p> : null}
      <blockquote className="border-s-2 border-primary ps-2 text-muted-foreground">{quote}</blockquote>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" disabled={busy} checked={crossPlan} onChange={e=>setCrossPlan(e.target.checked)}/>
        <span>{t('studyPlans.reasoning.otherPlans','Allow other plans with the same verified source to use this note')}</span>
      </label>
      <Button size="sm" variant="tonal" disabled={busy || !valid} onClick={()=>void save()}>
        {t('studyPlans.reasoning.save','Save reasoning on this device')}
      </Button>
      {message && <p role="status">{message}</p>}
    </div>
  </details>;
}

type VisibleCandidate = ReasoningCandidate & { liveRef: StudySourceRefV1 };
export function ReasoningMemoryPanel({detail,node,objectiveIndex}:LessonContext) {
  const { t } = useI18n();
  const region = useId();
  const [open,setOpen] = useState(false);
  const [records,setRecords] = useState(readReasoningRecords);
  const [preference,setPreference]=useState(()=>capturePreference(detail.plan.id));
  const [eraseAutomatic,setEraseAutomatic]=useState(false);
  const evidenceRefs=useRef(new Map<string,HTMLElement>());
  const planId=detail.plan.id;
  const [verified,setVerified] = useState<VisibleCandidate[]|null>(null);
  const [pending,setPending] = useState<PreparedReasoningBridge|null>(null);
  const [result,setResult] = useState<{ id:string; output:ReasoningBridge }|null>(null);
  const [running,setRunning] = useState(false);
  const [transfer,setTransfer] = useState(false);
  const [cost,setCost] = useState(false);
  const [message,setMessage] = useState('');
  const [removing,setRemoving] = useState<string|null>(null);
  const request = useRef<AbortController|null>(null);
  const library = detail.version.knowledgeAuthority.kind === 'library';
  const cancel = () => {
    request.current?.abort(); request.current=null;
    setPending(null);setRunning(false);setTransfer(false);setCost(false);
  };
  useEffect(() => {
    function refresh() {
      request.current?.abort(); request.current=null;
      setPending(null);setResult(null);setRunning(false);
      setRecords(readReasoningRecords());setPreference(capturePreference(planId));setVerified(null);
    }
    const storage = (e: StorageEvent) => {
      if (e.key === REASONING_MEMORY_KEY || e.key === REASONING_CAPTURE_KEY || e.key === null) refresh();
    };
    setPreference(capturePreference(planId));
    window.addEventListener(REASONING_MEMORY_CHANGE,refresh);
    window.addEventListener('storage',storage);
    return () => {
      request.current?.abort();
      window.removeEventListener(REASONING_MEMORY_CHANGE,refresh);
      window.removeEventListener('storage',storage);
    };
  },[planId]);
  useEffect(() => {
    if (!open || !library) return;
    let current = true;
    setVerified(null);
    const matches = reasoningCandidates(detail,node,records);
    if (matches.length < 1) { setVerified([]); return; }
    const sources = Object.fromEntries(matches.map(row=>[row.refId,row.resolution]));
    void verifyLessonHelpSources(detail.version,sources).then(({refs,live}) => {
      if (!current) return;
      setVerified(matches.flatMap(row=>{
        const ref = refs.find(ref=>ref.id===row.refId && matchesReasoningSource(row.record,ref) && authorizedDocument(live,ref));
        return ref ? [{...row,liveRef:ref}] : [];
      }));
    }).catch(()=>{ if(current) setVerified([]); });
    return () => { current = false; };
  },[detail,node,records,open,library]);

  if (!library) return null;

  async function useNote(id:string, confirm=false) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setRunning(true);setMessage('');setResult(null);
    try {
      const prepared = await prepareReasoningBridge(detail,node,objectiveIndex,id,
        confirm && pending ? {prepared:pending,transfer,cost} : undefined);
      if (controller.signal.aborted) return;
      if (!confirm || !pending) {
        setPending(prepared);setTransfer(false);setCost(false);return;
      }
      if (!prepared.preflight.featureAllowed) throw new Error('study_generation.error.cloud_disclosure_required');
      setPending(null);
      const response = await runTask(reasoningBridgeTask,prepared.payload,{provider:prepared.route.provider,signal:controller.signal});
      if (!controller.signal.aborted) setResult({id,output:response.output});
    } catch (cause) {
      if (!controller.signal.aborted) {
        setPending(null); setMessage(studyErrorMessage(cause,t('studyPlans.reasoning.useFailed','Could not connect this note to the lesson. Check the source and model, then try again.')));
      }
    } finally {
      if (request.current===controller) { request.current=null;setRunning(false); }
    }
  }

  return <section className="min-w-0 rounded border border-border bg-surface-container-low p-3 text-sm [overflow-wrap:anywhere]">
    <button type="button" className="min-h-10 text-start font-semibold" aria-controls={region} aria-expanded={open} onClick={()=>{
      if (open) {cancel();setResult(null);setVerified(null);}
      setOpen(v=>!v);
    }}>{t('studyPlans.reasoning.title','Reasoning from earlier lessons')}</button>
    {open && <div id={region} className="space-y-3">
      <p>{t('studyPlans.reasoning.recallHelp','Review ideas you saved from a verified passage. Nothing is sent to a model until you choose and approve a note.')}</p>
      <details className="rounded border border-border p-2">
        <summary className="min-h-9 cursor-pointer font-medium">{t('studyPlans.reasoningGraph.settings','Automatic graph growth for this plan')}</summary>
        <p>{t('studyPlans.reasoningGraph.settingsCopy','When enabled, a successful source-backed transfer or practice check saves the exact supporting passage and only a short excerpt of the reasoning you demonstrated. No model call is added. Existing answers are not imported.')}</p>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={preference.enabled} disabled={running||!!pending} onChange={e=>{
            if(!setCapturePreference(planId,{...preference,enabled:e.target.checked}))
              setMessage(t('studyPlans.reasoning.updateFailed','Could not update reasoning memory on this device.'));
          }}/>
          <span>{t('studyPlans.reasoningGraph.enabled','Automatically retain verified reasoning on this device')}</span>
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={preference.otherPlans} disabled={running||!!pending} onChange={e=>{
            const enabled=e.target.checked;
            // Clear old grant bits before enabling. When disabling, remove the
            // plan-wide gate first, so any failed record write cannot expose notes.
            const ok=enabled ? revokeCapturedCrossPlanReuse(planId)&&setCapturePreference(planId,{...preference,otherPlans:true})
              : setCapturePreference(planId,{...preference,otherPlans:false})&&revokeCapturedCrossPlanReuse(planId);
            if(!ok)setMessage(t('studyPlans.reasoning.updateFailed','Could not update reasoning memory on this device.'));
          }}/>
          <span>{t('studyPlans.reasoningGraph.crossPlan','Let other plans with the same verified source reuse newly captured reasoning')}</span>
        </label>
        {records.some(row=>row.method==='automatic'&&row.originPlanId===planId)&&
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="text" disabled={running||!!pending} onClick={()=>setEraseAutomatic(true)}>
              {t('studyPlans.reasoningGraph.clear','Clear automatically captured reasoning')}
            </Button>
            {eraseAutomatic&&<>
              <Button size="sm" variant="outlined" onClick={()=>{
                if(!removeCapturedReasoning(planId))setMessage(t('studyPlans.reasoning.updateFailed','Could not update reasoning memory on this device.'));
                setEraseAutomatic(false);
              }}>{t('studyPlans.reasoningGraph.confirmClear','Delete captured notes from this device')}</Button>
              <Button size="sm" variant="text" onClick={()=>setEraseAutomatic(false)}>{t('common.cancel')}</Button>
            </>}
          </div>}
      </details>
      {!!verified?.length&&<ReasoningGraph rows={verified.map(row=>row.record)} onEvidence={id=>{
        const element=evidenceRefs.current.get(id);element?.scrollIntoView?.({block:'nearest'});element?.focus({preventScroll:true});
      }}/>}
      {verified===null && <p role="status">{t('studyPlans.reasoning.verify','Checking current sources…')}</p>}
      {verified?.length===0 && <p>{t('studyPlans.reasoning.empty','No saved reasoning has a current source in this plan yet. You can save a note after showing your reasoning in a source-backed starting-point check.')}</p>}
      {verified?.map(({record,liveRef}) => (
        <article key={record.id} tabIndex={-1} ref={element=>{
          if(element)evidenceRefs.current.set(record.id,element);else evidenceRefs.current.delete(record.id);
        }} className="space-y-2 rounded border border-border p-3">
          <h3 className="font-semibold">{record.claim}</h3>
          <p className="text-xs text-muted-foreground">{record.originTopicTitle}
            {record.method==='automatic'&&<> · {t('studyPlans.reasoningGraph.autoLabel','Captured after a supported check')}</>}</p>
          <ol className="list-decimal space-y-1 ps-6">{record.premises.map((step,index)=><li key={index}>{step}</li>)}</ol>
          <details>
            <summary className="cursor-pointer">{t('studyPlans.reasoning.support','Supporting passage')} · {liveRef.documentTitle}</summary>
            <blockquote className="border-s-2 border-primary ps-2">{record.source.quote}</blockquote>
            {liveRef.jump && <AttemptSourceAction sourceRef={liveRef}/>}
          </details>
          {record.originPlanId===detail.plan.id && record.method!=='automatic' && <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" disabled={running} checked={record.allowOtherPlans} onChange={e=>{
              if(!setReasoningReuse(record.id,e.target.checked)) setMessage(t('studyPlans.reasoning.updateFailed','Could not update reasoning memory on this device.'));
            }}/>
            <span>{t('studyPlans.reasoning.otherPlans','Allow other plans with the same verified source to use this note')}</span>
          </label>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="tonal" disabled={running || !!pending} onClick={()=>void useNote(record.id)}>
              {t('studyPlans.reasoning.connect','Connect to this lesson')}
            </Button>
            <Button size="sm" variant="text" disabled={running || !!pending} onClick={()=>setRemoving(record.id)}>
              {t('studyPlans.reasoning.remove','Remove note')}
            </Button>
          </div>
          {removing===record.id && <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outlined" onClick={()=>{
              if(!forgetReasoning(record.id)) setMessage(t('studyPlans.reasoning.updateFailed','Could not update reasoning memory on this device.'));
              setRemoving(null);
            }}>{t('studyPlans.reasoning.delete','Delete from this device')}</Button>
            <Button size="sm" variant="text" onClick={()=>setRemoving(null)}>{t('common.cancel')}</Button>
          </div>}
          {result?.id===record.id && <div aria-live="polite" className="space-y-2 rounded border border-border p-2">
            {'insufficient' in result.output ?
              <p>{t('studyPlans.reasoning.noConnection','The model did not find a supported connection to this objective.')}</p> :
              <><h4 className="font-semibold">{t('studyPlans.reasoning.connection','Connect what you know')}</h4>
                <p>{result.output.connection}</p>
                <blockquote className="border-s-2 border-primary ps-2">{result.output.quote}</blockquote>
                <p className="font-medium">{result.output.tryNext}</p></>}
          </div>}
        </article>
      ))}
      {!!verified && records.some(row=>row.originPlanId===detail.plan.id && !verified.some(match=>match.record.id===row.id)) &&
        <details><summary className="min-h-9 cursor-pointer">{t('studyPlans.reasoning.unavailable','Saved notes unavailable in this lesson')}</summary>
          <p>{t('studyPlans.reasoning.unavailableHelp','These notes are hidden because the eligible source could not be verified here. You can still remove them by date.')}</p>
          <ul>{records.filter(row=>row.originPlanId===detail.plan.id && !verified.some(match=>match.record.id===row.id)).map(row=><li key={row.id}>
            <time dateTime={new Date(row.savedAt).toISOString()}>{new Date(row.savedAt).toLocaleString()}</time>{' '}
            <Button size="sm" variant="text" onClick={()=>{
              if(!forgetReasoning(row.id)) setMessage(t('studyPlans.reasoning.updateFailed','Could not update reasoning memory on this device.'));
            }}>{t('studyPlans.reasoning.delete','Delete from this device')}</Button>
          </li>)}</ul>
        </details>}
      {pending && <section className="space-y-3" aria-label={t('studyPlans.reasoning.approveTitle','Approve reasoning connection')}>
        <p>{t('studyPlans.reasoning.scope','This request uses only the selected claim, its reasoning steps and supporting passage, and this lesson’s topic, objective and excerpt. Approval is for this request only.')}</p>
        <details className="rounded border border-border p-2">
          <summary className="min-h-9 cursor-pointer">{t('studyPlans.reasoning.preview','Preview request text')}</summary>
          <dl className="space-y-2">
            <dt>{t('studyPlans.reasoning.claim','Claim')}</dt><dd>{pending.payload.claim}</dd>
            <dt>{t('studyPlans.reasoning.steps','Reasoning steps (one per line)')}</dt><dd><ol className="list-decimal ps-6">{pending.payload.premises.map((step,i)=><li key={i}>{step}</li>)}</ol></dd>
            <dt>{t('studyPlans.reasoning.support','Supporting passage')}</dt><dd>{pending.payload.priorQuote}</dd>
            <dt>{t('studyPlans.reasoning.lessonContext','Current lesson material')}</dt><dd>{pending.payload.topic}<br/>{pending.payload.objective}<br/>{pending.payload.currentPassage}</dd>
          </dl>
        </details>
        <GenerationPrivacySummary preflight={pending.preflight} purpose="reasoning-bridge" disabled={running}
          cloudDisclosureAccepted={transfer} onCloudDisclosureChange={setTransfer}
          costConsentAccepted={cost} onCostConsentChange={setCost}/>
        <Button size="sm" variant="filled" disabled={running || (pending.preflight.sendsSourceOffDevice&&!transfer) ||
          (pending.preflight.billable&&!cost)} onClick={()=>void useNote(pending.recordId,true)}>
          {t('studyPlans.reasoning.run','Generate connection')}
        </Button>
        <Button size="sm" variant="text" onClick={cancel}>{t('common.cancel')}</Button>
      </section>}
      {running && <div className="flex flex-wrap items-center gap-2">
        <p role="status">{t('studyPlans.reasoning.working','Preparing the reasoning connection…')}</p>
        {!pending && <Button size="sm" variant="text" onClick={cancel}>{t('common.cancel')}</Button>}
      </div>}
      {message && <p role="alert">{message}</p>}
    </div>}
  </section>;
}
