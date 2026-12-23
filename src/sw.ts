// The build replaces both placeholders. Each version is saved in full or not at all, and a new one waits until every
// tab is closed or the visitor accepts it, which reloads every tab (offline.ts), so a page never mixes two builds.
const cacheName = 'ironatomy-__VERSION__'
const files = ['__FILES__']

// The webworker library types `self` as any kind of worker; this file only runs as a service worker.
const worker = self as WorkerGlobalScope as ServiceWorkerGlobalScope
const fresh = (url: string) => new Request(url, { cache:'no-cache' })
// A proxy or error page can answer 200 with HTML where a file belongs.
const isHtml = (response: Response) => /^text\/html/i.test(response.headers.get('content-type') ?? '')

worker.addEventListener('install', event => event.waitUntil(caches.open(cacheName).then(async cache => {
  await cache.addAll(files.map(fresh))
  // A server can still send the old page after a deploy; once saved, it would ask for scripts that are gone.
  const page = await (await cache.match('./', { ignoreVary:true }))!.text()
  const assets = [...page.matchAll(/(?:href|src)="\.\/(assets\/[^"]+)"/g)]
  if (!assets.length || assets.some(([,name]) => !files.includes(name))) {
    await caches.delete(cacheName)
    throw new Error('The page and its files are from different builds')
  }
  // Refetch the models and pictures already seen, or an update would lose them for offline use. A miss is not fatal: the old
  // copy is kept unless the file is gone, so an older model may pair with newer code until the next update.
  for (const key of await caches.keys()) {
    if (!key.startsWith('ironatomy-') || key === cacheName) continue
    const old = await caches.open(key)
    const seen = (await old.keys()).filter(({ url }) => /\/(models|thumbs)\//.test(url))
    await Promise.all(seen.map(async ({ url }) => {
      const response = await fetch(fresh(url)).catch(() => null)
      if (response?.status === 404 || response?.status === 410) return
      // A download can also break off while it is being stored.
      if (response?.status === 200 && !isHtml(response) && await cache.put(url, response).then(() => true, () => false)) return
      const kept = await old.match(url, { ignoreVary:true })
      if (kept && !isHtml(kept)) await cache.put(url, kept)
    }).map(done => done.catch(() => {})))
  }
})))

worker.addEventListener('activate', event => event.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(key => key.startsWith('ironatomy-') && key !== cacheName).map(key => caches.delete(key))))
  .then(() => worker.clients.claim())))

worker.addEventListener('message', event => {
  if (event.data?.type === 'activate') worker.skipWaiting()
})

worker.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || request.headers.has('range') || !request.url.startsWith(worker.registration.scope)) return
  // Storage can be full or blocked; the network answer must still get through.
  const cache = caches.open(cacheName).catch(() => null)
  event.respondWith((async () => {
    // A server's Vary: Origin would otherwise hide the precached files from the page's crossorigin scripts and styles.
    const saved = await (await cache)?.match(request, { ignoreSearch:request.mode === 'navigate', ignoreVary:true }).catch(() => null)
    if (saved) return saved
    const response = await fetch(request)
    if (response.status === 200 && (request.mode === 'navigate' || !isHtml(response))) {
      const copy = response.clone()
      event.waitUntil(cache.then(store => store?.put(request, copy)).catch(() => {}))
    }
    return response
  })())
})
