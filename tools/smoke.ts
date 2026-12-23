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
setTimeout(() => fail('timed out after 90 s'),90000).unref()

try {
  if (!existsSync(join(dist,'index.html'))) throw Error(`no build in ${dist}`)
  server = await preview({ base:'./', build:{ outDir:dist }, preview:{ port:5311 }, logLevel:'error' })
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
  let count = 0
  socket.onmessage = ({ data }) => {
    const { id, method, params, result, error } = JSON.parse(data)
    if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text)
    if (method === 'Runtime.consoleAPICalled' && ['error','assert'].includes(params.type)) errors.push(params.args.map((a: { description?: string; value?: unknown }) => a.description ?? a.value).join(' '))
    if (method === 'Log.entryAdded' && params.entry.level === 'error') errors.push(`${params.entry.text} ${params.entry.url ?? ''}`)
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
    const { result, exceptionDetails } = await send('Runtime.evaluate',{ expression, returnByValue:true })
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

  await send('Runtime.enable')
  await send('Log.enable')
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride',{ width:390, height:844, deviceScaleFactor:1, mobile:true })

  await send('Page.navigate',{ url:base })
  await until('the wizard for a fresh visitor',`${wizard}?.open`)
  await click('"Use defaults"',button('Use defaults'))
  await until('the wizard to close and the app to load',`!${wizard} && ${ready}`)
  await until('the profile to be saved',`!!JSON.parse(localStorage.getItem('ironatomy'))?.profile`)

  await send('Page.navigate',{ url:'about:blank' })
  await send('Page.navigate',{ url:base })
  await until('a returning visitor\'s exercise to load',ready)
  if (await run(`!!${wizard}`)) throw Error('a returning visitor got the wizard again')
  await until('the exercise to play',`document.querySelector('#play').getAttribute('aria-label') === 'Pause'`)
  const at = await run(`document.querySelector('#scrub').value`)
  await until('the animation to advance',`document.querySelector('#scrub').value !== ${JSON.stringify(at)}`)

  const other = `[...document.querySelectorAll('#results [data-id]')].find(card => '#'+card.dataset.id !== location.hash)`
  await until('the exercise list',`!!(${other})`)
  const id = await run(`(${other}).dataset.id`)
  const card = `document.querySelector('#results [data-id="${id}"]')`
  const title = await run(`${card}.querySelector('strong').textContent`)
  await click(`the "${title}" card`,card)
  await until(`the title and hash to change to ${id}`,`document.querySelector('#name').textContent === ${JSON.stringify(title)} && location.hash === '#${id}'`)

  await click('the menu button',`document.querySelector('button[aria-label="More options"]')`)
  await click('"My plan"',`document.querySelector('ui-menu-item[value="plan"]')`)
  await until('My plan to open',`document.querySelector('dialog[aria-label="My plan"]')?.open`)
  await click('"Start workout"',button('Start workout'))
  await until('the workout bar',`(() => { const bar = document.querySelector('#workout'); return !bar.hidden && bar.offsetHeight > 0 && !!document.querySelector('#workout-title').textContent })()`)

  await click('"Done"',`document.querySelector('#workout-done')`)
  const resting = `document.querySelector('#workout-done')?.textContent === 'Skip rest' && document.querySelector('#workout-time').textContent.includes(':')`
  await until('the rest timer',resting)
  await send('Page.navigate',{ url:'about:blank' })
  await send('Page.navigate',{ url:base })
  await until('the workout to resume its rest after a reload',`${ready} && ${resting}`)
  // Another document of the same site stands in for a second tab.
  await run(`(() => {
    const other = document.body.appendChild(document.createElement('iframe')).contentWindow.localStorage
    const state = JSON.parse(other.ironatomy)
    other.ironatomy = JSON.stringify({ ...state, workout:null, history:[{ day:0, label:'Other tab', at:1, seconds:1, sets:1 }] })
  })()`)
  await until('a workout ended in another tab to end here',`document.querySelector('#workout').hidden`)
  await click('an exercise card',`document.querySelector('#results [data-id]:not([aria-current])')`)
  await until('this tab to save without undoing the other one',`(() => { const { workout, history, recent } = JSON.parse(localStorage.ironatomy); return !workout && history.length === 1 && '#'+recent[0] === location.hash })()`)

  step = 'checking for page errors'
  await wait(500)
  if (errors.length) throw Error('the page reported an error')
  console.log('Smoke check passed')
  await cleanUp()
  process.exit()
} catch (error) {
  await fail((error as Error).message)
}
