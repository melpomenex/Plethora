import { useEffect, useId, useRef, useState } from 'react';
import { Mafs, Coordinates, Plot } from 'mafs';
import 'mafs/core.css';
import type { LessonVisual } from '../../../lib/ai/schemas/lessonVisual';

type Coefficients=Pick<Extract<LessonVisual,{kind:'quadratic'}>,'a'|'b'|'c'>;
export default function InteractiveMathPlot({visual}:{visual:Coefficients}) {
  const [coeff,C]=useState(visual), [engine,E]=useState<'Mafs'|'JSXGraph'>('Mafs');
  const [failed,F]=useState(false);
  const root=useRef<HTMLDivElement>(null);
  const id=useId().replace(/[^\w-]/g,'');
  const {a,b,c}=coeff;
  const f=(x:number)=>a*x*x+b*x+c;
  const y=Math.max(5,Math.abs(f(-4)),Math.abs(f(4)),Math.abs(c))*1.08;
  useEffect(()=>{
    if(engine!=='JSXGraph')return;
    let live=true,clean:undefined|(()=>void);
    void import('jsxgraph').then(({default:JXG})=>{
      if(!live||!root.current)return;
      const board=JXG.JSXGraph.initBoard(root.current,{boundingbox:[-4,y,4,-y],axis:true,showCopyright:false,showNavigation:false,showInfobox:false});
      clean=()=>JXG.JSXGraph.freeBoard(board);
      board.create('functiongraph',[(x:number)=>a*x*x+b*x+c,-4,4],{strokeColor:'#c57242',strokeWidth:3});
    }).catch(()=>{if(live)F(true);});
    return ()=>{live=false;clean?.();};
  },[engine,a,b,c,y]);
  return <div className="vl-plot">
    <p>y = ({a})x² + ({b})x + ({c})</p>
    <div className="vl-plot-toolbar">
      {(['Mafs','JSXGraph'] as const).map(v=><button key={v} type="button" aria-pressed={engine===v} onClick={()=>{F(false);E(v);}}>{v}</button>)}
      {(['a','b','c'] as const).map(k=><label key={k}>{k}<input type="range" aria-label={`Coefficient ${k}`} min="-10" max="10" step=".25" value={coeff[k]} onChange={ev=>C({...coeff,[k]:ev.currentTarget.valueAsNumber})}/></label>)}
      <button type="button" onClick={()=>C(visual)}>Reset plot</button>
    </div>
    {engine==='Mafs'?<Mafs height={218} viewBox={{x:[-4,4],y:[-y,y]}} preserveAspectRatio={false}><Coordinates.Cartesian subdivisions={1} yAxis={{lines:Math.max(1,Math.ceil(y/4))}}/><Plot.OfX y={f} domain={[-4,4]}/></Mafs>:
      failed?<p>JSXGraph could not render this plot. Switch to Mafs.</p>:<div ref={root} id={id} aria-label="JSXGraph plot" style={{width:'100%',height:218}}/>}
  </div>;
}
