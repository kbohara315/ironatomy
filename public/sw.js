// The build replaces both placeholders. Each version is saved in full or not at all, and a new one waits
// until every tab is closed, so a page never mixes two builds.
const cacheName = 'ironatomy-__VERSION__'
const files = ['__FILES__']

self.addEventListener('install', event => event.waitUntil(caches.open(cacheName)
  .then(cache => cache.addAll(files.map(file => new Request(file, { cache:'no-cache' }))))))

self.addEventListener('activate', event => event.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(key => key.startsWith('ironatomy-') && key !== cacheName).map(key => caches.delete(key))))
  .then(() => self.clients.claim())))

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || request.headers.has('range') || !request.url.startsWith(self.registration.scope)) return
  // Storage can be full or blocked; the network answer must still get through.
  const cache = caches.open(cacheName).catch(() => null)
  event.respondWith((async () => {
    const saved = await (await cache)?.match(request, { ignoreSearch:request.mode === 'navigate' }).catch(() => null)
    if (saved) return saved
    const response = await fetch(request)
    if (response.status === 200) {
      const copy = response.clone()
      event.waitUntil(cache.then(store => store?.put(request, copy)).catch(() => {}))
    }
    return response
  })())
})
