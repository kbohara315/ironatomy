// node tools/verify-model.mjs /path/to/baseline/checkout
// Runs identical full-detail renders and ID picking in Chrome; no image tolerance.
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const fixture = `<!doctype html><style>
body{margin:0}#stage{width:390px;height:844px;position:relative}#camera-row{position:absolute;top:700px}
.pin{position:absolute}.pin span{position:absolute;white-space:nowrap}.pin svg{position:absolute}canvas{width:100%;height:100%}
</style><div id="stage"><canvas></canvas><div id="annotations"></div><div id="ground"></div><div id="tooltip"></div><div id="camera-row"></div></div><script type="module">
import * as T from '/node_modules/three/build/three.module.js'
import {loadModel} from '/src/model.js'
import {studio} from '/src/studio.js'
import {fit,createViewer} from '/src/viewer.js'
import {clips} from '/src/clips/index.js'
import {exercises} from '/src/exercises.js'
import {regions} from '/src/catalog.js'
const model = await loadModel()
const precomputed = window.useNewFits ? await import('/@id/__x00__virtual:exercise-fits').then(m=>m.default) : null
for (const id of ['push_up','squat']) if (!clips[id]) clips[id] = await fetch('/models/'+id+'.json').then(r=>r.json())
const {renderer,scene,camera} = studio(document.createElement('canvas'))
renderer.setSize(390,600,false)
scene.add(model.group)
const picking = new T.MeshBasicMaterial({map:model.palette,alphaTest:.5})
picking.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'float id=floor(vMapUv.x*512.);gl_FragColor=vec4(mod(id,256.),floor(id/256.),0.,255.)/255.;')
}
const pixels = new Uint8Array(390*600*4)
const encode = data => { let s=''; for(let i=0;i<data.length;i+=32768)s+=String.fromCharCode(...data.subarray(i,i+32768));return btoa(s) }
window.shot = async (id,mode,view,time,selected) => {
  await model.need?.(mode)
  model.paint(mode,exercises[id],selected)
  const clip=clips[id]
  if (clip?.keys) {
    const key = view === 0 ? 'front' : view === Math.PI/2 ? 'side' : view === Math.PI ? 'back' : null
    const data = precomputed && key && precomputed[id][key]
    const frame=data ? { ...data, target:new T.Vector3(...data.target), position:new T.Vector3(...data.position) } : fit(model.extent(clip),view)
    camera.position.copy(frame.position);camera.lookAt(frame.target)
    const scale=Math.min(560/frame.height,390/frame.width)*.98
    camera.top=300/scale;camera.bottom=-300/scale;camera.left=-195/scale;camera.right=195/scale
  } else {
    const z = id === 'push_up' ? .8 : .4, y = id === 'push_up' ? .4 : .85
    camera.position.set(Math.sin(view)*4,y+.2,Math.cos(view)*4+z);camera.lookAt(0,y,z)
    camera.top=id === 'push_up' ? 1.9 : 1.1;camera.bottom=-camera.top;camera.left=-camera.top*.65;camera.right=-camera.left
  }
  camera.updateProjectionMatrix();model.pose(clip,time)
  renderer.render(scene,camera)
  const triangles=renderer.info.render.triangles
  const gl=renderer.getContext();gl.readPixels(0,0,390,600,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
  const image=encode(pixels)
  const png=renderer.domElement.toDataURL('image/png')
  scene.overrideMaterial=picking;renderer.render(scene,camera)
  gl.readPixels(0,0,390,600,gl.RGBA,gl.UNSIGNED_BYTE,pixels);scene.overrideMaterial=null
  const picks=[]
  for(let y=5;y<600;y+=15)for(let x=5;x<390;x+=13){const i=(y*390+x)*4;picks.push(pixels[i+3]?regions[pixels[i]+pixels[i+1]*256]??null:null)}
  return {image,picks,triangles,png}
}
window.retryCheck = async () => {
  const fetchOriginal = window.fetch
  let failed = false
  window.fetch = (url,options) => {
    if (!failed && String(url.url ?? url).includes('skeletal.glb')) {
      failed = true
      return Promise.resolve(new Response('',{status:503}))
    }
    return fetchOriginal(url,options)
  }
  try {
    let rejected = false
    try { await model.need('skeletal') } catch { rejected = true }
    if (!failed || !rejected) throw Error('Expected skeletal load failure')
    await model.need('skeletal')
    model.paint('skeletal')
    model.paint('muscular',exercises.deadlift)
    const initial = model.palette.image.data.slice()
    model.paint('muscular',exercises.deadlift,'biceps')
    if (initial.every((v,i) => v === model.palette.image.data[i])) throw Error('Selection did not repaint')
    const selected = model.palette.image.data.slice()
    model.paint('muscular',exercises.deadlift,'biceps','erector_spinae')
    if (selected.every((v,i) => v === model.palette.image.data[i])) throw Error('Hover did not repaint')
    if (model.paint('muscular',exercises.deadlift,'biceps','erector_spinae') !== undefined) throw Error('Repeated paint was not skipped')
    const viewer = createViewer(()=>{},()=>{},()=>{})
    viewer.attach(model)
    const extent = model.extent
    let calls = 0
    model.extent = clip => { calls++; return extent(clip) }
    viewer.view('demo','bench_press',clips.bench_press)
    viewer.view('demo','bench_press',clips.bench_press)
    viewer.view('side','bench_press',clips.bench_press)
    if (calls !== (window.useNewFits ? 0 : 2)) throw Error('Unexpected runtime camera measurement')
  } finally { window.fetch = fetchOriginal }
}
window.pauseCheck = () => {
  const viewer = createViewer(()=>{},()=>{})
  viewer.attach(model)
  viewer.pose(clips.bench_press,.37)
  const bone = model.group.getObjectByName('head')
  const before = bone.getWorldPosition(new T.Vector3()).toArray()
  viewer.view('side','bench_press',clips.bench_press)
  const after = bone.getWorldPosition(new T.Vector3()).toArray()
  if (before.some((v,i)=>v!==after[i])) throw Error('Changing view moved a paused pose')
}
window.switchCheck = async () => {
  const viewer = createViewer(()=>{},()=>{})
  viewer.attach(model)
  const next = () => new Promise(requestAnimationFrame)
  const choose = id => { viewer.paint('muscular',exercises[id]); viewer.pose(clips[id],.37); viewer.view('demo',id,clips[id]) }
  for (const id of ['bench_press','deadlift']) { choose(id); await next(); await next() }
  const times = []
  for (const id of ['bench_press','deadlift','bench_press','deadlift']) {
    const start = performance.now(); choose(id); await next(); await next(); times.push(Math.round(performance.now()-start))
  }
  return times
}
window.benchmark = async () => {
  model.paint('muscular',exercises.bench_press)
  const time=(f,n)=>{const t=performance.now();for(let i=0;i<n;i++)f();return (performance.now()-t)/n}
  const extent=time(()=>model.extent(clips.bench_press),20)
  const paint=time(()=>model.paint('muscular',exercises.bench_press),100)
  let reads=0
  for(const key of ['offsetWidth','offsetHeight']){const d=Object.getOwnPropertyDescriptor(HTMLElement.prototype,key);Object.defineProperty(HTMLElement.prototype,key,{...d,get(){reads++;return d.get.call(this)}})}
  const viewer=createViewer(()=>{},()=>{},()=>{})
  viewer.attach(model);viewer.inset?.(144);viewer.paint('muscular',exercises.bench_press)
  viewer.labels(['pecs','biceps','quads','triceps','calves','traps'],[])
  viewer.pose(null,0)
  await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)
  reads=0;const t=performance.now()
  for(let i=0;i<20;i++){viewer.pose(clips.curl,i/20);await new Promise(requestAnimationFrame)}
  const labelReads=reads, frameMs=(performance.now()-t)/20
  const canvas=document.querySelector('canvas'),before=[canvas.width,canvas.height]
  const inset=time(()=>{viewer.inset?.(150);viewer.inset?.(144)},100)
  if(before[0]!==canvas.width||before[1]!==canvas.height)throw Error('inset resized canvas')
  return {extentMs:extent,paintMs:paint,labelReads,frameMs,insetMs:inset}
}
window.ready=true
</script>`
const servers = []
for (const root of [resolve(process.argv[2]),process.cwd()]) {
  const server = await createServer({root,server:{port:0},logLevel:'error',plugins:[{name:'g1-fixture',configureServer(server){server.middlewares.use('/__g1.html',(_,res)=>{res.setHeader('Content-Type','text/html');res.end(fixture.replace('<script type="module">','<script>window.useNewFits='+JSON.stringify(root===process.cwd())+'</script><script type="module">'))})}}]})
  await server.listen();servers.push(server)
}
const profile=mkdtempSync(join(tmpdir(),'g1-chrome-'))
const chrome=spawn('google-chrome',['--headless=new','--remote-debugging-port=9335','--user-data-dir='+profile,'--use-angle=swiftshader','--enable-unsafe-swiftshader','about:blank'],{stdio:'ignore'})
const wait=ms=>new Promise(done=>setTimeout(done,ms))
let socket
try {
  let page
  for(let i=0;i<50&&!page;i++){await wait(100);page=await fetch('http://127.0.0.1:9335/json').then(r=>r.json()).then(a=>a.find(p=>p.type==='page')).catch(()=>{})}
  socket=new WebSocket(page.webSocketDebuggerUrl);await new Promise(done=>socket.onopen=done)
  let count=0;const replies=new Map()
  socket.onmessage=({data})=>{const r=JSON.parse(data);if(r.method==='Runtime.exceptionThrown')console.log(r.params.exceptionDetails);if(replies.has(r.id)){replies.get(r.id)(r);replies.delete(r.id)}}
  const send=(method,params={})=>new Promise((done,reject)=>{const id=++count;replies.set(id,r=>r.error?reject(Error(JSON.stringify(r.error))):done(r.result));socket.send(JSON.stringify({id,method,params}))})
  const run=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true})
  const ids=['bench_press','deadlift','pull_up','overhead_press','romanian','lateral_raise','bird_dog','woodchop','hip_thrust']
  const cases=[]
  if (process.env.SHOTS) {
    for (const id of ['push_up','squat','curl']) for (const time of [0,.5,1]) cases.push([id,'muscular',Math.PI/2,time])
    mkdirSync('/tmp/iron-screenshots',{ recursive:true })
  } else ids.forEach((id,i)=>cases.push([id,i%2?'skeletal':'muscular',[0,Math.PI/2,Math.PI][i%3],[0,.37,.75][Math.floor(i/3)]]))
  // Exercise targets, direct selection and hover can all expose the spinal extensors.
  if (!process.env.SHOTS) cases.push(['deadlift','muscular',Math.PI,.37,'erector_spinae'])
  const originals=[],report={renders:cases.length,maxChannelDifference:0,differingPixels:0,pickingPoints:0,pickingDifferences:0,benchmarks:[]}
  for(let version=process.env.G1_RETRY_ONLY ? 1 : 0;version<2;version++){
    await send('Page.navigate',{url:servers[version].resolvedUrls.local[0]+'__g1.html'})
    for(let i=0;!await run('window.ready').catch(()=>false);i++){if(i>300)throw Error('Fixture not ready');await wait(100)}
    if (process.env.G1_RETRY_ONLY) { await run('window.retryCheck()'); console.log('skeletal load retry passed'); break }
    for(let n=0;n<cases.length;n++){
      const result=await run('window.shot(...'+JSON.stringify(cases[n])+')')
      if (process.env.SHOTS) writeFileSync('/tmp/iron-screenshots/'+cases[n][0]+'-'+cases[n][3]+'-'+(version?'new':'old')+'.png',Buffer.from(result.png.split(',')[1],'base64'))
      if(!version){originals.push(result);continue}
      const a=Buffer.from(originals[n].image,'base64'),b=Buffer.from(result.image,'base64')
      let changed=0,max=0
      for(let i=0;i<a.length;i+=4){let diff=false;for(let c=0;c<4;c++){const d=Math.abs(a[i+c]-b[i+c]);max=Math.max(max,d);diff ||= d>0}if(diff)changed++}
      if(changed)console.log('pixel difference',cases[n],{changed,max})
      report.maxChannelDifference=Math.max(report.maxChannelDifference,max);report.differingPixels+=changed
      result.picks.forEach((id,i)=>{report.pickingPoints++;if(id!==originals[n].picks[i])report.pickingDifferences++})
      if(n===0)report.triangles={before:originals[n].triangles,after:result.triangles}
    }
    if (version) { await run('window.pauseCheck()'); console.log('paused view preserves pose') }
    if (process.env.SHOTS) { if (version) console.log('seen exercise switch ms',await run('window.switchCheck()')); continue }
    report.benchmarks.push(await run('window.benchmark()'))
    console.log(version?'after':'before',report.benchmarks.at(-1))
  }
  writeFileSync('/tmp/g1-verification.json',JSON.stringify(report,null,2));console.log(report)
  if (!process.env.SHOTS) { assert.equal(report.maxChannelDifference,0);assert.equal(report.pickingDifferences,0) }
} finally {
  socket?.close();chrome.kill();await new Promise(done=>chrome.exitCode===null?chrome.once('exit',done):done())
  for(const server of servers)await server.close()
  rmSync(profile,{recursive:true,force:true,maxRetries:5})
}
