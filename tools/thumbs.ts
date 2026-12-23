// Render with the same model, lighting, colours, and demo camera as the viewer.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'

const fixture = `<canvas></canvas><script type="module">
import * as T from '/node_modules/three/build/three.module.js'
import { loadModel } from '/src/model.ts'
import { studio } from '/src/studio.ts'
import { clips } from '/src/clips/index.ts'
import { exercises } from '/src/exercises.ts'
import fits from '/@id/__x00__virtual:exercise-fits'
const model = await loadModel(), {renderer,scene,camera} = studio(document.querySelector('canvas'))
model.setFits(new Map(Object.entries(clips).map(([id,clip]) => [clip,fits.male[id].legsStill])))
scene.add(model.group); renderer.setSize(360,360,false)
const out = document.createElement('canvas'); out.width=out.height=180
const ctx = out.getContext('2d'); ctx.imageSmoothingQuality='high'
const probe=Object.assign(document.createElement('canvas'),{width:360,height:360}).getContext('2d',{willReadFrequently:true})
window.ids=Object.keys(exercises)
window.shot = id => {
  const clip=clips[id], frame=fits.male[id].demo
  model.paint('muscular',exercises[id])
  // Show the moment furthest from the starting pose.
  const joints=t=>{model.pose(clip,t);const all=[];model.group.traverse(o=>o.isBone&&all.push(o.getWorldPosition(new T.Vector3())));return all}
  const start=joints(0)
  let best=.5,most=0
  for(let i=1;i<20;i++){const far=joints(i/20).reduce((sum,p,j)=>sum+p.distanceTo(start[j]),0);if(far>most*1.02){most=far;best=i/20}}
  model.pose(clip,best)
  camera.position.fromArray(frame.position); camera.lookAt(new T.Vector3(...frame.target))
  const size=Math.max(frame.width,frame.height)/.94
  camera.left=camera.bottom=-size/2; camera.right=camera.top=size/2; camera.updateProjectionMatrix()
  renderer.render(scene,camera)
  // Zoom in on what is solid, ignoring the soft floor shadow.
  probe.clearRect(0,0,360,360); probe.drawImage(renderer.domElement,0,0)
  const {data}=probe.getImageData(0,0,360,360); let l=360,r=0,t=360,b=0
  for(let y=0;y<360;y++)for(let x=0;x<360;x++)if(data[(y*360+x)*4+3]>200){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
  const unit=size/360, half=Math.max(r-l,b-t)*unit/2/.94, cx=((l+r)/2-180)*unit, cy=(180-(t+b)/2)*unit
  camera.left=cx-half; camera.right=cx+half; camera.bottom=cy-half; camera.top=cy+half; camera.updateProjectionMatrix()
  renderer.render(scene,camera); ctx.clearRect(0,0,180,180); ctx.drawImage(renderer.domElement,0,0,180,180)
  return out.toDataURL('image/webp',.8).split(',')[1]
}
</script>`
const server = await createServer({server:{port:0},logLevel:'error',plugins:[{name:'thumb-fixture',configureServer(s){s.middlewares.use('/__thumbs.html',(_,res)=>{res.setHeader('Content-Type','text/html');res.end(fixture)})}}]})
await server.listen()
const profile=mkdtempSync(join(tmpdir(),'thumbs-'))
const chrome=spawn('google-chrome',['--headless=new','--remote-debugging-port=9336','--user-data-dir='+profile,'--use-angle=swiftshader','--enable-unsafe-swiftshader','about:blank'],{stdio:'ignore'})
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms))
let socket: WebSocket | undefined
try {
  let page
  for(let i=0;i<100&&!page;i++){await wait(100);page=await fetch('http://127.0.0.1:9336/json').then(r=>r.json()).then(a=>a.find((p:{type:string})=>p.type==='page')).catch(()=>{})}
  if(!page) throw Error('Chrome did not start')
  socket=new WebSocket(page.webSocketDebuggerUrl); await new Promise(resolve=>socket!.onopen=resolve)
  type Message={id:number;error?:unknown;result:{result:{value?:unknown};exceptionDetails?:{text:string;exception?:{description?:string}}}}
  let count=0;const replies=new Map<number,(r:Message)=>void>()
  socket.onmessage=({data})=>{const r=JSON.parse(data);if(replies.has(r.id)){replies.get(r.id)!(r);replies.delete(r.id)}}
  const send=(method:string,params={})=>new Promise<Message['result']>((resolve,reject)=>{const id=++count;replies.set(id,r=>r.error?reject(Error(JSON.stringify(r.error))):resolve(r.result));socket!.send(JSON.stringify({id,method,params}))})
  const run=async <T=unknown>(expression:string)=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value as T}
  await send('Page.navigate',{url:server.resolvedUrls!.local[0]+'__thumbs.html'})
  let ids: string[] | null | undefined
  for(let i=0;!ids;i++){if(i>600)throw Error('Fixture not ready');await wait(100);ids=await run<string[]>('window.ids').catch(()=>null)}
  mkdirSync('public/thumbs',{recursive:true})
  for(const [i,id] of ids.entries()) { writeFileSync('public/thumbs/'+id+'.webp',Buffer.from(await run<string>('window.shot('+JSON.stringify(id)+')'),'base64')); if(i%25===0) console.log(i+'/'+ids.length) }
} finally {
  socket?.close();chrome.kill();await new Promise<void>(resolve=>chrome.exitCode===null?chrome.once('exit',resolve):resolve());await server.close();rmSync(profile,{recursive:true,force:true,maxRetries:5})
}
