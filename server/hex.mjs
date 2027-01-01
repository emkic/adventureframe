// Axial coordinates in units of the distance between neighboring centers.
// Flat-topped maps use the same lattice transposed, including the hit test.
export const hexRadius = 1 / Math.sqrt(3)
export const hexPitch = Math.sqrt(3) / 2
export const steps = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
]

// Rotation and non-uniform printing are applied in image-pixel space, not
// normalized map coordinates. Use the same inverse for the relay and the GM.
export const hexAngle = h => ((h.angle || 0) * Math.PI) / 180
export function hexLocal(board, p) {
  const h = board.hex
  const x = p.x * h.columns,
    y = (p.y * h.columns) / board.aspect
  if (!h.angle) return { x, y: y / (h.stretch || 1) }
  const angle = hexAngle(h),
    c = Math.cos(angle),
    s = Math.sin(angle)
  return { x: x * c + y * s, y: (y * c - x * s) / (h.stretch || 1) }
}

export function hexWorld(h, x, y) {
  const height = y * (h.stretch || 1)
  if (!h.angle) return { x, y: height }
  const angle = hexAngle(h),
    c = Math.cos(angle),
    s = Math.sin(angle)
  return { x: x * c - height * s, y: x * s + height * c }
}

export function hexAt(board, p) {
  const h = board.hex
  const local = hexLocal(board, p)
  const x = local.x - h.dx
  const y = local.y - h.dy
  const flat = h.orientation === 'flat'
  const r = ((flat ? x : y) - hexRadius) / hexPitch
  const q = (flat ? y : x) - 0.5 - r / 2
  // Round all three cube coordinates, then repair the largest error.
  let a = Math.round(q),
    b = Math.round(r)
  const c = Math.round(-q - r)
  const da = Math.abs(q - a),
    db = Math.abs(r - b),
    dc = Math.abs(-q - r - c)
  if (da > db && da > dc) a = -b - c
  else if (db > dc) b = -a - c
  return { q: a, r: b }
}

export const hexId = ({ q, r }) => q + ',' + r
export function readHex(key) {
  const [q, r] = key.split(',').map(Number)
  return { q, r }
}
export function hexCoordinates(h, cell) {
  const a = cell.q + cell.r / 2 + 0.5,
    b = cell.r * hexPitch + hexRadius
  const flat = h.orientation === 'flat'
  return { x: (flat ? b : a) + h.dx, y: (flat ? a : b) + h.dy }
}
export function hexCenter(board, cell) {
  const h = board.hex
  const p = hexCoordinates(h, cell)
  const v = hexWorld(h, p.x, p.y)
  return { x: v.x / h.columns, y: (v.y * board.aspect) / h.columns }
}
export function hexDistance(a, b) {
  const x = a.q - b.q,
    y = a.r - b.r
  return Math.max(Math.abs(x), Math.abs(y), Math.abs(x + y))
}
export function hexCovered(board, p) {
  const h = board.hex
  if (!h) return false
  const value = h.cells[hexId(hexAt(board, p))] ?? h.base
  return value === 'hidden' || value === 'opaque'
}
// Respect the edge of the artwork. A partial hex can be painted even if it
// cannot contain the full token. Oversized tokens can always stay centered.
export function hexSnap(board, p, size = 1) {
  const half = Math.min(0.5, size / (2 * board.columns)),
    rise = Math.min(0.5, (size * board.aspect) / (2 * board.columns))
  const x = Math.max(half, Math.min(1 - half, p.x)),
    y = Math.max(rise, Math.min(1 - rise, p.y))
  const cell = hexAt(board, { x, y })
  let best = { x, y },
    score = Infinity
  for (const [dq, dr] of [[0, 0], ...steps]) {
    const center = hexCenter(board, { q: cell.q + dq, r: cell.r + dr })
    if (
      center.x < half - 1e-9 ||
      center.x > 1 - half + 1e-9 ||
      center.y < rise - 1e-9 ||
      center.y > 1 - rise + 1e-9
    )
      continue
    const distance = (center.x - x) ** 2 + ((center.y - y) / board.aspect) ** 2
    if (distance < score) {
      best = center
      score = distance
    }
  }
  return best
}
