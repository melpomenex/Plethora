import { lazy, Suspense, useId } from 'react';
import type { LessonVisual } from '../../../lib/ai/schemas/lessonVisual';
const MathPlot=lazy(()=>import('./InteractiveMathPlot'));
const Molecule=lazy(()=>import('./MoleculeVisual'));

export function LessonIllustration({ visual }: { visual: LessonVisual }) {
  return <figure className="vl-card">
    <figcaption className="vl-prompt vl-kicker">{visual.kind === 'molecule' ? 'Molecular structure' : 'AI-generated illustration'}</figcaption>
    {visual.kind === 'sequence' ? <ol className="vl-sequence">
      {visual.labels.map((label,i) => <li key={label}><span aria-hidden="true">{i+1}.</span> {label}</li>)}
    </ol> : <Suspense fallback={<p className="vl-prompt">Drawing diagram…</p>}>
      {visual.kind==='quadratic'?<MathPlot key={`${visual.a}:${visual.b}:${visual.c}`} visual={visual}/>:
       visual.kind==='molecule'?<Molecule key={visual.molecule} molecule={visual.molecule}/>:
       visual.kind==='incline'?<Incline visual={visual}/>:<RelationshipGraph visual={visual}/>}
    </Suspense>}
  </figure>;
}

function RelationshipGraph({visual}:{visual:Extract<LessonVisual,{kind:'graph'}>}) {
  const id=useId(), n=visual.labels.length;
  const nodes=visual.labels.map((label,i)=>{
    const angle=2*Math.PI*i/n-Math.PI/2;
    return {label,x:300+216*Math.cos(angle),y:155+112*Math.sin(angle)};
  });
  return <div className="vl-graph"><svg viewBox="0 0 600 310" role="img" aria-label="Directed relationship diagram">
    <defs><marker id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5 0 10Z" fill="var(--vl-force)"/></marker></defs>
    {visual.edges.map(([from,to])=>{
      const a=nodes[from], b=nodes[to],dx=b.x-a.x,dy=b.y-a.y;
      const inset=1/Math.max(Math.abs(dx)/78,Math.abs(dy)/29);
      const reverse=visual.edges.some(([f,t])=>f===to&&t===from);
      const middleX=(a.x+b.x)/2+(reverse?dy*.10:0),middleY=(a.y+b.y)/2-(reverse?dx*.10:0);
      return <path key={from+':'+to} d={`M ${a.x+dx*inset} ${a.y+dy*inset} Q ${middleX} ${middleY} ${b.x-dx*inset} ${b.y-dy*inset}`} stroke="var(--vl-force)" strokeWidth="2.5" fill="none" markerEnd={`url(#${id})`}/>;
    })}
    {nodes.map(({label,x,y})=><g key={label}>
      <rect x={x-76} y={y-27} width="152" height="54" rx="9" fill="var(--color-surface-container-high)" stroke="var(--vl-border)"/>
      <foreignObject x={x-71} y={y-24} width="142" height="48"><div className="vl-graph-label">{label}</div></foreignObject>
    </g>)}
  </svg><details><summary>Read relationships</summary><ul>{visual.edges.map(([a,b])=><li key={a+':'+b}>{visual.labels[a]} → {visual.labels[b]}</li>)}</ul></details></div>;
}

function Incline({visual}:{visual:Extract<LessonVisual,{kind:'incline'}>}) {
  const id=useId(), a=visual.angle*Math.PI/180, x=248, y=144, run=140, rise=Math.tan(a)*run;
  const uphill=visual.rise==='left'?-1:1;
  const top=x+uphill*run, foot=x-uphill*run, baseY=y+rise;
  const nx=-uphill*Math.sin(a), ny=-Math.cos(a);
  const centerX=x+15*nx, centerY=y+15*ny;
  const normalX=centerX+68*nx, normalY=centerY+68*ny;
  const gravityY=centerY+72;
  const description = `Ramp at ${visual.angle} degrees rising to the ${uphill===-1?'left':'right'}`;
  return <div className="vl-canvas"><svg viewBox="0 0 480 275" role="img" aria-label={description+(visual.forces==='none'?'':visual.forces==='weight'?' with weight shown':' with weight and normal forces shown')}>
    <defs><marker id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5 0 10Z" fill="var(--vl-force)"/></marker></defs>
    <path data-incline-profile="" d={`M ${foot} ${baseY} L ${top} ${y-rise} V ${baseY} Z`} fill="var(--color-surface-container-high)" stroke="currentColor" strokeWidth="2"/>
    <rect x={x-20} y={y-30} width="40" height="30" rx="4" fill="#c7804f" transform={`rotate(${-uphill*visual.angle},${x},${y})`}/>
    <text x={foot+uphill*31} y={baseY-7} textAnchor="middle" fill="currentColor">{visual.angle}°</text>
    {visual.forces!=='none'&&<g><line data-incline-force="weight" x1={centerX} y1={centerY} x2={centerX} y2={gravityY} stroke="var(--vl-force)" strokeWidth="3" markerEnd={`url(#${id})`}/><text x={centerX+7} y={gravityY} fill="var(--vl-force)">mg</text></g>}
    {visual.forces==='both'&&<g><line data-incline-force="normal" x1={centerX} y1={centerY} x2={normalX} y2={normalY} stroke="var(--vl-force)" strokeWidth="3" markerEnd={`url(#${id})`}/><text x={normalX-uphill*9} y={normalY-4} textAnchor="middle" fill="var(--vl-force)">N</text></g>}
  </svg></div>;
}
