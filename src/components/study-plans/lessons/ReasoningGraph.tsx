import { useId, useMemo, useState } from 'react';
import { useI18n } from '../../../lib/i18n';
import { projectReasoningGraph, type ReasoningRecord } from '../../../lib/study-plans/reasoningMemory';
import { Button } from '../../md3/Button';

const MAX_VISIBLE_NODES=18;
const ROW=96, GUTTER=10, WIDTH=420, CARD_HEIGHT=62;

export function ReasoningGraph({rows,onEvidence}:{
  rows:ReasoningRecord[]; onEvidence:(id:string)=>void;
}) {
  const {t}=useI18n();
  const arrow=useId().replace(/[^a-z0-9-]/gi,'');
  const [selected,setSelected]=useState<string|null>(null);
  const {graph,visible,points,height}=useMemo(()=>{
    const graph=projectReasoningGraph(rows);
    const ids=new Set<string>();
    // Keep both ends of each visible edge. The note list remains fully usable.
    for(const edge of graph.edges){
      if(ids.size+Number(!ids.has(edge.from))+Number(!ids.has(edge.to))>MAX_VISIBLE_NODES)continue;
      ids.add(edge.from);ids.add(edge.to);
    }
    const visible=graph.nodes.filter(node=>ids.has(node.id));
    const incoming=new Map<string,string[]>();
    for(const edge of graph.edges){
      if(!ids.has(edge.from)||!ids.has(edge.to))continue;
      const parents=incoming.get(edge.to)??[];
      parents.push(edge.from);incoming.set(edge.to,parents);
    }
    const depths=new Map<string,number>();
    function depth(id:string):number {
      const known=depths.get(id);
      if(known!==undefined)return known;
      const result=Math.max(-1,...(incoming.get(id)??[]).map(depth))+1;
      depths.set(id,result);return result;
    }
    const levels:typeof visible[]=[];
    for(const node of visible)(levels[depth(node.id)]??=[]).push(node);
    let row=0;
    const points=new Map<string,{x:number;y:number;width:number}>();
    for(const level of levels){
      for(let first=0;first<level.length;first+=2){
        const pair=level.slice(first,first+2), width=pair.length===1?WIDTH*0.55:WIDTH*0.42;
        pair.forEach((node,index)=>points.set(node.id,{
          x:pair.length===1?(WIDTH-width)/2:index===0?GUTTER:WIDTH-width-GUTTER,y:row*ROW+GUTTER,width,
        }));
        row++;
      }
    }
    return {graph,visible,points,height:Math.max(120,row*ROW)};
  },[rows]);
  if(!visible.length)return null;
  const active=graph.nodes.find(node=>node.id===selected);
  const connected=active ? graph.edges.filter(edge=>edge.from===active.id||edge.to===active.id) : [];
  const nodeFor=(id:string)=>graph.nodes.find(node=>node.id===id);
  return <details className="min-w-0 rounded border border-border p-2">
    <summary className="min-h-9 cursor-pointer font-semibold">{t('studyPlans.reasoningGraph.title','Reasoning graph')}</summary>
    <p className="mb-1">{t('studyPlans.reasoningGraph.legend','Arrows connect reasoning used in a check to its source proposition. Matching text shares a node; arrows are not a claim of formal proof.')}</p>
    <p className="mb-2 text-xs text-muted-foreground">{t('studyPlans.reasoningGraph.count','{nodes} ideas · {edges} links',{
      nodes:graph.nodes.length,edges:graph.edges.length,
    })} {visible.length<graph.nodes.length&&t('studyPlans.reasoningGraph.showing','(Showing {count} ideas; all verified notes are below.)',{count:visible.length})}</p>
    <div className="max-h-[min(52dvh,420px)] overflow-y-auto rounded bg-background">
      <div className="relative w-full" style={{height}}>
        <svg aria-hidden="true" viewBox={`0 0 ${WIDTH} ${height}`} preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full">
          <defs><marker id={arrow} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <path d="M0 0 L7 3.5 L0 7 Z" className="fill-primary" />
          </marker></defs>
          {graph.edges.map(edge=>{
            const from=points.get(edge.from),to=points.get(edge.to);
            if(!from||!to)return null;
            const x=from.x+from.width/2,y=from.y+CARD_HEIGHT,
              a=to.x+to.width/2,b=to.y-4,middle=y+(b-y)*0.5;
            return <path key={JSON.stringify([edge.from,edge.to])} d={`M${x} ${y} C${x} ${middle},${a} ${middle},${a} ${b}`}
              fill="none" markerEnd={`url(#${arrow})`} strokeWidth={edge.from===selected||edge.to===selected?2:1.2}
              className="stroke-primary" vectorEffect="non-scaling-stroke"/>;
          })}
        </svg>
        {visible.map(node=>{
          const point=points.get(node.id)!;
          return <button key={node.id} type="button" aria-pressed={selected===node.id}
            title={node.text} onClick={()=>setSelected(node.id)}
            className={'absolute rounded-md border px-1.5 py-1 text-left focus-visible:outline-2 focus-visible:outline-primary '+
              (selected===node.id?'border-primary bg-surface-container-high':'border-border bg-surface-container-low')}
            style={{left:`${100*point.x/WIDTH}%`,width:`${100*point.width/WIDTH}%`,top:point.y,height:CARD_HEIGHT}}>
            <span className="line-clamp-1 text-[10px] font-semibold text-muted-foreground">
              {node.proposition?t('studyPlans.reasoningGraph.proposition','Proposition'):t('studyPlans.reasoningGraph.premise','Learner reasoning')}
            </span>
            <span className="line-clamp-2 break-words text-xs font-medium">{node.text}</span>
          </button>;
        })}
      </div>
    </div>
    {active&&<section aria-label={t('studyPlans.reasoningGraph.selected','Graph idea and evidence')} className="mt-2 space-y-2 rounded border border-border p-2 [overflow-wrap:anywhere]">
      <h4 className="font-semibold">{active.text}</h4>
      <ul className="list-disc space-y-1 ps-5">{connected.map(edge=><li key={JSON.stringify([edge.from,edge.to])}>
        {edge.from===active.id?t('studyPlans.reasoningGraph.connectedTo','Used to explain: {text}',{text:nodeFor(edge.to)?.text??''})
          :t('studyPlans.reasoningGraph.connectedFrom','Learner reasoning: {text}',{text:nodeFor(edge.from)?.text??''})}
      </li>)}</ul>
      <div className="flex flex-wrap gap-1">{[...active.evidence].map((id,index)=><Button key={id} variant="text" size="sm" onClick={()=>onEvidence(id)}>
        {t('studyPlans.reasoningGraph.evidence','View evidence {number}',{number:index+1})}</Button>)}</div>
    </section>}
  </details>;
}
