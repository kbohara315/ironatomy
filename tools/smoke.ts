// Checks the production build in headless Chrome at phone size. Run `npm run build` first, then `npm run smoke`.
// DIST points at another build directory, CHROME at another browser.
// Each group of checks is a visitor of its own (a browser context); three run at a time, because all share one software renderer.
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { preview } from 'vite'
import type { PreviewServer } from 'vite'

const dist = resolve(process.env.DIST ?? 'dist')
const wait = (ms: number) => new Promise(done => setTimeout(done,ms))
const running = new Map<string,Page>()
let server: PreviewServer | undefined, chrome: ChildProcess | undefined, temp: string | undefined, socket: WebSocket | undefined, failed = false

async function cleanUp() {
  socket?.close()
  if (chrome?.pid && chrome.exitCode === null && chrome.signalCode === null) {
    const gone = new Promise(done => chrome!.once('exit',done))
    chrome.kill('SIGKILL')
    await gone
  }
  if (temp) rmSync(temp,{ recursive:true, force:true, maxRetries:10, retryDelay:100 })
  await server?.close()
}
function report(message: string,name?: string,page?: Page) {
  failed = true
  console.error(`Smoke check failed${name ? ` in "${name}"` : ''}${page ? ` while ${page.step}` : ''}: ${message}`)
  if (page?.errors.length) console.error('Page errors:\n  ' + page.errors.join('\n  '))
}
async function fail(message: string) {
  if (running.size) for (const [name,page] of running) report(message,name,page)
  else report(message)
  await cleanUp()
  process.exit(1)
}
for (const signal of ['SIGINT','SIGTERM']) process.on(signal,() => fail(signal))
setTimeout(() => fail('timed out after 300 s'),300000).unref()

// DevTools messages for every page travel over one socket; a session id tells them apart.
type Reply = { result: unknown; error?: { message: string } }
const replies = new Map<number,(message: Reply) => void>(), sessions = new Map<string,Page>()
let count = 0
async function send<T = unknown>(method: string,params: object = {},sessionId?: string) {
  const { result, error } = await new Promise<Reply>(done => {
    replies.set(++count,done)
    socket!.send(JSON.stringify({ id:count, method, params, sessionId }))
  })
  if (error) throw Error(`${method}: ${error.message}`)
  return result as T
}
function receive({ data }: MessageEvent) {
  const { id, method, params, result, error, sessionId } = JSON.parse(data)
  replies.get(id)?.({ result, error })
  replies.delete(id)
  const page = sessions.get(sessionId)
  if (!page) return
  if (method === 'Runtime.exceptionThrown') page.errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text)
  if (method === 'Runtime.consoleAPICalled' && ['error','assert'].includes(params.type)) {
    const text = params.args.map((a: { description?: string; value?: unknown }) => a.description ?? a.value).join(' ')
    if (!/^Error: webglcontextlost(\n|$)/.test(text)) page.errors.push(text) // the player group loses the context on purpose
  }
  if (method === 'Log.entryAdded' && params.entry.level === 'error') {
    const text = `${params.entry.text} ${params.entry.url ?? ''}`
    if (!page.offline || !/\/thumbs\/[\w-]+\.webp/.test(text)) page.errors.push(text) // offline, a picture never shown before cannot load
  }
  if (method === 'Fetch.requestPaused') page.held.push(params.requestId)
}

// A page of a new visitor, who starts with `state` in storage.
async function newPage(base: string,state?: object) {
  const { browserContextId } = await send<{ browserContextId: string }>('Target.createBrowserContext')
  const { targetId } = await send<{ targetId: string }>('Target.createTarget',{ url:'about:blank', browserContextId, width:390, height:844 })
  const { sessionId } = await send<{ sessionId: string }>('Target.attachToTarget',{ targetId, flatten:true })
  const cdp = <T = unknown>(method: string,params = {}) => send<T>(method,params,sessionId)
  const run = async <T = unknown>(expression: string) => {
    const { result, exceptionDetails } = await cdp<{ result: { value?: unknown }; exceptionDetails?: { text: string; exception?: { description?: string } } }>(
      'Runtime.evaluate',{ expression, returnByValue:true, awaitPromise:true })
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value as T
  }
  const until = async (what: string,expression: string) => {
    page.step = 'waiting for ' + what
    const end = Date.now()+90000 // three software-rendered pages at once take 25 s to load on 8 cores, and CI has fewer
    while (!await run(expression).catch(() => false)) {
      if (page.errors.length) throw Error('the page reported an error')
      if (Date.now() > end) throw Error('it never happened')
      await wait(100)
    }
  }
  const expect = async (what: string,expression: string,expected: unknown) => {
    page.step = 'checking ' + what
    const got = JSON.stringify(await run(expression)), wanted = JSON.stringify(expected)
    if (got !== wanted) throw Error(`got ${got} instead of ${wanted}`)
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
    // Sheets and dialogs slide in: press only once the element has stopped. The wizard's cards also ignore their first 250 ms.
    for (let before: string | undefined; before !== (at = await run<Target>('window.target')).key; ) {
      before = at.key
      await wait(250)
      await until(`${what} to be clickable`,`(() => { const el = ${element}, r = el.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2
        return el.contains(document.elementFromPoint(x,y)) && (window.target = { x, y, key:[x,y].join() }) })()`)
    }
    for (const type of ['mousePressed','mouseReleased']) await cdp('Input.dispatchMouseEvent',{ type, x:at.x, y:at.y, button:'left', clickCount:1 })
  }
  // A button of the Train tab. It ignores taps for 500 ms after a change; click() waits for half of that.
  const press = async (text: string,key = 'primary') => {
    await until(`"${text}" on the Train tab`,`${train(key)}?.textContent === '${text}' && !${train(key)}.disabled`)
    await wait(350)
    await click(`"${text}"`,train(key))
  }
  const page = {
    step:'opening the page', errors:[] as string[], offline:false,
    held:[] as string[], // requests paused by the Fetch domain
    base, browserContextId, cdp, run, until, expect, click, press,
    async open(hash = '') {
      await cdp('Page.navigate',{ url:'about:blank' }) // else a new hash would not load the page again
      await cdp('Page.navigate',{ url:base+hash })
    },
    async reload() {
      await run('window.old = true')
      await cdp('Page.reload')
      await until('the page to reload',`!window.old && ${ready}`)
    },
    async tab(name: 'train' | 'list' | 'details') {
      await click(`the ${name} tab`,`document.querySelector('ui-tabs-tab[value=${name}] button')`)
      await until(`the ${name} tab to open`,`document.body.dataset.tab === '${name}'`)
    },
    async type(key: string,text: string) {
      await click(`the ${key} field`,train(key))
      await run(`${train(key)}.select()`)
      await cdp('Input.insertText',{ text })
    },
    async plays() {
      await until('the exercise to play',`document.querySelector('#play').getAttribute('aria-label') === 'Pause'`)
      const at = await run(`document.querySelector('#scrub').value`)
      await until('the animation to advance',`document.querySelector('#scrub').value !== ${JSON.stringify(at)}`)
    },
    jump:(ms: number) => run(`{ const now = Date.now; Date.now = () => now()+${ms} }`),
  }
  sessions.set(sessionId,page)
  await Promise.all([cdp('Runtime.enable'),cdp('Log.enable'),cdp('Page.enable'),
    cdp('Emulation.setDeviceMetricsOverride',{ width:390, height:844, deviceScaleFactor:1, mobile:true }),
    cdp('Emulation.setFocusEmulationEnabled',{ enabled:true }), // every page counts as visible and focused
    cdp('Emulation.setEmulatedMedia',{ features:[{ name:'prefers-color-scheme', value:'light' }] }),
    // about:blank has no storage, hence the try.
    cdp('Page.addScriptToEvaluateOnNewDocument',{ source:`try { if (self === top) {
      sessionStorage.loads = +(sessionStorage.loads ?? 0)+1
      if (sessionStorage.loads === '1' && ${!!state}) localStorage.ironatomy = ${JSON.stringify(JSON.stringify(state ?? null))}
    } } catch {}` })])
  return page
}
type Page = Awaited<ReturnType<typeof newPage>>

const button = (text: string) => `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === '${text}' && b.getClientRects().length)`
const train = (key: string) => `document.querySelector('#train [data-key="${key}"]')`
const main = (text: string) => `${train('primary')}?.textContent === '${text}'`
const resting = `(${main('Skip rest')} && /^\\d+:\\d\\d$/.test(document.querySelector('#train [role=timer]')?.textContent) && document.querySelector('#train-label').textContent.startsWith('Rest '))`
const ready = `(document.querySelector('#play') && !document.querySelector('#play').disabled)`
const wizard = `document.querySelector('dialog[aria-label="Training profile setup"]')`
const stored = `JSON.parse(localStorage.ironatomy)`
const session = (name: string) => `document.body.dataset.session === '${name}'`
const menu = `document.querySelector('button[aria-label="More options"]')`
const viewOptions = `document.querySelector('button[aria-label="View options"]')`
const nextCard = `document.querySelector('#results [data-id]:not([aria-current])')`
const saved = `(async () => !!navigator.serviceWorker.controller && !await caches.has('ironatomy-first')
  && !!await caches.match('models/anatomy.glb',{ ignoreVary:true }) && !!await caches.match('models/shorts.glb',{ ignoreVary:true }))()`

// One day a week, so the next session repeats the last one's exercises.
const profile = { body:'male', level:'beginner', goal:'active', focus:[], gear:'', days:1, minutes:30, age:null, heightCm:null, weightKg:null, injuries:null }
const state = (over = {}) => ({ version:1, body:'male', area:'Legs', gear:'', recent:[], profile, draft:null, workout:null, history:[], settings:{ unit:'kg', theme:'auto', sound:true, vibration:true }, ...over })
const squat = (sets: number) => ({ id:'back_squat', sets, reps:[8,12], holdSeconds:null, perSide:false, restSeconds:60 })
const workout = (...exercises: object[]) => ({ day:0, label:'Full body A', exercises, index:0, set:0, done:0, restEndsAt:null, startedAt:Date.now()-600000 })

async function training(page: Page) {
  const { run, until, expect, click, press, type } = page
  await page.open()
  await until('a returning visitor\'s plan to load',ready)
  await press('Start workout')
  await type('weight','62.5')
  await type('amount','9')
  await press('Done')
  await until('the rest timer',resting)
  const sets = `${stored}.workout.exercises[0].log`
  await expect('the logged set',sets,[[62.5,9]])
  await press('Undo','undo')
  await until('the set to be taken back',`${main('Done')} && ${stored}.workout.done === 0`)
  await expect('the undone set',sets,[])
  await expect('the fields after Undo',`[${train('weight')}.value,${train('amount')}.value]`,['62.5','9'])
  await press('Done')
  await until('the rest timer after logging again',resting)
  const track = `navigator.mediaSession.metadata?.title ?? null`
  await expect('the rest on the lock screen',track,'Rest')
  await expect('the set logged again',sets,[[62.5,9]])
  await press('Skip rest')
  await until('the rest to be skipped',`${main('Done')} && ${stored}.workout.restEndsAt === null`)
  await expect('the lock screen after the rest',track,null)

  await wait(600) // past the time in which Done ignores everything, or the repeats would prove nothing
  await run(`${train('primary')}.focus()`)
  const enter = { key:'Enter', code:'Enter', windowsVirtualKeyCode:13 }
  for (const autoRepeat of [false,true,true,true]) await page.cdp('Input.dispatchKeyEvent',{ ...enter, type:'keyDown', text:'\r', autoRepeat })
  await wait(600)
  for (const autoRepeat of [true,true]) await page.cdp('Input.dispatchKeyEvent',{ ...enter, type:'keyDown', text:'\r', autoRepeat })
  await page.cdp('Input.dispatchKeyEvent',{ ...enter, type:'keyUp' })
  await until('the rest after the held Enter',resting)
  await expect('that a held Enter logged one set',`${stored}.workout.done`,2)

  await page.reload()
  await until('the workout to resume its rest after a reload',`${resting} && document.body.dataset.tab === 'train'`)
  await expect('the sets after the reload',`${stored}.workout.done`,2)
  const end = await run<number>(`${stored}.workout.restEndsAt`)
  await press('+15 s','more-rest')
  await until('15 more seconds of rest',`${stored}.workout.restEndsAt === ${end+15000}`)
  await page.jump(600000)
  await until('the rest to end by itself',`${main('Done')} && ${stored}.workout.index === 1 && ${stored}.workout.restEndsAt === null`)

  await press('End workout','end')
  await press('Save and end','save')
  await until('the summary',`${main('Close')} && ${session('done')} && document.querySelector('#train').textContent.includes('Workout complete')`)
  await expect('the one history entry',`${stored}.history.map(({ sets, items }) => [sets,items])`,[[2,[{ id:'back_squat', sets:[[62.5,9],[62.5,8]] }]]])
  await press('Close')
  await until('the next session to be offered',`${main('Start workout')} && ${stored}.workout === null && ${stored}.history.length === 1`)

  await press('Start workout')
  await until('the fields to be filled in from the last session',`${train('weight')}?.value === '62.5' && ${train('amount')}.value === '10' && document.querySelector('#train').textContent.includes('Last time 62.5 kg × 9')`)
  // A workout left open for over 12 hours keeps its sets. Rest is skipped first: a running rest timer would hide a loss.
  await press('Done')
  await press('Skip rest')
  await until('the second session to go on',main('Done'))
  await page.tab('list')
  await page.jump(13*3600000)
  await click('an exercise card',nextCard)
  await until('the abandoned workout to move to the history',`${session('none')} && ${stored}.workout === null && ${stored}.history.length === 2`)
  await expect('the abandoned sets',`(({ sets, items }) => [sets,items])(${stored}.history[0])`,[1,[{ id:'back_squat', sets:[[62.5,10]] }]])
}

async function player(page: Page) {
  const { run, until, expect, click, cdp, held } = page
  // Controls used while the anatomy loads are honoured, so the viewer is held back. No worker answers for it on a first visit.
  await cdp('Fetch.enable',{ patterns:[{ urlPattern:'*/assets/viewer-*.js' }] })
  await page.open('#back_squat')
  const loop = `document.querySelector('#loop button')`, looping = `${loop}?.getAttribute('aria-pressed')`, labels = `document.querySelector('#labels')`
  await until('the controls during loading',`${looping} === 'true'`)
  await click('the loop toggle',loop)
  await click('the view options',viewOptions)
  await click('"Muscle labels"',labels)
  await until('both controls to turn off',`${looping} === 'false' && !${labels}.checked`)
  for (const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{ key:'Escape', code:'Escape', windowsVirtualKeyCode:27, type })
  await until('the view options to close',`!${labels}.getClientRects().length`)
  if (!held.length || await run(ready)) throw Error('the viewer was not held back while the controls were used')
  for (const requestId of held.splice(0)) await cdp('Fetch.continueRequest',{ requestId })
  await cdp('Fetch.disable')
  await until('the held viewer to load',`${ready} && document.body.dataset.tab === 'details'`)
  await run(`{ const speed = document.querySelector('#speed'); speed.click(); speed.click() }`)
  await until('the exercise to stop at its end with loop off',`document.querySelector('#play').getAttribute('aria-label') === 'Play' && +document.querySelector('#scrub').value === 1000`)
  await click('the view options',viewOptions)
  await click('"Reset view"',`document.querySelector('#reset')`)
  await until('the pose to reset',`+document.querySelector('#scrub').value === 0`)
  await expect('that labels turned off during loading stay off',`document.querySelectorAll('.pin').length`,0)

  // A fresh document turns both controls back on.
  await page.open('#back_squat')
  await until('the linked exercise to load',`${ready} && document.body.dataset.tab === 'details'`)
  await expect('that no dialog greets a returning visitor',`!!document.querySelector('dialog[open]')`,false)
  await expect('the controls of a fresh document',`[${looping},${labels}.checked]`,['true',true])
  await page.plays()

  // Hover must not add rendering while playing: count draws and pixel reads with the mouse away, then over the body.
  await run(`{
    window.seen = { draws:0, reads:0, frames:0 }
    const gl = WebGL2RenderingContext.prototype, draw = gl.drawElements, read = gl.readPixels
    gl.drawElements = function (...args) { window.seen.draws++; return draw.apply(this,args) }
    gl.readPixels = function (...args) { window.seen.reads++; return read.apply(this,args) }
    requestAnimationFrame(function frame() { window.seen.frames++; requestAnimationFrame(frame) })
  }`)
  const spot = await run<{ x: number; y: number }>(`(() => { const x = innerWidth/2; for (let y=220; y<innerHeight; y+=10) if (document.elementFromPoint(x,y)?.tagName === 'CANVAS') return { x, y } })()`)
  const move = (x: number,y: number) => cdp('Input.dispatchMouseEvent',{ type:'mouseMoved', x, y })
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
  page.step = 'comparing rendering with and without hover'
  const away = await sample(false), over = await sample(true)
  if (!away.draws) throw Error('no draws were counted while playing')
  if (over.reads) throw Error(`hover read pixels ${over.reads} times while playing`)
  if (over.draws/over.frames > away.draws/away.frames*1.25) throw Error(`hover raised the draws per frame from ${away.draws/away.frames} to ${over.draws/over.frames}`)
  await click('Pause',`document.querySelector('#play')`)
  await until('the exercise to pause',`document.querySelector('#play').getAttribute('aria-label') === 'Play'`)
  await run(restart)
  await move(spot.x+3,spot.y)
  await until('hover to pick while paused',`window.seen.reads > 0`)
  await move(1,1)

  const name = `document.querySelector('#name').textContent`, first = await run(name)
  await page.tab('list')
  await until('the exercise list',`!!${nextCard}`)
  const id = await run(`${nextCard}.dataset.id`), card = `document.querySelector('#results [data-id="${id}"]')`
  const title = await run(`${card}.querySelector('strong').textContent`)
  await click(`the "${title}" card`,card)
  await until(`the title and hash to change to ${id}`,`${name} === ${JSON.stringify(title)} && location.hash === '#${id}'`)
  await page.plays()
  await run('history.back()')
  await until('Back to return to the linked exercise',`${name} === ${JSON.stringify(first)} && location.hash === '#back_squat'`)

  const loseContext = async (where: string) => {
    await run(`(() => {
      const canvas = document.querySelector('canvas'), lose = canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
      window.restored = false
      canvas.addEventListener('webglcontextlost',() => setTimeout(() => lose.restoreContext(),100),{ once:true })
      canvas.addEventListener('webglcontextrestored',() => { window.restored = true; ${restart} },{ once:true })
      lose.loseContext()
    })()`)
    await until(`${where} to recover from a lost WebGL context`,`window.restored && window.seen.draws > 0 && ${name} === ${JSON.stringify(first)} && !document.body.textContent.includes('3D rendering was interrupted')`)
  }
  await loseContext('the exercise')
  await page.tab('train')
  const pins = `document.querySelectorAll('.pin').length`
  await until('the Train overview',`${pins} > 0 && location.hash === '' && ${main('Start workout')}`)
  await wait(500) // the camera glides for 350 ms
  const shown = await run(pins)
  await loseContext('the Train overview')
  await expect('the overview after the lost context',`[${pins},location.hash,document.body.dataset.tab]`,[shown,'','train'])
}

async function firstVisit(page: Page) {
  const { until, expect, click, press } = page
  await page.open()
  await until('the app to open for a fresh visitor',`${ready} && ${main('Build my plan')}`)
  await expect('that the app opens on Train without a wall',`[!!document.querySelector('dialog[open]'),document.body.dataset.tab,location.hash]`,[false,'train',''])
  await press('Build my plan')
  await until('the wizard',`${wizard}?.open`)
  const answer = async (question: string,...choices: string[]) => {
    await until(`"${question}"`,`${wizard}.querySelector('h1').textContent === '${question}'`)
    for (const choice of choices) await click(`"${choice}"`,`[...${wizard}.querySelectorAll('.onboarding-option, .primary')].find(option => option.textContent.trim() === '${choice}')`)
  }
  await answer('What is your main goal?','Build muscle')
  await answer('How much experience do you have?','Intermediate')
  await answer('What equipment do you have?','Dumbbells')
  await answer('How often and how long?','2','45','Continue')
  await answer('What do you want to focus on?','Legs','Continue')
  await answer('Which body do you want to see?','Male')
  await answer('Your training profile','Create my plan')
  await until('the plan on the Train tab',`!${wizard} && ${main('Start workout')}`)
  await expect('the saved answers',`(({ goal, level, gear, days, minutes, focus, body }) => [goal,level,gear,days,minutes,focus,body])(${stored}.profile)`,
    ['muscle','intermediate','Dumbbells',2,45,['Legs'],'male'])

  // Offline cold start: what the worker saved must be enough. The network is cut per target, for the page and for the worker, whose
  // requests are its own, so that the other groups keep the one server. A request that must fail proves that the cut works.
  await until('the worker to take over and save the models',saved)
  page.step = 'going offline'
  await page.cdp('Page.navigate',{ url:'about:blank' })
  const { targetInfos } = await send<{ targetInfos: { type: string; targetId: string; browserContextId?: string }[] }>('Target.getTargets')
  const worker = targetInfos.find(target => target.type === 'service_worker' && target.browserContextId === page.browserContextId)
  if (!worker) throw Error('the service worker has no DevTools target')
  const { sessionId } = await send<{ sessionId: string }>('Target.attachToTarget',{ targetId:worker.targetId, flatten:true })
  for (const cdp of [page.cdp,(method: string,params?: object) => send(method,params,sessionId)]) {
    await cdp('Network.enable')
    await cdp('Network.emulateNetworkConditions',{ offline:true, latency:0, downloadThroughput:-1, uploadThroughput:-1 })
  }
  page.offline = true
  await page.cdp('Page.navigate',{ url:page.base })
  await until('the app to open offline',`${ready} && ${main('Start workout')}`)
  await expect('that the network is cut',`fetch('thumbs/smoke-probe.webp').then(() => 'online',() => 'offline')`,'offline')
  await page.tab('list')
  await click('an exercise card',nextCard)
  await page.plays()
  await until('a web font to load offline',`[...document.fonts].some(font => font.status === 'loaded')`)
}

async function otherTab(page: Page) {
  const { run, until, expect, click } = page
  await page.open()
  await until('the running workout to load',`${ready} && ${main('Done')}`)
  await wait(600) // or Done would ignore the tap for being too early
  // Another document of the same site stands in for a second tab. It writes and the tap follows in one task, so the storage event
  // is still queued, as it is on a page that was frozen.
  await run(`(() => {
    window.other = document.body.appendChild(document.createElement('iframe')).contentWindow.localStorage
    const state = JSON.parse(other.ironatomy), { workout } = state
    workout.exercises[0].log = [[40,8]]
    other.ironatomy = JSON.stringify({ ...state, workout:{ ...workout, set:1, done:1, restEndsAt:Date.now()+60000 } })
    ${train('primary')}.click()
  })()`)
  await until('the rest that the other tab started',resting)
  await wait(300)
  await expect('that a stale tap logged no second set',`(({ set, done, exercises }) => [set,done,exercises[0].log])(${stored}.workout)`,[1,1,[[40,8]]])

  await run(`(() => {
    const state = JSON.parse(other.ironatomy)
    other.ironatomy = JSON.stringify({ ...state, profile:{ ...state.profile, days:5 }, workout:null, history:[{ day:0, label:'Other tab', at:1, seconds:1, sets:1 }] })
  })()`)
  await until('a workout ended in another tab to end here',`${session('none')} && ${main('Start workout')}`)
  await page.tab('list')
  await click('an exercise card',nextCard)
  await until('this tab to save without undoing the other one',`(() => { const { profile, workout, history, recent } = ${stored}; return profile.days === 5 && !workout && history.length === 1 && '#'+recent[0] === location.hash })()`)

  await run(`(() => {
    other.ironatomy = JSON.stringify({ ...JSON.parse(other.ironatomy), profile:null, draft:{ step:'gear', answers:{} }, gear:'Dumbbells', body:'female' })
    ${nextCard}.click()
  })()`)
  await expect('that a tap did not undo a profile change made in another tab',`(({ profile, draft, gear, body }) => [profile,draft?.step,gear,body])(${stored})`,[null,'gear','Dumbbells','female'])
}

async function lastSet(page: Page) {
  const { run, until, expect, click, press, cdp } = page
  await page.open()
  await until('the running workout to load',ready)
  await press('Done')
  await until('the last set to wait for "Finish workout"',main('Finish workout'))
  await expect('that nothing is filed before that',`[${stored}.history.length,${stored}.workout.restEndsAt]`,[0,null])
  await press('Finish workout')
  await until('the summary',`${main('Close')} && ${session('done')} && document.querySelector('#train').textContent.includes('Workout complete')`)
  const entries = `${stored}.history.map(({ sets, items }) => [sets,items])`, entry = [[1,[{ id:'back_squat', sets:[[null,8]] }]]]
  await expect('the one history entry',entries,entry)
  await press('Close')
  await until('the next session to be offered',main('Start workout'))
  await expect('the history after the summary',entries,entry)

  await run(`{ const open = ${train('plan')}; open.click(); open.click() }`)
  const plans = `document.querySelectorAll('dialog[aria-label="My plan"]')`
  await until('My plan to open from its button',`${plans}[0]?.open`)
  await wait(500)
  await expect('that two quick taps opened one plan',`${plans}.length`,1)
  await click('"Start workout" in My plan',`${plans}[0].querySelector('.plan-primary')`)
  await until('the workout started from My plan',`${session('active')} && ${main('Done')}`)

  const theme = `[document.documentElement.dataset.theme,getComputedStyle(document.documentElement).colorScheme]`
  await click('the menu button',menu)
  await click('"Settings and backup"',`document.querySelector('ui-menu-item[value="settings"]')`)
  await click('"Dark"',`document.querySelector('#theme ui-segmented-control-item[value="dark"]')`)
  await until('the dark theme to be saved',`${stored}.settings.theme === 'dark'`)
  await expect('the dark theme',theme,['dark','dark'])
  // Nothing is painted before there is a body, so the theme must be set by then.
  await cdp('Page.addScriptToEvaluateOnNewDocument',{ source:`new MutationObserver((_,watch) => {
    if (document.body) { window.early = document.documentElement.dataset.theme; watch.disconnect() }
  }).observe(document,{ childList:true, subtree:true })` })
  await page.reload()
  await expect('the theme before the first paint',`window.early`,'dark')
  await expect('the theme after a reload',theme,['dark','dark'])

  // With site data blocked, merely reading localStorage throws; setup must still lead to a workout.
  await cdp('Page.addScriptToEvaluateOnNewDocument',{ source:`Object.defineProperty(window,'localStorage',{ get() { throw new DOMException('blocked','SecurityError') } })` })
  await page.open()
  await until('the app to open with storage blocked',ready)
  await press('Build my plan')
  await click('"Use defaults"',button('Use defaults'))
  await until('the wizard to close with storage blocked',`!${wizard}`)
  await press('Start workout')
  await press('Done')
  await until('the rest timer with storage blocked',resting)
}

// What a workout sounds and feels like, with the vibrations recorded. Date.now is moved on instead of waiting.
async function feedback(page: Page) {
  const { run, until, expect, click, press, cdp } = page
  await cdp('Emulation.setTouchEmulationEnabled',{ enabled:true }) // a coarse pointer, as on a phone
  await cdp('Page.addScriptToEvaluateOnNewDocument',{ source:`window.buzz = []; navigator.vibrate = pattern => (window.buzz.push(String(pattern)), true)` })
  await page.open()
  await until('the running workout to load',`${ready} && ${main('Done')}`)
  const buzzed = async (what: string,expected: string[]) => { await expect(what,`window.buzz.splice(0)`,expected) }
  const amount = `${train('amount')}.value`, hold = `document.querySelector('.train-hold-label')?.textContent`
  const restBuzz = '200,100,200'

  await press('Start hold','hold')
  await page.jump(3000) // still getting ready
  await press('Stop','hold')
  await expect('the seconds after stopping before the hold',amount,'20')
  await buzzed('silence for a hold that never began',[])
  await press('Start hold','hold')
  await page.jump(5000)
  await until('the hold to begin',`${hold} === 'Hold'`)
  await buzzed('the cue that the hold began',[restBuzz])
  await page.jump(20000)
  await until('the hold to end',`${hold} === 'Complete'`)
  await buzzed('the cue that the hold ended',[restBuzz])

  await wait(600) // the button ignores a tap aimed at Stop
  await press('Start hold','hold')
  await page.type('amount','25')
  await page.jump(27000) // woken after the whole hold
  await until('the late hold to end',`${hold} === 'Complete'`)
  await buzzed('one cue, not the start and the end together',[restBuzz])
  await expect('the edit made during the hold',amount,'25')

  await press('Done')
  await until('the rest timer',resting)
  await buzzed('a tick for the set',['20'])
  await page.tab('list') // the Train panel is out of sight, the announcement must not be
  await page.jump(60000)
  await until('the rest to end',`${stored}.workout.restEndsAt === null`)
  await buzzed('the end of the rest',[restBuzz])
  await expect('that the end is announced outside the hidden panel',
    `[/set 2 of 2/.test(document.querySelector('#live').textContent), !document.querySelector('#live').closest('[inert],[hidden],ui-tabs-panel')]`,[true,true])

  await page.tab('train')
  await press('Done')
  await until('the rest before the next exercise',resting)
  await buzzed('a double tick for the last set of an exercise',['20,60,20'])
  await page.jump(600000)
  await until('a rest that ran out long ago to end',`${stored}.workout.restEndsAt === null`)
  await buzzed('no late alert',[])

  await press('Done')
  await until('the rest timer for the squat',resting)
  const track = `navigator.mediaSession.metadata?.title ?? null`
  await expect('the rest on the lock screen',track,'Rest')
  await buzzed('a tick for the squat set',['20'])
  // Muted in another tab, whose storage event has not arrived yet.
  await press('Undo','undo')
  await buzzed('a tick for Undo',['20'])
  await run(`{ const data = ${stored}; data.settings.vibration = false; localStorage.ironatomy = JSON.stringify(data) }`)
  await press('Done')
  await until('the rest timer after muting elsewhere',resting)
  await buzzed('silence once muted elsewhere',[])
  await run(`{ const data = ${stored}; data.settings.vibration = true; localStorage.ironatomy = JSON.stringify(data); dispatchEvent(new StorageEvent('storage',{ key:'ironatomy' })) }`)

  await click('the menu button',menu)
  await click('"Settings and backup"',`document.querySelector('ui-menu-item[value="settings"]')`)
  await expect('the vibration switch on a touch device',`!document.querySelector('#vibration-row').hidden`,true)
  await click('"Workout sounds"',`document.querySelector('#sound')`)
  await expect('no lock screen track without sound',`[${track},${stored}.settings.sound,document.querySelector('#lock-screen').disabled]`,[null,false,true])
  await click('"Vibration"',`document.querySelector('#vibration')`)
  await expect('vibration switched off',`${stored}.settings.vibration`,false)
}

async function update(page: Page) {
  const { run, until, expect, click } = page
  await page.open()
  await until('the first worker to take over and save the models',`${ready} && ${saved}`)
  page.step = 'publishing an update'
  const file = join(temp!,'site/update/sw.js'), text = readFileSync(file,'utf8'), next = text.replace(/ironatomy-[0-9a-f]{12}/,'ironatomy-smoke')
  if (next === text) throw Error('sw.js has no version to change')
  writeFileSync(file,next)
  // An app that stays open looks for updates when it is shown again after an hour.
  await page.jump(3700000)
  await run(`document.dispatchEvent(new Event('visibilitychange'))`)
  await until('the offer to update',`document.querySelector('ui-toast')?.textContent.includes('A new version is ready.')`)
  const loads = await run<number>(`+sessionStorage.loads`)
  await click('"Update"',button('Update'))
  await until('the page to reload',`+sessionStorage.loads > ${loads} && ${ready}`)
  await wait(1000) // time for a second reload
  await until('the page to settle',ready)
  await expect('one reload onto the new worker',`(async () => {
    const { active, waiting } = await navigator.serviceWorker.getRegistration()
    return [+sessionStorage.loads,await caches.keys(),active === navigator.serviceWorker.controller,!!waiting,!!document.querySelector('ui-toast')]
  })()`,[loads+1,['ironatomy-smoke'],true,false,false])
}

// The longest come first, so that none is left to run alone at the end.
const groups: [name: string,run: (page: Page) => Promise<void>,state?: object,path?: string][] = [
  ['training',training,state({ settings:{ unit:'kg', theme:'auto', sound:true, vibration:true, lockScreen:true } })],
  ['player',player,state()],
  ['first visit and offline',firstVisit],
  ['last set, theme and blocked storage',lastSet,state({ workout:workout(squat(1)) })],
  ['other tab',otherTab,state({ workout:workout(squat(3),squat(3)) })],
  ['update',update,state(),'update/'],
  ['feedback',feedback,state({ settings:{ unit:'kg', theme:'auto', sound:true, vibration:true, lockScreen:true }, workout:workout({ id:'plank', sets:2, reps:null, holdSeconds:20, perSide:false, restSeconds:60 },squat(2)) })],
]

try {
  if (!existsSync(join(dist,'index.html'))) throw Error(`no build in ${dist}`)
  temp = mkdtempSync(join(tmpdir(),'smoke-'))
  // The update group publishes a new version, so it has a copy of the site to itself, one folder down.
  for (const path of ['site','site/update']) cpSync(dist,join(temp,path),{ recursive:true })
  // Served like GitHub Pages: under a sub-path, where a missing file is a 404 and not the page.
  server = await preview({ base:'/ironatomy/', appType:'mpa', build:{ outDir:join(temp,'site') }, preview:{ port:5311, strictPort:true }, logLevel:'error' })
  const base = server.resolvedUrls!.local[0], data = join(temp,'profile')
  chrome = spawn(process.env.CHROME ?? 'google-chrome',['--headless=new','--remote-debugging-port=0','--no-first-run',
    '--user-data-dir='+data,'--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','about:blank'],{ stdio:'ignore' })
  chrome.on('error',error => fail(error.message))
  let port: string | undefined, path: string | undefined
  for (let i=0; i<100 && !path; i++) {
    await wait(100)
    try { [port,path] = readFileSync(join(data,'DevToolsActivePort'),'utf8').split('\n') } catch {}
  }
  if (!path) throw Error('Chrome did not start')
  socket = new WebSocket(`ws://127.0.0.1:${port}${path}`)
  await new Promise((done,refused) => { socket!.onopen = done; socket!.onerror = () => refused(Error('no DevTools connection')) })
  socket.onmessage = receive

  const queue = [...groups]
  await Promise.all([1,2,3].map(async () => {
    for (let group; (group = queue.shift());) {
      const [name,check,state,path = ''] = group
      let page: Page | undefined
      try {
        page = await newPage(base+path,state)
        running.set(name,page)
        await check(page)
        page.step = 'checking for page errors'
        await wait(500)
        if (page.errors.length) throw Error('the page reported an error')
      } catch (error) {
        report((error as Error).message,name,page) // the other groups still run
      }
      running.delete(name)
      if (page) await send('Target.disposeBrowserContext',{ browserContextId:page.browserContextId })
    }
  }))
  if (!failed) console.log('Smoke check passed')
  await cleanUp()
  process.exit(failed ? 1 : 0)
} catch (error) {
  await fail((error as Error).message)
}
