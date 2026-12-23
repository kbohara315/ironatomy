// The build replaces both placeholders. Each version is saved in full or not at all, and a new one waits
// until every tab is closed, so a page never mixes two builds.
const cacheName = 'ironatomy-__VERSION__'
const files = ['__FILES__']

// The webworker library types `self` as any kind of worker; this file only runs as a service worker.
const worker = self as WorkerGlobalScope as ServiceWorkerGlobalScope
const fresh = (url: string) => new Request(url, { cache:'no-cache' })

worker.addEventListener('install', event => event.waitUntil(caches.open(cacheName).then(async cache => {
  await cache.addAll(files.map(fresh))
  // Refetch the models and pictures already seen, or an update would lose them for offline use. A miss is not fatal.
  for (const key of await caches.keys()) {
    if (!key.startsWith('ironatomy-') || key === cacheName) continue
    const seen = (await (await caches.open(key)).keys()).filter(({ url }) => /\/(models|thumbs)\//.test(url))
    await Promise.all(seen.map(({ url }) => cache.add(fresh(url)).catch(() => {})))
  }
})))

worker.addEventListener('activate', event => event.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(key => key.startsWith('ironatomy-') && key !== cacheName).map(key => caches.delete(key))))
  .then(() => worker.clients.claim())))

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
    if (response.status === 200) {
      const copy = response.clone()
      event.waitUntil(cache.then(store => store?.put(request, copy)).catch(() => {}))
    }
    return response
  })())
})
