import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'

const scope = 'https://x/app/'
const source = await readFile(new URL('../src/sw.ts', import.meta.url), 'utf8')
const page = '<script src="./assets/app-1.js"></script><link href="./assets/app-1.css">'
const build = ['./','assets/app-1.js','assets/app-1.css']

const absolute = (url: string | { url: string }) => new URL(typeof url === 'string' ? url : url.url, scope).href
const html = (body = '<h1>Sign in</h1>') => new Response(body, { headers:{ 'content-type':'text/html; charset=utf-8' } })
const file = (body: string, status = 200) => new Response(body, { status, headers:{ 'content-type':'application/octet-stream' } })

type Answers = Record<string, () => Response>
type Listener = (event: { request?: object, waitUntil(done: Promise<unknown>): void, respondWith(response: Promise<Response>): void }) => void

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
  const self = { registration:{ scope }, clients:{ claim:async () => {} }, addEventListener:(type: string, listener: Listener) => { listeners[type] = listener } }
  class Request {
    url: string
    constructor(url: string) { this.url = absolute(url) }
  }
  const code = stripTypeScriptTypes(source).replace('__VERSION__', version).replace(/\[['"]__FILES__['"]\]/, JSON.stringify(build))
  new Function('self', 'caches', 'fetch', 'Request', code)(self, caches, fetch, Request)

  const emit = async (type: string, request?: object) => {
    const waits: Promise<unknown>[] = []
    let answer: Promise<Response> | undefined
    listeners[type]!({ request, waitUntil:done => { waits.push(done) }, respondWith:response => { answer = response } })
    const response = await answer
    await Promise.all(waits)
    return response
  }
  const save = async (name: string, path: string, response: Response) => (await open(name)).put(path, response)
  const read = async (name: string, path: string) => stores.get(name)?.get(absolute(path))?.clone().text()
  const get = (path: string, mode = 'cors') => emit('fetch', { url:absolute(path), mode, method:'GET', headers:new Headers() })
  return { stores, answers, emit, save, read, get }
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
