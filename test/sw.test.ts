import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'

const scope = 'https://x/app/'
const source = await readFile(new URL('../src/sw.ts', import.meta.url), 'utf8')
const offlineSource = await readFile(new URL('../src/offline.ts', import.meta.url), 'utf8')
const page = '<script src="./assets/app-1.js"></script><link href="./assets/app-1.css">'
const build = ['./','assets/app-1.js','assets/app-1.css']

const absolute = (url: string | { url: string }) => new URL(typeof url === 'string' ? url : url.url, scope).href
const html = (body = '<h1>Sign in</h1>') => new Response(body, { headers:{ 'content-type':'text/html; charset=utf-8' } })
const file = (body: string, status = 200) => new Response(body, { status, headers:{ 'content-type':'application/octet-stream' } })

type Answers = Record<string, () => Response>
type Listener = (event: { request?: object, data?: unknown, waitUntil(done: Promise<unknown>): void, respondWith(response: Promise<Response>): void }) => void

// Runs the worker as the build ships it, against a network that fails for any address not in `answers`.
function start(version = 'new') {
  const stores = new Map<string, Map<string, Response>>()
  const answers: Answers = { './':() => html(page), 'assets/app-1.js':() => file('js'), 'assets/app-1.css':() => file('css') }
  const fetch = async (request: { url: string }) => {
    const answer = Object.entries(answers).find(([path]) => absolute(path) === request.url)
    if (!answer) throw new TypeError('offline')
    return answer[1]()
  }
  const open = async (name: string) => {
    const entries = stores.get(name) ?? new Map<string, Response>()
    stores.set(name, entries)
    const put = async (url: string | { url: string }, response: Response) => { entries.set(absolute(url), response) }
    return {
      put,
      match:async (url: string | { url: string }) => entries.get(absolute(url))?.clone(),
      keys:async () => [...entries.keys()].map(url => ({ url })),
      addAll:async (requests: { url: string }[]) => {
        const responses = await Promise.all(requests.map(fetch))
        if (responses.some(response => !response.ok)) throw new TypeError('bad status')
        await Promise.all(requests.map((request, index) => put(request, responses[index]!)))
      },
    }
  }
  const caches = { open, keys:async () => [...stores.keys()], delete:async (name: string) => stores.delete(name) }
  const listeners: Record<string, Listener> = {}
  const calls = { skipWaiting:0 }
  const self = { registration:{ scope }, skipWaiting:async () => { calls.skipWaiting++ }, clients:{ claim:async () => {} }, addEventListener:(type: string, listener: Listener) => { listeners[type] = listener } }
  class Request {
    url: string
    constructor(url: string) { this.url = absolute(url) }
  }
  const code = stripTypeScriptTypes(source).replace('__VERSION__', version).replace(/\[['"]__FILES__['"]\]/, JSON.stringify(build))
  new Function('self', 'caches', 'fetch', 'Request', code)(self, caches, fetch, Request)

  const emit = async (type: string, request?: object, data?: unknown) => {
    const waits: Promise<unknown>[] = []
    let answer: Promise<Response> | undefined
    listeners[type]!({ request, data, waitUntil:done => { waits.push(done) }, respondWith:response => { answer = response } })
    const response = await answer
    await Promise.all(waits)
    return response
  }
  const save = async (name: string, path: string, response: Response) => (await open(name)).put(path, response)
  const read = async (name: string, path: string) => stores.get(name)?.get(absolute(path))?.clone().text()
  const get = (path: string, mode = 'cors') => emit('fetch', { url:absolute(path), mode, method:'GET', headers:new Headers() })
  return { stores, answers, calls, emit, save, read, get }
}

test('install saves the whole build', async () => {
  const sw = start()
  await sw.emit('install')
  assert.deepEqual([...sw.stores.get('ironatomy-new')!.keys()], build.map(absolute))
})

test('install fails on a page from another build and leaves the old version alone', async () => {
  for (const stale of ['<script src="./assets/app-0.js"></script>', page + '<link href="./assets/gone.css">', '<h1>Sign in</h1>']) {
    const sw = start()
    await sw.save('ironatomy-old', './', html('old page'))
    sw.answers['./'] = () => html(stale)
    await assert.rejects(sw.emit('install'))
    assert.deepEqual([...sw.stores.keys()], ['ironatomy-old'])
    assert.equal(await sw.read('ironatomy-old', './'), 'old page')
  }
})

test('install carries over the models already seen', async () => {
  const cases: [(() => Response) | undefined, string | undefined][] = [
    [() => file('fresh'), 'fresh'], [undefined, 'seen'], [() => file('error', 500), 'seen'], [() => file('gone', 404), undefined], [() => html(), 'seen'],
  ]
  for (const [answer, expected] of cases) {
    const sw = start()
    await sw.save('ironatomy-old', 'models/a.glb', file('seen'))
    if (answer) sw.answers['models/a.glb'] = answer
    await sw.emit('install')
    assert.equal(await sw.read('ironatomy-new', 'models/a.glb'), expected)
  }
})

test('install does not carry over an HTML page saved as a model', async () => {
  const sw = start()
  await sw.save('ironatomy-old', 'models/a.glb', html())
  await sw.emit('install')
  assert.equal(await sw.read('ironatomy-new', 'models/a.glb'), undefined)
})

test('models from a first visit are copied, then their cache is deleted', async () => {
  const sw = start()
  await sw.save('ironatomy-first', 'models/a.glb', file('first'))
  await sw.emit('install')
  await sw.emit('activate')
  assert.equal(await sw.read('ironatomy-new', 'models/a.glb'), 'first')
  assert.deepEqual([...sw.stores.keys()], ['ironatomy-new'])
})

test('activation deletes only older ironatomy caches', async () => {
  const sw = start()
  for (const name of ['ironatomy-old','other-app','ironatomy-new']) await sw.save(name, './', file(name))
  await sw.emit('activate')
  assert.deepEqual([...sw.stores.keys()], ['other-app','ironatomy-new'])
})

test('fetch answers from the cache first', async () => {
  const sw = start()
  await sw.save('ironatomy-new', 'models/a.glb', file('saved'))
  sw.answers['models/a.glb'] = () => file('network')
  assert.equal(await (await sw.get('models/a.glb'))!.text(), 'saved')
})

test('fetch passes HTML for a model on without storing it', async () => {
  const sw = start()
  sw.answers['models/a.glb'] = () => html()
  assert.equal(await (await sw.get('models/a.glb'))!.text(), '<h1>Sign in</h1>')
  assert.equal(await sw.read('ironatomy-new', 'models/a.glb'), undefined)
})

test('fetch stores files and navigations, but no other status', async () => {
  const sw = start()
  sw.answers['models/a.glb'] = () => file('model')
  sw.answers['models/b.glb'] = () => file('error', 500)
  sw.answers['help'] = () => html('help')
  await sw.get('models/a.glb')
  await sw.get('models/b.glb')
  await sw.get('help', 'navigate')
  assert.equal(await sw.read('ironatomy-new', 'models/a.glb'), 'model')
  assert.equal(await sw.read('ironatomy-new', 'models/b.glb'), undefined)
  assert.equal(await sw.read('ironatomy-new', 'help'), 'help')
})

test('a new version waits until the page asks for it', async () => {
  const sw = start()
  await sw.emit('install')
  for (const data of [undefined, null, 'activate', { type:'other' }]) await sw.emit('message', undefined, data)
  assert.equal(sw.calls.skipWaiting, 0)
  await sw.emit('message', undefined, { type:'activate' })
  assert.equal(sw.calls.skipWaiting, 1)
})

class FakeWorker extends EventTarget {
  messages: unknown[] = []
  postMessage(message: unknown) { this.messages.push(message) }
}

// Runs offline.ts as the build ships it, in a page controlled by `controller`.
function openPage(controller: FakeWorker | null = null) {
  const registration = Object.assign(new EventTarget(), {
    installing:null as FakeWorker | null, waiting:null as FakeWorker | null, updates:0,
    async update() { registration.updates++; throw new TypeError('offline') },
  })
  const container = Object.assign(new EventTarget(), { controller, register:async () => registration })
  const document = Object.assign(new EventTarget(), { visibilityState:'visible' })
  const seen = { reloads:0, fetched:[] as string[], first:[] as string[], applies:[] as (() => void)[] }
  let time = 0
  const model = scope+'models/a.glb'
  const globals = {
    navigator:{ serviceWorker:container }, document, location:{ reload:() => { seen.reloads++ } }, Date:{ now:() => time }, console:{ warn() {} },
    performance:{ getEntriesByType:() => [{ name:model },{ name:model },{ name:scope+'assets/app-1.js' }] },
    fetch:async (url: string) => { seen.fetched.push(url); throw new TypeError('offline') },
    caches:{ open:async (name: string) => ({ add:async (url: string) => { seen.first.push(name+' '+url) } }) },
  }
  const code = stripTypeScriptTypes(offlineSource).replaceAll('import.meta.env.PROD', 'true').replace('export async', 'async')
  const startOffline = new Function(...Object.keys(globals), code+'\nreturn startOffline')(...Object.values(globals))
  return {
    registration, container, globals, seen, model,
    start:(): Promise<void> => startOffline({ offer:(apply: () => void) => { seen.applies.push(apply) }, images:() => ['thumbs/a.webp'] }),
    find(worker: FakeWorker) {
      registration.installing = worker
      registration.dispatchEvent(new Event('updatefound'))
    },
    installed(worker: FakeWorker) {
      registration.installing = null
      registration.waiting = worker
      worker.dispatchEvent(new Event('statechange'))
    },
    // Another worker takes the page over, whichever tab asked for it.
    activated(worker: FakeWorker) {
      registration.waiting = null
      container.controller = worker
      worker.dispatchEvent(new Event('statechange'))
      container.dispatchEvent(new Event('controllerchange'))
    },
    show(minutes: number, visibilityState = 'visible') {
      time = minutes*60*1000
      document.visibilityState = visibilityState
      document.dispatchEvent(new Event('visibilitychange'))
    },
  }
}
const activate = { type:'activate' }

test('a first visit saves what was shown, without an offer or a reload', async () => {
  const page = openPage()
  const worker = new FakeWorker()
  await page.start()
  assert.deepEqual(page.seen.first, ['ironatomy-first '+page.model])
  page.find(worker)
  page.installed(worker)
  page.activated(worker)
  assert.deepEqual(page.seen.fetched, ['thumbs/a.webp',page.model])
  assert.equal(page.seen.applies.length, 0)
  assert.equal(page.seen.reloads, 0)
  // The same page then gets its first update.
  const update = new FakeWorker()
  page.find(update)
  page.installed(update)
  assert.equal(page.seen.applies.length, 1)
  page.activated(update)
  assert.equal(page.seen.reloads, 1)
})

test('a waiting update is offered once, however the page finds it', async () => {
  const waiting = openPage(new FakeWorker())
  waiting.registration.waiting = new FakeWorker()
  await waiting.start()
  waiting.installed(waiting.registration.waiting)
  assert.equal(waiting.seen.applies.length, 1)

  const installing = openPage(new FakeWorker())
  const worker = installing.registration.installing = new FakeWorker()
  await installing.start()
  installing.find(worker)
  assert.equal(installing.seen.applies.length, 0)
  installing.installed(worker)
  worker.dispatchEvent(new Event('statechange'))
  assert.equal(installing.seen.applies.length, 1)
})

test('applying reaches the worker that waits now, not the one first offered', async () => {
  const page = openPage(new FakeWorker())
  const [second, third] = [new FakeWorker(), new FakeWorker()]
  await page.start()
  for (const worker of [second, third]) {
    page.find(worker)
    page.installed(worker)
  }
  assert.equal(page.seen.applies.length, 2)
  page.seen.applies[0]!()
  assert.deepEqual([second.messages, third.messages], [[], [activate]])
})

test('applying an update another tab already applied does nothing more than the one reload', async () => {
  const page = openPage(new FakeWorker())
  const update = page.registration.waiting = new FakeWorker()
  await page.start()
  page.activated(update)
  page.seen.applies[0]!()
  page.container.dispatchEvent(new Event('controllerchange'))
  assert.deepEqual(update.messages, [])
  assert.equal(page.seen.reloads, 1)
})

test('two tabs applying the same update each reload once', async () => {
  const update = new FakeWorker()
  const tabs = [openPage(new FakeWorker()), openPage(new FakeWorker())]
  for (const tab of tabs) {
    tab.registration.waiting = update
    await tab.start()
  }
  for (const tab of tabs) tab.seen.applies[0]!()
  assert.deepEqual(update.messages, [activate, activate])
  for (const tab of tabs) tab.activated(update)
  assert.deepEqual(tabs.map(tab => tab.seen.reloads), [1, 1])
})

test('an update applied elsewhere while the page was still loading reloads it', async () => {
  const page = openPage(new FakeWorker())
  page.activated(new FakeWorker())
  await page.start()
  assert.equal(page.seen.reloads, 1)
})

test('a page coming back into view looks for updates at most once an hour', async () => {
  const page = openPage(new FakeWorker())
  await page.start()
  const updates = [[59],[61, 'hidden'],[62],[121],[122]].map(([minutes, state]) => {
    page.show(minutes as number, state as string | undefined)
    return page.registration.updates
  })
  assert.deepEqual(updates, [0, 0, 1, 1, 2])
})

test('blocked storage does not stop registration, and blocked workers do not throw', async () => {
  const page = openPage()
  page.globals.caches.open = async () => { throw new Error('blocked') }
  await page.start()
  page.show(60)
  assert.equal(page.registration.updates, 1)
  page.container.register = async () => { throw new Error('blocked') }
  await page.start()
})
