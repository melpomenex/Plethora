import { useEffect, useRef, useState } from 'react';
import type { StudyPlanDetail, StudyPlanVersionNode } from '../../../types/learningPaths';
import { adaptiveGraphTask, runAdaptiveGraph } from '../../../lib/ai/tasks/definitions/adaptiveGraphTask';
import { adaptiveSources, readAdaptiveMemory } from '../../../lib/study-plans/adaptiveLesson';
import { usesLocalAdaptiveStream } from '../../../lib/study-plans/generation/preflight';
import { adaptivePrerequisites, canKeepAdaptiveLink, changeAdaptiveLink, discoveryCandidates, graphQuoteMatches,
  loadAdaptiveLinks, type AdaptiveGraphLink } from '../../../lib/study-plans/graph/adaptation';
import { prepareLessonHelp, verifyLessonHelpSources } from '../../../lib/study-plans/lessonHelp';
import { studyErrorMessage } from '../../../lib/study-plans/studyErrorMessage';
import { t, useI18n } from '../../../lib/i18n';
import { Button } from '../../md3/Button';
import { GenerationPrivacySummary } from '../GenerationPrivacySummary';

type Prepared = Awaited<ReturnType<typeof prepareLessonHelp>>;
const scopeFingerprint = (p: Prepared) => JSON.stringify([
  p.preflight.model, p.preflight.providerId, p.preflight.generationDestination, p.preflight.billable,
  p.preflight.maximumModelCalls, p.sourceRefs.map(ref=>[ref.id,ref.revision,ref.excerptSha256]),
]);
const label = (key: string, values?: Record<string, string>) => t('studyPlans.adaptiveGraph.' + key, values);

export function AdaptiveGraphPanel({detail,node,onLinksChange}:{ detail:StudyPlanDetail; node:StudyPlanVersionNode; onLinksChange:()=>void }) {
  useI18n();
  const [kept, setKept] = useState(()=>loadAdaptiveLinks(detail));
  const [suggestions, setSuggestions] = useState<AdaptiveGraphLink[]>([]);
  const [consent, setConsent] = useState<Prepared|null>(null);
  const [transfer,setTransfer] = useState(false), [cost,setCost] = useState(false);
  const [notPersisted,setNotPersisted] = useState(false);
  const [working,setWorking] = useState(false), [notice,setNotice] = useState(''), [error,setError] = useState('');
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>active.current?.abort(),[]);
  const modelOnly=detail.version.knowledgeAuthority.kind==='model-only';
  const manual=detail.version.knowledgeAuthority.kind==='manual';
  const sources=adaptiveSources(detail,node);
  const nodes=new Map(detail.version.nodes.filter(n=>n.included).map(n=>[n.nodeId,n]));
  const direct=adaptivePrerequisites(detail).filter(link=>link.dependentNodeId===node.nodeId &&
    link.support!=='unsupported' && nodes.has(link.prerequisiteNodeId));
  const statuses=readAdaptiveMemory(detail,node,0,[...new Set(direct.map(link=>nodes.get(link.prerequisiteNodeId)!))]).evidence;

  function cancel() {
    active.current?.abort(); active.current=null;
    setWorking(false); setConsent(null);
  }

  async function discover(approved=false) {
    if(active.current || manual) return;
    const controller=new AbortController();
    active.current=controller; setWorking(true); setError(''); setNotice(''); setSuggestions([]);
    try {
      const inspection=await prepareLessonHelp(detail.version,sources,undefined,adaptiveGraphTask,'adaptive-graph-v1');
      if(controller.signal.aborted)return;
      // Give an informative empty result without asking the user to approve a call we will not make.
      const eligible = (p:Prepared) => {
        const allowed=new Set(p.sourceRefs.map(ref=>ref.documentId).filter(id=>
          p.live?.resolvedDocuments.some(doc=>doc.documentId===id&&!doc.isAiExcluded&&
            (!p.preflight.sendsSourceOffDevice||!doc.isLocalOnly))));
        if(!modelOnly&&(!p.sourceRefs.length||p.sourceRefs.some(ref=>!allowed.has(ref.documentId))))return null;
        return discoveryCandidates(detail,node,allowed,loadAdaptiveLinks(detail));
      };
      const inspectedCandidates=eligible(inspection);
      if(!inspectedCandidates){setConsent(null);setError(label('noSource'));return;}
      if(!inspectedCandidates.length){setConsent(null);setNotice(label('noCandidates'));return;}
      let prepared=inspection;
      if(!inspection.preflight.featureAllowed){
        if(!approved || !consent || scopeFingerprint(consent)!==scopeFingerprint(inspection)){
          setTransfer(false); setCost(false); setConsent(inspection); return;
        }
        prepared=await prepareLessonHelp(detail.version,sources,
          {route:inspection.route,transfer,cost,signal:controller.signal},adaptiveGraphTask,'adaptive-graph-v1');
      }
      if(controller.signal.aborted)return;
      if(!prepared.preflight.featureAllowed || scopeFingerprint(prepared)!==scopeFingerprint(inspection)){
        setConsent(null); setError(label('scopeChanged')); return;
      }
      setConsent(null);
      setNotPersisted(!prepared.approvalStored);
      const candidates=eligible(prepared);
      if(!candidates){setError(label('noSource'));return;}
      if(!candidates.length){setNotice(label('noCandidates'));return;}
      const local=usesLocalAdaptiveStream(prepared.route);
      const excerpts=prepared.excerpts.map(excerpt=>excerpt.slice(0,local?650:1400));
      const {output}=await runAdaptiveGraph({title:node.title,objective:node.learningObjectives[0]??'',
        candidates:candidates.map(candidate=>candidate.title),excerpts,modelOnly},
        {provider:prepared.route.provider,signal:controller.signal,...(local?{timeoutMs:240_000,maxOutputTokens:750}:{})});
      if(controller.signal.aborted)return;
      const existing=loadAdaptiveLinks(detail);
      const valid=output.flatMap(row=>{
        const link={prerequisiteNodeId:candidates[row.candidate].nodeId,dependentNodeId:node.nodeId,
          rationale:row.rationale,sourceId:prepared.sourceRefs[row.source]?.id??null,quote:row.quote};
        return canKeepAdaptiveLink(detail,link,existing)?[link]:[];
      });
      setSuggestions(valid);
      if(!valid.length)setNotice(label('noLinks',{count:String(candidates.length)}));
    } catch (cause) {
      if(!controller.signal.aborted)setError(studyErrorMessage(cause,label('failure')));
    } finally {
      if(active.current===controller){active.current=null;setWorking(false);}
    }
  }

  async function change(link:AdaptiveGraphLink,keep:boolean) {
    if(active.current)return;
    const controller=new AbortController();
    active.current=controller; setWorking(true);setError('');setNotice('');
    try {
      if(keep && !modelOnly) {
        const {refs,live}=await verifyLessonHelpSources(detail.version,sources);
        if(!refs.some(ref=>ref.id===link.sourceId && graphQuoteMatches(link.quote,ref.excerpt) &&
          live?.resolvedDocuments.some(doc=>doc.documentId===ref.documentId&&!doc.isAiExcluded))) {
          setSuggestions([]);setError(label('scopeChanged'));return;
        }
      }
      if(controller.signal.aborted)return;
      if(!changeAdaptiveLink(detail,link,keep)){setError(label('notSaved'));return;}
      setKept(loadAdaptiveLinks(detail));
      onLinksChange();
      setSuggestions(rows=>rows.filter(row=>row.prerequisiteNodeId!==link.prerequisiteNodeId));
      setNotice(label(keep?'kept':'removed'));
    }catch{
      if(!controller.signal.aborted){setSuggestions([]);setError(label('scopeChanged'));}
    }finally{
      if(active.current===controller){active.current=null;setWorking(false);}
    }
  }

  return <details className="min-w-0 rounded-xl border border-border bg-surface-container-low p-3 [overflow-wrap:anywhere]">
    <summary className="min-h-11 cursor-pointer font-semibold">{label('title')}</summary>
    <section aria-label={label('title')} className="space-y-3 text-sm">
      <p>{label('forTopic',{title:node.title})}</p>
      <p className="text-muted-foreground">{label('description')}</p>
      {direct.length>0 && <ul className="space-y-2">
        {direct.map(edge=>{
          const topic=nodes.get(edge.prerequisiteNodeId)!;
          const local=kept.find(row=>row.prerequisiteNodeId===topic.nodeId && row.dependentNodeId===node.nodeId);
          return <li key={topic.nodeId} className="rounded-lg border border-border p-3">
            <p><strong>{topic.title}</strong> · {label(local?'personal':'authored')} · {label(statuses[topic.nodeId]?.status??'unchecked')}</p>
            {local&&<>
              <p>{local.rationale}</p>
              {local.quote&&<details><summary className="cursor-pointer">{label('quote')}</summary><blockquote>{local.quote}</blockquote></details>}
              {modelOnly&&<p>{label('unverified')}</p>}
              <Button variant="text" size="sm" className="min-h-11 whitespace-normal text-left" disabled={working||!!consent}
                onClick={()=>void change(local,false)}>{label('remove')}</Button>
            </>}
          </li>;
        })}
      </ul>}
      {notPersisted&&<p role="status">{label('sessionOnly')}</p>}
      {error&&<p role="alert">{error}</p>}
      {notice&&<p role="status">{notice}</p>}
      {working&&<div className="flex flex-wrap items-center gap-2">
        <p role="status">{label('waiting')}</p>
        <Button variant="text" size="sm" className="min-h-11" onClick={cancel}>{label('cancel')}</Button>
      </div>}
      {!manual && !consent && <Button variant="tonal" size="sm" className="min-h-11 max-w-full whitespace-normal"
        disabled={working||(!modelOnly&&!Object.keys(sources).length)}
        onClick={()=>void discover()}>{label('discover')}</Button>}
      {!modelOnly&&!Object.keys(sources).length&&<p>{label('noSource')}</p>}
      {modelOnly&&<p className="text-muted-foreground">{label('unverified')}</p>}
      {consent&&<div className="space-y-2">
        <p>{label('approvalScope')}</p>
        <GenerationPrivacySummary preflight={consent.preflight} purpose="adaptive-graph" disabled={working}
          cloudDisclosureAccepted={transfer} onCloudDisclosureChange={setTransfer}
          costConsentAccepted={cost} onCostConsentChange={setCost}/>
        <div className="flex flex-wrap gap-2">
          <Button variant="filled" size="sm" className="min-h-11 max-w-full whitespace-normal"
            disabled={working||(consent.preflight.sendsSourceOffDevice&&!transfer)||(consent.preflight.billable&&!cost)}
            onClick={()=>void discover(true)}>{label('confirm')}</Button>
          <Button variant="text" size="sm" className="min-h-11" onClick={cancel}>{label('cancel')}</Button>
        </div>
      </div>}
      {suggestions.map(link=><article key={link.prerequisiteNodeId} className="space-y-2 rounded-lg border border-border p-3">
        <h4 className="font-semibold">{nodes.get(link.prerequisiteNodeId)?.title}</h4>
        <p>{link.rationale}</p>
        {link.quote&&<blockquote>{link.quote}</blockquote>}
        <div className="flex flex-wrap gap-2">
          <Button variant="filled" size="sm" className="min-h-11 max-w-full whitespace-normal" disabled={working}
            onClick={()=>void change(link,true)}>{label('keep')}</Button>
          <Button variant="text" size="sm" className="min-h-11" disabled={working}
            onClick={()=>setSuggestions(rows=>rows.filter(row=>row!==link))}>{label('dismiss')}</Button>
        </div>
      </article>)}
    </section>
  </details>;
}
