self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(key)
      .then((cache) => cache.addAll(assets.map((path) => new Request(path, { cache: 'reload' })))),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith('tuition-manager-') && name !== key) await caches.delete(name)
      }
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('message', (event) => {
  if (event.data !== 'check-cache') return
  event.waitUntil(
    (async () => {
      const cache = await caches.open(key)
      const found = await Promise.all(assets.map((path) => cache.match(path)))
      event.ports[0].postMessage(found.every(Boolean) ? 'ready' : 'incomplete')
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(key)
      // Module and style requests can add Origin after the same-origin preload.
      // This cache contains only public, versioned shell assets.
      const response = await cache.match(req.mode === 'navigate' ? './index.html' : req, {
        ignoreVary: true,
      })
      return response || fetch(req)
    })(),
  )
})
