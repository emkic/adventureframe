import {
  hexAt,
  hexCenter,
  hexCoordinates,
  hexLocal,
  hexWorld,
  hexAngle,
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
  angle?: number
  stretch?: number
  scale: number
  unit: string
  shade: number
  base: Cover
  cells: Record<string, Cover>
  route: string[]
  record?: boolean
  pin?: string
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
  base: 'hidden',
  record: false,
  cells: {},
  route: [],
})
export const hasHexCover = (h?: HexTravel) => !!h && (h.base !== 'clear' || !!Object.keys(h.cells).length)
// Bound the number of interactive tiles, including on tall maps. A square map
// can have close to 200 spacings across, a 1:6 portrait still supports 80.
export const maxHexColumns = (aspect: number, stretch = 1) =>
  Math.min(200, Math.floor(Math.sqrt(38400 * aspect * stretch)))
export const sameHexGrid = (a: HexTravel | undefined, b: HexTravel | undefined) =>
  a?.columns === b?.columns &&
  a?.orientation === b?.orientation &&
  a?.dx === b?.dx &&
  a?.dy === b?.dy &&
  (a?.stretch ?? 1) === (b?.stretch ?? 1) &&
  (a?.angle ?? 0) === (b?.angle ?? 0)
export const hexStamp = (h?: HexTravel) =>
  h && [h.active, h.columns, h.orientation, h.dx, h.dy, h.angle, h.stretch, h.base, h.cells, h.shade]
export function validHex(h: HexTravel, aspect = 1.5) {
  const address = (v: string) => typeof v === 'string' && /^-?\d{1,3},-?\d{1,3}$/.test(v)
  const cover = (v: Cover) => ['clear', 'hidden', 'opaque', 'dim'].includes(v)
  return (
    !!h &&
    typeof h.active === 'boolean' &&
    ['pointy', 'flat'].includes(h.orientation) &&
    Number.isFinite(h.columns) &&
    h.columns >= 2 &&
    (h.angle === undefined || (Number.isFinite(h.angle) && Math.abs(h.angle) <= 30)) &&
    (h.stretch === undefined || (Number.isFinite(h.stretch) && h.stretch >= 0.65 && h.stretch <= 1.55)) &&
    h.columns <= maxHexColumns(aspect, h.stretch) &&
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
    (h.record === undefined || typeof h.record === 'boolean') &&
    (h.pin === undefined || (h.record === false && (h.pin === '' || address(h.pin)))) &&
    Array.isArray(h.route) &&
    h.route.length <= 2000 &&
    h.route.every(address)
  )
}
export type HexBrush = Cover | 'cycle'
export const cycleCover = (was: Cover): Cover =>
  was === 'dim' ? 'opaque' : was === 'opaque' ? 'clear' : 'dim'
export function markHexes(h: HexTravel, keys: Iterable<string>, brush: HexBrush): HexTravel {
  const cells = { ...h.cells }
  let dirty = false
  for (const key of keys) {
    const previous = h.cells[key] ?? h.base
    const value = brush === 'cycle' ? cycleCover(previous) : brush
    if (value === previous) continue
    dirty = true
    if (value === h.base) delete cells[key]
    else cells[key] = value
  }
  return dirty ? { ...h, cells } : h
}
export function strokeCells(board: Board, from: Point, to: Point, out: Set<string>) {
  const steps = Math.max(
    1,
    Math.ceil(
      ((3 * board.hex!.columns) / Math.min(1, board.hex!.stretch ?? 1)) *
        Math.hypot(to.x - from.x, (to.y - from.y) / board.aspect),
    ),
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
  const h = b.hex!
  const { x, y } = hexCoordinates(h, t)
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
function tiles(
  b: Board,
  visit: (tile: Tile) => void,
  viewport?: { x0: number; y0: number; x1: number; y1: number },
) {
  const h = b.hex!,
    flat = h.orientation === 'flat'
  // Inverse-project the image corners. Cropped, tilted maps can start well
  // before row zero, and the dark cover must reach all four corners.
  const { x0, y0, x1, y1 } = viewport ?? { x0: 0, y0: 0, x1: 1, y1: 1 }
  const box = [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x0, y: y1 },
    { x: x1, y: y1 },
  ].map(p => hexLocal(b, p))
  const across = box.map(p => (flat ? p.y - h.dy : p.x - h.dx))
  const along = box.map(p => (flat ? p.x - h.dx : p.y - h.dy))
  const left = Math.min(...across) - 2,
    right = Math.max(...across) + 2
  const top = Math.floor(Math.min(...along) / hexPitch) - 2,
    bottom = Math.ceil(Math.max(...along) / hexPitch) + 2
  for (let r = top; r <= bottom; r++)
    for (let q = Math.floor(left - r / 2); q <= right - r / 2; q++) visit({ q, r })
}
type PreviewGrid = { x: number; y: number; width: number; ink: string; density: number }
function hexTransform(ctx: CanvasRenderingContext2D, b: Board, preview?: PreviewGrid) {
  const w = (preview?.width ?? ctx.canvas.width) / b.hex!.columns,
    h = preview ? w : (ctx.canvas.height * b.aspect) / b.hex!.columns
  ctx.setTransform(w, 0, 0, h, preview?.x ?? 0, preview?.y ?? 0)
  ctx.rotate(hexAngle(b.hex!))
  ctx.scale(1, b.hex!.stretch ?? 1)
  ctx.lineJoin = 'round'
  return Math.min(w, h) * Math.min(1, b.hex!.stretch ?? 1)
}
export function paintHexGrid(
  ctx: CanvasRenderingContext2D,
  b: Board,
  opacity = b.gridOpacity ?? 40,
  preview?: PreviewGrid,
) {
  if (!opacity) return
  ctx.save()
  const px = hexTransform(ctx, b, preview) / (preview?.density ?? 1)
  const grid = new Path2D()
  // At high zoom only build paths for the visible part of the print.
  const visible = preview && {
    x0: Math.max(0, -preview.x / preview.width),
    y0: Math.max(0, (-preview.y * b.aspect) / preview.width),
    x1: Math.min(1, (ctx.canvas.width - preview.x) / preview.width),
    y1: Math.min(1, ((ctx.canvas.height - preview.y) * b.aspect) / preview.width),
  }
  tiles(b, t => edge(grid, b, t, false), visible)
  ctx.lineWidth = preview ? 3 / px : 0.065
  ctx.globalAlpha *= opacity / 100
  ctx.strokeStyle = '#100e11c9'
  ctx.stroke(grid)
  ctx.strokeStyle = preview?.ink ?? '#fff'
  ctx.lineWidth = preview ? 1.35 / px : 0.032
  ctx.stroke(grid)
  ctx.restore()
}
export function paintHexCover(ctx: CanvasRenderingContext2D, b: Board, mode: 'player' | 'gm' | 'erase') {
  const h = b.hex
  if (!h || !hasHexCover(h)) return
  const outlines = mode === 'gm' && b.grid && b.gridOpacity !== 0
  if (h.base === 'hidden' && !Object.keys(h.cells).length) {
    ctx.save()
    ctx.resetTransform()
    ctx.globalAlpha = 1
    if (mode === 'erase') ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = '#090a0e'
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    if (outlines) {
      hexTransform(ctx, b)
      const grid = new Path2D()
      tiles(b, t => edge(grid, b, t, false))
      ctx.lineWidth = 0.025
      ctx.strokeStyle = '#daa963'
      ctx.stroke(grid)
    }
    ctx.restore()
    return
  }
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
    if (outlines) {
      ctx.strokeStyle = '#daa963'
      ctx.stroke(paths.hidden)
    }
  }
  ctx.restore()
}

export function hexOutline(b: Board, p: Point) {
  const h = b.hex!,
    flat = h.orientation === 'flat',
    center = hexCoordinates(h, hexAt(b, p))
  return corners
    .map(c => {
      const v = hexWorld(h, center.x + (flat ? c.y : c.x), center.y + (flat ? c.x : c.y))
      return v.x + ',' + v.y
    })
    .join(' ')
}
