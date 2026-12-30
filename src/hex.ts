import {
  hexAt,
  hexCenter,
  hexId,
  hexDistance,
  readHex,
  hexPitch,
  hexRadius,
  steps,
} from '../server/hex.mjs'
import type { Board, Point } from './model'

export type Cover = 'clear' | 'hidden' | 'opaque' | 'dim'
export type HexTravel = {
  active: boolean
  orientation: 'pointy' | 'flat'
  columns: number
  dx: number
  dy: number
  scale: number
  unit: string
  shade: number
  base: Cover
  cells: Record<string, Cover>
  route: string[]
}
export const defaultHex = (b: Board): HexTravel => ({
  active: true,
  orientation: 'pointy',
  columns: Math.min(80, Math.max(4, b.columns)),
  dx: 0,
  dy: 0,
  scale: 6,
  unit: 'mi',
  shade: 60,
  base: 'clear',
  cells: {},
  route: [],
})
export const hasHexCover = (h?: HexTravel) => !!h && (h.base !== 'clear' || !!Object.keys(h.cells).length)
export const sameHexGrid = (a: HexTravel | undefined, b: HexTravel | undefined) =>
  a?.columns === b?.columns && a?.orientation === b?.orientation && a?.dx === b?.dx && a?.dy === b?.dy
export const hexStamp = (h?: HexTravel) =>
  h && [h.active, h.columns, h.orientation, h.dx, h.dy, h.base, h.cells, h.shade]
export function validHex(h: HexTravel) {
  const address = (v: string) => typeof v === 'string' && /^-?\d{1,3},-?\d{1,3}$/.test(v)
  const cover = (v: Cover) => ['clear', 'hidden', 'opaque', 'dim'].includes(v)
  return (
    !!h &&
    typeof h.active === 'boolean' &&
    ['pointy', 'flat'].includes(h.orientation) &&
    Number.isFinite(h.columns) &&
    h.columns >= 4 &&
    h.columns <= 80 &&
    [h.dx, h.dy].every(x => Number.isFinite(x) && Math.abs(x) <= 1) &&
    Number.isFinite(h.scale) &&
    h.scale >= 0.1 &&
    h.scale <= 1000 &&
    typeof h.unit === 'string' &&
    h.unit.length <= 12 &&
    !!h.unit.trim() &&
    Number.isInteger(h.shade) &&
    h.shade >= 5 &&
    h.shade <= 95 &&
    cover(h.base) &&
    h.cells &&
    typeof h.cells === 'object' &&
    !Array.isArray(h.cells) &&
    Object.keys(h.cells).length <= 48000 &&
    Object.entries(h.cells).every(([key, v]) => address(key) && cover(v)) &&
    Array.isArray(h.route) &&
    h.route.length <= 2000 &&
    h.route.every(address)
  )
}
export function markHexes(h: HexTravel, keys: Iterable<string>, value: Cover): HexTravel {
  const cells = { ...h.cells }
  for (const key of keys) {
    if (value === h.base) delete cells[key]
    else cells[key] = value
  }
  return { ...h, cells }
}
export function strokeCells(board: Board, from: Point, to: Point, out: Set<string>) {
  const steps = Math.max(
    1,
    Math.ceil(3 * board.hex!.columns * Math.hypot(to.x - from.x, (to.y - from.y) / board.aspect)),
  )
  for (let i = 0; i <= steps; i++)
    out.add(
      hexId(
        hexAt(board, {
          x: from.x + ((to.x - from.x) * i) / steps,
          y: from.y + ((to.y - from.y) * i) / steps,
        }),
      ),
    )
}
export function journeyLength(keys: string[]) {
  let n = 0
  for (let i = 1; i < keys.length; i++) n += hexDistance(readHex(keys[i - 1]), readHex(keys[i]))
  return n
}
export const journeyLabel = (n: number, h: HexTravel) =>
  n + (n === 1 ? ' hex' : ' hexes') + ' · ' + +(n * h.scale).toFixed(2) + ' ' + h.unit
export function hexArrow(b: Board, p: Point, dx: number, dy: number) {
  const cell = hexAt(b, p),
    center = hexCenter(b, cell)
  let next = center,
    best = -Infinity
  for (const [q, r] of steps) {
    const other = hexCenter(b, { q: cell.q + q, r: cell.r + r })
    // Break ties consistently so reversing an arrow returns to the starting hex.
    const score =
      (dx + dy * 0.01) * (other.x - center.x) + ((dy + dx * 0.01) * (other.y - center.y)) / b.aspect
    if (score > best) {
      best = score
      next = other
    }
  }
  return next
}

// Batch equal cover into paths instead of creating one DOM node per hex.
// Paths use grid units. Painting the same path into a player's map export
// prevents the original terrain from ever reaching that player's browser.
type Tile = { q: number; r: number }
const corners = Array.from({ length: 6 }, (_, i) => {
  const angle = ((i + 0.5) * Math.PI) / 3
  return { x: Math.cos(angle) * hexRadius, y: Math.sin(angle) * hexRadius }
})
function edge(path: Path2D, b: Board, t: Tile, full = true) {
  const h = b.hex!,
    p = hexCenter(b, t)
  const x = p.x * h.columns,
    y = (p.y * h.columns) / b.aspect
  const flat = h.orientation === 'flat'
  for (let i = 0; i < (full ? 6 : 4); i++) {
    const c = corners[i]
    const u = x + (flat ? c.y : c.x),
      v = y + (flat ? c.x : c.y)
    if (i === 0) path.moveTo(u, v)
    else path.lineTo(u, v)
  }
  if (full) path.closePath()
}
function tiles(b: Board, visit: (tile: Tile) => void) {
  const h = b.hex!,
    flat = h.orientation === 'flat'
  const across = flat ? h.columns / b.aspect : h.columns
  const along = flat ? h.columns : h.columns / b.aspect
  for (let r = -3; r <= Math.ceil(along / hexPitch) + 2; r++)
    for (let q = -Math.ceil(r / 2) - 3; q <= Math.ceil(across - r / 2) + 2; q++) visit({ q, r })
}
function hexTransform(ctx: CanvasRenderingContext2D, b: Board) {
  const w = ctx.canvas.width / b.hex!.columns,
    h = (ctx.canvas.height * b.aspect) / b.hex!.columns
  ctx.setTransform(w, 0, 0, h, 0, 0)
  ctx.lineJoin = 'round'
  return Math.min(w, h)
}
export function paintHexGrid(ctx: CanvasRenderingContext2D, b: Board, opacity = b.gridOpacity ?? 40) {
  ctx.save()
  hexTransform(ctx, b)
  const grid = new Path2D()
  tiles(b, t => edge(grid, b, t, false))
  ctx.lineWidth = 0.065
  ctx.globalAlpha *= opacity / 100
  ctx.strokeStyle = '#100e11c9'
  ctx.stroke(grid)
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 0.032
  ctx.stroke(grid)
  ctx.restore()
}
export function paintHexCover(ctx: CanvasRenderingContext2D, b: Board, mode: 'player' | 'gm' | 'erase') {
  const h = b.hex
  if (!h || !hasHexCover(h)) return
  const paths = { hidden: new Path2D(), opaque: new Path2D(), dim: new Path2D() }
  const add = (tile: Tile) => {
    const v = h.cells[hexId(tile)] ?? h.base
    if (v !== 'clear') edge(paths[v], b, tile)
  }
  if (h.base === 'clear') for (const key of Object.keys(h.cells)) add(readHex(key))
  else tiles(b, add)
  ctx.save()
  const px = hexTransform(ctx, b)
  ctx.globalAlpha = 1
  if (mode === 'erase') ctx.globalCompositeOperation = 'destination-out'
  else {
    ctx.fillStyle = '#090a0e'
    ctx.globalAlpha = h.shade / 100
    ctx.fill(paths.dim)
    ctx.globalAlpha = 1
  }
  for (const kind of ['hidden', 'opaque'] as const) {
    ctx.fillStyle = ctx.strokeStyle = kind === 'hidden' ? '#090a0e' : '#334352'
    ctx.lineWidth = Math.max(0.012, 2.6 / px)
    ctx.stroke(paths[kind])
    ctx.fill(paths[kind])
  }
  if (mode !== 'erase') {
    ctx.lineWidth = 0.025
    ctx.strokeStyle = '#a2b5c6aa'
    ctx.stroke(paths.opaque)
    if (mode === 'gm') {
      ctx.strokeStyle = '#daa963'
      ctx.stroke(paths.hidden)
    }
  }
  ctx.restore()
}

export function hexOutline(b: Board, p: Point) {
  const h = b.hex!,
    flat = h.orientation === 'flat',
    center = hexCenter(b, hexAt(b, p))
  return corners
    .map(
      c =>
        center.x * h.columns +
        (flat ? c.y : c.x) +
        ',' +
        ((center.y * h.columns) / b.aspect + (flat ? c.x : c.y)),
    )
    .join(' ')
}
