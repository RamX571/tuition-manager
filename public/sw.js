const files = ['__ASSETS__']
const name = 'tuition-manager-__VERSION__'
const scope = self.registration.scope
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(name).then((cache) => cache.addAll(files)))
})
self.addEventListener('message', (event) => {
  if (event.data === 'activate') self.skipWaiting()
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('tuition-manager-') && key !== name) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return
  const key = request.mode === 'navigate' ? scope : request.url
  event.respondWith(caches.open(name).then(async (cache) => (await cache.match(key)) || fetch(request)))
})
