import { type Grid, type Point } from './model'

// A decorative border need not be an integral number of squares. Keep the
// artwork intact and describe the pitch and phase in image coordinates.
const fraction = (v: number) => {
  const n = v - Math.floor(v)
  return n < 1e-8 || n > 1 - 1e-8 ? 0 : n
}

export function alignedGrid(width: number, aspect: number, pitch: number, first: Point): Grid {
  const count = width / pitch
  return {
    aspect,
    columns: Math.abs(Math.round(count) - count) < 1e-9 ? Math.round(count) : count,
    gridOrigin: { x: fraction(first.x / pitch), y: fraction(first.y / pitch) },
  }
}

export function traceGrid(aspect: number, start: Point, end: Point): Grid | null {
  const w = Math.abs(start.x - end.x)
  const h = Math.abs(start.y - end.y) / aspect
  if (Math.min(w, h) < 0.8 * Math.max(w, h) || !w || !h) return null
  const pitch = (w + h) / 6
  const grid = alignedGrid(1, aspect, pitch, {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y) / aspect,
  })
  return grid.columns >= 4 && grid.columns <= 80 ? grid : null
}
