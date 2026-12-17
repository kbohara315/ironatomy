// Load a trusted, local Ironatomy scene. Only --capture writes frames.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { createServer } from 'vite'

const [scene, mode, output] = process.argv.slice(2)
assert(scene && (mode === undefined || (mode === '--capture' && output)),
  'node video/capture.mjs SCENE.html [--capture NEW_DIRECTORY]')
const html = readFileSync(scene,'utf8')
const server = await createServer({
  logLevel:'error', server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
  plugins:[{name:'video-scene',configureServer(s) {
    s.middlewares.use('/__video.html',(_,res) => {
      res.setHeader('Content-Type','text/html')
      res.end(html)
    })
  }}],
})
const profile = mkdtempSync(join(tmpdir(),'ironatomy-'))
let chrome, socket
try {
  await server.listen()
  chrome = spawn('google-chrome',['--headless=new','--remote-debugging-port=0',
    '--user-data-dir='+profile,'--enable-unsafe-swiftshader','about:blank'],{stdio:'ignore'})
  await once(chrome,'spawn')
  let port
  for (let i=0; !port && i<100; i++) {
    await wait(100)
    try { port = readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0] }
    catch (e) { if (e.code !== 'ENOENT') throw e }
  }
  assert(port, 'Chrome failed to start')
  const pages = await fetch('http://127.0.0.1:'+port+'/json').then(r=>r.json())
  socket = new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl)
  await once(socket,'open')
  let id = 0, error
  async function send(method,params={}) {
    socket.send(JSON.stringify({id:++id,method,params}))
    while (true) {
      const [message] = await once(socket,'message',{signal:AbortSignal.timeout(30000)})
      const r = JSON.parse(message.data)
      if (r.method === 'Runtime.exceptionThrown') error = r.params.exceptionDetails
      if (r.id !== id) continue
      if (r.error) throw Error(r.error.message)
      return r.result
    }
  }
  async function run(expression) {
    const r = await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
    const problem = r.exceptionDetails ?? error
    if (problem) throw Error(problem.exception?.description ?? problem.text)
    return r.result.value
  }
  await send('Runtime.enable')
  await send('Page.navigate',{url:server.resolvedUrls.local[0]+'__video.html'})
  let timeline
  for (let i=0; !timeline && i<300; i++) {
    await wait(100)
    timeline = await run('typeof window.shot === "function" && window.timeline')
  }
  assert(timeline,'Scene did not load')
  const {frameCount,cues} = timeline
  assert(Number.isInteger(frameCount) && frameCount>0 && cues.length && cues[0][0]===0)
  const stamp = t => new Date(Math.floor(t*1000)).toISOString().slice(11,23).replace('.',',')
  const srt = cues.map(([start,phrase],i) => {
    const stop = cues[i+1]?.[0] ?? frameCount/30
    assert(start<stop && phrase.trim(), 'Invalid cue '+(i+1))
    return [i+1,stamp(start)+' --> '+stamp(stop),phrase.replaceAll('|',' ')].join('\n')
  }).join('\n\n')+'\n'
  console.log(frameCount,'frames at 30 fps,',cues.length,'captions')
  if (mode === '--capture') {
    mkdirSync(output)
    writeFileSync(join(output,'captions.srt'),srt)
    for (let i=0; i<frameCount; i++) {
      const jpeg = Buffer.from(await run('window.shot('+i+')'),'base64')
      assert(jpeg.readUInt16BE()===0xffd8,'Invalid JPEG at frame '+i)
      writeFileSync(join(output,String(i).padStart(4,'0')+'.jpg'),jpeg)
    }
  }
} finally {
  socket?.close()
  if (chrome?.pid && chrome.exitCode===null && chrome.signalCode===null) {
    const exited = once(chrome,'exit')
    chrome.kill()
    await exited
  }
  await server.close()
  rmSync(profile,{recursive:true,force:true,maxRetries:5})
}
