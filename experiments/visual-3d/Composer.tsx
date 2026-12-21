import React,{useRef,useState} from 'react'
import {ArrowUp,SlidersHorizontal,Article} from '@phosphor-icons/react'
import type {Scene,Result3D,Request3D} from '../../src/lib/visuals/three/types'
import type {Viewer} from '../../src/lib/visuals/three/render'
import type {HostedComposer} from './HostedBench'
import type {StudyResult} from './studyAnswer'
import {vettedStudy} from './studyBuilders'
import {listLocalModels} from '../../src/lib/visuals/three/provider'
export function Composer({current,prompt,setPrompt,finish,finishVetted,notify,view,undo,hosted}:{current:Scene;prompt:string;setPrompt:(p:string)=>void;finish:(r:Result3D,req:Request3D)=>void;finishVetted:(r:StudyResult,prompt:string)=>void;notify:(m:string)=>void;view:React.MutableRefObject<Viewer|undefined>;undo:()=>void;hosted:HostedComposer}){
 const [source,setSource]=useState(''),[objective,goal]=useState(''),[config,configure]=useState(false),[passage,expand]=useState(false),[editing,modify]=useState(false)
 const [settings,change]=useState<Request3D>({prompt:'',provider:'offline',model:'',tokens:768,strategy:'auto',repairs:1,difficulty:3,reasoning:'off',maxCost:0})
 const [vetted,setVetted]=useState(true)
 const [models,setModels]=useState<string[]>([]),[busy,setBusy]=useState(false),[mode,setMode]=useState<'json'|'text'|'tool'>('json')
 const stop=useRef<AbortController | undefined>(undefined),last=useRef<Request3D | undefined>(undefined)
 React.useEffect(()=>()=>stop.current?.abort(),[current,prompt,hosted.active])
 const update=(s:Partial<Request3D>)=>change(old=>({...old,...s}))
 async function request(action='generate'){
 if(busy||hosted.busy)return
 if(vetted&&!editing&&!source&&!objective&&(hosted.active||settings.strategy==='auto')&&action==='generate'){
 const result=vettedStudy(prompt)
 if(result)return finishVetted(result,prompt)
 }
 if(hosted.active){
 if(hosted.busy)return
 if(editing){notify('OpenRouter Generate creates a new scene. Switch to Create, or use a local provider to edit this scene.');return}
 return hosted.generate(prompt)
 }
 if(action==='generate'&&editing&&/^(undo|restore the previous version)\.?$/i.test(prompt.trim()))return undo()
 stop.current?.abort()
 const controller=new AbortController()
 stop.current=controller;setBusy(true);notify('')
 try{
 const req={...settings,outputMode:mode,prompt,source:source||undefined,objective:objective||undefined,previous:editing?current:undefined,...(action==='again'?last.current:{}),signal:controller.signal}
 if(action==='repair'||action==='vision'){
 req.previous=current
 req.prompt='Repair this scene using the smallest valid edit. '+prompt
 if(action==='vision')Object.assign(req,{image:(await import('../../src/lib/visuals/three/capture')).captureScene(current,{signal:controller.signal})})
 }
 last.current=req
 const {generate}=await import('../../src/lib/visuals/three/generation')
 const result=await generate(req)
 if(!controller.signal.aborted)finish(result,req)
 }catch(e){if(!controller.signal.aborted)notify(String(e))}finally{if(stop.current===controller)setBusy(false)}
 }
 return <div className="composer">
 <div className="bar"><div className="tabs"><button aria-pressed={!editing} onClick={()=>modify(false)}>Create</button><button aria-pressed={editing} onClick={()=>modify(true)}>Edit scene</button></div>
 <button disabled={hosted.active} onClick={()=>expand(!passage)} aria-pressed={passage}><Article/>Source</button>
 <button aria-label="Generation settings" onClick={()=>configure(!config)} aria-pressed={config}><SlidersHorizontal/>{hosted.active?(hosted.model||'OpenRouter'):(settings.provider==='offline'?'Offline':settings.model||settings.provider)} · {hosted.active?'cloud':settings.strategy}</button></div>
 {passage&&!hosted.active&&<><textarea aria-label="Source passage" maxLength={8000} value={source} onChange={e=>setSource(e.target.value)} placeholder="Paste a passage, including quantities and units"/><input aria-label="Learning objective" placeholder="Learning objective" value={objective} onChange={e=>goal(e.target.value)}/></>}
 {config&&<div className="settings">
 <label><input type="checkbox" checked={vetted} onChange={e=>setVetted(e.target.checked)}/>Use vetted study diagrams before calling a model</label>
 <label>Provider<select value={hosted.active?'openrouter':settings.provider} disabled={hosted.busy} onChange={e=>{
 const next=e.target.value;hosted.select(next==='openrouter')
 if(next==='openrouter'){modify(false);if(!hosted.ready)hosted.settings();return}
 setMode('json');update({provider:next,model:'',reasoning:'off'});setModels([])
 }}><option value="openrouter">OpenRouter (cloud)</option><option value="offline">Offline rules</option><option value="ollama">Ollama</option><option value="openai-local">Local OpenAI API</option></select></label>
 {hosted.active?<button onClick={hosted.settings}>OpenRouter settings</button>:<><label>Strategy<select value={settings.strategy} onChange={e=>update({strategy:e.target.value as Request3D['strategy']})}>{['auto','template','scene','procedural','hybrid'].map(s=><option key={s}>{s}</option>)}</select></label>
 {settings.provider!=='offline'&&<>
 <button onClick={async()=>{try{const list=await listLocalModels(settings.provider!);setModels(list);update({model:list[0]});if(!list.length)notify('No installed models found.')}catch(e){notify(String(e))}}}>Find models</button>
 <label>Model<select value={settings.model} onChange={e=>update({model:e.target.value})}>{models.map(m=><option key={m}>{m}</option>)}</select></label>
 <label>Output tokens<input type="number" min="32" max="4096" value={settings.tokens} onChange={e=>update({tokens:+e.target.value})}/></label>
 <label>Tier<input type="number" min="1" max="5" value={settings.difficulty} onChange={e=>update({difficulty:+e.target.value})}/></label>
 <label>Repairs<input type="number" min="0" max="2" value={settings.repairs} onChange={e=>update({repairs:+e.target.value})}/></label>
 {settings.provider==='ollama'&&<><label>Reasoning<select value={settings.reasoning} onChange={e=>update({reasoning:e.target.value})}><option>off</option><option>on</option></select></label>
 <label>Output<select value={mode} onChange={e=>setMode(e.target.value as typeof mode)}><option>json</option><option>text</option><option>tool</option></select></label>
 <button disabled={busy} onClick={()=>request('vision')}>Repair with PNG</button></>}
 </>}
 <small>Local only · $0 limit</small></>}
 </div>}
 <div className="ask"><textarea rows={2} aria-label="Prompt" placeholder={editing?'Try “Remove the grid” or “Set angle to 90°”':'Ask for a demonstration, e.g. “Arrange eight blue cones in a ring”'} value={prompt} onChange={e=>setPrompt(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!busy&&!hosted.busy&&prompt){e.preventDefault();request()}}}/>
 {hosted.active&&hosted.busy?<button onClick={hosted.cancel}>Cancel hosted run</button>:busy?<button onClick={()=>{stop.current?.abort();notify('Cancelled')}}>Cancel</button>:<button className="primary" disabled={!prompt} onClick={()=>request()}>{hosted.active?(hosted.ready?'Generate with OpenRouter':'Set up OpenRouter'):(editing?'Apply edit':'Generate')}<ArrowUp weight="bold"/></button>}</div>
 {!hosted.active&&last.current&&<div className="row"><button disabled={busy} onClick={()=>request('again')}>Regenerate</button><button disabled={busy} onClick={()=>request('repair')}>Repair</button></div>}
 </div>
}
