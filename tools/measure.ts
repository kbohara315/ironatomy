// Measures the production build at phone size. Run `npm run build` first, then `node tools/measure.ts`.
// Timings use a 4x CPU slowdown, so only compare runs from the same machine.
// 3D is drawn in software unless GPU=1 is set. Software drawing dominates firstFrameMs, so prefer GPU=1.
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { preview } from 'vite'

// Keep these in step with the interface. The app starts on the Train tab, so "open" shows the
// Exercises tab and switches to the biggest body area (Legs). Picking an exercise plays it, so there is no separate play step.
const ui = {
  open: `document.querySelector('ui-tabs-tab[value=list] button').click(); document.querySelector('ui-toggle[value=Legs] button').click()`,
  list: '#results',
  back: `document.querySelector('ui-toggle[value=Chest] button').click()`,
  pick: (id: string) => `[...document.querySelectorAll('#results .exercise-card')].find(b => b.dataset.id === '${id}').click()`,
  play: ``,
  ready: `!document.querySelector('#play').disabled`,
}
const wait = (ms: number) => new Promise(done => setTimeout(done,ms))
const server = await preview({ base:'./', preview:{ port:5198 }, logLevel:'error' })
const base = server.resolvedUrls!.local[0]
const profile = mkdtempSync(join(tmpdir(),'measure-'))
const chrome = spawn(process.env.CHROME ?? 'google-chrome',['--headless=new','--remote-debugging-port=9334',
  '--user-data-dir='+profile,...(process.env.GPU ? ['--use-angle=gl'] : ['--use-angle=swiftshader','--enable-unsafe-swiftshader']),'about:blank'],{ stdio:'ignore' })
try {
  let page
  for (let i=0; i<50 && !page; i++) {
    await wait(200)
    page = await fetch('http://127.0.0.1:9334/json').then(r => r.json()).then(all => all.find((t: { type: string }) => t.type === 'page')).catch(() => {})
  }
  if (!page) throw Error('Chrome did not start')
  const socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise(done => { socket.onopen = done })
  type Reply = { result: { value?: unknown }; exceptionDetails?: { text: string; exception?: { description?: string } } }
  const replies: Record<number, (result: Reply) => void> = {}, urls = new Set<string>()
  let count = 0
  socket.onmessage = ({ data }) => {
    const { id, method, params, result } = JSON.parse(data)
    if (method === 'Network.requestWillBeSent') urls.add(params.request.url)
    replies[id]?.(result)
  }
  const send = (method: string,params={}) => new Promise<Reply>(done => {
    replies[++count] = done
    socket.send(JSON.stringify({ id:count, method, params }))
  })
  const run = async (expression: string) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate',{ expression, returnByValue:true, awaitPromise:true })
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  const time = (action: string) => run(`(() => { const t = performance.now(); ${action}; document.body.offsetHeight; return Math.round(performance.now()-t) })()`)
  await send('Network.enable')
  await send('Page.enable')
  await send('Page.addScriptToEvaluateOnNewDocument',{ source:`
    localStorage.ironatomy ??= '{"body":"male"}' // a returning visitor, so the body downloads alongside the app
    window.drawn = 0
    const draw = WebGL2RenderingContext.prototype.drawElements
    WebGL2RenderingContext.prototype.drawElements = function (mode,n,...rest) { window.drawn += n/3; return draw.call(this,mode,n,...rest) }
    const frame = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = f => frame(t => { const before = window.drawn; f(t); if (window.drawn > before) window.triangles = window.drawn-before })` })
  await send('Emulation.setDeviceMetricsOverride',{ width:390, height:844, deviceScaleFactor:2, mobile:true })
  await send('Emulation.setCPUThrottlingRate',{ rate:4 })
  await send('Page.navigate',{ url:base })
  for (let i=0; !await run(ui.ready).catch(() => false); i++) {
    if (i > 100) throw Error('Play never became available')
    await wait(200)
  }
  const download = [...urls].filter(url => url.startsWith(base)).reduce((sum,url) => {
    const path = new URL(url).pathname
    return sum + gzipSync(readFileSync('dist' + (path === '/' ? '/index.html' : path))).length
  },0)
  await wait(3000)
  const report: { downloadKB: number; triangles: unknown; renderer?: unknown; framesPerSecond?: unknown; openMs?: unknown; listElements?: unknown; firstPickMs?: unknown; laterPicksMs?: unknown[] } = { downloadKB:Math.round(download/1024), triangles:await run('window.triangles') }
  report.renderer = await run(`(() => { const gl = document.createElement('canvas').getContext('webgl2'); return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL) })()`)
  report.framesPerSecond = await run(`new Promise(done => { const start = performance.now(); let n = 0; const tick = now => { n++; now-start < 3000 ? requestAnimationFrame(tick) : done(Math.round(n/3)) }; requestAnimationFrame(tick) })`)
  report.openMs = await time(ui.open)
  report.listElements = await run(`document.querySelectorAll('${ui.list} *').length`)
  // From the tap until the frame after the new exercise is first drawn. The first pick also prepares
  // graphics code and equipment; the later picks show everyday use.
  const pick = (id: string) => run(`(async () => {
    const start = performance.now(), before = window.drawn;
    ${ui.pick(id)}; ${ui.play}
    const next = () => new Promise(requestAnimationFrame)
    do await next(); while (window.drawn === before)
    await next()
    return Math.round(performance.now()-start)
  })()`)
  await run(ui.back)
  await wait(1000)
  report.firstPickMs = await pick('bench_press')
  report.laterPicksMs = []
  for (const id of ['dumbbell_press','incline_press','fly']) {
    await wait(1000)
    report.laterPicksMs.push(await pick(id))
  }
  console.log(report)
} finally {
  chrome.kill()
  await new Promise<void>(done => chrome.exitCode === null ? chrome.once('exit',done) : done())
  rmSync(profile,{ recursive:true, force:true, maxRetries:5 })
  await server.close()
}
process.exit()
