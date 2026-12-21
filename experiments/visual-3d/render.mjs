// Run in an ephemeral profile. No provider traffic is needed to replay results.
import { chromium } from "playwright"
import { createServer } from "vite"
import { mkdirSync,writeFileSync,readFileSync } from "node:fs"
import {resolve,join} from "node:path"
import assert from "node:assert/strict"
import {parseArgs} from "node:util"
const {values:flags}=parseArgs({options:{mobile:{type:"boolean"},stress:{type:"boolean"},all:{type:"boolean"},results:{type:"string"},out:{type:"string"}}})
const base=import.meta.dirname
const mobile=flags.mobile
const dir=resolve(flags.out??join(base,"results",mobile?"mobile":"desktop"))
mkdirSync(dir,{recursive:true})
const server=await createServer({configFile:join(base,"vite.config.ts"),server:{port:flags.results?5276:mobile?5275:5274,hmr:false,watch:null},logLevel:"error"})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.PLETHORA_TEST_CHROMIUM||"/usr/bin/chromium",args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]})
const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:970},hasTouch:!!mobile,reducedMotion:"reduce",colorScheme:"light",acceptDownloads:true})
p.setDefaultTimeout(25000)
const errors=[],rows=[];let fallbackTest=false
const report={browser:browser.version(),mobile:!!mobile,gpu:"SwiftShader",errors,rows}
const save=()=>writeFileSync(join(dir,"render.json"),JSON.stringify(report,null,2))
const origin=server.resolvedUrls.local[0]
await p.route("**/*",r=>r.request().url().startsWith(origin)?r.continue():r.abort())
p.on("pageerror",e=>errors.push(e.message))
p.on("console",m=>{if(!fallbackTest&&m.type()==="error"||m.text().includes("GL_INVALID"))errors.push(m.text().slice(0,250))})
const button=name=>p.getByRole('button',{name,exact:true}).first()
const click=name=>button(name).click()
const stage=p.locator(".stage").first()
const next=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
async function inspect(name){
 await next()
 const file=name+".png"
 await stage.screenshot({path:join(dir,file)})
 const metrics=await stage.evaluate(root=>{
 const canvas=root.querySelector("canvas")
 const c=document.createElement("canvas");c.width=180;c.height=120
 const ctx=c.getContext("2d")
 if(canvas)ctx.drawImage(canvas,0,0,c.width,c.height)
 const data=ctx.getImageData(0,0,c.width,c.height).data
 let pixels=0
 for(let i=0;i<data.length;i+=4)if(data[i+3]>140)pixels++
 const tags=Array.from(root.querySelectorAll(".tag")).filter(el=>el.style.visibility==="visible")
 const rects=tags.map(el=>el.getBoundingClientRect())
 const overlap=rects.some((a,i)=>rects.slice(i+1).some(b=>a.x<b.right&&a.right>b.x&&a.y<b.bottom&&a.bottom>b.y))
 return {pixels,labels:tags.length,overlap,fallback:root.querySelector(".fallback")?.innerText,overflow:document.body.scrollWidth>innerWidth}
 })
 const ok=metrics.pixels>10&&!metrics.overlap&&!metrics.fallback&&!metrics.overflow
 rows.push({name,file,...metrics,ok});save()
 if(!ok)console.log(name,metrics)
}
async function open(id){
 if(!await p.locator(".gallery").isVisible())await click("Gallery")
 await click("Library")
 await p.locator('[data-demo="'+id+'"]').click()
 await next()
}
async function library(){
 if(mobile)await click("Gallery")
 const ids=await p.locator("[data-demo]").evaluateAll(nodes=>nodes.map(n=>n.dataset.demo))
 assert.ok(ids.length>=24)
 for(const id of ids){
 await open(id)
 await inspect(id)
 if(flags.all||id==="cross"){
 for(const view of ["Front","Side","Top","Iso"]){await click(view);await inspect(id+"-"+view)}
 await click("Theme");await inspect(id+"-dark");await click("Theme")
 }
 const slider=p.locator(".param input[type=range]").first()
 const old=await slider.inputValue()
 await slider.press("Home")
 if(await slider.inputValue()===old)await slider.press("End")
 assert.notEqual(await slider.inputValue(),old)
 if(flags.all)await inspect(id+"-changed")
 await click("Undo")
 assert.equal(await slider.inputValue(),old)
 if(await button("Step").count()){
 await p.getByLabel("Time",{exact:true}).press("End")
 await inspect(id+"-last")
 }
 }
}
async function flows(){
 await open("cross")
 await click("Lesson")
 await p.getByPlaceholder("Your prediction").fill("It flips.")
 for(let i=0;i<3;i++)await click("Next")
 await click("Check result")
 await click("Save")
 await p.reload()
 await p.locator("canvas").waitFor()
 if(mobile)await click("Gallery")
 await click("Saved")
 await p.locator(".example").first().click()
 await click("Lesson")
 await p.getByText("Your prediction · It flips.").waitFor()
 await click("Compare")
 await p.waitForFunction(()=>document.querySelectorAll("canvas").length===2)
 await click("Tie")
 await click("Compare")
 const prompt=p.getByLabel("Prompt",{exact:true})
 await prompt.fill("Arrange eight blue cones in a ring")
 await click("Generate")
 await p.getByText("Components · 8").waitFor()
 await inspect("generated")
 await click("Edit scene")
 await prompt.fill("remove the grid")
 await click("Apply edit")
 await p.waitForSelector('[aria-label=Grid][aria-pressed=false]')
 await click("Undo");await click("Redo")
 await open("spring")
 await click("Play");await p.waitForTimeout(550);await click("Pause")
 const time=p.getByLabel("Time",{exact:true})
 const paused=await time.inputValue()
 assert.ok(+paused>0);await p.waitForTimeout(150);assert.equal(await time.inputValue(),paused)
 await inspect("spring-paused")
 await p.evaluate(()=>{for(let i=0;i<55;i++)localStorage.setItem("plethora.spatial-lab.v1:"+i,localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith("plethora.spatial-lab.v1:"))))})
 await p.reload();await p.locator("canvas").waitFor()
 if(mobile)await click("Gallery")
 await click("Saved");assert.ok(await p.locator(".example").count()>=50)
 assert.equal(await p.locator("canvas").count(),1)
 report.flows="passed"
}
async function measure(){
 const cdp=await p.context().newCDPSession(p)
 await cdp.send("Performance.enable")
 const sample=async()=>Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(m=>[m.name,m.value]))
 const before=await sample()
 await p.waitForTimeout(1500)
 const after=await sample()
 report.performance=await p.evaluate(async cycles=>(await import("/stress.ts")).stress(cycles),flags.stress?100:1)
 report.idleTaskFraction=(after.TaskDuration-before.TaskDuration)/(after.Timestamp-before.Timestamp)
}
try{
 await p.goto(origin)
 await p.waitForSelector("canvas")
 if(flags.results){
 const lines=readFileSync(flags.results,"utf8").trim().split("\n")
 for(const line of lines){
 const row=JSON.parse(line)
 if(!row.result.scene)continue
 await p.locator('[aria-label="Import JSON"]').setInputFiles({name:'scene.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(row.result.scene))})
 await next()
 await inspect(row.key)
 }
 }else{
 await library()
 await flows()
 await measure()
 fallbackTest=true
 await p.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return k==="webgl2"?null:get.call(this,k,...a)}})
 await p.reload();await p.locator(".fallback svg").waitFor();report.fallback=true
 }
 console.log(rows.filter(r=>r.ok).length+"/"+rows.length+" visual checks",errors.slice(0,3))
 assert.equal(errors.length,0);assert.ok(rows.every(r=>r.ok))
}finally{save();await browser.close();await server.close()}
