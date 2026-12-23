// Checks the production build in headless Chrome at phone size. Run `npm run build` first, then `npm run smoke`.
// DIST points at another build directory, CHROME at another browser.
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { preview } from 'vite'
import type { PreviewServer } from 'vite'

const dist = resolve(process.env.DIST ?? 'dist')
const wait = (ms: number) => new Promise(done => setTimeout(done,ms))
const errors: string[] = []
// Served like GitHub Pages: under a sub-path, where a missing file is a 404 and not the page.
const serve = () => preview({ base:'/ironatomy/', appType:'mpa', build:{ outDir:dist }, preview:{ port:5311, strictPort:true }, logLevel:'error' })
let server: PreviewServer | undefined, chrome: ChildProcess | undefined, profile: string | undefined, socket: WebSocket | undefined, step = 'start'

async function cleanUp() {
  socket?.close()
  if (chrome?.pid && chrome.exitCode === null && chrome.signalCode === null) {
    const gone = new Promise(done => chrome!.once('exit',done))
    chrome.kill('SIGKILL')
    await gone
  }
  if (profile) rmSync(profile,{ recursive:true, force:true, maxRetries:10, retryDelay:100 })
  await server?.close()
}
async function fail(message: string) {
  console.error(`Smoke check failed while ${step}: ${message}`)
  if (errors.length) console.error('Page errors:\n  ' + errors.join('\n  '))
  await cleanUp()
  process.exit(1)
}
for (const signal of ['SIGINT','SIGTERM']) process.on(signal,() => fail(signal))
setTimeout(() => fail('timed out after 120 s'),120000).unref()

try {
  if (!existsSync(join(dist,'index.html'))) throw Error(`no build in ${dist}`)
  server = await serve()
  const base = server.resolvedUrls!.local[0]
  profile = mkdtempSync(join(tmpdir(),'smoke-'))
  chrome = spawn(process.env.CHROME ?? 'google-chrome',['--headless=new','--remote-debugging-port=0','--no-first-run',
    '--user-data-dir='+profile,'--use-angle=swiftshader','--enable-unsafe-swiftshader','about:blank'],{ stdio:'ignore' })
  chrome.on('error',error => fail(error.message))
  let page
  for (let i=0; i<100 && !page; i++) {
    await wait(100)
    try {
      const port = readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]
      page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t: { type: string }) => t.type === 'page')
    } catch {}
  }
  if (!page) throw Error('Chrome did not start')
  socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((done,failed) => { socket!.onopen = done; socket!.onerror = () => failed(Error('no DevTools connection')) })
  type Reply = { result: { value?: unknown }; exceptionDetails?: { text: string; exception?: { description?: string } } }
  const replies: Record<number, (message: { result: Reply; error?: { message: string } }) => void> = {}
  let count = 0, offline = false
  const held: string[] = [] // requests paused by the Fetch domain
  socket.onmessage = ({ data }) => {
    const { id, method, params, result, error } = JSON.parse(data)
    if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text)
    if (method === 'Runtime.consoleAPICalled' && ['error','assert'].includes(params.type)) {
      const text = params.args.map((a: { description?: string; value?: unknown }) => a.description ?? a.value).join(' ')
      if (!/^Error: webglcontextlost(\n|$)/.test(text)) errors.push(text) // the check below loses the context on purpose
    }
    if (method === 'Log.entryAdded' && params.entry.level === 'error') {
      const text = `${params.entry.text} ${params.entry.url ?? ''}`
      if (!offline || !/\/thumbs\/[\w-]+\.webp/.test(text)) errors.push(text) // offline, a picture never shown before cannot load
    }
    if (method === 'Fetch.requestPaused') held.push(params.requestId)
    replies[id]?.({ result, error })
  }
  const send = async (method: string,params={}) => {
    const { result, error } = await new Promise<Parameters<typeof replies[number]>[0]>(done => {
      replies[++count] = done
      socket!.send(JSON.stringify({ id:count, method, params }))
    })
    if (error) throw Error(`${method}: ${error.message}`)
    return result
  }
  const run = async <T = unknown>(expression: string) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate',{ expression, returnByValue:true, awaitPromise:true })
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value as T
  }
  const until = async (what: string,expression: string) => {
    step = 'waiting for ' + what
    const end = Date.now()+20000
    while (!await run(expression).catch(() => false)) {
      if (errors.length) throw Error('the page reported an error')
      if (Date.now() > end) throw Error('it never happened')
      await wait(100)
    }
  }
  // A real pointer press on a point where the element is on top, so a covered or off-screen control fails.
  const click = async (what: string,element: string) => {
    type Target = { x: number; y: number; key: string }
    let at: Target
    await until(`${what} to be clickable`,`(() => {
      const el = ${element}
      if (!el || el.disabled) return false
      el.scrollIntoView({ block:'nearest', inline:'nearest' })
      const r = el.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2
      return r.width > 0 && el.contains(document.elementFromPoint(x,y)) && (window.target = { x, y, key:[x,y].join() })
    })()`)
    // Sheets and dialogs slide in: press only once the element has stopped.
    for (let before: string | undefined; before !== (at = await run<Target>('window.target')).key; ) {
      before = at.key
      await wait(250)
      await until(`${what} to be clickable`,`(() => { const el = ${element}, r = el.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2
        return el.contains(document.elementFromPoint(x,y)) && (window.target = { x, y, key:[x,y].join() }) })()`)
    }
    for (const type of ['mousePressed','mouseReleased']) await send('Input.dispatchMouseEvent',{ type, x:at.x, y:at.y, button:'left', clickCount:1 })
  }
  const button = (text: string) => `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === '${text}' && b.getClientRects().length)`
  const wizard = `document.querySelector('dialog[aria-label="Training profile setup"]')`
  const ready = `document.querySelector('#play') && !document.querySelector('#play').disabled`
  const reopen = async () => {
    await send('Page.navigate',{ url:'about:blank' })
    await send('Page.navigate',{ url:base })
  }
  const plays = async () => {
    await until('the exercise to play',`document.querySelector('#play').getAttribute('aria-label') === 'Pause'`)
    const at = await run(`document.querySelector('#scrub').value`)
    await until('the animation to advance',`document.querySelector('#scrub').value !== ${JSON.stringify(at)}`)
  }
  const menu = `document.querySelector('button[aria-label="More options"]')`

  await send('Runtime.enable')
  await send('Log.enable')
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride',{ width:390, height:844, deviceScaleFactor:1, mobile:true })

  await send('Page.navigate',{ url:base })
  await until('the wizard for a fresh visitor',`${wizard}?.open`)
  await click('"Use defaults"',button('Use defaults'))
  await until('the wizard to close and the app to load',`!${wizard} && ${ready}`)
  await until('the profile to be saved',`!!JSON.parse(localStorage.getItem('ironatomy'))?.profile`)

  // Offline cold start: with the server stopped, what the worker saved must be enough.
  await until('the worker to take over and save the models',`(async () => !!navigator.serviceWorker.controller
    && !!await caches.match('models/anatomy.glb',{ ignoreVary:true }) && !!await caches.match('models/shorts.glb',{ ignoreVary:true }))()`)
  if (await run(`caches.has('ironatomy-first')`)) throw Error('the first visit\'s cache outlived activation')
  await send('Page.navigate',{ url:'about:blank' })
  await server.close()
  offline = true
  await send('Page.navigate',{ url:base })
  await until('the app to open offline',ready)
  await plays()
  await until('a web font to load offline',`[...document.fonts].some(font => font.status === 'loaded')`)
  await send('Page.navigate',{ url:'about:blank' })
  offline = false
  server = await serve()

  // Controls used while the anatomy loads are honoured. The viewer is held back; the worker would answer for it.
  await send('Network.enable')
  await send('Network.setBypassServiceWorker',{ bypass:true })
  await send('Fetch.enable',{ patterns:[{ urlPattern:'*/assets/viewer-*.js' }] })
  await reopen()
  await until('the controls during loading',`document.querySelector('#loop button')?.getAttribute('aria-pressed') === 'true'`)
  await click('the loop toggle',`document.querySelector('#loop button')`)
  await click('the menu button',menu)
  await click('"Muscle labels"',`document.querySelector('[value="labels"]')`)
  await until('both controls to turn off',`document.querySelector('#loop button').getAttribute('aria-pressed') === 'false' && document.querySelector('[value="labels"]').getAttribute('aria-checked') === 'false'`)
  const escape = { key:'Escape', code:'Escape', windowsVirtualKeyCode:27 }
  for (const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{ ...escape, type })
  await until('the menu to close',`!document.querySelector('ui-menu-item[value="reset"]').getClientRects().length`)
  if (!held.length || await run(ready)) throw Error('the viewer was not held back while the controls were used')
  for (const requestId of held.splice(0)) await send('Fetch.continueRequest',{ requestId })
  await send('Fetch.disable')
  await send('Network.setBypassServiceWorker',{ bypass:false })
  await send('Network.disable')
  await until('the held viewer to load',ready)
  await run(`{ const speed = document.querySelector('#speed'); speed.click(); speed.click() }`)
  await until('the exercise to stop at its end with loop off',`document.querySelector('#play').getAttribute('aria-label') === 'Play' && +document.querySelector('#scrub').value === 1000`)
  await click('the menu button',menu)
  await click('"Reset view and pose"',`document.querySelector('ui-menu-item[value="reset"]')`)
  await until('the pose to reset',`+document.querySelector('#scrub').value === 0`)
  if (await run(`!!document.querySelector('.pin')`)) throw Error('muscle labels turned off during loading came back')

  // A fresh document also turns both controls back on.
  await reopen()
  await until('a returning visitor\'s exercise to load',ready)
  if (await run(`!!${wizard}`)) throw Error('a returning visitor got the wizard again')
  await plays()

  // Hover must not add rendering while playing: count draws and pixel reads with the mouse away, then over the body.
  await run(`{
    window.seen = { draws:0, reads:0, frames:0 }
    const gl = WebGL2RenderingContext.prototype, draw = gl.drawElements, read = gl.readPixels
    gl.drawElements = function (...args) { window.seen.draws++; return draw.apply(this,args) }
    gl.readPixels = function (...args) { window.seen.reads++; return read.apply(this,args) }
    requestAnimationFrame(function frame() { window.seen.frames++; requestAnimationFrame(frame) })
  }`)
  const spot = await run<{ x: number; y: number }>(`(() => { const x = innerWidth/2; for (let y=220; y<innerHeight; y+=10) if (document.elementFromPoint(x,y)?.tagName === 'CANVAS') return { x, y } })()`)
  const move = (x: number,y: number) => send('Input.dispatchMouseEvent',{ type:'mouseMoved', x, y })
  const restart = `Object.assign(window.seen,{ draws:0, reads:0, frames:0 })`
  const sample = async (over: boolean) => {
    await move(over ? spot.x : 1,over ? spot.y : 1)
    await run(restart)
    for (let i=0; i<10; i++) {
      if (over) await move(spot.x+i%2*6,spot.y)
      await run(`new Promise(requestAnimationFrame)`)
    }
    return run<{ draws: number; reads: number; frames: number }>('window.seen')
  }
  step = 'comparing rendering with and without hover'
  const away = await sample(false), over = await sample(true)
  if (!away.draws) throw Error('no draws were counted while playing')
  if (over.reads) throw Error(`hover read pixels ${over.reads} times while playing`)
  if (over.draws/over.frames > away.draws/away.frames*1.25) throw Error(`hover raised the draws per frame from ${away.draws/away.frames} to ${over.draws/over.frames}`)
  await run(`document.querySelector('#play').click()`)
  await until('the exercise to pause',`document.querySelector('#play').getAttribute('aria-label') === 'Play'`)
  await run(restart)
  await move(spot.x+3,spot.y)
  await until('hover to pick while paused',`window.seen.reads > 0`)
  await move(1,1)

  const other = `[...document.querySelectorAll('#results [data-id]')].find(card => '#'+card.dataset.id !== location.hash)`
  await until('the exercise list',`!!(${other})`)
  const id = await run(`(${other}).dataset.id`)
  const card = `document.querySelector('#results [data-id="${id}"]')`
  const title = await run(`${card}.querySelector('strong').textContent`)
  await click(`the "${title}" card`,card)
  await until(`the title and hash to change to ${id}`,`document.querySelector('#name').textContent === ${JSON.stringify(title)} && location.hash === '#${id}'`)

  await run(`{ const open = document.querySelector('#plan-open'); open.click(); open.click() }`)
  const plans = `document.querySelectorAll('dialog[aria-label="My plan"]')`
  await until('My plan to open from its button',`${plans}[0]?.open`)
  await wait(500)
  if (await run(`${plans}.length`) !== 1) throw Error('two quick activations of My plan opened two dialogs')
  await run(`${plans}[0].dispatchEvent(new Event('cancel',{ cancelable:true }))`)

  const startWorkout = async () => {
    await click('the menu button',menu)
    await click('"My plan"',`document.querySelector('ui-menu-item[value="plan"]')`)
    await until('My plan to open',`document.querySelector('dialog[aria-label="My plan"]')?.open`)
    await click('"Start workout"',button('Start workout'))
    await until('the workout bar',`(() => { const bar = document.querySelector('#workout'); return !bar.hidden && bar.offsetHeight > 0 && !!document.querySelector('#workout-title').textContent })()`)
  }
  const resting = `document.querySelector('#workout-done')?.textContent === 'Skip rest' && document.querySelector('#workout-time').textContent.includes(':')`

  // A workout left open for over 12 hours keeps its sets. Rest is skipped first: a running rest timer would hide a loss.
  await startWorkout()
  const logged = await run<number>(`JSON.parse(localStorage.ironatomy).history.length`)
  await click('"Done"',button('Done'))
  await until('the rest timer',resting)
  await click('"Skip rest"',button('Skip rest'))
  await until('the rest to be skipped',`document.querySelector('#workout-done').textContent === 'Done'`)
  await run(`{ const now = Date.now; Date.now = () => now()+13*3600000 }`)
  await click('an exercise card',`document.querySelector('#results [data-id]:not([aria-current])')`)
  await until('the abandoned workout to move to the history',`(() => { const { workout, history } = JSON.parse(localStorage.ironatomy); return workout === null && history.length === ${logged+1} && history[0].sets === 1 && document.querySelector('#workout').hidden })()`)
  await reopen() // the clock is right again
  await until('the app to reload without the workout',`${ready} && document.querySelector('#workout').hidden`)

  await startWorkout()
  await run(`document.querySelector('#workout-done').focus()`)
  const enter = { key:'Enter', code:'Enter', windowsVirtualKeyCode:13 }
  for (const autoRepeat of [false,true,true,true]) await send('Input.dispatchKeyEvent',{ ...enter, type:'keyDown', text:'\r', autoRepeat })
  await send('Input.dispatchKeyEvent',{ ...enter, type:'keyUp' })
  await until('the rest timer',resting)
  if (await run(`JSON.parse(localStorage.ironatomy).workout.done`) !== 1) throw Error('a held Enter on Done logged more than one set')
  await reopen()
  await until('the workout to resume its rest after a reload',`${ready} && ${resting}`)
  // Another document of the same site stands in for a second tab.
  await run(`(() => {
    const other = document.body.appendChild(document.createElement('iframe')).contentWindow.localStorage
    const state = JSON.parse(other.ironatomy)
    other.ironatomy = JSON.stringify({ ...state, profile:{ ...state.profile, days:5 }, workout:null, history:[{ day:0, label:'Other tab', at:1, seconds:1, sets:1 }] })
  })()`)
  await until('a workout ended in another tab to end here',`document.querySelector('#workout').hidden`)
  await click('an exercise card',`document.querySelector('#results [data-id]:not([aria-current])')`)
  await until('this tab to save without undoing the other one',`(() => { const { profile, workout, history, recent } = JSON.parse(localStorage.ironatomy); return profile.days === 5 && !workout && history.length === 1 && '#'+recent[0] === location.hash })()`)

  // A tap can arrive before the storage event does: write and tap in one task, so the event is still queued.
  await run(`(() => {
    const other = document.querySelector('iframe').contentWindow.localStorage
    other.ironatomy = JSON.stringify({ ...JSON.parse(other.ironatomy), profile:null, draft:{ step:'body', answers:{} }, gear:'Dumbbells', body:'female' })
    document.querySelector('#results [data-id]:not([aria-current])').click()
  })()`)
  if (!await run(`(() => { const { profile, gear, body } = JSON.parse(localStorage.ironatomy); return !profile && gear === 'Dumbbells' && body === 'female' })()`)) throw Error('a tap undid a profile change made in another tab')

  const shown = await run(`document.querySelector('#name').textContent`)
  await run(`(() => {
    const canvas = document.querySelector('canvas'), lose = canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
    canvas.addEventListener('webglcontextlost',() => setTimeout(() => lose.restoreContext(),100),{ once:true })
    canvas.addEventListener('webglcontextrestored',() => window.restored = true,{ once:true })
    lose.loseContext()
  })()`)
  await until('the app to recover from a lost WebGL context',`window.restored && document.querySelector('#name').textContent === ${JSON.stringify(shown)} && !document.body.textContent.includes('3D rendering was interrupted')`)

  // With site data blocked, merely reading localStorage throws; setup must still lead to the player.
  const blocked = await send('Page.addScriptToEvaluateOnNewDocument',{ source:`Object.defineProperty(window,'localStorage',{ get() { throw new DOMException('blocked','SecurityError') } })` })
  await reopen()
  await until('the wizard with storage blocked',`${wizard}?.open`)
  await click('"Use defaults"',button('Use defaults'))
  await until('the player to be ready with storage blocked',`!${wizard} && ${ready}`)
  await send('Page.removeScriptToEvaluateOnNewDocument',{ identifier:(blocked as unknown as { identifier: string }).identifier })

  step = 'checking for page errors'
  await wait(500)
  if (errors.length) throw Error('the page reported an error')
  console.log('Smoke check passed')
  await cleanUp()
  process.exit()
} catch (error) {
  await fail((error as Error).message)
}
