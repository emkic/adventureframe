import { randomBytes } from 'node:crypto'
import { resourceRequest } from './rules.mjs'
import { rollDice } from './dice.mjs'
import { hexCovered } from './hex.mjs'
import { fogCell, movementBlocked, positionOnBoard } from './geometry.mjs'

const id = (n = 12) => randomBytes(n).toString('base64url')
const text = (s, n) => (typeof s === 'string' ? s.trim().slice(0, n) : '')
const maxRooms = 60,
  maxGuests = 24,
  ttl = 10 * 60_000,
  inactive = 65_000
const MiB = 1024 ** 2
export class RoomError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}
function ensure(ok, message, status) {
  if (!ok) throw new RoomError(message, status)
}
const sequence = (room, event) => {
  room.rev++
  if (event) {
    room.events.push({ ...event, rev: room.rev, at: Date.now() })
    if (room.events.length > 200) room.events.splice(0, room.events.length - 200)
  }
  for (const resolve of [...room.waiters]) resolve()
}
const point = p =>
  p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1
const publicMember = member => ({
  id: member.id,
  name: member.name,
  online: Date.now() - member.last < inactive,
})
const mediaId = /^[a-f0-9]{28}$/
function validAsset(data) {
  return (
    typeof data === 'string' &&
    data.length < 18 * MiB &&
    /^data:(?:image\/(?:webp|png|jpeg)|audio\/(?:mpeg|mp3|wav|x-wav|ogg|mp4|x-m4a|webm|aac|flac));base64,[a-zA-Z0-9+/]+=*$/i.test(
      data,
    )
  )
}
function rate(member) {
  const now = Date.now()
  member.credits = Math.min(48, (member.credits ?? 48) + (now - (member.spent ?? now)) / 85)
  member.spent = now
  ensure(member.credits >= 1, 'Slow down for a moment.', 429)
  member.credits--
}
function publish(room, b, total) {
  const frame = b.frame
  ensure(
    frame?.ids &&
      Array.isArray(frame.ids) &&
      frame.ids.length < 100 &&
      ['blank', 'art', 'board', 'handout', 'camp'].includes(frame.kind) &&
      Array.isArray(frame.order) &&
      Array.isArray(frame.people),
    'Invalid player view.',
  )
  const controls = {}
  for (const m of room.guests.values()) {
    const ctl = b.controls?.[m.id]
    if (ctl?.character?.id && ctl.character.kind !== 'Enemy' && ctl?.rules?.id) controls[m.id] = ctl
  }
  const views = {}
  for (const pid of Object.keys(controls)) {
    const f = b.views?.[pid]
    if (!f) continue
    ensure(
      f.kind === 'board' &&
        frame.kind === 'board' &&
        f.boardId === frame.boardId &&
        Array.isArray(f.ids) &&
        f.ids.length < 100 &&
        Array.isArray(f.board?.tokens),
      'Invalid individual map.',
    )
    views[pid] = f
  }
  // This private collision layer is never part of sync or player events.
  const barriers = b.barriers || []
  ensure(
    Array.isArray(barriers) && barriers.length <= 1200 && barriers.every(w => point(w?.a) && point(w.b)),
    'Invalid barriers.',
  )
  let size = Buffer.byteLength(JSON.stringify({ frame, controls, views, barriers }))
  ensure(size < 3 * MiB, 'This table has too many drawings or characters to sync.', 413)
  const files = new Map()
  const ids = [...frame.ids, ...Object.values(views).flatMap(f => f.ids)]
  for (const k of new Set(ids)) {
    ensure(typeof k === 'string' && mediaId.test(k), 'Invalid media identifier.')
    const fresh = b.media?.[k]
    if (fresh !== undefined) ensure(validAsset(fresh), 'Invalid artwork or audio file.')
    const src = room.files.get(k) ?? fresh
    ensure(src, 'The shared file expired. Retrying…', 409)
    size += src.length
    files.set(k, src)
  }
  ensure(size < 36 * MiB, 'Use smaller images or a shorter audio file for this room.', 413)
  ensure(total - room.bytes + size < 208 * MiB, 'The room server is out of memory for more media.', 503)
  room.bytes = size
  room.files = files
  room.frame = frame
  room.views = views
  room.barriers = barriers
  room.frameAt = Date.now()
  room.controls = controls
  room.host.name = text(b.name, 32) || 'Game Master'
  room.frameRev = room.rev + 1
  sequence(room)
  return { ok: true }
}
function action(room, m, b) {
  const host = m === room.host
  const a = b.action
  ensure(a && typeof a.type === 'string', 'Unknown table action.')
  const name = m.name
  const log = entry => {
    const e = { ...entry, id: entry.id || id(), at: Date.now(), sender: m.id, name: entry.name || name }
    let to
    if (a.to) {
      const target = a.to === 'gm' ? room.host : [...room.guests.values()].find(g => g.id === a.to)
      ensure(
        target && target !== m && (host || target === room.host),
        'Choose the GM or one of your players.',
      )
      to = target.id
      e.recipient = target.name
      e.secret = true
    }
    sequence(room, { type: 'log', entry: e, to })
    return e
  }
  switch (a.type) {
    case 'chat': {
      const str = text(a.text, 1400)
      ensure(str, 'Type a message first.')
      return { entry: log({ text: str }) }
    }
    case 'roll': {
      let roll
      try {
        roll = rollDice(a.formula)
      } catch (e) {
        throw new RoomError(e.message)
      }
      return { entry: log({ text: text(a.label, 130), roll }) }
    }
    case 'gmLog': {
      ensure(host, 'GM access required.', 403)
      const e = a.entry
      ensure(e && !e.secret && typeof e.text === 'string' && e.id, 'Invalid log entry.')
      if (e.roll && !room.frame?.rollsEnabled) return { ok: true }
      return { entry: log({ text: text(e.text, 1400), id: e.id, name: text(e.name, 90), roll: e.roll }) }
    }
    case 'stopEffects':
      ensure(host, 'Only the GM controls the soundboard.', 403)
      sequence(room, { type: 'stopEffects' })
      break
    case 'effect':
      ensure(host, 'Only the GM controls the soundboard.', 403)
      sequence(room, { type: 'effect', sound: text(a.sound, 32) })
      break
    case 'pin':
      ensure(room.frame?.kind === 'board' && point(a.p), 'A visible map is required.')
      sequence(room, { type: 'pin', pin: { x: a.p.x, y: a.p.y, label: name, at: Date.now() } })
      break
    case 'resource': {
      const control = room.controls[m.id]
      ensure(
        !host && control && a.id === control.character.id,
        'The GM must assign you this character.',
        403,
      )
      const update = resourceRequest(control, a)
      ensure(update, 'This resource is unavailable. Check your sheet with the GM.')
      sequence(room, { type: 'resource', id: a.id, by: m.id, ...update.event })
      log(update.entry)
      break
    }
    case 'move':
    case 'hp':
    case 'endTurn': {
      const person = room.controls[m.id]?.character
      const view = room.views?.[m.id] || room.frame
      ensure(!host && person && person.id === a.id, 'The GM must assign you this character.', 403)
      if (a.type === 'move') {
        ensure(!room.frame?.movementPaused && !view?.movementPaused, 'Token movement is paused.', 403)
        // Do not replay a drag queued before the GM paused, resumed or changed maps.
        if (room.frame?.moveStamp)
          ensure(
            a.moveStamp === room.frame.moveStamp && a.map === room.frame.boardId,
            'The map changed. Try your move again.',
            403,
          )
        const map = view?.board
        const token = map?.tokens?.find(t => t.id === person.id)
        ensure(map && view.kind === 'board' && token && point(a.p), 'This token is not on the current map.')
        const dest = positionOnBoard(map, a.p, token.size)
        ensure(!movementBlocked(map, token, dest, room.barriers), 'A barrier blocks this move.')
        ensure(
          !hexCovered(map, dest) && !map.fog?.includes(fogCell(map, dest)),
          'The GM has covered that area.',
        )
        sequence(room, {
          type: 'move',
          id: person.id,
          p: { x: a.p.x, y: a.p.y },
          by: m.id,
          map: room.frame.boardId,
          moveStamp: room.frame.moveStamp,
        })
      } else if (a.type === 'hp') {
        ensure(
          Number.isInteger(a.delta) && Math.abs(a.delta) <= 9999 && a.delta !== 0,
          'Enter a health change.',
        )
        sequence(room, { type: 'hp', id: person.id, delta: a.delta, by: m.id })
      } else {
        ensure(view?.active === person.id, 'Wait for your turn.', 403)
        sequence(room, { type: 'endTurn', id: person.id, by: m.id })
      }
      break
    }
    case 'lock':
      ensure(host, 'GM access required.', 403)
      room.locked = !!a.locked
      sequence(room)
      break
    case 'kick': {
      ensure(host, 'GM access required.', 403)
      const target = [...room.guests.values()].find(x => x.id === a.id)
      ensure(target, 'Player already left.', 404)
      room.guests.delete(target.key)
      delete room.controls[target.id]
      sequence(room)
      break
    }
    default:
      throw new RoomError('Unknown action.')
  }
  return { ok: true }
}

export function createRelay() {
  const rooms = new Map()
  function close(room) {
    room.closed = true
    rooms.delete(room.id)
    sequence(room)
  }
  const memory = () => [...rooms.values()].reduce((t, r) => t + r.bytes, 0)
  function sweep() {
    const now = Date.now()
    for (const r of rooms.values()) {
      if (now - r.host.last > ttl) {
        close(r)
        continue
      }
      let changed = false
      for (const [key, g] of r.guests) {
        if (now - g.last > ttl) {
          delete r.controls[g.id]
          r.guests.delete(key)
          changed = true
        } else if (now - g.last >= inactive && g.online) {
          g.online = false
          changed = true
        }
      }
      if (changed) sequence(r)
    }
  }
  const timer = setInterval(sweep, 15000)
  timer.unref()
  async function handle(command, b, signal) {
    if (command === 'create') {
      sweep()
      ensure(rooms.size < maxRooms && memory() < 210 * MiB, 'This server is full. Try later.', 503)
      const host = { id: 'gm', key: id(24), name: text(b.name, 32) || 'Game Master', last: Date.now() }
      const r = {
        id: id(),
        host,
        guests: new Map(),
        controls: {},
        files: new Map(),
        bytes: 0,
        rev: 1,
        frameRev: 0,
        waiters: new Set(),
        events: [],
        closed: false,
        locked: false,
      }
      rooms.set(r.id, r)
      return { room: r.id, key: host.key, id: host.id, rev: 0 }
    }
    const r = rooms.get(b.room)
    ensure(r, 'This room has ended or the link is incorrect.', 404)
    if (command === 'join') {
      ensure(!r.locked, 'The GM has locked the room. Ask them to reopen it.', 423)
      ensure(r.guests.size < maxGuests, 'This room is full.', 409)
      const name = text(b.name, 32)
      ensure(name, 'Enter your name to join.')
      ensure(
        ![r.host, ...r.guests.values()].some(m => m.name.toLowerCase() === name.toLowerCase()),
        'That name is already at the table. Try another.',
        409,
      )
      const m = { id: id(9), key: id(24), name, last: Date.now(), online: true }
      r.guests.set(m.key, m)
      sequence(r)
      return { room: r.id, key: m.key, id: m.id, name, rev: 0 }
    }
    const isHost = r.host.key === b.key
    const m = isHost ? r.host : r.guests.get(b.key)
    ensure(m, 'This seat has been disconnected.', 403)
    rate(m)
    const wasOffline = !isHost && !m.online
    m.last = Date.now()
    m.online = true
    if (wasOffline) sequence(r)
    if (command === 'leave') {
      if (isHost) close(r)
      else {
        r.guests.delete(m.key)
        delete r.controls[m.id]
        sequence(r)
      }
      return { ok: true }
    }
    if (command === 'publish') {
      ensure(isHost, 'GM access required.', 403)
      return publish(r, b, memory())
    }
    if (command === 'action') return action(r, m, b)
    ensure(command === 'sync', 'Not found.', 404)
    const since = Number.isSafeInteger(b.since) ? b.since : 0
    const resume = b.resume === true && isHost
    const requestView = !isHost && b.requestView === true
    if (since === r.rev && !resume && !requestView) {
      ensure((m.waiting || 0) < 3, 'Already connected.', 429)
      m.waiting = (m.waiting || 0) + 1
      try {
        await new Promise(resolve => {
          const done = () => {
            clearTimeout(wait)
            r.waiters.delete(done)
            signal?.removeEventListener('abort', done)
            resolve()
          }
          const wait = setTimeout(done, 12500)
          r.waiters.add(done)
          if (signal?.aborted) done()
          else signal?.addEventListener('abort', done, { once: true })
        })
      } finally {
        m.waiting--
      }
    }
    ensure(!r.closed, 'The GM closed the room.', 404)
    ensure(isHost || r.guests.has(m.key), 'This seat has been disconnected.', 403)
    const state = {
      now: Date.now(),
      rev: r.rev,
      gm: r.host.name,
      locked: r.locked,
      hostOnline: Date.now() - r.host.last < inactive,
      guests: [...r.guests.values()].map(publicMember),
      // Restore chat on refresh without applying old movement or HP changes twice.
      events: r.events.filter(e => {
        if (e.rev <= since && !(resume && e.type === 'log')) return false
        if (e.type === 'log' && e.to) return e.to === m.id || e.entry.sender === m.id
        return isHost || ['log', 'effect', 'pin', 'stopEffects'].includes(e.type)
      }),
    }
    if (!isHost && r.frame && (requestView || !since || since < r.frameRev)) {
      const known = new Set(Array.isArray(b.known) ? b.known : [])
      state.frame = r.views?.[m.id] || r.frame
      const allowed = new Set(state.frame.ids)
      state.frameAt = r.frameAt
      // Uploaded songs and short effects can be much larger than the table state.
      // A spectator receives the current mix metadata without the media bytes.
      state.media = Object.fromEntries(
        [...r.files].filter(
          ([id, src]) =>
            allowed.has(id) && !known.has(id) && (b.listen === true || !src.startsWith('data:audio/')),
        ),
      )
      state.control = r.controls[m.id] || null
    }
    return state
  }
  return {
    handle,
    stop: () => {
      clearInterval(timer)
      for (const room of rooms.values()) close(room)
    },
  }
}
