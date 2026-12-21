import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { dirname, resolve, extname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { networkInterfaces } from 'node:os'
import { createRelay, RoomError } from './rooms.mjs'

const site = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
}
function headers(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; media-src 'self' data: blob:; script-src 'self'; object-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'",
  )
}
function json(res, body, status = 200) {
  if (res.destroyed) return
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}
async function parse(req, limit) {
  if (!req.headers['content-type']?.toLowerCase().startsWith('application/json'))
    throw new RoomError('Send JSON.', 415)
  if (+req.headers['content-length'] > limit) throw new RoomError('The request is too large.', 413)
  const parts = []
  let n = 0
  for await (const piece of req) {
    n += piece.length
    if (n > limit) throw new RoomError('The request is too large.', 413)
    parts.push(piece)
  }
  try {
    const data = JSON.parse(Buffer.concat(parts).toString())
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error()
    return data
  } catch {
    throw new RoomError('Invalid request.')
  }
}
async function serve(req, res, path) {
  if (
    !['GET', 'HEAD'].includes(req.method) ||
    !/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]*$/.test(path) ||
    path.includes('..')
  )
    return json(res, { error: 'Not found.' }, 404)
  const file = resolve(site, path === '/' ? 'index.html' : path.slice(1)),
    type = mime[extname(file)]
  if (!type) return json(res, { error: 'Not found.' }, 404)
  const info = await stat(file)
  if (!info.isFile()) return json(res, { error: 'Not found.' }, 404)
  const h = {
    'Content-Type': type,
    'Cache-Control': 'no-cache',
    'Content-Length': info.size,
    'Accept-Ranges': 'bytes',
  }
  const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
  let options
  if (range) {
    const start = Number(range[1]),
      end = Math.min(info.size - 1, Number(range[2] || info.size - 1))
    if (start > end) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + info.size })
      res.end()
      return
    }
    options = { start, end }
    h['Content-Length'] = end - start + 1
    h['Content-Range'] = 'bytes ' + start + '-' + end + '/' + info.size
  }
  res.writeHead(range ? 206 : 200, h)
  if (req.method === 'HEAD') res.end()
  else
    createReadStream(file, options)
      .on('error', e => res.destroy(e))
      .pipe(res)
}
export function makeServer() {
  const relay = createRelay()
  const newRooms = new Map()
  const server = createServer(async (req, res) => {
    try {
      headers(res)
      const path = req.url.split('?')[0]
      if (!path.startsWith('/api/')) return await serve(req, res, path)
      if (path === '/api/status' && req.method === 'GET') {
        const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '')
        const bind = server.address()?.address
        const addresses =
          local && !['127.0.0.1', '::1'].includes(bind)
            ? Object.values(networkInterfaces())
                .flat()
                .filter(n => n && !n.internal && n.family === 'IPv4')
                .map(n => 'http://' + n.address + ':' + req.socket.localPort + '/')
            : []
        return json(res, { app: 'Adventure Frame', version: 1, addresses })
      }
      if (req.method !== 'POST') throw new RoomError('Use POST.', 405)
      if (req.headers.origin) {
        let origin
        try {
          origin = new URL(req.headers.origin)
        } catch {
          throw new RoomError('Invalid origin.', 403)
        }
        if (origin.host !== req.headers.host)
          throw new RoomError('Requests must use the room server origin.', 403)
      }
      const action = path.slice(5)
      if (action === 'create') {
        const now = Date.now(),
          ip = req.socket.remoteAddress
        let bucket = newRooms.get(ip)
        if (!bucket || bucket.start + 60000 < now) {
          bucket = { n: 0, start: now }
          newRooms.set(ip, bucket)
        }
        if (++bucket.n > 24) throw new RoomError('Too many new rooms. Try again in a minute.', 429)
        for (const [k, b] of newRooms) if (b.start + 60000 < now) newRooms.delete(k)
      }
      const body = await parse(req, action === 'publish' ? 39 * 1024 ** 2 : 24 * 1024)
      const cancel = new AbortController()
      res.on('close', () => cancel.abort())
      return json(res, await relay.handle(action, body, cancel.signal))
    } catch (e) {
      if (res.headersSent || res.destroyed) return
      if (e.code === 'ENOENT')
        return json(res, { error: 'Not found. Build the client with npm run build.' }, 404)
      const expected = e instanceof RoomError
      return json(
        res,
        { error: expected ? e.message : 'Could not process that request.' },
        expected ? e.status : 500,
      )
    }
  })
  server.stopRelay = () => relay.stop()
  server.on('close', () => relay.stop())
  return server
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2)
  function flag(key, fallback) {
    const idx = args.indexOf('--' + key)
    if (idx >= 0 && args[idx + 1] && !args[idx + 1].startsWith('--')) return args[idx + 1]
    return args.find(a => a.startsWith('--' + key + '='))?.slice(key.length + 3) || fallback
  }
  const port = Number(flag('port', process.env.PORT || 3000))
  const host = flag('host', process.env.HOST || '0.0.0.0')
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error('Choose a port from 0 to 65535.')
    process.exit(1)
  }
  try {
    await stat(resolve(site, 'index.html'))
  } catch {
    console.error('Build with npm run build before starting the server.')
    process.exit(1)
  }
  const server = makeServer()
  server.on('error', err => {
    console.error(
      err.code === 'EADDRINUSE'
        ? 'Port ' +
            port +
            ' is in use. Try node server/index.mjs --port ' +
            (port < 65535 ? port + 1 : 3000)
        : 'Unable to start Adventure Frame. ' + err.message,
    )
    server.stopRelay()
    process.exitCode = 1
  })
  server.listen(port, host, () => {
    const name = ['0.0.0.0', '::'].includes(host)
      ? 'localhost'
      : host.includes(':')
        ? '[' + host + ']'
        : host
    console.log('Adventure Frame · http://' + name + ':' + server.address().port)
    if (host === '0.0.0.0')
      for (const list of Object.values(networkInterfaces()))
        for (const n of list || [])
          if (!n.internal && n.family === 'IPv4')
            console.log('LAN · http://' + n.address + ':' + server.address().port)
    console.log('Keep this window open during play. Press Ctrl+C to stop the server.')
  })
  const stop = () => {
    server.stopRelay()
    server.close()
    server.closeIdleConnections()
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
}
