import {viewer} from '../../src/lib/visuals/three/render'
import {template,compile} from '../../src/lib/visuals/three/core'

export async function stress(cycles:number){
 const host=document.createElement('div')
 host.style.cssText='position:fixed;left:0;top:0;width:min(640px,95vw);height:400px;z-index:99'
 document.body.append(host)
 const sample=template('spring')
 const options={grid:true,axes:false,hidden:[],labels:true,clip:1,dark:false}
 const next=()=>new Promise<void>(r=>requestAnimationFrame(()=>r()))
 const heap:number[]=[],times:number[]=[],costs:number[]=[]
 let stats={}
 for(let i=0;i<cycles;i++){
 const v=viewer(host,()=>{},()=>{throw Error('context lost')},()=>{})
 v.update(compile(sample),options)
 if(i===0){
 await next()
 let last=performance.now()
 for(let j=1;j<=90;j++){
 v.update(compile(sample,j/60),options)
 costs.push(v.stats.ms)
 await next()
 const now=performance.now()
 times.push(now-last)
 last=now
 }
 stats={...v.stats}
 }
 v.close()
 if(host.childElementCount)throw Error('Unreleased nodes')
 if(i%10===9){
 await next()
 heap.push((performance as any).memory?.usedJSHeapSize)
 }
 }
 host.remove()
 const summarize=(arr:number[])=>{
 arr.sort((a,b)=>a-b)
 return {median:arr[Math.floor(arr.length*.5)],p95:arr[Math.floor(arr.length*.95)],max:arr.at(-1)}
 }
 return {cycles,heap,stats,frameMs:summarize(times),submissionMs:summarize(costs)}
}
