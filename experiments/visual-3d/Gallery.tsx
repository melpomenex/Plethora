import React,{useMemo,useState} from 'react'
import {MagnifyingGlass,Star,GraduationCap} from '@phosphor-icons/react'
import {demos} from '../../src/lib/visuals/three/demos'
import {compile,template,validate} from '../../src/lib/visuals/three/core'
import type {Snapshot} from '../../src/lib/visuals/three/persistence'
import {saved} from '../../src/lib/visuals/three/persistence'
import {Preview} from './Preview'

const references=demos.map(d=>({key:d.id,data:{scene:template(d.id),time:0} as Snapshot,subject:d.subject,lesson:!!d.lesson,search:d.keywords.join(' ')}))
const mini=new Map(references.map(r=>[r.key,compile(r.data.scene)]))
function favorites():string[]{
 try{const ids=JSON.parse(localStorage.getItem('lab-favorites')??'[]');return Array.isArray(ids)?ids:[]}catch{return []}
}
export function Gallery({open,current,serial,generated,notify,dust}:{dust?:()=>void;open:(s:Snapshot)=>void;current:string;serial:number;generated:Snapshot[];notify:(s:string)=>void}){
 const [q,query]=useState(''),[filter,pick]=useState('All subjects'),[tab,show]=useState('Library'),[stars,star]=useState(favorites),[sort,order]=useState(false)
 const stored=useMemo(()=>saved(),[serial])
 const [results,setResults]=useState<Snapshot[]>([])
 const library=tab==='Library'
 const rows=library?references:(tab==='Saved'?stored:(tab==='Results'?results:generated).map((data,i)=>({key:String(i),data}))).map(({key,data})=>({key,data,subject:[data.provider,data.model,data.strategy].filter(Boolean).join(' · ')||'Revision '+data.scene.revision,lesson:false,search:data.prompt??''}))
 const matches=rows.filter(r=>(!library||filter==='All subjects'||filter===r.subject||filter==='Guided lessons'&&r.lesson||filter==='Favorites'&&stars.includes(r.key))&&[r.subject,r.data.scene.title,r.search].join(' ').toLowerCase().includes(q.toLowerCase()))
 if(sort)matches.sort((a,b)=>a.data.scene.title.localeCompare(b.data.scene.title))
 return <aside className="gallery">
 <div className="bar"><h2>Gallery</h2>{dust&&<button onClick={dust}>Dust</button>}<button onClick={()=>order(!sort)}>{sort?'Default':'A–Z'}</button></div>
 <div className="tabs">{['Library','Recent','Saved','Results'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>show(t)}>{t}</button>)}</div>
 <div className="search"><MagnifyingGlass/><input placeholder="Search demonstrations" value={q} onChange={e=>query(e.target.value)}/></div>
 {library&&<select aria-label="Subject" value={filter} onChange={e=>pick(e.target.value)}>{['All subjects','Guided lessons','Favorites',...new Set(demos.map(d=>d.subject))].map(s=><option key={s}>{s}</option>)}</select>}
 {tab==='Results'&&<label className="file">Load benchmark JSONL<input type="file" accept=".jsonl" onChange={async e=>{
 const f=e.target.files?.[0];if(!f)return
 if(f.size>32000000)return notify('Use a report smaller than 32 MB.')
 const out:Snapshot[]=[]
 for(const row of (await f.text()).split('\n')){
 try{const r=JSON.parse(row);out.push({scene:validate(r.scene??r.result?.scene),time:0,prompt:String(r.prompt??r.case?.prompt??''),provider:String(r.provider??''),model:String(r.model??''),strategy:String(r.strategy??'')})}catch{continue}
 }
 setResults(out);notify(out.length+' viewable scenes. See the HTML report for failed cases.')
 }}/></label>}
 <div className="caption">{matches.length} demonstrations</div>
 <div className="list">{matches.map(({key,data,subject,lesson})=><div className={'entry '+(current===data.scene.id?'chosen':'')} key={key}>
 <button className="example" onClick={()=>open(data)} data-demo={key}>
 {library&&<Preview frame={mini.get(key)!} title={data.scene.title}/>}
 <span><b>{data.scene.title}</b><small>{lesson&&<GraduationCap weight="fill"/>}{subject}</small></span></button>
 {library&&<button aria-label={'Favorite '+key} onClick={()=>{
 const next=stars.includes(key)?stars.filter(x=>x!==key):[...stars,key]
 star(next);try{localStorage.setItem('lab-favorites',JSON.stringify(next))}catch{notify('Storage unavailable')}
 }}><Star weight={stars.includes(key)?'fill':'regular'}/></button>}</div>)}</div>
 </aside>
}
