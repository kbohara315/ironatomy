// Each build has its own cache. A new version waits until every tab is closed, so one page never mixes two builds.
const cacheName = 'ironatomy-__BUILD_VERSION__'
const scope = new URL(self.registration.scope)
const eligible = request => request.method === 'GET' && !request.headers.has('range') && new URL(request.url).origin === scope.origin && new URL(request.url).pathname.startsWith(scope.pathname)
// Ask the server whether the browser's own copy is current, so a new build never stores an old model.
const fresh = request => fetch(request,{ cache:'no-cache' })
async function save(cache, request, response) {
  if (response.status === 200 && response.type === 'basic' && !response.headers.has('content-range')) await cache.put(request,response.clone())
  return response
}
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('ironatomy-') && key !== cacheName).map(key => caches.delete(key)))).then(() => self.clients.claim())))
self.addEventListener('fetch', event => {
  if (!eligible(event.request)) return
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(event.request)) || save(cache,event.request,await fresh(event.request))))
})
self.addEventListener('message', event => {
  if (!Array.isArray(event.data)) return
  event.waitUntil(caches.open(cacheName).then(cache => Promise.all(event.data.map(async url => {
    const request = new Request(url)
    if (eligible(request) && !await cache.match(request)) await save(cache,request,await fresh(request))
  }))))
})
