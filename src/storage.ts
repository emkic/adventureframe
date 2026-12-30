import { validCamp } from './camp'
import { validHex } from './hex'
import { validCalendar, validAnnouncement, dangerLevels } from './almanac'
import { content, maxHandouts, readLayout } from './handouts'
import {
  ambiences,
  explorationSize,
  gridBounds,
  base,
  dnd,
  shadow,
  gallery,
  maps,
  mapLightLimit,
  portraits,
  skyNames,
  times,
  tracks,
  themes,
  newCampaign,
  plainScene,
  viewSheet,
  uid,
  type Campaign,
  type Actor,
  type Media,
  type System,
} from './model'
import { assetLimit, propIndex } from './props'
import { rollDice } from '../server/dice.mjs'

export type IndexItem = { id: string; name: string; updated: number }
let database: IDBDatabase | undefined
export let index: IndexItem[] = []
export let volatile = false
// A private window or a file URL may have neither IndexedDB nor Web Storage.
// Keep the full table usable, and signal that export is needed before closing it.
const sessionCopies = new Map<string, Campaign>()
const key = 'af-current-v1'
const oldKey = 'af-backup-v1'
const keyDB = 'adventure-frame-1'
const loadKey = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const setKey = (key: string, v: string) => {
  try {
    localStorage.setItem(key, v)
    return true
  } catch {
    return false
  }
}
const finish = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error || new Error('Cannot save data'))
    tx.onerror = () => reject(tx.error)
  })
const read = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
export async function startStorage() {
  try {
    const req = indexedDB.open(keyDB, 1)
    req.onupgradeneeded = () => {
      for (const k of ['index', 'campaign', 'media']) req.result.createObjectStore(k, { keyPath: 'id' })
    }
    database = await read(req)
    index = await read(database.transaction('index').objectStore('index').getAll())
  } catch {
    database = undefined
    try {
      index = JSON.parse(loadKey(oldKey) || '[]').map((c: Campaign) => ({
        name: c.name,
        id: c.id,
        updated: 0,
      }))
    } catch {
      volatile = true
    }
  }
  const id = loadKey(key)
  if (index.length) return loadGame(index.find(i => i.id === id)?.id || index[0].id)
  const c = newCampaign()
  await writeGame(c).catch(() => {
    volatile = true
  })
  return c
}
type Stored = Omit<Campaign, 'files'> & { mediaKeys: string[] }
// Media bytes are immutable. Only a rename needs a second IndexedDB write.
type MediaNames = Map<string, string>
const saved = new Map<string, MediaNames>()
const pending = new Map<string, Set<MediaNames>>()
const fileNames = (files: Campaign['files']) => new Map(Object.values(files).map(f => [f.id, f.name]))
export async function loadGame(id: string): Promise<Campaign> {
  const copy = sessionCopies.get(id)
  if (copy) return structuredClone(copy)
  if (!database) {
    const game = JSON.parse(loadKey(oldKey) || '[]').find((x: Campaign) => x.id === id)
    if (!game) throw Error('Could not open campaign.')
    return game
  }
  const tx = database.transaction(['campaign', 'media'])
  const data: Stored = await read(tx.objectStore('campaign').get(id))
  if (!data) throw Error('Campaign no longer available.')
  const { mediaKeys, ...other } = data
  const media: Media[] = await Promise.all(
    mediaKeys.map(k => read(tx.objectStore('media').get(id + '/' + k))),
  )
  const files: Record<string, Media> = {}
  for (const f of media)
    if (f) {
      f.id = f.id.slice(id.length + 1)
      files[f.id] = f
    }
  saved.set(id, fileNames(files))
  setKey(key, id)
  return { ...other, files }
}
export async function writeGame(c: Campaign) {
  const item = { id: c.id, name: c.name, updated: Date.now() }
  if (database) {
    const tx = database.transaction(['index', 'campaign', 'media'], 'readwrite')
    const { files, ...rest } = c
    // The campaign stays editable while IndexedDB commits. Cache exactly
    // the names submitted by this write, never a later edit to live files.
    const names = fileNames(files)
    const writes = pending.get(c.id) ?? new Set<MediaNames>()
    const changed = new Set<string>()
    // A later save can undo a rename or deletion before the earlier write
    // finishes. Compare with every possible predecessor, including a failed
    // transaction that would leave the last committed names in place.
    for (const before of [saved.get(c.id), ...writes]) {
      for (const [k, name] of names) if (before?.get(k) !== name) changed.add(k)
      before?.forEach((_, k) => {
        if (!names.has(k)) changed.add(k)
      })
    }
    const media = tx.objectStore('media')
    for (const k of changed) {
      const id = c.id + '/' + k
      if (names.has(k)) media.put({ ...files[k], id })
      else media.delete(id)
    }
    tx.objectStore('campaign').put({ ...rest, mediaKeys: [...names.keys()] })
    tx.objectStore('index').put(item)
    // A pagehide flush can be the last task this tab runs. Commit queued
    // writes now without waiting for another event loop turn before reload.
    tx.commit?.()
    writes.add(names)
    pending.set(c.id, writes)
    try {
      await finish(tx)
      saved.set(c.id, names)
    } finally {
      writes.delete(names)
      if (!writes.size) pending.delete(c.id)
    }
  } else {
    const list = JSON.parse(loadKey(oldKey) || '[]').filter((x: Campaign) => x.id !== c.id)
    if (!setKey(oldKey, JSON.stringify([...list, c]))) {
      sessionCopies.set(c.id, structuredClone(c))
    } else sessionCopies.delete(c.id)
  }
  index = [item, ...index.filter(i => i.id !== c.id)]
  volatile = sessionCopies.size > 0
  setKey(key, c.id)
}
export async function forgetGame(id: string) {
  if (database) {
    const tx = database.transaction(['index', 'campaign', 'media'], 'readwrite')
    tx.objectStore('index').delete(id)
    tx.objectStore('campaign').delete(id)
    tx.objectStore('media').delete(IDBKeyRange.bound(id + '/', id + '/\uffff'))
    await finish(tx)
    saved.delete(id)
  } else {
    const list = JSON.parse(loadKey(oldKey) || '[]')
    const other = list.filter((c: Campaign) => c.id !== id)
    if (list.length !== other.length && !setKey(oldKey, JSON.stringify(other)))
      throw Error('Cannot change browser storage.')
    sessionCopies.delete(id)
    volatile = sessionCopies.size > 0
  }
  index = index.filter(i => i.id !== id)
}

declare global {
  interface Window {
    __files?: Record<string, string>
  }
}
export const builtIn = (src: string) => window.__files?.[src] || src
export const resolve = (c: Campaign, src: string) => builtIn(c.files[src]?.src || src)
export function download(name: string, text: string | Blob, type = 'application/json') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(text instanceof Blob ? text : new Blob([text], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 15000)
}
export const readData = (f: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(Error('File could not be read.'))
    r.readAsDataURL(f)
  })
export async function readMedia(f: File, pad = false): Promise<Media> {
  const name = (f.name.replace(/\.[^./]+$/, '') || 'Untitled').slice(0, 90),
    id = uid()
  if (f.type.startsWith('audio/')) {
    if (pad && f.size > 2 * 1024 ** 2) throw Error('Choose an effect under 2 MB.')
    if (f.size > 12 * 1024 ** 2) throw Error('Choose a track under 12 MB.')
    if (!/^audio\/(mpeg|mp3|wav|x-wav|ogg|mp4|x-m4a|webm|aac|flac)$/i.test(f.type))
      throw Error('Choose MP3, M4A, FLAC, AAC, WebM, Ogg or WAV.')
    const src = await readData(f)
    const clip = new Audio()
    const duration = await new Promise<number>((ok, fail) => {
      clip.onloadedmetadata = () =>
        Number.isFinite(clip.duration) && clip.duration > 0
          ? ok(clip.duration)
          : fail(Error('This audio has no duration.'))
      clip.onerror = () => fail(Error('This browser cannot play this track.'))
      clip.src = src
    })
    if (pad && duration > 30.15) throw Error('Choose an effect up to 30 seconds, or import it as music.')
    return { id, name, src, audio: true, aspect: 1, duration, pad }
  }
  if (!/^image\/(png|jpe?g|webp|avif|gif)$/i.test(f.type))
    throw Error('Use a PNG, JPEG, WebP, GIF or AVIF image.')
  if (f.size > 30 * 1024 ** 2) throw Error('Choose an image under 30 MB.')
  const url = URL.createObjectURL(f)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, 3000 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    if (canvas.width / canvas.height > 6 || canvas.height / canvas.width > 6)
      throw Error('Image is too narrow. Use an aspect ratio between 1:6 and 6:1.')
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    let src = canvas.toDataURL('image/webp', 0.88)
    if (src.length > 6 * 1024 ** 2) src = canvas.toDataURL('image/jpeg', 0.78)
    if (src.length < 64 || src.length > 6 * 1024 ** 2) throw Error('Image too large. Try a smaller file.')
    return { id, name, src, audio: false, aspect: canvas.width / canvas.height, duration: 0 }
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Validate imported data before it can reach a media element or replace state.
const string = (s: unknown, len = 256) => typeof s === 'string' && s.length <= len
const validKey = (s: unknown) =>
  typeof s === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(s) && !Object.hasOwn(Object.prototype, s)
const strings = (s: unknown, max = 80): s is string[] =>
  Array.isArray(s) && s.length <= max && s.every(k => string(k, 72))
const range = (n: unknown, min: number, max: number, int = false) =>
  typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max && (!int || Number.isInteger(n))
const isBool = (...args: unknown[]) => args.every(v => typeof v === 'boolean')
const belongs = (a: string[], v: string) => a.includes(v)
const point = (p: { x: number; y: number }) => p && range(p.x, 0, 1) && range(p.y, 0, 1)
const action = (a: { name: string; formula: string }) =>
  a && string(a.name) && string(a.formula, 90) && !!rollDice(a.formula)
const safeRecord = (o: unknown) =>
  !!o &&
  typeof o === 'object' &&
  !Array.isArray(o) &&
  Object.keys(o).every(k => !Object.hasOwn(Object.prototype, k))
function requireData(ok: unknown, section: string): asserts ok {
  if (!ok) throw Error('Invalid ' + section + '. Check the file format.')
}
export function readRules(s: System, existing = false): System {
  if (existing && s?.id === '5e') return dnd
  if (existing && s?.id === 'shadow') return shadow
  requireData(
    s &&
      string(s.name, 45) &&
      s.name.trim() &&
      strings(s.attributes, 12) &&
      new Set(s.attributes).size === s.attributes.length &&
      s.attributes.every(a => /^[\w -]{1,14}$/.test(a) && !Object.hasOwn(Object.prototype, a)),
    'attribute list or system name',
  )
  requireData(
    (s.modifier === 'direct' || s.modifier === 'score') &&
      string(s.dice, 40) &&
      (!s.initiative || s.attributes.includes(s.initiative)) &&
      strings(s.conditions || [], 40) &&
      string(s.guide || '', 5000) &&
      string(s.description || '', 360),
    'rules module',
  )
  const dice = rollDice(s.dice).formula
  return {
    id: existing && validKey(s.id) && s.id !== base.id ? s.id : uid(),
    name: s.name.trim(),
    attributes: s.attributes,
    conditions: s.conditions || [],
    initiative: s.initiative || '',
    modifier: s.modifier,
    dice,
    description: s.description || 'Custom rule system',
    guide: s.guide || '',
  }
}
// Retain ordinary, editable JSON while allowing large media libraries to be
// encoded one asset at a time. Names and other newlines are escaped by stringify.
const mediaHeader = '{"files":{\n'
export function campaignBackup(c: Campaign) {
  const { files, ...rest } = c
  const parts: BlobPart[] = [mediaHeader]
  const keys = Object.keys(files)
  for (const [i, id] of keys.entries()) {
    const body = JSON.stringify(files[id])
    parts.push(new Blob([JSON.stringify(id), ':', body, i === keys.length - 1 ? '\n' : ',\n']))
  }
  parts.push('},\n', JSON.stringify(rest).slice(1))
  return new Blob(parts, { type: 'application/json' })
}
function rejectUnsafeFields(key: string, v: unknown) {
  if (['__proto__', 'constructor', 'prototype'].includes(key)) throw Error('Unsupported field name.')
  return v
}
export async function readBackup(f: Blob): Promise<Campaign> {
  // Legacy backups still load using the standard JSON reader.
  if ((await f.slice(0, mediaHeader.length).text()) !== mediaHeader) {
    if (f.size > 125 * 1024 ** 2)
      throw Error('This older backup exceeds 125 MB. Re-export it from the original campaign.')
    return parseCampaign(await f.text())
  }
  const files: Campaign['files'] = {}
  const reader = f.slice(mediaHeader.length).stream().getReader()
  const decoder = new TextDecoder()
  let buffer = '',
    metadata = false,
    requireNext = false,
    ended = false
  try {
    for (;;) {
      const { done, value } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      while (!metadata) {
        const nl = buffer.indexOf('\n')
        if (nl < 0) break
        const line = buffer.slice(0, nl)
        buffer = buffer.slice(nl + 1)
        if (line === '},') {
          requireData(!requireNext, 'backup separator')
          metadata = true
          break
        }
        requireData(!ended && /^"[a-f0-9]{28}":/.test(line), 'media record')
        const key = line.slice(1, 29)
        requireData(!files[key], 'duplicate media')
        requireNext = line.endsWith(',')
        ended = !requireNext
        files[key] = JSON.parse(line.slice(31, requireNext ? -1 : undefined), rejectUnsafeFields)
      }
      requireData(buffer.length < (metadata ? 125 : 19) * 1024 ** 2, 'backup record size')
      if (done) break
    }
  } finally {
    reader.releaseLock()
  }
  requireData(metadata, 'backup metadata')
  return parseCampaign('{' + buffer, files)
}
export function parseCampaign(raw: string, files?: Campaign['files']): Campaign {
  const c: Campaign = JSON.parse(raw, rejectUnsafeFields)
  if (files) {
    requireData(c && !Object.hasOwn(c, 'files'), 'backup metadata')
    c.files = files
  }
  requireData(
    c?.version === 1 &&
      string(c.name) &&
      c.name.trim() &&
      themes.includes(c.theme) &&
      safeRecord(c.files) &&
      string(c.gm),
    'campaign',
  )
  requireData(c.camp === undefined || validCamp(c.camp), 'camp')
  requireData(c.calendar === undefined || validCalendar(c.calendar), 'calendar')
  const array = (a: unknown, max: number) => Array.isArray(a) && a.length <= max
  requireData(
    array(c.scenes, 300) &&
      c.scenes.length &&
      array(c.actors, 600) &&
      array(c.order, 600) &&
      array(c.notes, 500) &&
      array(c.entries, 250) &&
      array(c.macros, 100) &&
      array(c.rules, 50),
    'campaign lists',
  )
  const images = [...portraits, ...gallery.map(a => a[1]), ...maps.map(a => a[1])]
  const audio = tracks.map(t => t.src)
  for (const [k, f] of Object.entries(c.files)) {
    requireData(
      /^[a-f0-9]{28}$/.test(k) &&
        f.id === k &&
        string(f.name) &&
        isBool(f.audio) &&
        range(f.aspect, 1 / 6, 6) &&
        range(f.duration, f.audio ? 0.001 : 0, 86400) &&
        string(f.src, 18 * 1024 ** 2) &&
        (f.pdf === undefined || (isBool(f.pdf) && (!f.pdf || (!f.audio && !f.pad)))) &&
        (f.pdf
          ? /^data:application\/pdf;base64,JVBERi0[\w+/]+=*$/i
          : f.audio
            ? /^data:audio\/(mpeg|mp3|wav|x-wav|ogg|mp4|x-m4a|webm|aac|flac);base64,[\w+/]+=*$/i
            : /^data:image\/(jpeg|webp|png);base64,[\w+/]+=*$/i
        ).test(f.src),
      'media',
    )
    if (f.pad !== undefined)
      requireData(
        isBool(f.pad) && (!f.pad || (f.audio && f.duration <= 30.15 && f.src.length < 2.7 * 1024 ** 2)),
        'soundboard clip',
      )
    if (!f.pad && !f.pdf) (f.audio ? audio : images).push(k)
  }
  c.dock = c.dock !== false
  c.autoCue = c.autoCue === true
  const ids = new Set<string>()
  const newId = (k: string) => validKey(k) && !ids.has(k) && ids.add(k)
  for (const s of c.scenes) {
    requireData(
      newId(s.id) &&
        string(s.name) &&
        (plainScene(s.art) || images.includes(s.art)) &&
        times.includes(s.light) &&
        skyNames.includes(s.sky) &&
        (s.danger === undefined || dangerLevels.includes(s.danger)) &&
        (s.mapFirst === undefined || isBool(s.mapFirst)) &&
        (s.hideTitle === undefined || isBool(s.hideTitle)) &&
        (s.tvCenter === undefined || point(s.tvCenter)) &&
        string(s.note, 50000),
      'scene',
    )
    if (s.cue) {
      const m = s.cue
      requireData(
        isBool(m.repeat) &&
          audio.includes(m.track) &&
          safeRecord(m.loops) &&
          Object.entries(m.loops).every(([s, v]) => belongs([...ambiences], s) && range(v, 0, 1)),
        'scene cue',
      )
    }
    const b = s.board
    const validTrail = (trail?: string) =>
      trail === undefined ||
      (typeof trail === 'string' &&
        trail.length <= 43700 &&
        /^[A-Za-z0-9+/]+={0,2}$/.test(trail) &&
        trail.length % 4 === 0 &&
        atob(trail).length === explorationSize(b.aspect).bytes)
    requireData(
      b &&
        (b.hex === undefined || validHex(b.hex, b.aspect)) &&
        images.includes(b.image) &&
        range(b.columns, 4, 80, b.gridOrigin === undefined) &&
        (b.gridOrigin === undefined || (point(b.gridOrigin) && b.gridOrigin.x < 1 && b.gridOrigin.y < 1)) &&
        range(b.aspect, 1 / 6, 6) &&
        isBool(b.grid, b.snap) &&
        (b.gridOpacity === undefined || range(b.gridOpacity, 0, 100)) &&
        (b.flicker === undefined ||
          (b.flicker &&
            isBool(b.flicker.enabled) &&
            range(b.flicker.intensity, 0, 100) &&
            range(b.flicker.speed, 25, 250))) &&
        range(b.scale, 0.1, 1000) &&
        string(b.unit, 12) &&
        array(b.tokens, 600) &&
        array(b.paths, 600) &&
        strings(b.fog, 40000),
      'map',
    )
    const bounds = gridBounds(b)
    requireData(
      (b.vision === undefined || ['off', 'day', 'dark'].includes(b.vision)) &&
        (b.tracking === undefined || ['individual', 'manual', 'party'].includes(b.tracking)) &&
        (b.tracking !== 'party' || !!b.partyMarker) &&
        (b.partyMarker === undefined || (point(b.partyMarker) && validTrail(b.partyMarker.explored))) &&
        (b.drawWalls === undefined || isBool(b.drawWalls)) &&
        (b.individual === undefined || isBool(b.individual)) &&
        (b.remember === undefined || isBool(b.remember)) &&
        (b.lights === undefined ||
          (array(b.lights, mapLightLimit) &&
            new Set(b.lights.map(l => l?.id)).size === b.lights.length &&
            b.lights.every(
              l =>
                l &&
                validKey(l.id) &&
                point(l) &&
                range(l.brightness, 0, 100, true) &&
                range(l.arc, 5, 360) &&
                range(l.direction, 0, 360) &&
                l.flame &&
                isBool(l.flame.lit) &&
                !('timer' in l.flame) &&
                range(l.flame.range, 0.01, 100000) &&
                range(l.flame.bright, 0, l.flame.range) &&
                typeof l.flame.color === 'string' &&
                /^#[0-9a-f]{6}$/i.test(l.flame.color),
            ))) &&
        (!b.walls
          ? b.walls === undefined
          : array(b.walls, 1200) &&
            b.walls.every(
              w =>
                w &&
                point(w.a) &&
                point(w.b) &&
                (w.a.x !== w.b.x || w.a.y !== w.b.y) &&
                ['wall', 'door', 'window'].includes(w.kind) &&
                (w.kind === 'door'
                  ? [w.open, w.locked, w.secret].every(x => x === undefined || isBool(x)) &&
                    !(w.open && (w.locked || w.secret))
                  : w.open === undefined && w.locked === undefined && w.secret === undefined),
            )) &&
        b.tokens.every(t => {
          const f = t.flame
          const clock = f?.timer
          return (
            (t.hidden === undefined || isBool(t.hidden)) &&
            (t.sight === undefined || isBool(t.sight)) &&
            validTrail(t.explored) &&
            (t.sightRange === undefined || range(t.sightRange, 0, 100000)) &&
            (t.darkvision === undefined || range(t.darkvision, 0, 100000)) &&
            (f === undefined ||
              (f &&
                isBool(f.lit) &&
                range(f.range, 0.01, 100000) &&
                range(f.bright, 0, f.range) &&
                /^#[0-9a-f]{6}$/i.test(f.color) &&
                (clock === undefined ||
                  (clock &&
                    range(clock.duration, 1, 86400, true) &&
                    range(clock.remaining, 0, clock.duration, true) &&
                    range(clock.until, 0, 1e15) &&
                    (clock.until === 0 || f.lit)))))
          )
        }),
      'map lighting and walls',
    )
    requireData(
      (b.assets === undefined ||
        (array(b.assets, assetLimit) &&
          new Set(b.assets.map(a => a?.id)).size === b.assets.length &&
          b.assets.every(
            a =>
              a &&
              validKey(a.id) &&
              point(a) &&
              string(a.name, 90) &&
              a.name.trim() &&
              string(a.src) &&
              (propIndex(a.src) !== -1 || (a.src && a.src !== 'paper' && images.includes(a.src))) &&
              range(a.width, 0.25, 80) &&
              range(a.aspect, 1 / 6, 6) &&
              range(a.angle, 0, 359, true) &&
              range(a.opacity, 5, 100, true) &&
              isBool(a.locked, a.hidden) &&
              (a.flip === undefined || isBool(a.flip)),
          ))) &&
        b.paths.every(
          p => /^#[0-9a-f]{6}$/i.test(p.color) && array(p.points, 1500) && p.points.every(point),
        ) &&
        b.tokens.every(t => validKey(t.id) && point(t) && range(t.size, 0.25, 5)) &&
        b.fog.every(
          x =>
            /^\d{1,3},\d{1,3}$/.test(x) &&
            Number(x.split(',')[0]) < bounds.cols &&
            Number(x.split(',')[1]) < bounds.rows,
        ),
      'map tools',
    )
  }
  requireData(
    c.scenes.some(s => s.id === c.scene) &&
      ['art', 'board'].includes(c.view) &&
      range(c.round, 1, 100000, true) &&
      isBool(c.skipDown) &&
      (c.phase === undefined || ['combat', 'idle', 'crawl'].includes(c.phase)) &&
      (c.phase !== 'crawl' || c.system === 'shadow') &&
      (c.combatPane === undefined || isBool(c.combatPane)) &&
      (c.movementPaused === undefined || isBool(c.movementPaused)),
    'session',
  )
  for (const a of c.actors) {
    requireData(
      newId(a.id) &&
        string(a.name) &&
        string(a.title) &&
        images.includes(a.portrait) &&
        ['Hero', 'Enemy', 'Ally'].includes(a.kind) &&
        range(a.initiative, -10000000, 10000000, true) &&
        [a.level, a.ac, a.bonus, a.xp, a.failures, a.successes].every(n => range(n, -99999, 99999, true)) &&
        range(a.level, 1, 99, true) &&
        range(a.successes, 0, 3, true) &&
        range(a.failures, 0, 3, true) &&
        range(a.max, 1, 99999, true) &&
        range(a.hp, 0, a.max, true) &&
        (a.tempHP === undefined || range(a.tempHP, 0, 2, true)) &&
        isBool(a.hidden, a.luck),
      'character',
    )
    requireData(
      safeRecord(a.attributes) &&
        Object.values(a.attributes).every(n => range(n, -999, 999)) &&
        strings(a.conditions) &&
        strings(a.proficient, 150) &&
        string(a.inventory, 50000) &&
        string(a.notes, 50000) &&
        array(a.actions, 100) &&
        a.actions.every(action),
      'character sheet',
    )
    requireData(
      [a.spent, a.slots].every(
        ss => Array.isArray(ss) && ss.length === 9 && ss.every(n => range(n, 0, 99, true)),
      ) &&
        dnd.attributes.includes(a.casting) &&
        a.spent.every((n, i) => n <= a.slots[i]) &&
        array(a.spells, 100) &&
        a.spells.every(s => string(s.name) && isBool(s.lost) && range(s.tier, 1, 9, true)),
      'spell list',
    )
  }
  requireData(
    c.scenes.every(
      s =>
        new Set(s.board.tokens.map(t => t.id)).size === s.board.tokens.length &&
        s.board.tokens.every(t => c.actors.some(a => a.id === t.id)),
    ),
    'map tokens',
  )
  requireData(
    c.order.every(k => c.actors.some(a => a.id === k)) &&
      new Set(c.order).size === c.order.length &&
      (!c.active || c.order.includes(c.active)),
    'initiative',
  )
  if (c.encounters !== undefined || c.crawl !== undefined)
    requireData(
      (c.encounters === undefined || array(c.encounters, 500)) &&
        (c.crawl === undefined || (c.crawl && c.phase === 'combat' && c.system === 'shadow')) &&
        [...(c.encounters || []), ...(c.crawl ? [c.crawl] : [])].every(
          e =>
            newId(e.id) &&
            string(e.name) &&
            range(e.round, 1, 100000, true) &&
            array(e.members, 600) &&
            e.members.length > 0 &&
            new Set(e.members.map(m => m.id)).size === e.members.length &&
            e.members.some(m => m.id === e.active) &&
            e.members.every(
              m => c.actors.some(a => a.id === m.id) && range(m.score, -10000000, 10000000, true),
            ),
        ),
      'saved encounters',
    )
  requireData(
    c.notes.every(
      n => newId(n.id) && string(n.title) && string(n.body, 50000) && images.includes(n.image),
    ) && c.macros.every(action),
    'journal or dice',
  )
  requireData(
    c.entries.every(
      e =>
        validKey(e.id) &&
        (!e.recipient || string(e.recipient, 80)) &&
        (!e.secret || e.secret === true) &&
        string(e.text, 4000) &&
        string(e.name) &&
        range(e.at, 0, 1e15) &&
        (!e.roll ||
          (string(e.roll.formula) &&
            string(e.roll.detail, 5000) &&
            string(e.roll.critical) &&
            Number.isFinite(e.roll.total))),
    ),
    'history',
  )
  if (c.folders !== undefined) {
    requireData(
      array(c.folders, 400) &&
        c.folders.every(
          f => f && newId(f.id) && string(f.name, 80) && f.name.trim() && string(f.parent, 64),
        ),
      'library folders',
    )
    const parents = new Map(c.folders.map(f => [f.id, f.parent]))
    for (const f of c.folders) {
      const trail = new Set<string>()
      let id = f.id
      while (id) {
        requireData(parents.has(id) && !trail.has(id), 'library folder path')
        trail.add(id)
        id = parents.get(id)!
      }
    }
  }
  if (c.catalog !== undefined) {
    const folders = new Set((c.folders || []).map(f => f.id))
    requireData(
      safeRecord(c.catalog) &&
        Object.entries(c.catalog).every(
          ([k, v]) =>
            /^(media|sheet|note|scene|map|art|portrait|music):[\w./-]{1,90}$/.test(k) &&
            safeRecord(v) &&
            (v.folder === undefined || v.folder === '' || folders.has(v.folder)) &&
            (v.star === undefined || isBool(v.star)) &&
            (v.tags === undefined || strings(v.tags, 16)),
        ),
      'library labels',
    )
  }
  c.rules = c.rules.map(s => readRules(s, true))
  requireData(new Set(c.rules.map(r => r.id)).size === c.rules.length, 'installed rule systems')
  requireData(c.system === 'free' || c.rules.some(s => s.id === c.system), 'selected rules')
  const d = c.display,
    m = c.mixer,
    t = c.torch
  if (d) {
    if (d.handouts !== undefined) {
      const set = d.handouts
      requireData(
        (d.image || d.body) &&
          safeRecord(set) &&
          array(set.others, maxHandouts - 1) &&
          set.others.every(
            item =>
              safeRecord(item) &&
              images.includes(item.image) &&
              item.image !== 'paper' &&
              string(item.caption) &&
              string(item.body, 50000) &&
              (item.image || item.body),
          ),
        'handouts',
      )
      const layout = readLayout(set.layout, set.others.length + 1)
      requireData(layout, 'handout layout')
      d.handouts = { others: set.others.map(content), layout }
    }
    if (d.tableLock !== undefined) {
      const lock = d.tableLock
      requireData(
        lock &&
          lock.edges &&
          isBool(lock.ribbon, lock.edges.top, lock.edges.bottom, lock.edges.left, lock.edges.right) &&
          range(lock.cardScale, 60, 175),
        'table lock',
      )
    }
    if (d.table !== undefined) {
      const table = d.table
      const cards = table?.cards
      requireData(
        table &&
          isBool(table.actualSize, table.areas, table.ribbon) &&
          (cards === undefined ||
            (cards &&
              ['auto', 'exploration', 'combat'].includes(cards.layout) &&
              isBool(
                cards.hp,
                cards.conditions,
                cards.turns,
                cards.next,
                cards.timers,
                cards.resources,
              ))) &&
          (table.reserve === undefined || isBool(table.reserve)) &&
          range(table.diagonal, 5, 400) &&
          range(table.cellMM, 10, 100) &&
          range(table.cardScale, 60, 175) &&
          array(table.zones, 16) &&
          new Set(table.zones.map(z => z.id)).size === table.zones.length &&
          table.zones.every(
            z => point(z) && [0, 90, 180, 270].includes(z.angle) && c.actors.some(a => a.id === z.id),
          ),
        'tabletop display',
      )
    }
    d.minis = d.minis === true
    d.rotate = d.rotate === true
    d.follow = d.follow === true
    if (d.tokenTimers === undefined) d.tokenTimers = d.torch
  }
  requireData(
    d &&
      isBool(d.title, d.initiative, d.rolls, d.enemyHP, d.enemyOrder, d.torch, d.tokenTimers, d.blank) &&
      (d.announcement === undefined || validAnnouncement(d.announcement)) &&
      (d.lockPan === undefined || isBool(d.lockPan)) &&
      range(d.zoom, 25, 400) &&
      range(d.offset?.x, -200, 200) &&
      range(d.offset?.y, -200, 200) &&
      images.includes(d.image) &&
      string(d.caption) &&
      string(d.body, 50000) &&
      images.includes(c.avatar),
    'display',
  )
  requireData(
    m &&
      isBool(m.repeat) &&
      audio.includes(m.track) &&
      [m.volume, m.effects, m.ambience].every(v => range(v, 0, 1)) &&
      safeRecord(m.loops) &&
      Object.entries(m.loops).every(([s, v]) => belongs([...ambiences], s) && range(v, 0, 1)),
    'audio mixer',
  )
  requireData(
    t && range(t.until, 0, 1e15) && range(t.duration, 1, 86400) && range(t.remaining, 0, t.duration),
    'timer',
  )
  c.id = uid()
  c.display.blank = false
  return c
}

// A sheet is a data-only export with an optional portrait. Use the same
// validators and bounds as backups, without installing rules or scripts.
export function sheetBackup(c: Campaign, a: Actor, playerCopy = false) {
  const sheet = playerCopy ? { ...viewSheet(a), notes: '', hidden: false, initiative: 0 } : a
  const image = c.files[a.portrait]
  const portrait =
    image && playerCopy
      ? {
          id: image.id,
          src: image.src,
          audio: false,
          duration: 0,
          aspect: image.aspect,
          name: a.name.slice(0, 238) + ' portrait',
        }
      : image
  return JSON.stringify({ format: 'adventure-frame-sheet', version: 1, system: c.system, sheet, portrait })
}
export function parseSheet(raw: string) {
  const data = JSON.parse(raw, rejectUnsafeFields)
  requireData(
    data?.format === 'adventure-frame-sheet' &&
      data.version === 1 &&
      data.sheet &&
      typeof data.sheet === 'object',
    'Adventure Frame character sheet',
  )
  const copy = newCampaign('Sheet transfer', false)
  const actor: Actor = data.sheet
  copy.actors.push(actor)
  if (data.portrait) {
    const f: Media = data.portrait
    requireData(validKey(f.id) && !f.audio && !f.pdf && f.id === actor.portrait, 'sheet portrait')
    copy.files[f.id] = f
  }
  const valid = parseCampaign(JSON.stringify(copy))
  const sheet = valid.actors[0]
  sheet.id = uid()
  const portrait = valid.files[sheet.portrait]
  if (portrait) sheet.portrait = portrait.id = uid()
  return { sheet, portrait }
}
