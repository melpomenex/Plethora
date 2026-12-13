// Independent pool selection using input order as ticket order
for(let i=0;i<10000;i++){
  const rows=Array.from({length:i%47},(_,t)=>({t,x:(97*i+53*t)%997})).filter(d=>d.x%9<=5)
  const normal=rows.filter(d=>d.x%7)
  const resume=normal.filter(d=>!(d.x%4)).sort((a,b)=>a.x%9-b.x%9)
  const priority=normal.sort((a,b)=>b.x%101-a.x%101)
  console.log(((i%3===0?resume[0]:null)??(i%3!==1?priority[0]:null)??rows[0])?.t??-1)
}
