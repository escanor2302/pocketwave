// CACHE_VERSION and FILES are injected by scripts/build.mjs.
const prefix = 'pocketwave:' + self.registration.scope + ':'
const cacheName = prefix + CACHE_VERSION
const urls = FILES.map(name => new URL(name, self.registration.scope).href)
const entry = new URL('index.html', self.registration.scope).href

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    await cache.addAll(urls.map(url => new Request(url, { cache: 'reload' })))
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('message', event => {
  if (event.data !== 'check') return
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    const keys = new Set((await cache.keys()).map(request => request.url))
    event.ports[0].postMessage({ ready: urls.every(url => keys.has(url)) })
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  const url = request.mode === 'navigate' ? entry : request.url
  if (!urls.includes(url)) return
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    const cached = await cache.match(url)
    if (cached) return cached
    const response = await fetch(url)
    if (response.ok) await cache.put(url, response.clone())
    return response
  })())
})
