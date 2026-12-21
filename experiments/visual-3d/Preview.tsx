import React from 'react'
import type {Frame,V} from '../../src/lib/visuals/three/types'
export function Preview({frame,title}:{frame:Frame;title:string}){
 const xy=([x,y,z]:V)=>[.84*x-.54*z,.28*x+.44*z-.85*y]
 const parts=frame.parts.map(p=>{
 const [x,y,z]=p.at??[0,0,0]
 const pts=p.points?.map(([a,b,c])=>xy([a+x,b+y,c+z]))??[xy([x,y,z]),...(p.end?[xy(p.end)]:[])]
 return {p,pts,r:p.radius??(p.size?Math.max(...p.size)*.45:0)}
 })
 const bounds=parts.flatMap(({pts,r})=>pts.flatMap(([x,y])=>[[x-r,y-r],[x+r,y+r]]))
 const extent=(i:number)=>bounds.reduce(([a,b],p)=>[Math.min(p[i],a),Math.max(p[i],b)],[Infinity,-Infinity])
 const [l,r]=extent(0),[t,b]=extent(1),w=Math.max(.1,r-l,b-t)
 return <svg viewBox={[(r+l)/2-w*.65,(b+t)/2-w*.65,w*1.3,w*1.3].join(' ')} role="img" aria-label={title+' · approximate projection'}>
 {parts.map(({p,pts,r})=>{
 const color=p.color??'#5591f6', [x,y]=pts[0]
 return pts.length>1?<polyline key={p.id} points={pts.join(' ')} stroke={color} strokeWidth={Math.max(w*.034,r*2)} fill="none" strokeLinecap="round" opacity={p.kind==='mesh'?.24:1}/>:p.kind==='box'?<rect key={p.id} x={x-r} y={y-r} width={r*2} height={r*2} fill={color} opacity={p.opacity}/>:<circle key={p.id} cx={x} cy={y} r={Math.max(w*.04,r)} fill={color} opacity={p.opacity}/>
 })}
 </svg>
}
