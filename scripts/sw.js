const PREFIX = 'adventure-frame-'
const CURRENT = PREFIX + '__TAG__'
const files = __ASSETS__
self.addEventListener('install', e => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CURRENT)
      await cache.addAll(files.map(p => new Request(p, { cache: 'reload' })))
    })(),
  )
})
self.addEventListener('activate', e => {
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(PREFIX) && key !== CURRENT) await caches.delete(key)
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', e => {
  const req = e.request,
    url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return
  const scope = new URL(self.registration.scope).pathname
  if (!url.pathname.startsWith(scope)) return
  const path = url.pathname.slice(scope.length) || 'index.html'
  if (!files.includes(path)) return
  e.respondWith(
    (async () => {
      const cached = await (await caches.open(CURRENT)).match(path)
      if (!cached) return fetch(req)
      const range = req.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/)
      if (!range) return cached
      const bytes = await cached.arrayBuffer(),
        start = +range[1],
        end = Math.min(bytes.byteLength - 1, range[2] ? +range[2] : Infinity)
      if (start > end) return new Response(null, { status: 416 })
      return new Response(bytes.slice(start, end + 1), {
        status: 206,
        headers: {
          'Accept-Ranges': 'bytes',
          'Content-Length': String(end - start + 1),
          'Content-Range': 'bytes ' + start + '-' + end + '/' + bytes.byteLength,
          'Content-Type': cached.headers.get('Content-Type'),
        },
      })
    })(),
  )
})
