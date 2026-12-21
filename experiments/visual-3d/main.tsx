import {Lab,Svg} from './dust/Lab'
import React,{useState,useMemo,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {CubeFocus,Sidebar,Sun,Moon,FloppyDisk,Export,UploadSimple,ArrowBendUpLeft,ArrowBendUpRight,Columns,Pause,Play,SkipForward,ArrowCounterClockwise,Code,Eye,EyeSlash} from '@phosphor-icons/react'
import type {Scene,Frame,Patch,Request3D,Result3D} from '../../src/lib/visuals/three/types'
import type {Viewer,Pose} from '../../src/lib/visuals/three/render'
import {compile,validate,patch,duration,controls,demoFor,template} from '../../src/lib/visuals/three/core'
import {download,reopen,save,type Snapshot} from '../../src/lib/visuals/three/persistence'
import {Gallery} from './Gallery'
import Viewport from './Viewport'
import {Composer} from './Composer'
import {scienceOpeningView} from './studyScienceRepairs'
import {HostedBench} from './HostedBench'
import type {StudyResult} from './studyAnswer'
import './style.css'

const initial=template('cross')
const fmt=(x:number|string)=>typeof x==='number'?String(+x.toPrecision(5)):x
const pretty=(s:unknown)=>JSON.stringify(s,null,2)
const phases=['Predict','Explore','Explain','Try','Reflect']
function App(){
 const [engine,switchTo]=useState("Structured 3D")
 const selector=<select aria-label="Engine" value={engine} onChange={e=>switchTo(e.target.value)}><option>Structured 3D</option><option>SVG</option><option>Sandflow Dust</option></select>
 const [study,setStudy]=useState<StudyResult>()
 const [scene,setScene]=useState(initial),[past,history]=useState<Scene[]>([]),[future,redo]=useState<Scene[]>([])
 const [drawer,sidebar]=useState(innerWidth>=1080),[dark,theme]=useState(matchMedia('(prefers-color-scheme: dark)').matches)
 const [tab,panel]=useState('Controls'),[message,notify]=useState(''),[spec,code]=useState(''),[log,report]=useState<Result3D>(),[stats,measure]=useState({})
 const [time,seek]=useState(0),[playing,play]=useState(false),[loop,cycle]=useState(true),[speed,rate]=useState(1),[visible,inView]=useState(true)
 const [step,stage]=useState(0),[answer,predict]=useState(''),[selected,select]=useState(''),[prompt,setPrompt]=useState('')
 const [serial,refresh]=useState(0),[instance,bump]=useState(0),[recent,collect]=useState<Snapshot[]>([]),[meta,metadata]=useState<Partial<Snapshot>>({})
 const [other,pin]=useState<Snapshot>(),[blind,mask]=useState(true),[sync,bind]=useState(true)
 const left=useRef<Viewer|undefined>(undefined),right=useRef<Viewer|undefined>(undefined)
 const demo=demoFor(scene),lesson=demo?.lesson,total=duration(scene)
 const frame=useMemo(()=>compile(scene,time),[scene,time])
 const pair=useMemo(()=>other&&compile(other.scene,other.time),[other])
 const snapshot=():Snapshot=>({...meta,scene,past:past.slice(-8),time,prediction:answer,stage:step,camera:left.current?.pose()})
 function open(s:Snapshot){
 setStudy(undefined)
 try{
 const valid=validate(s.scene)
 compile(valid,s.time)
 setScene(valid);metadata(s);seek(s.time);history(s.past??[]);redo([]);select('');predict(s.prediction??'');stage(s.stage??0)
 play(false);notify('');panel('Controls');bump(x=>x+1)
 if(s.prompt)setPrompt(s.prompt)
 if(innerWidth<1080)sidebar(false)
 }catch(e){notify(String(e))}
 }
 function commit(s:Scene){
 compile(s,Math.min(time,duration(s)))
 history([...past.slice(-38),scene]);redo([]);setScene(s);seek(Math.min(time,duration(s)));notify('')
 }
 function edit(op:Patch){try{commit(patch(scene,op))}catch(e){notify(String(e))}}
 function undo(){
 if(!past.length)return
 redo([scene,...future]);setScene(past.at(-1)!);history(past.slice(0,-1));seek(0);play(false);notify('')
 }
 function advance(t:number){
 try{compile(scene,t);seek(t)}catch(e){play(false);notify(String(e))}
 }
 useEffect(()=>{
 if(!playing||!visible||!total)return
 let token=0,prev=performance.now(),cursor=time
 function tick(now:number){
 const dt=(now-prev)/1000
 if(!document.hidden&&dt>=(innerWidth<760?.032:.015)){
 cursor+=Math.min(dt,.1)*speed;prev=now
 if(cursor>=total){if(loop)cursor%=total;else{advance(total);play(false);return}}
 advance(cursor)
 }
 token=requestAnimationFrame(tick)
 }
 token=requestAnimationFrame(tick)
 return ()=>cancelAnimationFrame(token)
 },[playing,visible,speed,scene,loop,total])
 useEffect(()=>{
 if(tab!=='Inspect')return
 const update=()=>measure({...left.current?.stats,heapMB:(performance as any).memory?.usedJSHeapSize/1e6||undefined})
 update()
 const id=setInterval(update,1000)
 return ()=>clearInterval(id)
 },[tab])
 useEffect(()=>{code(pretty(scene))},[scene])
 function finish(r:Result3D,req:Request3D){
 report(r)
 if(r.scene){
 const s={scene:r.scene,time:0,provider:req.provider,model:req.model,strategy:r.strategy,prompt:req.prompt}
 collect(a=>[s,...a].slice(0,500))
 if(req.previous){commit(r.scene);metadata(s)}else open(s)
 }
 notify(r.message)
 }
 function finishStudy(r:StudyResult,prompt:string,model:string,provider='openrouter'){
 if(r.explanation)play(false)
 finish(r,{prompt,provider,model})
 setStudy(r.explanation?r:undefined)
 if(r.scene&&r.initialTime!==undefined)seek(r.initialTime)
 }
 const textOnly=Boolean(study?.explanation&&!study.scene)
 function grade(preference:string){
 try{
 const key='lab-review:'+Date.now()
 localStorage.setItem(key,JSON.stringify({a:other,b:snapshot(),preference,blind}))
 notify('Review saved on this device.')
 }catch(e){notify(String(e))}
 }
 function syncTo(v:Viewer|undefined,p:Pose){
 if(!v||!sync)return
 const current=v.pose()
 const diff=(a:Pose)=>a.eye.map((x,i)=>x-a.target[i])
 const d=diff(p),scale=Math.hypot(...diff(current))/Math.max(.000001,Math.hypot(...d))
 v.restore({...p,target:current.target,eye:d.map((x,i)=>current.target[i]+x*scale) as Pose['eye']},true)
 }
 const presentation = meta.strategy==='vetted-study'
  ? scene.id==='enantiomers' ? {view:'Front' as const,labels:false,legend:true}
   : scene.id==='tunneling'||scene.template==='refraction' ? {view:'Front' as const,labels:true}
   : scene.template==='magnetic' ? {view:'Top' as const,labels:true}
    : {labels:true}
  : meta.strategy==='study-science-correction' ? {view:scienceOpeningView(scene),labels:true} : undefined
 const viewport=<Viewport key="current" scene={scene} frame={frame} selected={selected} select={select} edit={edit} link={left} active={inView} initial={meta.camera} presentation={presentation} instance={instance} dark={dark} sync={p=>syncTo(right.current,p)}/>
 if(engine!=="Structured 3D")return <div className={"app dustApp "+(dark?"dark":"")}><header><div className="brand"><CubeFocus/>Plethora</div>{selector}<button aria-label="Theme" onClick={()=>theme(!dark)}><Sun/></button></header>{engine==="SVG"?<Svg/>:<Lab current={snapshot()}/>}</div>
 return <div className={'app '+(dark?'dark ':'')+(drawer?'expanded ':'')+(other?'compare':'')}>
 <header>
 <button aria-label="Gallery" onClick={()=>sidebar(!drawer)}><Sidebar/></button>
 <div className="brand"><CubeFocus weight="duotone"/>Plethora <span>Spatial lab</span></div>
 {selector}
 <div className="spacer"/>
 <button aria-label="Undo" disabled={!past.length} onClick={undo}><ArrowBendUpLeft/></button>
 <button aria-label="Redo" disabled={!future.length} onClick={()=>{history([...past,scene]);setScene(future[0]);redo(future.slice(1));seek(0);play(false)}}><ArrowBendUpRight/></button>
 <button aria-label="Theme" onClick={()=>theme(!dark)}>{dark?<Sun/>:<Moon/>}</button>
 <button aria-label="Compare" aria-pressed={!!other} onClick={()=>{pin(other?undefined:snapshot());mask(true)}}><Columns/><span>Compare</span></button>
 <label className="file" title="Import JSON"><UploadSimple/><input type="file" aria-label="Import JSON" accept=".json" onChange={async e=>{
 const file=e.target.files?.[0];e.target.value=''
 if(!file)return
 try{if(file.size>655360)throw Error('File too large');open(reopen(await file.text()))}catch(e){notify(String(e))}
 }}/></label>
 <button aria-label="Export JSON" onClick={()=>download(new Blob([pretty(snapshot())],{type:'application/json'}),scene.id+'.json')}><Export/></button>
 <button disabled={textOnly} className="primary" aria-label="Save" onClick={()=>{try{save(snapshot());refresh(serial+1);notify('Saved in Gallery → Saved.')}catch(e){notify(String(e))}}}><FloppyDisk/><span>Save</span></button>
 </header>
 {drawer&&<Gallery dust={()=>{switchTo('Sandflow Dust');requestAnimationFrame(()=>document.getElementById('dust-gallery')?.scrollIntoView())}} serial={serial} current={scene.id} open={open} generated={recent} notify={notify}/>}
 <main>
 <section className="workspace">
 {study?.explanation&&<section className="notice study-answer" aria-label="Study answer">
 <div><strong>Answer</strong><p style={{whiteSpace:'pre-wrap'}}>{study.explanation}</p></div>
 </section>}
 {!textOnly&&<><div className="heading"><div><div className="caption">{demo?.subject??'Custom geometry'} <span> / </span> {demo?.accuracy??'illustrative'} {scene.objects.length>0&&demo?' + illustrative additions':''}</div>
 <h1>{scene.title}</h1></div>
 <button aria-label="Inspector" onClick={()=>panel(tab==='Inspect'?'Controls':'Inspect')}><Code/>Inspect</button></div>
 <p className="objective">{scene.objective||demo?.objective||'Explore the construction. Dimensions are illustrative.'}</p>
 {other&&pair?<><div className="pair">
 <div><b>A · {blind?'Pinned':other.model||other.scene.title}</b><Viewport scene={other.scene} frame={pair} selected="" select={()=>{}} edit={op=>{try{pin({...other,scene:patch(other.scene,op)})}catch(e){notify(String(e))}}} link={right} instance={0} dark={dark} initial={other.camera} sync={p=>syncTo(left.current,p)}/></div>
 <div><b>B · {blind?'Current':meta.model||scene.title}</b>{viewport}</div>
 </div><div className="row"><button onClick={()=>mask(!blind)}>{blind?'Reveal':'Blind'}</button><button aria-pressed={sync} onClick={()=>bind(!sync)}>Link rotation</button>
 {['A','Tie','B','Neither'].map(g=><button key={g} onClick={()=>grade(g)}>{g}</button>)}</div></>:viewport}
 {total>0&&<div className="transport row">
 <button aria-label={playing?'Pause':'Play'} onClick={()=>{if(time===total)seek(0);play(!playing)}}>{playing?<Pause weight="fill"/>:<Play weight="fill"/>}</button>
 <button aria-label="Restart" onClick={()=>{play(false);seek(0)}}><ArrowCounterClockwise/></button>
 <button aria-label="Step" onClick={()=>{play(false);advance(Math.min(total,time+1/60))}}><SkipForward/></button>
 <input aria-label="Time" type="range" min="0" max={total} step=".001" value={time} onChange={e=>{play(false);advance(+e.target.value)}}/>
 <output>{time.toFixed(2)} s</output>
 <select aria-label="Speed" value={speed} onChange={e=>rate(+e.target.value)}>{[.25,.5,1,2,4].map(n=><option key={n} value={n}>{n}×</option>)}</select>
 <button aria-pressed={loop} onClick={()=>cycle(!loop)}>Loop</button></div>}
 <div className="values">{Object.entries(frame.values).map(([k,v])=><div key={k}><small>{k}</small><strong>{fmt(v)}</strong></div>)}</div>
 </>}
 {message&&<div className="notice" role="status">{message}<button aria-label="Dismiss" onClick={()=>notify('')}>×</button></div>}
 <HostedBench selection={JSON.stringify([instance,scene.revision,prompt])} show={(result,c,model)=>finish(result,{prompt:c.prompt,provider:'openrouter',model})}
  showCustom={finishStudy} notify={notify}
  composer={hosted=><Composer current={scene} view={left} prompt={prompt} setPrompt={setPrompt} undo={undo} finish={finish} finishVetted={(r,q)=>finishStudy(r,q,'Vetted builder','offline')} notify={notify} hosted={hosted}/>}/>
 </section>
 {!textOnly&&<aside className="inspector">
 <div className="tabs">{['Controls',...(lesson?['Lesson']:[]),'Inspect'].map(t=><button key={t} aria-pressed={t===tab} onClick={()=>panel(t)}>{t}</button>)}</div>
 {tab==='Inspect'?<>
 <h3>Scene · revision {scene.revision}</h3>
 <textarea aria-label="Scene JSON" className="json" value={spec} onChange={e=>code(e.target.value)}/>
 <button className="primary" onClick={()=>{try{commit(validate(spec))}catch(e){notify(String(e))}}}>Validate & apply</button>
 <h3>Revisions</h3><div className="row">{past.map((s,i)=><button key={i} onClick={()=>{redo([...past.slice(i+1),scene,...future]);history(past.slice(0,i));setScene(s);seek(0);play(false)}}>r{s.revision}</button>)}</div>
 <h3>Runtime</h3><pre>{pretty({parts:frame.parts.length,...stats,checks:frame.checks})}</pre>
 <h3>Generation</h3><pre>{pretty({provider:meta.provider,model:meta.model,...log,scene:undefined})}</pre>
 </>:<>
 {lesson&&tab==='Lesson'&&<div className="lesson">
 <div className="caption">{step+1} / 5</div><h2>{phases[step]}</h2>
 <p>{[lesson.predict,lesson.explore,lesson.explain,lesson.try,lesson.assess(scene.params,frame)?lesson.success:lesson.retry][step]}</p>
 {step===0&&<textarea placeholder="Your prediction" value={answer} onChange={e=>predict(e.target.value)}/>}
 {step===4&&<p>Your prediction · {answer||'Skipped'}</p>}
 <div className="bar"><button disabled={!step} onClick={()=>stage(step-1)}>Back</button><button className="primary" onClick={()=>stage((step+1)%5)}>{step===4?'Repeat':step===3?'Check result':'Next'}</button></div>
 </div>}
 <div className="bar"><h3>Parameters</h3><button onClick={()=>{try{const reset=validate({...scene,hidden:[],params:{},revision:scene.revision+1});seek(0);play(false);commit(reset)}catch(e){notify(String(e))}}}>Reset</button></div>
 {controls(scene).map(c=><div className="param" key={c.key}>
 <label htmlFor={c.key}>{c.label}</label>
 <input aria-label={c.label+' value'} type="number" min={c.min} max={c.max} step={c.step} value={scene.params[c.key]} onChange={e=>{if(e.target.value!=='')edit({param:c.key,value:+e.target.value})}}/><small>{c.unit}</small>
 <input id={c.key} type="range" min={c.min} max={c.max} step={c.step} value={scene.params[c.key]} onChange={e=>edit({param:c.key,value:+e.target.value})}/>
 {c.hint&&<small>{c.hint}</small>}</div>)}
 {demo&&<><div className="equation">{demo.equation}</div><h3>What to look for</h3><p>{demo.description}</p><h3>Assumptions</h3><p>{demo.assumptions}</p></>}
 {scene.source&&<><h3>Original passage</h3><p>{scene.source}</p><small>Controls can depart from source values. Unspecified inputs use demonstration defaults.</small></>}
 <h3>Components · {frame.parts.length}</h3>
 {frame.parts.map(p=><div key={p.id} className="bar part">
 <button aria-pressed={selected===p.id} onClick={()=>select(selected===p.id?'':p.id)}><i style={{background:p.color}}/>{p.label||p.id}</button>
 {scene.objects.some(o=>o.id===p.id)&&<input type="color" aria-label={p.id+' color'} value={p.color??'#428ee8'} onChange={e=>edit({replace:{...scene.objects.find(o=>o.id===p.id)!,color:e.target.value}})}/>}
 <button aria-label={'Toggle '+p.id} onClick={()=>edit({toggle:p.id})}>{scene.hidden?.includes(p.id)?<EyeSlash/>:<Eye/>}</button></div>)}
 </>}
 </aside>}
 </main></div>
}
createRoot(document.getElementById('root')!).render(<App/>)
