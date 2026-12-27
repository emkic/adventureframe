import { applyResource, setHealth } from '../server/rules.mjs'
import {
  audioState,
  effectVolume,
  player,
  playClip,
  playEffect,
  setLayers,
  silence,
  stopEffects,
} from './audio'
import { snapshot, type Frame, type Control } from './frame'
import { advance, clamp, fogged, sounds, type Entry, type Point, type Sound } from './model'
import {
  actor,
  addLog,
  change,
  close,
  confirm,
  failure,
  game,
  hooks,
  movementPaused,
  net,
  refresh,
  scene,
  toast,
  ui,
} from './state'
import { moveToken, ping, pins, type Pin } from './map'
import { closeDisplay, initDisplay, sendDisplay } from './display'
import { builtIn } from './storage'

export type Member = { id: string; name: string; online: boolean }
export type Seat = {
  room: string
  key: string
  id: string
  rev: number
  name: string
  campaign?: string
  assignments: Record<string, string>
}
type FeedEvent = {
  rev: number
  at: number
  entry: Entry
  type: string
  id: string
  by: string
  map: string
  moveStamp?: string
  pin: Pin
  p: Point
  delta: number
  sound: Sound
}
type Sync = {
  now: number
  rev: number
  hostOnline: boolean
  guests: Member[]
  locked: boolean
  gm: string
  events: FeedEvent[]
  frame?: Frame
  frameAt?: number
  media?: Record<string, string>
  control?: Control
}
export const room = {
  seat: null as Seat | null,
  guests: [] as Member[],
  gm: '',
  connected: false,
  locked: false,
  hostOnline: false,
  connecting: false,
  messages: [] as Entry[],
  error: '',
  frame: null as Frame | null,
  media: {} as Record<string, string>,
  control: null as Control | null,
  audio: false,
  volume: 0.72,
  trackStart: 0,
  sent: new Set<string>(),
  addresses: [] as string[],
  shareAddress: '',
  pin: null as Pin | null,
  last: null as Entry | null,
  rollTimer: 0,
  alert: '',
}
export const localOnly = !!window.__files || location.protocol === 'file:'
export const selfAddress = () => location.origin + location.pathname
export const invite = (url = room.shareAddress || selfAddress()) => url + '#join=' + net.room
class APIError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message)
  }
}
async function api<T = any>(op: string, data: object, signal?: AbortSignal): Promise<T> {
  if (localOnly) throw new APIError('Online rooms need the included server.', 400)
  let res
  try {
    res = await fetch('./api/' + op, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      signal: signal || AbortSignal.timeout(op === 'publish' ? 45000 : 18000),
    })
  } catch (e) {
    throw new APIError('Room server unavailable. Check your connection.')
  }
  const result = await res.json().catch(() => null)
  if (!res.ok || !result)
    throw new APIError(
      result?.error || 'No room server at this address. Run the included server.',
      res.status,
    )
  return result as T
}
const auth = (s: Seat) => ({ room: s.room, key: s.key })
const action = (a: object) =>
  room.seat
    ? api('action', { ...auth(room.seat), action: a })
    : Promise.reject(new APIError('You are offline.'))
const pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
const storageId = (s: Seat) => (s.id === 'gm' ? 'af-host' : 'af-guest-' + s.room)
function keep(s: Seat) {
  try {
    sessionStorage.setItem(storageId(s), JSON.stringify(s))
  } catch {}
}
function remember(key: string): Seat | undefined {
  try {
    return JSON.parse(sessionStorage.getItem(key) || 'null') || undefined
  } catch {}
}
let abort: AbortController | undefined,
  delayed = 0,
  rev = 0
const live = new WeakSet<Seat>()
const sending = new WeakSet<Seat>()
let shot = 0
function disconnect(msg = '', tell = false) {
  const s = room.seat
  if (s) {
    try {
      sessionStorage.removeItem(storageId(s))
    } catch {}
    if (tell) void api('leave', auth(s)).catch(() => {})
  }
  abort?.abort()
  abort = undefined
  clearTimeout(delayed)
  if (s && s.id !== 'gm') silence()
  Object.assign(room, {
    seat: null,
    guests: [],
    connected: false,
    locked: false,
    hostOnline: false,
    connecting: false,
    messages: [],
    error: msg,
    frame: null,
    media: {},
    control: null,
    audio: false,
    sent: new Set(),
    pin: null,
    last: null,
    shareAddress: '',
    alert: '',
  })
  net.room = ''
  net.ready = false
  net.people = net.unread = 0
  refresh()
}
export function leaveRoom() {
  if (room.seat?.id === 'gm') {
    confirm(
      'End the online room?',
      'Players will disconnect. Your campaign and local journal stay saved.',
      'End room',
      () => {
        disconnect('', true)
        close()
        toast('Online room ended')
      },
    )
  } else {
    disconnect('', true)
    location.replace(selfAddress())
    location.reload()
  }
}
export function assign(member: string, actorId: string) {
  const s = room.seat
  if (!s || s.id !== 'gm') return
  for (const [k, id] of Object.entries(s.assignments)) if (actorId === id) delete s.assignments[k]
  if (actorId) s.assignments[member] = actorId
  else delete s.assignments[member]
  keep(s)
  queue()
  refresh()
}
export async function command(data: object) {
  try {
    const result = await action(data)
    room.alert = ''
    return result
  } catch (e) {
    room.alert = (e as Error).message
    failure(e)
    return null
  }
}
export function clearUnread() {
  if (net.unread) {
    net.unread = 0
    refresh()
  }
}
export function mediaSource(key: string) {
  if (/^art\/[\w-]+\.webp$|^audio\/\d+\.mp3$/.test(key)) return builtIn(key)
  if (/^[a-f0-9]{28}$/.test(key)) return room.media[key] || ''
  return ''
}
export function followScore(optIn = false) {
  if (room.seat?.id === 'gm') return
  const a = room.frame?.audio
  if (!a || !room.audio) {
    player.pause()
    if (a) setLayers(a.mix, false)
    return
  }
  const src = mediaSource(a.track)
  if (!src) {
    player.pause()
    setLayers(a.mix, true, room.volume)
    return
  }
  if (audioState.src !== a.track) {
    player.src = src
    audioState.src = a.track
  }
  player.volume = clamp(room.volume * a.mix.volume, 0, 1)
  player.loop = !!a.mix.repeat
  const elapsed = a.elapsed + (a.playing ? (Date.now() - room.trackStart) / 1000 : 0)
  const target = a.mix.repeat ? elapsed % a.duration : Math.min(elapsed, a.duration)
  if (optIn || Math.abs(player.currentTime - target) > 1.6) player.currentTime = Math.max(0, target)
  if (a.playing && player.paused) {
    void player.play().catch(e => {
      if (e.name === 'AbortError') return
      room.audio = false
      room.alert = 'Press Listen to enable audio on this device.'
      refresh()
    })
  } else if (!a.playing && !player.paused) player.pause()
  effectVolume(room.volume * a.mix.effects)
  setLayers(a.mix, true, room.volume)
}
let listeningRevision = 0
export function toggleListening() {
  room.audio = !room.audio
  room.alert = ''
  if (!room.audio) {
    stopEffects(false)
    for (const [id, src] of Object.entries(room.media))
      if (src.startsWith('data:audio/')) delete room.media[id]
  }
  // Wake the current long poll without replaying earlier messages or player actions.
  listeningRevision++
  abort?.abort()
  followScore(true)
  refresh()
}
function onEvent(s: Seat, e: FeedEvent, sync: Sync) {
  const fresh = Math.abs(sync.now - e.at) < 4800
  const gm = s.id === 'gm'
  if (e.type === 'log') {
    if (room.messages.some(m => m.id === e.entry.id)) return
    room.messages = [e.entry, ...room.messages].slice(0, 120)
    if (gm) {
      if (e.rev <= s.rev || game.entries.some(v => v.id === e.entry.id)) return
      addLog(e.entry, false)
      if (!net.chatOpen && e.entry.sender !== s.id) net.unread++
    } else if (fresh && e.entry.roll && !e.entry.secret) {
      room.last = e.entry
      clearTimeout(room.rollTimer)
      room.rollTimer = window.setTimeout(() => {
        room.last = null
        refresh()
      }, 4700)
    }
    return
  }
  if (e.type === 'stopEffects' && fresh && !gm) {
    stopEffects(false)
  } else if (e.type === 'effect' && fresh && !gm && room.audio && sounds.includes(e.sound)) {
    playEffect(e.sound, (room.frame?.audio?.mix.effects ?? 0.5) * room.volume)
  } else if (e.type === 'pin' && fresh) {
    if (gm) {
      if (e.pin.label !== game.gm) {
        ping(e.pin, e.pin.label, false)
        void sendDisplay()
      }
    } else {
      room.pin = e.pin
      clearTimeout(shot)
      shot = window.setTimeout(() => {
        room.pin = null
        refresh()
      }, 2750)
    }
  } else if (gm) {
    const a = actor(e.id)
    if (
      !a ||
      a.hidden ||
      a.kind === 'Enemy' ||
      s.assignments[e.by] !== e.id ||
      scene().board.tokens.some(t => t.id === e.id && t.hidden)
    )
      return
    if (
      e.type === 'move' &&
      !movementPaused() &&
      e.moveStamp === ui.moveStamp &&
      scene().id === e.map &&
      game.view === 'board'
    ) {
      const token = scene().board.tokens.find(t => t.id === e.id)
      if (token && !fogged(scene().board, token)) moveToken(a.id, e.p, true)
    }
    if (e.type === 'hp') {
      setHealth(a, a.hp + e.delta)
      change()
    }
    if (e.type === 'resource' && applyResource(a, game.system, e)) change()
    if (e.type === 'endTurn' && game.active === e.id) {
      advance(game, 1)
      change()
    }
  }
}
async function poll(s: Seat, restore = false) {
  if (live.has(s)) return
  live.add(s)
  let fresh = true,
    delay = 800
  let lastListeningRevision = listeningRevision
  while (s === room.seat) {
    const preference = listeningRevision
    try {
      const current = (abort = new AbortController())
      const timeout = window.setTimeout(() => current.abort(), 25500)
      let data: Sync
      try {
        data = await api<Sync>(
          'sync',
          {
            ...auth(s),
            since: fresh && s.id !== 'gm' ? 0 : s.rev,
            resume: fresh && restore,
            listen: room.audio,
            requestView: preference !== lastListeningRevision,
            known: Object.keys(room.media),
          },
          current.signal,
        )
      } finally {
        clearTimeout(timeout)
      }
      if (room.seat !== s) return
      if (preference !== listeningRevision) continue
      lastListeningRevision = preference
      const reconnected = !room.connected
      room.connected = true
      room.hostOnline = data.hostOnline
      room.gm = data.gm
      room.locked = data.locked
      room.guests = data.guests
      net.people = data.guests.filter(g => g.online).length
      if (s.id === 'gm') {
        net.ready = true
        let reassigned = false
        for (const id of Object.keys(s.assignments))
          if (!data.guests.some(m => m.id === id)) {
            delete s.assignments[id]
            reassigned = true
          }
        if (restore || reconnected || reassigned) queue()
      } else {
        if (data.frame) {
          const previous = room.frame?.audio?.clips || []
          // Anchor countdowns to the elapsed time reported by the relay even
          // when the player's wall clock differs from the GM's.
          const shift = Date.now() - data.frame.capturedAt - (data.now - (data.frameAt || data.now))
          const clocks = [data.frame.torch, ...(data.frame.board?.tokens.map(t => t.flame?.timer) || [])]
          for (const clock of clocks) if (clock?.until && Number.isFinite(shift)) clock.until += shift
          room.frame = data.frame
          document.documentElement.dataset.theme = data.frame.theme
          Object.assign(room.media, data.media)
          for (const id of Object.keys(room.media)) if (!data.frame.ids.includes(id)) delete room.media[id]
          room.control = data.control || null
          room.trackStart = Date.now() - (data.now - (data.frameAt || data.now))
          followScore()
          const audio = data.frame.audio
          if (room.audio && audio)
            for (const cue of audio.clips || []) {
              const age = cue.age + data.now - (data.frameAt || data.now)
              if (age < 5000 && !previous.some(c => c.id === cue.id))
                playClip(mediaSource(cue.key), audio.mix.effects * room.volume)
            }
        }
      }
      for (const event of data.events) onEvent(s, event, data)
      s.rev = data.rev
      keep(s)
      fresh = false
      restore = false
      delay = 800
      if (room.error.startsWith('Reconnecting')) room.error = ''
      refresh()
    } catch (e) {
      if (s !== room.seat) return
      if (preference !== listeningRevision) continue
      const error = e as APIError
      if ([403, 404].includes(error.status)) {
        disconnect(error.message)
        if (s.id === 'gm') toast(error.message, true)
        return
      }
      room.connected = false
      net.ready = false
      room.error = 'Reconnecting to the room…'
      refresh()
      await pause(delay)
      delay = Math.min(delay * 1.8, 8500)
    }
  }
}
function queue() {
  const s = room.seat
  if (!s || s.id !== 'gm') return
  rev++
  clearTimeout(delayed)
  delayed = window.setTimeout(() => void publish(s), 45)
}
async function publish(s: Seat) {
  if (sending.has(s) || s !== room.seat) return
  sending.add(s)
  const thisRev = rev
  try {
    const shot = await snapshot(true, s.assignments)
    if (s !== room.seat || thisRev !== rev) return
    const capturedAt = Date.now()
    for (const f of [shot.frame, ...Object.values(shot.views || {})]) f.capturedAt = capturedAt
    const included = new Set(Object.keys(shot.media))
    for (const k of room.sent) delete shot.media[k]
    await api('publish', { ...auth(s), name: game.gm, ...shot })
    if (s !== room.seat) return
    room.sent = included
    room.error = ''
    net.ready = true
  } catch (e) {
    if (s !== room.seat) return
    const err = e as APIError
    room.error = err.message || 'Could not share this scene.'
    if (err.status === 409) room.sent.clear()
    if (!err.status || err.status === 409 || err.status === 429 || err.status >= 500) {
      clearTimeout(delayed)
      delayed = window.setTimeout(() => void publish(s), 2500)
    } else toast(room.error, true)
    net.ready = false
  } finally {
    sending.delete(s)
    if (s === room.seat && thisRev !== rev) {
      clearTimeout(delayed)
      delayed = window.setTimeout(() => void publish(s), 30)
    }
    refresh()
  }
}
export async function addresses() {
  if (localOnly) return
  try {
    const data = await (
      await fetch('./api/status', { cache: 'no-store', signal: AbortSignal.timeout(6000) })
    ).json()
    if (data.app !== 'Adventure Frame') throw Error()
    room.addresses = (data.addresses || []).filter((url: string) => /^http:\/\/[0-9.]+:\d+\/$/.test(url))
  } catch {
    room.addresses = []
  }
}
export async function createRoom() {
  if (room.connecting || room.seat) return
  room.connecting = true
  room.error = ''
  refresh()
  try {
    const token = await api<Seat>('create', { name: game.gm })
    const s = (room.seat = { ...token, name: game.gm, campaign: game.id, assignments: {} })
    net.room = token.room
    keep(s)
    await publish(s)
    void poll(s)
    void addresses().then(refresh)
  } catch (e) {
    room.error = (e as Error).message
  } finally {
    room.connecting = false
    refresh()
  }
}
export async function joinRoom(id: string, name: string) {
  if (room.connecting || room.seat) return
  room.connecting = true
  room.error = ''
  refresh()
  try {
    const token = await api<Seat>('join', { name, room: id })
    const s = (room.seat = { ...token, assignments: {} })
    keep(s)
    void poll(s)
  } catch (e) {
    room.error = (e as Error).message
  } finally {
    room.connecting = false
    refresh()
  }
}
export function rejoin(id: string) {
  const s = remember('af-guest-' + id)
  if (s && s.room === id && s.id !== 'gm') {
    room.seat = s
    void poll(s, true)
  }
}
export function initRooms() {
  initDisplay()
  hooks.share = () => {
    void sendDisplay()
    queue()
  }
  hooks.message = entry => {
    if (room.seat?.id === 'gm' && (!entry.roll || game.display.rolls))
      void command({ type: 'gmLog', entry })
  }
  hooks.switch = () => {
    disconnect('', true)
    silence()
    closeDisplay()
  }
  hooks.close = () => {
    if (room.seat) keep(room.seat)
    if (net.display) closeDisplay()
  }
  audioState.stop = () => {
    if (room.seat?.id === 'gm') void command({ type: 'stopEffects' })
  }
  audioState.effect = sound => {
    if (room.seat?.id === 'gm') void command({ type: 'effect', sound })
  }
  pins.send = pin => {
    if (room.seat?.id === 'gm') void command({ type: 'pin', p: pin })
    void sendDisplay()
  }
  net.local = leaveRoom
  const old = remember('af-host')
  if (old?.campaign === game.id && old.id === 'gm') {
    room.seat = old
    net.room = old.room
    void poll(old, true)
    void addresses().then(refresh)
  }
}
