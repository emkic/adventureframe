import { hexStamp } from './hex'
import { hexCovered } from '../server/hex.mjs'
import { blocksMovement, blocksSight, crosses } from '../server/geometry.mjs'
import {
  clamp,
  fogCell,
  positionOnBoard,
  torchLeft,
  type Actor,
  type Barrier,
  type Board,
  type Point,
  type MapLight,
  type Token,
  type TokenLight,
} from './model'

type Figure = Pick<Actor, 'id' | 'kind' | 'hidden'>
export type LightSource = Token & { flame: TokenLight }
export const isLit = (t: Token): t is LightSource =>
  !!t.flame?.lit && (!t.flame.timer || torchLeft(t.flame.timer) > 0)
export const hasSight = (t: Token, a: Figure) => t.sight ?? a.kind !== 'Enemy'
export const dynamic = (b: Board) => b.vision === 'dark' || b.vision === 'day'
export const distanceInCells = (b: Board, a: Point, z: Point) =>
  Math.hypot((a.x - z.x) * b.columns, ((a.y - z.y) * b.columns) / b.aspect)
export const unobstructed = (walls: Barrier[], a: Point, p: Point) =>
  !walls.some(w => crosses(a, p, w.a, w.b))

// Angles run clockwise from the right edge of the map. Work in square cells
// so the same cone fits wide maps and portrait maps.
export const heading = (b: Board, t: Point, p: Point) =>
  ((Math.atan2((p.y - t.y) / b.aspect, p.x - t.x) * 180) / Math.PI + 360) % 360
export function inLight(b: Board, t: MapLight, p: Point) {
  const distance = distanceInCells(b, t, p) * b.scale
  if (distance > t.flame.range + 1e-7) return false
  if (!distance || t.arc === 360) return true
  return Math.abs(((heading(b, t, p) - t.direction + 540) % 360) - 180) <= t.arc / 2 + 1e-7
}
export const nightRange = (t: Token) => Math.min(t.darkvision || 0, t.sightRange || Infinity)

// Hide the two cuts as well as the symbol. Stroking the three pieces
// separately can leave darker caps at the ends of an otherwise hidden door.
// Only the sight and player outlines use these joined runs. Editing keeps
// the original endpoints and the separate door.
function wallOutlines(walls: Barrier[]) {
  if (!walls.some(w => w.secret)) return walls
  const result = new Set<Barrier>()
  const ends = new Map<string, Set<Barrier>>()
  const key = (p: Point) => p.x.toFixed(9) + ',' + p.y.toFixed(9)
  const add = (w: Barrier) => {
    result.add(w)
    if (w.kind !== 'wall') return
    for (const p of [w.a, w.b]) {
      const k = key(p)
      if (!ends.has(k)) ends.set(k, new Set())
      ends.get(k)!.add(w)
    }
  }
  for (const w of walls) if (!w.secret) add(w)
  for (const door of walls) {
    if (!door.secret) continue
    const extend = (a: Point, b: Point) => {
      const at = key(a)
      for (const edge of ends.get(at) || []) {
        const z = key(edge.a) === at ? edge.b : edge.a
        const u = b.x - a.x,
          v = b.y - a.y,
          x = z.x - a.x,
          y = z.y - a.y
        if (x * u + y * v >= 0 || Math.abs(x * v - y * u) > 1e-9 * Math.hypot(x, y) * Math.hypot(u, v))
          continue
        result.delete(edge)
        ends.get(at)!.delete(edge)
        ends.get(key(z))!.delete(edge)
        return z
      }
      return a
    }
    add({ kind: 'wall', a: extend(door.a, door.b), b: extend(door.b, door.a) })
  }
  return [...result]
}

// The board has one source of truth for both raster masks and actor disclosure.
// "viewer" limits which pairs of eyes are shared, never which lamps give light.
export function visibility(b: Board, people: Figure[], viewer = '') {
  const actors = new Map(people.filter(a => !a.hidden).map(a => [a.id, a]))
  const fog = new Set(b.fog)
  const placed = b.tokens.filter(
    t => !t.hidden && actors.has(t.id) && !fog.has(fogCell(b, t)) && !hexCovered(b, t),
  )
  const outlines = wallOutlines(b.walls || [])
  const opaque = outlines.filter(blocksSight)
  // A segment passing exactly through an eye has no well-defined side.
  // Keep the piece movable but never grant sight into both rooms.
  const insideWall = (t: Point) =>
    opaque.some(w => {
      const u = projected(b, w, t)
      return u >= -1e-9 && u <= 1 + 1e-9 && distanceInCells(b, t, between(w.a, w.b, u)) < 1e-6
    })
  const embedded = new Set(placed.filter(insideWall).map(t => t.id))
  const eyes = placed.filter(t => (!viewer || t.id === viewer) && hasSight(t, actors.get(t.id)!))
  const observers = eyes.filter(t => !embedded.has(t.id))
  const lamps: MapLight[] = placed
    .filter(isLit)
    .filter(t => !embedded.has(t.id))
    .map(({ id, x, y, flame }) => ({ id, x, y, flame, arc: 360, direction: 0, brightness: 100 }))
  const carried = lamps.length
  const blockedLights = new Set<string>()
  for (const l of b.lights || []) {
    if (!l.flame.lit || !l.brightness || fog.has(fogCell(b, l)) || hexCovered(b, l)) continue
    if (insideWall(l)) blockedLights.add(l.id)
    else lamps.push(l)
  }
  const canSee = (p: Point) => {
    if (hexCovered(b, p)) return false
    if (!dynamic(b)) return true
    let seen = false
    for (const t of observers) {
      const distance = t.sightRange || t.darkvision ? distanceInCells(b, t, p) * b.scale : 0
      if ((t.sightRange && distance > t.sightRange + 1e-7) || !unobstructed(opaque, t, p)) continue
      if (b.vision === 'day' || (t.darkvision && distance <= t.darkvision + 1e-7)) return true
      seen = true
    }
    return seen && lamps.some(t => inLight(b, t, p) && unobstructed(opaque, t, p))
  }
  const visible = new Set(placed.filter(t => eyes.includes(t) || canSee(t)).map(t => t.id))
  return { observers, lamps, carried, opaque, outlines, visible, canSee, embedded, blockedLights }
}
export type Sight = ReturnType<typeof visibility>

// The marker belongs only to the local tabletop. Project the participating
// lamps onto it and trace a single observer. The source positions, personal
// exploration trails and burn timers remain owned by their original tokens.
export function partySight(b: Board, people: Figure[]) {
  const marker = b.partyMarker
  if (b.tracking !== 'party' || !marker) return visibility(b, people)
  const members = new Map(people.filter(a => !a.hidden && a.kind !== 'Enemy').map(a => [a.id, a]))
  const fog = new Set(b.fog)
  const group = b.tokens.filter(
    t => members.has(t.id) && !t.hidden && !fog.has(fogCell(b, t)) && !hexCovered(b, t),
  )
  const eyes = group.filter(t => hasSight(t, members.get(t.id)!))
  const tokens: Token[] = b.tokens.filter(t => !members.has(t.id)).map(t => ({ ...t, sight: false }))
  // Each range must be capped before merging, or a second token could
  // accidentally extend the darkvision of a short-sighted companion.
  const darkvision = Math.max(0, ...eyes.map(nightRange))
  const sightRange = eyes.some(t => !t.sightRange) ? 0 : Math.max(0, ...eyes.map(t => t.sightRange!))
  for (const t of group) {
    tokens.push({
      ...t,
      x: marker.x,
      y: marker.y,
      sight: t === eyes[0],
      darkvision,
      sightRange,
      explored: marker.explored,
    })
  }
  const sight = visibility({ ...b, tokens }, people)
  if (!fog.has(fogCell(b, marker)) && !hexCovered(b, marker)) for (const t of eyes) sight.visible.add(t.id)
  return sight
}

// Repaint only when a light, observer or barrier actually changes. Countdown
// text updates independently of the expensive map pixels.
export function visionKey(b: Board, sight: Sight, includeHistory = true) {
  return JSON.stringify([
    b.vision,
    hexStamp(b.hex),
    b.columns,
    b.gridOrigin,
    b.aspect,
    b.scale,
    b.drawWalls,
    b.walls,
    sight.observers.map(t => [
      t.x,
      t.y,
      t.sightRange,
      t.darkvision,
      includeHistory && b.remember && t.explored,
    ]),
    sight.lamps.map(t => [
      t.x,
      t.y,
      t.flame.bright,
      t.flame.range,
      t.flame.color,
      t.brightness,
      t.arc,
      t.direction,
    ]),
  ])
}

export const flameColors = [
  ['Amber', '#ffa043'],
  ['Candle', '#ffda8a'],
  ['Ember', '#ff6040'],
  ['Frost', '#73caff'],
  ['Faerie', '#9cf4ae'],
  ['Arcane', '#c19afa'],
] as const
export function torchPreset(system: string, scale: number, unit = ''): TokenLight {
  const shadow = system === 'shadow'
  const standard = unit.trim().toLowerCase()
  const step = /^(ft\.?|foot|feet|′|')$/.test(standard)
    ? 5
    : /^(m|meters?|metres?)$/.test(standard)
      ? 1.5
      : scale
  const range = +(step * (shadow ? 6 : 8)).toFixed(3)
  return {
    lit: true,
    color: flameColors[0][1],
    bright: shadow ? range : +(step * 4).toFixed(3),
    range,
    ...(shadow ? { timer: { duration: 3600, remaining: 3600, until: 0 } } : {}),
  }
}

export function setBurning(flame: TokenLight, lit: boolean, now = Date.now()) {
  const clock = flame.timer
  flame.lit = lit
  if (!clock) return
  if (clock.until) clock.remaining = Math.max(0, Math.ceil((clock.until - now) / 1000))
  if (lit && clock.remaining <= 0) clock.remaining = clock.duration
  clock.until = lit ? now + clock.remaining * 1000 : 0
}

export function expireTorches(boards: Board[], now = Date.now()) {
  const expired: string[] = []
  for (const b of boards)
    for (const t of b.tokens) {
      const clock = t.flame?.timer
      if (t.flame && clock?.until && clock.until <= now) {
        clock.remaining = clock.until = 0
        t.flame.lit = false
        expired.push(t.id)
      }
    }
  return expired
}

export type WallTool = Barrier['kind'] | 'room' | 'remove' | 'adjust'
const between = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
})
export function corner(b: Board, p: Point, limit = 0.28) {
  let best: Point | undefined
  for (const wall of b.walls || []) {
    for (const a of [wall.a, wall.b]) {
      const dist = distanceInCells(b, a, p)
      if (dist <= limit) {
        best = a
        limit = dist
      }
    }
  }
  return best
}
const samePoint = (b: Board, p: Point, q: Point) => distanceInCells(b, p, q) < 1e-6
export function joins(b: Board, w: Barrier, p: Point) {
  return samePoint(b, w.a, p) || samePoint(b, w.b, p)
}
export function wallPoint(b: Board, p: Point, snap: boolean): Point {
  const c = b.columns,
    rows = c / b.aspect
  const nearby = corner(b, p, snap ? 0.22 : 0.13)
  if (!snap) return nearby || p
  const { x, y } = b.gridOrigin || { x: 0, y: 0 }
  return (
    nearby || {
      x: clamp((Math.round(p.x * c - x) + x) / c, 0, 1),
      y:
        !b.gridOrigin && p.y * rows > rows - 0.2 ? 1 : clamp((Math.round(p.y * rows - y) + y) / rows, 0, 1),
    }
  )
}
export function draftWalls(b: Board, a: Point, z: Point, tool: WallTool): Barrier[] {
  if (tool === 'remove' || distanceInCells(b, a, z) < 0.036) return []
  if (tool === 'adjust')
    return (b.walls || [])
      .filter(w => joins(b, w, a))
      .map(w => ({
        ...w,
        a: samePoint(b, w.a, a) ? z : w.a,
        b: samePoint(b, w.b, a) ? z : w.b,
      }))
  if (tool !== 'room') return [{ a, b: z, kind: tool }]
  const br = { x: z.x, y: a.y },
    tl = { x: a.x, y: z.y }
  if (distanceInCells(b, a, br) < 0.036 || distanceInCells(b, a, tl) < 0.036) return []
  return [a, br, z, tl].map((p, i) => ({ a: p, b: [br, z, tl, a][i], kind: 'wall' }))
}
function projected(b: Board, { a, b: z }: Barrier, p: Point) {
  const x = z.x - a.x,
    y = (z.y - a.y) / b.aspect
  return ((p.x - a.x) * x + ((p.y - a.y) * y) / b.aspect) / (x * x + y * y || 1)
}
export function clearsBarriers(b: Board, p: Point, size = 1) {
  return !b.walls?.some(w => {
    if (!blocksMovement(w)) return false
    const closest = between(w.a, w.b, clamp(projected(b, w, p), 0, 1))
    return distanceInCells(b, p, closest) < 0.45 * size - 1e-7
  })
}

// Try the center, then successive rings. Placing a new hero on a wall can
// otherwise suppress the first torch before the game has even started.
export function tokenStart(b: Board): Point | undefined {
  const origin = positionOnBoard(b, { x: 0.5, y: 0.5 })
  const columns = b.columns,
    rows = columns / b.aspect
  for (let r = 0; r <= Math.ceil(Math.max(columns, rows) / 2); r++) {
    const width = Math.min(r, Math.ceil(columns)),
      height = Math.min(r, Math.ceil(rows))
    for (let dy = -height; dy <= height; dy++) {
      const y = origin.y + dy / rows
      if (y < 0 || y > 1) continue
      for (let dx = -width; dx <= width; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue
        const x = origin.x + dx / columns
        if (x < 0 || x > 1) continue
        const pt = positionOnBoard(b, { x, y })
        if (
          !b.tokens.some(t => distanceInCells(b, pt, t) < 0.45 * (1 + t.size) - 1e-7) &&
          clearsBarriers(b, pt)
        )
          return pt
      }
    }
  }
}

export function hitWall(b: Board, p: Point, limit = 0.27) {
  let result: Barrier | undefined
  for (const w of b.walls || []) {
    const d = distanceInCells(b, p, between(w.a, w.b, clamp(projected(b, w, p), 0, 1)))
    if (d <= limit) {
      result = w
      limit = d
    }
  }
  return result
}
// A click inserts a one-cell opening aligned to this wall, even on a diagonal.
export function opening(b: Board, w: Barrier, p: Point, kind: 'door' | 'window'): Barrier {
  const length = distanceInCells(b, w.a, w.b)
  const low = clamp(Math.floor(projected(b, w, p) * length + 1e-7) / length, 0, Math.max(0, 1 - 1 / length))
  return { kind, a: between(w.a, w.b, low), b: between(w.a, w.b, Math.min(1, low + 1 / length)) }
}
// When a drag roughly follows an existing wall, project both handles onto
// that line before splitting it. Rounding x and y separately can leave an
// unbroken slanted wall underneath a perfectly visible door.
export function openingSpan(
  b: Board,
  from: Point,
  to: Point,
  kind: 'door' | 'window',
  snap: boolean,
): Barrier | undefined {
  const near = (p: Point) => {
    const hits: { wall: Barrier; distance: number; at: number }[] = []
    for (const wall of b.walls || []) {
      const at = clamp(projected(b, wall, p), 0, 1)
      const distance = distanceInCells(b, p, between(wall.a, wall.b, at))
      if (distance <= 0.27) hits.push({ wall, distance, at })
    }
    return hits.sort((l, r) => l.distance - r.distance)
  }
  const first = near(from)
  if (!first.length) return
  const last = near(to)
  // A wider door can also replace a span previously split into adjoining
  // wall and door pieces. Keep both ends on the finite segments.
  const handle = ({ wall, at }: (typeof first)[number]) => {
    const length = distanceInCells(b, wall.a, wall.b)
    const distance = at * length
    if (distance < 0.13) return wall.a
    if (length - distance < 0.13) return wall.b
    return between(wall.a, wall.b, snap ? clamp(Math.round(distance) / length, 0, 1) : at)
  }
  for (const l of first) {
    const w = l.wall
    const aligned = (p: Point) => distanceInCells(b, p, between(w.a, w.b, projected(b, w, p))) < 1e-6
    for (const r of last) {
      if (w !== r.wall && !(aligned(r.wall.a) && aligned(r.wall.b))) continue
      const a = handle(l),
        z = handle(r)
      if (distanceInCells(b, a, z) < 0.036) return opening(b, w, from, kind)
      return { kind, a, b: z }
    }
  }
}
// Trim overlapped, collinear pieces so placing a door on a wall actually
// creates a passage. Crossing segments on other lines remain untouched.
export function buildWalls(b: Board, lines: Barrier[]) {
  let walls = b.walls || []
  for (const line of lines) {
    const result: Barrier[] = []
    for (const w of walls) {
      const u = projected(b, w, line.a),
        v = projected(b, w, line.b)
      const start = Math.min(u, v),
        end = Math.max(u, v)
      if (
        start >= 1 - 1e-7 ||
        end <= 1e-7 ||
        distanceInCells(b, between(w.a, w.b, u), line.a) > 0.00001 ||
        distanceInCells(b, between(w.a, w.b, v), line.b) > 0.00001
      ) {
        result.push(w)
        continue
      }
      if (start > 1e-7) result.push({ ...w, b: between(w.a, w.b, start) })
      if (end < 1 - 1e-7) result.push({ ...w, a: between(w.a, w.b, end) })
    }
    walls = [...result, line]
  }
  return walls
}
