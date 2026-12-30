import { hexSnap } from './hex.mjs'
// Grid math shared by the GM, the room relay and local play. Map positions are
// stored as fractions so barriers remain registered with a resized image.
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
const epsilon = 1e-9
// gridOrigin is the first grid intersection on the image, in fractions of
// one cell. Include the clipped cells before it in the integer fog address.
export function gridBounds(board) {
  const x = board.gridOrigin?.x ? board.gridOrigin.x - 1 : 0
  const y = board.gridOrigin?.y ? board.gridOrigin.y - 1 : 0
  // A traced line on the far edge can round a fraction of a pixel past it.
  // Keep the existing cell addresses for maps made before alignment.
  const tolerance = board.gridOrigin ? epsilon : 0
  return {
    x,
    y,
    cols: Math.ceil(board.columns - x - tolerance),
    rows: Math.ceil(board.columns / board.aspect - y - tolerance),
  }
}
export function fogCell(board, p) {
  const { x, y, cols, rows } = gridBounds(board)
  const col = clamp(Math.floor(p.x * board.columns - x), 0, cols - 1)
  const row = clamp(Math.floor((p.y * board.columns) / board.aspect - y), 0, rows - 1)
  return col + ',' + row
}
export function positionOnBoard(board, p, size = 1) {
  if (board.hex?.active && board.snap) return hexSnap(board, p, size)
  const rows = board.columns / board.aspect
  const axis = (n, count, origin = 0) => {
    if (board.snap && board.gridOrigin && count >= size + origin) {
      const first = origin + size / 2
      const last = Math.floor(count - size - origin + epsilon)
      return (first + clamp(Math.round(n * count - first), 0, last)) / count
    }
    return clamp(
      board.snap ? (Math.round(n * count - size / 2 - origin) + size / 2 + origin) / count : n,
      Math.min(0.5, size / count / 2),
      Math.max(0.5, 1 - size / count / 2),
    )
  }
  return { x: axis(p.x, board.columns, board.gridOrigin?.x), y: axis(p.y, rows, board.gridOrigin?.y) }
}
export const blocksMovement = wall => !(wall.kind === 'door' && wall.open && !wall.locked && !wall.secret)
export const blocksSight = wall => wall.kind !== 'window' && blocksMovement(wall)
const cross = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)

// Includes grazing an endpoint. Intersections at the observer itself are
// ignored so a token placed directly on a new wall can leave either side.
export function crosses(p, q, a, b) {
  const u = cross(a, b, p),
    v = cross(a, b, q)
  if (Math.abs(u - v) < epsilon) return false
  const t = u / (u - v)
  if (t <= epsilon || t > 1 + epsilon) return false
  const s = cross(p, q, a) / (v - u)
  return s >= -epsilon && s <= 1 + epsilon
}

function distanceSquared(p, a, b) {
  const x = b.x - a.x,
    y = b.y - a.y
  const fraction = clamp(((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1), 0, 1)
  return (p.x - a.x - x * fraction) ** 2 + (p.y - a.y - y * fraction) ** 2
}

// Sweep the full token disk from origin to destination. Endpoint-only tests
// allow long drags through a wall or large tokens through one-square doors.
export function movementBlocked(board, token, target, barriers = board.walls) {
  if (!barriers?.length || (token.x === target.x && token.y === target.y)) return false
  const cell = p => ({ x: p.x * board.columns, y: (p.y * board.columns) / board.aspect })
  const p = cell(token),
    q = cell(target)
  const radiusSquared = (0.45 * token.size) ** 2
  for (const wall of barriers) {
    if (!blocksMovement(wall)) continue
    const a = cell(wall.a),
      b = cell(wall.b)
    if (crosses(p, q, a, b)) return true
    const from = distanceSquared(p, a, b)
    const to = distanceSquared(q, a, b)
    // A GM can draw a wall through an existing token. Let it move away
    // without allowing a crossing or a closer approach.
    const clearance = Math.min(radiusSquared, from)
    if (Math.min(to, distanceSquared(a, p, q), distanceSquared(b, p, q)) < clearance - epsilon) return true
  }
  return false
}
