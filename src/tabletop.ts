import { withCampfire } from './camp'
import {
  activeScene,
  clamp,
  phase,
  type Actor,
  type Campaign,
  type TableSettings,
  type Zone,
  type Board,
  type Point,
  type DisplaySettings,
  type CardSettings,
} from './model'
import { dynamic, partySight, visibility, type Sight } from './vision'

export type ScreenReport = {
  width: number
  height: number
  viewportWidth: number
  viewportHeight: number
  full: boolean
  boardWidth?: number
  boardHeight?: number
  mapWidth?: number
  guidePx: number
}

export const tableDefaults = (): TableSettings => ({
  actualSize: false,
  diagonal: 55,
  cellMM: 25.4,
  areas: false,
  reserve: false,
  zones: [],
  cardScale: 100,
  ribbon: true,
})
export const cardDefaults: CardSettings = {
  layout: 'auto',
  hp: true,
  conditions: true,
  turns: true,
  next: true,
  timers: true,
  resources: false,
}
export function cardResource(system: string, a: Actor) {
  if (system === 'shadow') return a.luck ? 'Luck ready' : 'No luck'
  if (system === '5e') {
    const total = a.slots.reduce((sum, n) => sum + n, 0)
    const used = a.spent.reduce((sum, n) => sum + n, 0)
    if (total) return total - used + '/' + total + ' slots'
  }
}

// Use the public order only. No GM names or hidden initiative positions
// should be inferred from the next-turn badge.
export function nextSeat(c: Campaign, order: string[]) {
  const index = order.indexOf(c.active)
  if (index < 0) return ''
  for (let step = 1; step < order.length; step++) {
    const id = order[(index + step) % order.length]
    if (!c.skipDown || c.actors.some(a => a.id === id && a.hp > 0)) return id
  }
  return ''
}

// The full panel is the physical reference, independent of the size of the
// map, browser chrome, initiative strip and unused margins. Fullscreen uses
// viewport CSS pixels, which also compensates for non-default browser zoom.
export function pixelsPerInch(display: ScreenReport, diagonal: number) {
  return Math.hypot(display.width, display.height) / diagonal
}
export function physicalCell(table: TableSettings, display: ScreenReport) {
  return table.actualSize ? (pixelsPerInch(display, table.diagonal) * table.cellMM) / 25.4 : 0
}
export function calibratedDiagonal(display: ScreenReport, measuredMM: number) {
  return display.guidePx > 0 && measuredMM > 0
    ? (Math.hypot(display.width, display.height) * measuredMM) / (25.4 * display.guidePx)
    : NaN
}
export type Seating = 'Around' | 'Across' | 'One side'
export function seats(ids: string[], layout: Seating): Zone[] {
  const people = ids.slice(0, 16)
  const n = people.length
  const groups: Zone['angle'][] =
    layout === 'One side' || n === 1 ? [0] : layout === 'Across' || n < 3 ? [0, 180] : [0, 180, 90, 270]
  // Longer edges can fit roughly twice as many seats as short edges.
  const counts = [0, 0, 0, 0]
  for (let i = 0; i < n; i++) {
    const edge = groups.length < 4 ? i % groups.length : [0, 1, 2, 3, 0, 1][i % 6]
    counts[edge]++
  }
  let i = 0
  const out: Zone[] = []
  for (const edge of [0, 2, 1, 3]) {
    const count = counts[edge]
    for (let j = 0; j < count; j++) {
      const v = (j + 0.5) / count
      const angle = groups[edge]
      const p =
        angle === 0
          ? { x: v, y: 0.933 }
          : angle === 180
            ? { x: 1 - v, y: 0.067 }
            : angle === 90
              ? { x: 0.045, y: v }
              : { x: 0.955, y: 1 - v }
      out.push({ id: people[i++], angle, ...p })
    }
  }
  return out
}
export function rotateZone(z: Zone, delta = 90) {
  return { ...z, angle: ((z.angle + delta + 360) % 360) as Zone['angle'] }
}
// Keep the whole card within the display even at its corners.
export function zoneStyle(z: Zone, width: number, height: number) {
  const vertical = z.angle % 180 !== 0
  const x = (vertical ? height : width) / 2 + 4,
    y = (vertical ? width : height) / 2 + 4
  return {
    left: 'clamp(' + x + 'px,' + clamp(z.x, 0, 1) * 100 + '%, calc(100% - ' + x + 'px))',
    top: 'clamp(' + y + 'px,' + clamp(z.y, 0, 1) * 100 + '%, calc(100% - ' + y + 'px))',
    width: width + 'px',
    height: height + 'px',
    transform: 'translate(-50%,-50%) rotate(' + z.angle + 'deg)',
  }
}

export function edgeZone(z: Zone): Zone {
  const delta = z.angle === 0 ? { y: 1 } : z.angle === 180 ? { y: 0 } : z.angle === 90 ? { x: 0 } : { x: 1 }
  return { ...z, ...delta }
}
export function occupiedEdges(t: TableSettings) {
  const sides = new Set(t.areas && t.reserve ? t.zones.map(z => z.angle) : [])
  return { top: sides.has(180), right: sides.has(270), bottom: sides.has(0), left: sides.has(90) }
}

// Use the exact same visibility decisions for camera follow, seats and printed
// placement numbers. A slot in initiative is never proof that a piece is public.
export function publicRoster(b: Board, actors: Actor[], sight: Sight | null) {
  const tokens = new Map(b.tokens.map(t => [t.id, t]))
  return actors.filter(a => {
    const token = tokens.get(a.id)
    if (a.hidden || token?.hidden) return false
    if (!sight) return true
    return token ? sight.visible.has(a.id) : !(dynamic(b) && a.kind === 'Enemy')
  })
}
export function publicOrder(c: Campaign, seen: Actor[]) {
  if (!c.display.initiative || phase(c) === 'idle') return []
  const ids = new Set(seen.filter(a => c.display.enemyOrder || a.kind !== 'Enemy').map(a => a.id))
  return c.order.filter(id => ids.has(id))
}

// Freeze the current framing, including space that would otherwise disappear
// at the end of a turn. Only campaign units are saved, never device pixels.
export function lockTable(c: Campaign) {
  const s = activeScene(c),
    d = c.display
  const b = withCampfire(c, s.board),
    t = d.table ?? tableDefaults()
  const seen = publicRoster(b, c.actors, d.minis ? partySight(b, c.actors) : visibility(b, c.actors))
  const order = publicOrder(c, seen)
  if (d.follow && !d.minis && order.includes(c.active)) {
    const focus = b.tokens.find(token => token.id === c.active)
    if (focus) s.tvCenter = { x: focus.x, y: focus.y }
  }
  d.follow = false
  const visible = new Set(seen.filter(a => a.kind !== 'Enemy').map(a => a.id))
  const seats = d.minis ? t.zones : t.zones.filter(z => visible.has(z.id))
  d.tableLock = {
    ribbon: t.ribbon && d.initiative && (d.minis || order.length > 0),
    edges: occupiedEdges({ ...t, zones: seats }),
    cardScale: t.cardScale,
  }
}

export type PlacementGuide = Point & { number: number; size: number }
export type Reposition = {
  step: 'lift' | 'move' | 'place'
  center?: Point
  pieces: (PlacementGuide & { id: string })[]
}

export function placementPieces(c: Campaign) {
  const b = withCampfire(c, activeScene(c).board)
  const single = c.display.minis && b.tracking === 'party' && b.partyMarker
  const sight = single ? partySight(b, c.actors) : visibility(b, c.actors)
  const seats = c.display.table?.zones || []
  const ids = new Set([...seats.map(z => z.id), ...b.tokens.map(t => t.id)])
  const tokens = new Map(b.tokens.map(t => [t.id, t]))
  const pieces: Reposition['pieces'] = []
  if (single && sight.observers.length)
    pieces.push({ id: '', number: 1, x: single.x, y: single.y, size: 1 })
  for (const id of ids) {
    const t = tokens.get(id)
    if (single && c.actors.find(a => a.id === id)?.kind !== 'Enemy') continue
    if (t && sight.visible.has(id))
      pieces.push({ id, x: t.x, y: t.y, size: t.size, number: pieces.length + 1 })
  }
  return pieces
}
export function placementGuides(
  session: Reposition,
  seen: Set<string>,
  markerVisible: boolean,
): PlacementGuide[] {
  return session.pieces
    .filter(t => (t.id ? seen.has(t.id) : markerVisible))
    .map(({ x, y, number, size }) => ({ x, y, number, size }))
}

// Camera coordinates are fractions of the map, independent of either screen's
// resolution, grid calibration and local browser zoom.
export function viewportOnMap(
  b: Board,
  d: DisplaySettings,
  monitor: ScreenReport | null,
  center: Point = { x: 0.5, y: 0.5 },
) {
  const width = monitor?.boardWidth || 0,
    height = monitor?.boardHeight || 0
  const actual = monitor && d.table?.actualSize ? b.columns * physicalCell(d.table, monitor) : 0
  const mapWidth =
    (d.tableLock && monitor?.mapWidth) || actual || (Math.min(width, height * b.aspect) * d.zoom) / 100
  const w = mapWidth ? width / mapWidth : 0,
    h = mapWidth ? (height * b.aspect) / mapWidth : 0
  const sign = d.rotate ? -1 : 1
  return { w, h, x: center.x - (d.offset.x / 100) * sign * w, y: center.y - (d.offset.y / 100) * sign * h }
}
export function dragCenter(
  start: Point,
  dx: number,
  dy: number,
  width: number,
  height: number,
  rotated = false,
): Point {
  const direction = rotated ? -1 : 1
  return {
    x: clamp(start.x - (direction * dx) / Math.max(1, width), 0, 1),
    y: clamp(start.y - (direction * dy) / Math.max(1, height), 0, 1),
  }
}
