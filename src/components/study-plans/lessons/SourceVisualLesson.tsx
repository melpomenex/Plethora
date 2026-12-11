import { useEffect, useRef, useState } from 'react';
import { parseVisualExercise, runVisualLesson, hasExactVisualSource, hasPassagePracticeFeedback, type VisualExercise, type VisualPracticeContext } from '../../../lib/ai/tasks/definitions/visualLessonTask';
import type { PrepareVisualSource, VisualSourcePreparation } from '../../../lib/study-plans/visualLessonSource';
import {
  forgetPassagePracticeApproval, hasSavedPassagePracticeApproval, passagePracticeApprovalFingerprint,
} from '../../../lib/study-plans/passagePracticeApproval';
import { studyErrorMessage } from '../../../lib/study-plans/studyErrorMessage';
import { VisualLessonFrame } from './VisualLessonFrame';
import { LessonIllustration } from './LessonIllustration';
import { lessonModelApprovalKey } from '../../../lib/study-plans/lessonModelApproval';
import { PassagePractice } from './PassagePractice';
import { GenerationPrivacySummary } from '../GenerationPrivacySummary';

export interface SavedVisualExercise {
  exercise: VisualExercise; stage: 0|1; hints: number; selected: number|null; done: boolean; draft: string;
}

function restore(raw:unknown, modelOnly:boolean, currentVisual?:VisualPracticeContext['visual']):SavedVisualExercise|null {
  if (!raw || typeof raw!=='object') return null;
  const row=raw as Partial<SavedVisualExercise>;
  const exercise=parseVisualExercise(row.exercise);
  if (!exercise||'insufficient' in exercise||(exercise.sourceIndex===-1)!==modelOnly) return null;
  if (currentVisual&&JSON.stringify(exercise.visual)!==JSON.stringify(currentVisual)) return null;
  const stage=row.stage===1?1:0;
  const hints=stage===0&&typeof row.hints==='number'&&Number.isInteger(row.hints)?Math.max(0,Math.min(row.hints,exercise.hints.length)):0;
  const selected=row.selected===0||row.selected===1||row.selected===2?row.selected:null;
  return {exercise,stage,hints,selected,done:row.done===true&&selected===(stage?exercise.transfer:exercise.question).correct,draft:typeof row.draft==='string'?row.draft.slice(0,1200):''};
}

export function SourceVisualLesson({ topic, prepare, preview, onBack, onSave, saved, context, modelOnly=false, passagePractice=false }: {
  topic:string; prepare:PrepareVisualSource; preview?:string; onBack:()=>void;
  onSave?:(state:SavedVisualExercise)=>Promise<boolean|undefined>; saved?:unknown;
  context?:VisualPracticeContext; modelOnly?:boolean; passagePractice?:boolean;
}) {
  const [state,S]=useState(()=>restore(saved,modelOnly,context?.visual));
  const [prepared,P]=useState<VisualSourcePreparation|null>(null);
  const [pending,B]=useState(false),[saving,SB]=useState(false),[feedback,F]=useState(''),[error,E]=useState('');
  const [transfer,T]=useState(false),[cost,C]=useState(false);
  const [remember,setRemember]=useState(true);
  const [savedApproval,setSavedApproval]=useState(()=>passagePractice&&hasSavedPassagePracticeApproval());
  const controller=useRef<AbortController|null>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  async function generate(confirmed=false) {
    if(controller.current)return;
    const call=new AbortController(); controller.current=call; B(true); E('');F('');
    try {
      const source=await prepare(confirmed&&prepared?{
        route:prepared.route,transfer,cost,signal:call.signal,
        ...(passagePractice?{passage:{disclosed:prepared,remember,signal:call.signal}}:{}),
      }:undefined);
      if(call.signal.aborted)return;
      if(passagePractice)setSavedApproval(hasSavedPassagePracticeApproval());
      if(!source.preflight.featureAllowed){P(source);T(false);C(false);setRemember(true);return;}
      P(null);
      const excerpts=source.excerpts.map(s=>s.slice(0,4000));
      const {output}=await runVisualLesson({topic,excerpts,...(context?{context}:{}),...(modelOnly?{modelOnly:true}:{}),...(passagePractice?{passagePractice:true}:{})},{provider:source.route.provider,signal:call.signal});
      if(call.signal.aborted)return;
      if('insufficient' in output||(modelOnly?output.sourceIndex!==-1:!hasExactVisualSource(output,excerpts))) {
        E(modelOnly?'The model could not generate a usable practice question for this topic.':'This passage does not support a verifiable exercise. Try selecting a longer or more relevant section.');return;
      }
      if (passagePractice && !hasPassagePracticeFeedback(output)) {
        E('The model did not return two usable practice questions with distinct feedback. Try again or choose a different model.');return;
      }
      S({exercise:context?.visual?{...output,visual:context.visual}:output,stage:0,hints:0,selected:null,done:false,draft:''});
    } catch(err) {if(!call.signal.aborted)E(studyErrorMessage(err,'Could not generate a visual lesson. Check your configured model and try again.'));}
    finally {if(controller.current===call){controller.current=null;if(!call.signal.aborted)B(false);}}
  }
  const question=state&&(state.stage===1?state.exercise.transfer:state.exercise.question);
  const visual=state?.stage===0?(context?.visual??state.exercise.hints.slice(0,state.hints).reverse().find(h=>h.visual)?.visual??state.exercise.visual):undefined;
  const source=state?.exercise.quote||preview;
  return <VisualLessonFrame heading={<h1>{state?.exercise.title??topic}</h1>} breadcrumb={<button type="button" onClick={onBack}>Back to study material</button>}
    source={source?<><p className="vl-kicker">{state ? (passagePractice ? 'Supporting quote from your selection' : 'Matched to supplied source') : 'Selected passage'}</p><blockquote>{source}</blockquote></>:undefined}>
    <div className="space-y-3">
      {modelOnly&&<p className="vl-feedback">AI knowledge only · answers are not verified against a source.</p>}
      {error&&<p role="alert" className="vl-feedback">{error}</p>}
      {!state&&<section className="vl-card vl-prompt"><h2>{passagePractice?'Practice this passage':'Work through this visually'}</h2>
        {context?.visual&&<LessonIllustration visual={context.visual}/>}
        <p>{passagePractice?'Make a prediction, see why it works, then try a new situation on your own.':'Predict, reveal a hint when you need one, then try a new problem independently.'}</p>
        {!prepared&&<div className="vl-actions"><button className="vl-primary" type="button" disabled={pending} onClick={()=>void generate()}>{pending?(passagePractice?'Preparing practice…':'Preparing visual lesson…'):(passagePractice?'Generate practice':'Generate visual lesson')}</button></div>}
      </section>}
      {prepared&&<><GenerationPrivacySummary rememberLessonModel={!passagePractice && !!lessonModelApprovalKey(prepared.preflight)} preflight={prepared.preflight} purpose={passagePractice?'passage-practice':'lesson'} cloudDisclosureAccepted={transfer}
        onCloudDisclosureChange={T} costConsentAccepted={cost} onCostConsentChange={C} disabled={pending}/>
        {passagePractice&&passagePracticeApprovalFingerprint(prepared)&&<label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" checked={remember} disabled={pending} onChange={event=>setRemember(event.target.checked)}/>
          Remember this approval for passage practice with this model and endpoint on this device
        </label>}
        <div className="vl-actions"><button type="button" onClick={()=>P(null)} disabled={pending}>Cancel</button>
        <button type="button" className="vl-primary" onClick={()=>void generate(true)} disabled={pending||(prepared.preflight.sendsSourceOffDevice&&!transfer)||(prepared.preflight.billable&&!cost)}>Continue with this model</button></div></>}
      {passagePractice&&savedApproval&&<div className="vl-actions">
        <button type="button" disabled={pending} onClick={()=>{
          const removed=forgetPassagePracticeApproval();
          setSavedApproval(false);
          if(!removed)E('Approval won’t be reused in this session, but couldn’t be removed from device storage.');
        }}>Forget saved model approval</button>
      </div>}
      {state&&passagePractice&&<PassagePractice exercise={state.exercise} onBack={onBack} prepareReasoning={prepare.prepareReasoning}/>}
      {state&&question&&!passagePractice&&<section className="vl-card" aria-label="Visual exercise">
        <div className="vl-prompt"><p className="vl-kicker">{state.stage===0?'01 / 02 · Predict':'02 / 02 · Independent practice'}</p><h2 ref={heading} tabIndex={-1}>{question.prompt}</h2></div>
        {visual?<LessonIllustration visual={visual}/>:state.stage===0?<p className="vl-prompt">No supported visual was returned. You can still work through the exercise.</p>:null}
        <form className="vl-answer" onSubmit={e=>{e.preventDefault();if(state.selected===null||state.done)return;const right=state.selected===question.correct;S({...state,done:right});F(right?(state.stage?'Lesson complete. ':'Correct. ')+question.feedback:question.choiceFeedback?.[state.selected]?'Not quite. '+question.choiceFeedback[state.selected]:'Not quite. Reconsider your prediction and try again.');}}>
          <fieldset disabled={state.done}><legend>{state.stage===0?'Your prediction':'Your answer'}</legend><div className="vl-choices">{question.options.map((o,i)=><label key={o}><input type="radio" name="prediction" checked={i===state.selected} onChange={()=>S({...state,selected:i})}/>{o}</label>)}</div></fieldset>
          <label className="vl-reason">Your reasoning <small>Optional (not scored)</small><input maxLength={1200} value={state.draft} readOnly={state.done} onChange={e=>S({...state,draft:e.target.value})}/></label>
          {state.stage===0&&state.hints>0&&<p className="vl-feedback">Hint {state.hints}: {state.exercise.hints[state.hints-1].text}</p>}
          <div role="status">{feedback||(state.done?(state.stage?'Lesson complete. ':'Correct. ')+question.feedback:'')}</div>
          <div className="vl-actions">
            {!state.done&&state.stage===0&&state.hints<state.exercise.hints.length&&<button type="button" onClick={()=>S({...state,hints:state.hints+1})}>Get a hint</button>}
            {!state.done&&<button type="submit" className="vl-primary" disabled={state.selected===null}>Check answer</button>}
            {state.done&&state.stage===0&&<button type="button" className="vl-primary" onClick={()=>{S({...state,stage:1,hints:0,selected:null,done:false,draft:''});F('');heading.current?.focus();}}>Try a new problem →</button>}
            {onSave&&<button type="button" disabled={saving} onClick={async()=>{SB(true);try {if(await onSave(state))F('Progress saved.');else E('Could not save progress. Try again.');}finally{SB(false);}}}>Save visual progress</button>}
          </div>
        </form>
      </section>}
    </div>
  </VisualLessonFrame>;
}
