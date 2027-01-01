import {
  activeSystem,
  viewSheet,
  type PlaySheet,
  phase,
  type PlayPhase,
  type TableSettings,
  torchStarted,
  fogged,
  fogRuns,
  fullyFogged,
  type Barrier,
  type Actor,
  type Board,
  type Entry,
  type Light,
  type Mixer,
  type Mood,
  type System,
  type Theme,
  type Torch,
  uid,
} from './model'
import { publicCamp, withCampfire } from './camp'
import { campScene, type CampScene } from './camp-scene'
import { calendarLabel, type Danger, type Announcement } from './almanac'
import { hexCenter, readHex } from '../server/hex.mjs'
import { hasHexCover, hexStamp, paintHexCover } from './hex'
import { partyHex } from './journey'
import { audioState, currentTrack, player } from './audio'
import { game, imageSrc, inHandout, publicRoll, scene, ui } from './state'
import { content, type HandoutSet } from './handouts'
import { pins, type Pin } from './map'
import { readData } from './storage'
import { dynamic, isLit, partySight, visibility, visionKey, type Sight } from './vision'
import { LightingRenderer, paintWalls, paintGrid } from './lighting'
import { permittedAssets, paintAssets } from './props'
import { quality, steady } from './performance'
import {
  cardDefaults,
  cardResource,
  nextSeat,
  occupiedEdges,
  placementGuides,
  publicOrder,
  publicRoster,
  tableDefaults,
  type PlacementGuide,
  type Reposition,
} from './tabletop'
import { blocksMovement } from '../server/geometry.mjs'

export type VisibleActor = {
  id: string
  name: string
  portrait: string
  kind: Actor['kind']
  hidden: false
  conditions: string[]
  tempHP?: number
  hp: number | null
  max: number | null
  initiative: number | null
  cardTimer?: Torch
  cardResource?: string
  upNext?: boolean
}
export type Control = { character: PlaySheet; rules: System }
export type ScoreState = {
  clips: { key: string; id: string; age: number }[]
  playing: boolean
  elapsed: number
  track: string
  title: string
  mix: Mixer
  duration: number
}
export type Frame = {
  camp?: string
  campsite?: CampScene
  date?: string
  danger?: Danger
  announcement?: Announcement
  title: string
  theme: Theme
  boardId: string
  movementPaused: boolean
  moveStamp: string
  camera?: { key: string; x: number; y: number }
  lockPan?: boolean
  tableLocked?: boolean
  reposition?: { step: Reposition['step']; guides: PlacementGuide[] }
  rollsEnabled: boolean
  kind: 'blank' | 'art' | 'board' | 'handout' | 'camp'
  people: VisibleActor[]
  order: string[]
  active: string
  round: number
  phase: PlayPhase
  table?: TableSettings
  tvCenter?: { x: number; y: number }
  fixed?: { ribbon: boolean; edges: ReturnType<typeof occupiedEdges>; cardScale?: number }
  glow?: string
  scene: string
  light: Light
  sky: Mood
  image: string
  body: string
  handouts?: HandoutSet
  showTitle: boolean
  pin: Pin | null
  torch: Torch | null
  board?: Board
  zoom: number
  rotate: boolean
  follow: boolean
  calibrate: boolean
  offset: { x: number; y: number }
  roll: Entry | null
  audio?: ScoreState
  ids: string[]
  capturedAt: number
}
export type Snapshot = {
  frame: Frame
  media: Record<string, string>
  controls: Record<string, Control>
  views?: Record<string, Frame>
  barriers?: Pick<Barrier, 'a' | 'b'>[]
}
function visible(a: Actor, showHP: boolean, showInit: boolean): VisibleActor {
  return {
    id: a.id,
    name: a.name,
    kind: a.kind,
    portrait: a.portrait,
    conditions: a.conditions,
    hidden: false,
    hp: showHP ? a.hp : null,
    ...(showHP && a.tempHP ? { tempHP: a.tempHP } : {}),
    max: showHP ? a.max : null,
    initiative: showInit ? a.initiative : null,
  }
}
type Plate = { id: string; src: string; glow?: { id: string; src: string } }
const byteSize = (plate: Plate) => plate.src.length + (plate.glow?.src.length || 0)
const frames = new Map<string, Plate>()
const drawing = new Map<string, Promise<Plate>>()
let darkPlate: Plate | undefined
let dynamicLayer: HTMLCanvasElement | undefined
let frameBytes = 0
let renderer: LightingRenderer | undefined
let decoded: { key: string; image: HTMLImageElement } | undefined
// Send only a flattened copy of covered map art. Never send an original upload
// merely because a masked token or a file exists in the GM's campaign.
async function maskedMap(b: Board, sight: Sight, baked: boolean, individual: boolean) {
  if (
    (b.hex?.base === 'hidden' && !Object.keys(b.hex.cells).length) ||
    (dynamic(b) &&
      (!sight.observers.length ||
        (b.vision === 'dark' &&
          !sight.lamps.length &&
          !sight.observers.some(t => t.darkvision || (b.remember && t.explored)))))
  ) {
    if (!darkPlate) {
      const dark = document.createElement('canvas')
      dark.width = dark.height = 4
      const ctx = dark.getContext('2d')!
      ctx.fillStyle = '#080a10'
      ctx.fillRect(0, 0, 4, 4)
      darkPlate = { id: uid(), src: dark.toDataURL() }
    }
    return darkPlate
  }
  const stamp = JSON.stringify([
    game.id,
    individual,
    b.image,
    b.columns,
    b.aspect,
    b.fog,
    hexStamp(b.hex),
    b.paths,
    b.assets?.map(a => [a.src, a.x, a.y, a.width, a.aspect, a.angle, a.opacity, a.flip]),
    baked && b.grid,
    baked && b.grid && b.gridOpacity,
    quality().share,
    !!(dynamic(b) && b.flicker?.enabled && b.flicker?.intensity && !steady()),
    // Under painted fog alone a moving piece never changes the map pixels.
    dynamic(b) ? visionKey(b, sight) : [b.gridOrigin, b.drawWalls, b.walls],
  ])
  const last = frames.get(stamp)
  if (last) {
    frames.delete(stamp)
    frames.set(stamp, last)
    return last
  }
  const busy = drawing.get(stamp)
  if (busy) return busy
  const job = makePlate(b, sight, baked, individual, stamp)
  drawing.set(stamp, job)
  try {
    return await job
  } finally {
    drawing.delete(stamp)
  }
}

// Encode on a background browser task. JPEG encodes quickly when an entire
// party moves. Static painted fog retains the original WebP export.
async function makePlate(b: Board, sight: Sight, baked: boolean, individual: boolean, stamp: string) {
  const c = document.createElement('canvas')
  const limit = individual ? quality().solo : baked ? quality().share : quality().map
  const ctx = c.getContext('2d')!
  let backdrop: HTMLImageElement | undefined
  if (b.image && b.image !== 'paper') {
    const key = game.id + '-' + b.image
    const im = decoded?.key === key ? decoded.image : new Image()
    if (!im.src) {
      im.src = imageSrc(b.image)
      await im.decode()
      decoded = { key, image: im }
    }
    const longest = Math.max(im.naturalWidth, im.naturalHeight)
    const sc = Math.min(limit, Math.max(baked ? 1024 : 1, longest)) / longest
    c.width = Math.max(1, Math.round(im.naturalWidth * sc))
    c.height = Math.max(1, Math.round(im.naturalHeight * sc))
    backdrop = im
    if (baked) {
      ctx.fillStyle = '#292a31'
      ctx.fillRect(0, 0, c.width, c.height)
    }
    ctx.drawImage(im, 0, 0, c.width, c.height)
  } else {
    c.width = Math.round(Math.min(1600, limit) * Math.min(1, b.aspect))
    c.height = Math.round(c.width / b.aspect)
    const bg = ctx.createRadialGradient(
      c.width / 2,
      c.height / 2,
      0,
      c.width / 2,
      c.height / 2,
      c.width * 0.6,
    )
    bg.addColorStop(0, b.image ? '#e3caa4' : '#35363d')
    bg.addColorStop(1, b.image ? '#a27752' : '#27272d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, c.width, c.height)
  }
  const w = c.width / b.columns,
    h = (c.height * b.aspect) / b.columns
  if (b.assets?.length) await paintAssets(ctx, b, imageSrc)
  if (baked && b.grid) paintGrid(ctx, b)
  // Flatten the ink too, so hidden strokes cannot be reconstructed from coordinates.
  ctx.lineWidth = 0.089 * w
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const line of b.paths) {
    const p = line.points[0]
    if (!p) continue
    ctx.beginPath()
    ctx.strokeStyle = line.color
    ctx.moveTo(p.x * c.width, p.y * c.height)
    for (const v of line.points) ctx.lineTo(v.x * c.width, v.y * c.height)
    ctx.stroke()
  }
  if (b.walls?.length && b.drawWalls) paintWalls(ctx, b, sight.outlines)
  const glow =
    dynamic(b) && b.flicker?.enabled && b.flicker.intensity && sight.lamps.length && !steady()
      ? document.createElement('canvas')
      : undefined
  if (dynamic(b)) {
    dynamicLayer ??= document.createElement('canvas')
    renderer ??= new LightingRenderer()
    renderer.render(
      dynamicLayer,
      b,
      sight,
      c.width,
      c.height,
      false,
      backdrop,
      individual || !!b.lights?.length,
      glow,
    )
    ctx.drawImage(dynamicLayer, 0, 0)
  }
  ctx.fillStyle = '#090a0e'
  for (const r of fogRuns(b.fog, b)) {
    ctx.fillRect(Math.floor(r.x * w), Math.floor(r.y * h), Math.ceil(w * r.length) + 1, Math.ceil(h) + 1)
  }
  paintHexCover(ctx, b, 'player')
  const blob = await new Promise<Blob | null>(resolve =>
    c.toBlob(resolve, baked ? 'image/jpeg' : 'image/webp', individual ? 0.8 : 0.88),
  )
  c.width = c.height = 1
  if (!blob) throw Error('Unable to cover map artwork.')
  const item: Plate = { id: uid(), src: await readData(blob) }
  if (glow) {
    const image = await new Promise<Blob | null>(done => glow.toBlob(done, 'image/webp', 0.82))
    if (image) item.glow = { id: uid(), src: await readData(image) }
    glow.width = glow.height = 1
  }
  if (item.src.length < 64) throw Error('Unable to cover map artwork.')
  frameBytes += byteSize(item) + stamp.length
  frames.set(stamp, item)
  while (frames.size > 32 || frameBytes > quality().cache * 1024 * 1024) {
    const key = frames.keys().next().value!
    frameBytes -= key.length + byteSize(frames.get(key)!)
    frames.delete(key)
  }
  return item
}

async function renderView(
  online: boolean,
  assignments: Record<string, string>,
  viewer: string,
): Promise<Snapshot> {
  const c = game,
    d = c.display,
    s = scene()
  const media: Record<string, string> = {},
    controls: Record<string, Control> = {}
  const ref = (key: string) => {
    if (c.files[key]) media[key] = c.files[key].src
    return key
  }
  const showingCamp = ui.campsite && c.camp && !ui.reposition && !ui.calibrate
  const kind = d.blank ? 'blank' : inHandout() ? 'handout' : showingCamp ? 'camp' : c.view
  const normal = kind === 'art' || kind === 'board'
  const selected = kind === 'board' ? structuredClone(withCampfire(c, s.board)) : null
  const sight = selected
    ? !online && d.minis
      ? partySight(selected, c.actors)
      : visibility(selected, c.actors, viewer)
    : null
  const concealed = new Set(s.board.tokens.filter(t => t.hidden).map(t => t.id))
  const seen = publicRoster(s.board, c.actors, sight)
  const ids = new Set(seen.map(a => a.id))
  const lock = online ? undefined : d.tableLock
  const guide = !online && selected ? ui.reposition : null
  const turns = normal && !guide ? publicOrder(c, seen) : []
  const settings = d.table || tableDefaults()
  const table =
    !online && selected && (d.table || lock)
      ? {
          ...settings,
          zones:
            settings.areas && !guide
              ? settings.zones.filter(z => ids.has(z.id) && seen.find(a => a.id === z.id)?.kind !== 'Enemy')
              : [],
        }
      : undefined
  const showTokens = selected && (online || !d.minis)
  const cards = table?.cards ?? cardDefaults
  const order = !showTokens && table?.ribbon === false && (!table.areas || !cards.turns) ? [] : turns
  const shown =
    normal && !guide
      ? seen.filter(
          a =>
            (table?.ribbon !== false && order.includes(a.id)) ||
            table?.zones.some(z => z.id === a.id) ||
            (showTokens && selected.tokens.some(t => t.id === a.id)),
        )
      : []
  const next = table?.areas && cards.next ? nextSeat(c, turns) : ''
  const people = shown.map(a => {
    ref(a.portrait)
    const person = visible(
      a,
      d.enemyHP || a.kind !== 'Enemy',
      phase(c) === 'combat' && order.includes(a.id),
    )
    if (table?.zones.some(z => z.id === a.id)) {
      if (cards.timers && d.tokenTimers) {
        const token = selected?.tokens.find(t => t.id === a.id)
        if (token && isLit(token) && token.flame.timer) person.cardTimer = token.flame.timer
      }
      if (cards.resources) person.cardResource = cardResource(c.system, a)
      if (a.id === next) person.upNext = true
      if (!table.ribbon || !order.includes(a.id)) {
        if (!cards.hp) {
          person.hp = person.max = null
          delete person.tempHP
        }
        if (!cards.conditions && d.minis) person.conditions = []
        if (!cards.turns) person.initiative = null
      }
    }
    return person
  })
  const pin = pins.current && Date.now() - pins.current.at < 2700 ? pins.current : null
  // A map-only table gets the alert without exposing the campsite or changing the GM's announcement.
  const encounter = c.camp?.stage === 'watches' && ui.campCue?.type === 'encounter' && ui.campCue.message
  let message: Announcement | undefined
  if (kind !== 'blank' && !guide && !ui.calibrate) {
    if (encounter && normal && !ui.reposition)
      message = { text: encounter, font: 'Cinzel', position: 'Center', size: 9 }
    else if (ui.announcing && !(encounter && kind === 'camp')) message = d.announcement
  }
  const frame: Frame = {
    camp: normal && !guide ? publicCamp(c.camp) : undefined,
    campsite: kind === 'camp' ? campScene(c.camp!, seen, ui.campCue) : undefined,
    date:
      (normal || kind === 'camp') && !guide && c.calendar?.visible ? calendarLabel(c.calendar) : undefined,
    danger: (normal || kind === 'camp') && !guide ? s.danger : undefined,
    announcement: message
      ? { text: message.text, font: message.font, size: message.size, position: message.position }
      : undefined,
    capturedAt: Date.now(),
    title: c.name,
    theme: c.theme,
    kind,
    rollsEnabled: d.rolls,
    boardId: selected ? s.id : '',
    movementPaused: !!c.movementPaused || !!(online && ui.reposition),
    moveStamp: ui.moveStamp,
    camera:
      online && selected && ui.camera?.map === s.id
        ? { key: ui.camera.key, x: ui.camera.x, y: ui.camera.y }
        : undefined,
    lockPan: !online && !!(d.lockPan || lock),
    tableLocked: !!lock,
    reposition: guide
      ? { step: guide.step, guides: placementGuides(guide, ids, !!sight?.observers.length) }
      : undefined,
    order,
    people,
    active: order.includes(c.active) ? c.active : '',
    round: order.length ? c.round : 0,
    phase: phase(c),
    table,
    scene: kind === 'handout' ? d.caption : normal && d.title && !s.hideTitle ? s.name : '',
    light: normal ? s.light : 'Day',
    sky: normal ? s.sky : 'Clear',
    image: ref(kind === 'handout' ? d.image : kind === 'art' ? s.art : ''),
    body: kind === 'handout' ? d.body : '',
    handouts:
      kind === 'handout' && d.handouts
        ? {
            layout: d.handouts.layout,
            others: d.handouts.others.map(item => ({ ...content(item), image: ref(item.image) })),
          }
        : undefined,
    showTitle: d.title && !s.hideTitle,
    pin: !online && selected && !guide ? pin : null,
    torch: normal && c.system === 'shadow' && d.torch && torchStarted(c.torch) ? c.torch : null,
    zoom: online ? 100 : d.zoom,
    rotate: !online && d.rotate,
    follow: !online && !d.minis && !lock && d.follow,
    tvCenter: !online && selected ? guide?.center || s.tvCenter : undefined,
    // Reserve a stable viewport while there are physical pieces on the TV.
    // A hidden seat or a change of turns must not shift the board beneath them.
    fixed:
      lock ||
      (!online && d.minis && selected
        ? {
            ribbon: d.initiative && d.table?.ribbon !== false,
            edges: occupiedEdges(settings),
          }
        : undefined),
    calibrate: !online && !lock && ui.calibrate,
    offset: online || guide?.center ? { x: 0, y: 0 } : d.offset,
    roll: d.rolls && normal ? publicRoll() : null,
    ids: [],
  }
  if (online) {
    const t = currentTrack()
    const clips = audioState.clips
      .filter(clip => Date.now() - clip.at < 4500 && c.files[clip.key]?.pad)
      .map(clip => ({ key: ref(clip.key), id: clip.id, age: Date.now() - clip.at }))
    frame.audio = {
      clips,
      track: ref(t.src),
      title: t.title,
      mix: { ...c.mixer, loops: audioState.enabled ? c.mixer.loops : {} },
      elapsed: player.currentTime || 0,
      playing: audioState.playing,
      duration: t.duration,
    }
    for (const [pid, aid] of Object.entries(assignments)) {
      const a = c.actors.find(a => a.id === aid && !a.hidden && !concealed.has(a.id))
      if (a && a.kind !== 'Enemy') {
        controls[pid] = { character: viewSheet(a), rules: activeSystem(c) }
        // A sheet portrait is private if the character is absent from the public stage.
        if (!shown.includes(a) && game.files[a.portrait])
          controls[pid].character.portrait = 'art/face-7.webp'
      }
    }
  }
  if (selected) {
    const b = selected
    b.assets = permittedAssets(b, sight!)
    const baked = dynamic(b) || !!b.walls?.length || !!b.assets.length || hasHexCover(b.hex)
    if (b.hex) {
      // The trail belongs to the GM. A covered destination must not even
      // disclose that a party marker has been placed.
      const h = b.hex
      const key = h.active && partyHex(h)
      delete h.pin
      delete h.record
      const marker = key && hexCenter(b, readHex(key))
      h.route = key && marker && !fogged(b, marker) && sight!.canSee(marker) ? [key] : []
    }
    if (baked || b.fog.length) {
      if (fullyFogged(b)) {
        b.image = ''
      } else if (baked || b.paths.length || (b.image && b.image !== 'paper')) {
        const mask = await maskedMap(b, sight!, baked, !!viewer)
        if (baked) b.grid = false
        b.image = mask.id
        media[mask.id] = mask.src
        if (mask.glow) {
          frame.glow = mask.glow.id
          media[mask.glow.id] = mask.glow.src
        }
      }
      b.paths = []
    } else ref(b.image)
    delete b.assets
    delete b.walls
    delete b.lights
    delete b.vision
    delete b.drawWalls
    delete b.individual
    delete b.remember
    delete b.partyMarker
    delete b.tracking
    b.tokens =
      !online && (d.minis || guide)
        ? []
        : b.tokens
            .filter(t => ids.has(t.id))
            .map(t => ({
              id: t.id,
              x: t.x,
              y: t.y,
              size: t.size,
              ...(isLit(t)
                ? { flame: { ...t.flame, timer: d.tokenTimers ? t.flame.timer : undefined } }
                : {}),
            }))
    frame.board = b
  }
  frame.ids = Object.keys(media)
  return { frame, media, controls }
}

// Partition the presentation at the GM. A new or unassigned seat receives
// darkness in individual mode, so joining never grants party sight by default.
export async function snapshot(
  online = false,
  assignments: Record<string, string> = {},
): Promise<Snapshot> {
  const b = scene().board
  const separate =
    online && game.view === 'board' && dynamic(b) && b.individual && !game.display.blank && !inHandout()
  const shot = await renderView(online, assignments, separate ? '#' : '')
  if (!online || !shot.frame.board) return shot
  shot.barriers = b.walls?.filter(blocksMovement).map(({ a, b }) => ({ a, b }))
  if (separate) {
    shot.views = {}
    const entries = Object.entries(assignments).filter(([pid]) => !!shot.controls[pid])
    // Limit the number of full-sized canvases awaiting encoding at once.
    for (let i = 0; i < entries.length; i += 2) {
      await Promise.all(
        entries.slice(i, i + 2).map(async ([pid, aid]) => {
          const one = await renderView(true, { [pid]: aid }, aid)
          shot.views![pid] = one.frame
          Object.assign(shot.controls, one.controls)
          Object.assign(shot.media, one.media)
        }),
      )
    }
  }
  return shot
}
