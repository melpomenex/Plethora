import React,{useEffect,useRef,useState} from 'react'
import {ArrowsOut,Camera,BookmarkSimple,GridFour,Tag,ArrowCounterClockwise,DownloadSimple} from '@phosphor-icons/react'
import type {Frame,Scene,Patch} from '../../src/lib/visuals/three/types'
import type {Pose, Viewer} from '../../src/lib/visuals/three/render'
import {Preview} from './Preview'
import {download} from '../../src/lib/visuals/three/persistence'
export interface ViewProps{
 scene:Scene;frame:Frame;selected:string;select:(id:string)=>void;edit:(op:Patch)=>void
 link:React.MutableRefObject<Viewer|undefined>; sync?:(pose:Pose)=>void
 initial?:Pose; presentation?:{view?:'Front'|'Top';labels?:boolean;legend?:boolean}; active?:(v:boolean)=>void; dark:boolean;instance:number
}
export default function Viewport({scene,frame,selected,select,edit,link,sync,initial,presentation,active,dark,instance}:ViewProps){
 const host=useRef<HTMLDivElement>(null)
 const [error,fail]=useState(''),[ready,setReady]=useState(0),[clip,setClip]=useState(1),[explode,setExplode]=useState(0),[labels,toggle]=useState(presentation?.labels??false),[touch,setTouch]=useState(false),[bookmark,mark]=useState<Pose>(),[ortho,projection]=useState(false)
 const last=useRef(-1),callbacks=useRef({sync,select,active})
 callbacks.current={sync,select,active}
 useEffect(()=>{
 let dead=false
 const observer=new IntersectionObserver(([v])=>callbacks.current.active?.(v.isIntersecting))
 observer.observe(host.current!)
 import('../../src/lib/visuals/three/render').then(({viewer})=>{
 if(dead)return
 link.current=viewer(host.current!,id=>callbacks.current.select(id),()=>fail('Graphics context lost'),p=>{projection(p.ortho);callbacks.current.sync?.(p)})
 link.current.canvas.addEventListener("webglcontextrestored",()=>setReady(n=>n+1),{once:true})
 setReady(n=>n+1)
 }).catch(e=>fail(String(e)))
 return ()=>{dead=true;observer.disconnect();link.current?.close();link.current=undefined}
 },[])
 useEffect(()=>{
 const v=link.current
 if(!v||!ready||v.canvas.getContext("webgl2")?.isContextLost())return
 try{
 const reset=instance!==last.current
 v.update(frame,{axes:!!scene.axes,grid:scene.grid??false,hidden:scene.hidden??[],selected,labels:reset ? (presentation?.labels??labels) : labels,dark,clip,explode},reset,scene)
 if(reset){
 if(initial)v.restore(initial)
 else if(presentation?.view)v.fit(presentation.view)
 if(presentation?.labels!==undefined&&labels!==presentation.labels)toggle(presentation.labels)
 }
 last.current=instance
 fail('')
 }catch(e){fail(String(e))}
 },[ready,frame,scene,instance,selected,clip,explode,labels,dark,presentation?.view,presentation?.labels])
 const run=(fn:(v:Viewer)=>void)=>link.current&&fn(link.current)
 return <div className={'stage '+(touch?'grab':'')}>
 <div ref={host} className="webgl" style={{visibility:error?'hidden':'visible'}}/>
 {error?<div className="fallback"><Preview frame={frame} title={scene.title}/><span>Approximate projection · {error}</span></div>:<>
 <div className="views">{['Auto','Iso','Front','Side','Top','Fit'].map(name=><button key={name} onClick={()=>run(v=>v.fit(name))}>{name}</button>)}
 <button title="Switch projection" onClick={()=>run(v=>v.restore({...v.pose(),ortho:!ortho,zoom:!ortho?.8:1}))}>{ortho?'Ortho':'Perspective'}</button></div>
 <div className="tools">
 <button aria-label="Grid" aria-pressed={scene.grid??false} onClick={()=>edit({grid:!(scene.grid??false)})}><GridFour/></button>
 <button aria-label="Axes" aria-pressed={!!scene.axes} onClick={()=>edit({axes:!scene.axes})}>XYZ</button>
 <button aria-label="Labels" aria-pressed={labels} onClick={()=>toggle(!labels)}><Tag/></button>
 <button aria-label="Bookmark camera" onClick={()=>run(v=>mark(v.pose()))}><BookmarkSimple weight={bookmark?'fill':'regular'}/></button>
 {bookmark&&<button aria-label="Recall camera" onClick={()=>run(v=>v.restore(bookmark))}><ArrowCounterClockwise/></button>}
 <button aria-label="Export PNG" onClick={()=>run(v=>v.composite().toBlob(b=>b&&download(b,scene.id+'.png')))}><Camera/></button>
 <button aria-label="Export geometry GLB" onClick={()=>run(async v=>{try{download(new Blob([await v.glb()]),scene.id+'.glb')}catch(e){fail(String(e))}})}><DownloadSimple/></button>
 <button aria-label="Fullscreen" onClick={()=>document.fullscreenElement?document.exitFullscreen():host.current?.parentElement?.requestFullscreen?.()}><ArrowsOut/></button>
 </div>
 {presentation?.legend&&<ul className="molecule-key" aria-label="Atom color key">{scene.objects.filter(p=>p.kind==='sphere'&&p.parent==='Left'&&p.label).map(p=><li key={p.id}><i aria-hidden="true" style={{background:p.color}}/>{p.label}</li>)}</ul>}
 <div className="instructions">Drag to orbit · Scroll to zoom · Right drag to pan</div>
 <button className="touch" onClick={()=>setTouch(!touch)}>{touch?'Release touch':'Enable touch'}</button>
 <label className="clip">Slice<input aria-label="Clipping plane" type="range" min="-1" max="1" step=".01" value={clip} onChange={e=>setClip(+e.target.value)}/></label>
 <label className="clip">Explode<input aria-label="Explode assembly" type="range" min="0" max="1" step=".05" value={explode} onChange={e=>setExplode(+e.target.value)}/></label>
 </>}
 </div>
}
