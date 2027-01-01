import { hexAt, hexCenter, hexCoordinates, hexId, hexLocal, hexSnap, readHex } from '../server/hex.mjs'
import type { Board, Point } from './model'
import { maxHexColumns, type HexTravel, type Cover } from './hex'

// Pick a nearby axial coordinate for the anchor so the stored phase stays
// small even if the GM measures in the far corner of a large map.
export function anchorHex(h: HexTravel, aspect: number, anchor: Point): HexTravel {
  const hex = { ...h, dx: 0, dy: 0 }
  const frame = { hex, aspect }
  const p = hexLocal(frame, anchor)
  const cell = hexCoordinates(hex, hexAt(frame, anchor))
  return { ...hex, dx: p.x - cell.x, dy: p.y - cell.y }
}

// Adjacent centers in a regular grid lie along one of six axes (including
// both orientations). A longer straight run uses the same vectors. Ignore
// accidental hand tilt unless matching a deliberately rotated print.
export function traceHex(
  h: HexTravel,
  aspect: number,
  from: Point,
  to: Point,
  steps: number,
  tilt = false,
): HexTravel | null {
  if (!Number.isInteger(steps) || steps < 1 || steps > 999) return null
  const dx = to.x - from.x,
    dy = (to.y - from.y) / aspect
  const radians = Math.atan2(dy, dx)
  const axis = Math.round((radians * 6) / Math.PI)
  const skew = radians - (axis * Math.PI) / 6
  const spacing = (Math.hypot(dx, dy) * (tilt ? 1 : Math.cos(skew))) / steps
  const columns = 1 / spacing,
    max = maxHexColumns(aspect)
  if (!Number.isFinite(columns) || columns < 2 - 1e-7 || columns > max + 1e-7) return null
  return anchorHex(
    {
      ...h,
      columns: Math.max(2, Math.min(max, columns)),
      orientation: axis % 2 === 0 ? 'pointy' : 'flat',
      angle: tilt ? (skew * 180) / Math.PI : 0,
      stretch: 1,
    },
    aspect,
    from,
  )
}

// On a new lattice preserve the physical location of each saved stop by
// finding its nearest in-bounds center. Hex cover belongs to the GM and can
// be reprojected separately or replaced with full darkness for privacy.
export function realignHex(b: Board, next: HexTravel, carry: boolean): HexTravel {
  const old = b.hex
  if (!old) return next
  const after = { ...b, hex: next }
  const translate = (id: string, keepInside: boolean) => {
    const p = hexCenter(b, readHex(id))
    return hexId(hexAt(after, keepInside ? hexSnap(after, p, 0) : p))
  }
  const result: HexTravel = { ...next, cells: {}, route: next.route.map(k => translate(k, true)) }
  if (next.pin) result.pin = translate(next.pin, true)
  if (!carry) return { ...result, base: 'hidden' }
  // When multiple overrides collapse into one cell, keep the darker one.
  const severity: Record<Cover, number> = { clear: 0, dim: 1, opaque: 2, hidden: 3 }
  for (const [id, cover] of Object.entries(old.cells)) {
    const key = translate(id, false)
    const existing = result.cells[key]
    if (!existing || severity[cover] > severity[existing]) result.cells[key] = cover
  }
  return result
}
