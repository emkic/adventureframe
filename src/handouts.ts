import { clamp } from './model'

// The first item still lives in the original display fields. This keeps a
// single handout lightweight and gives older readers the first item.
export type Handout = { image: string; caption: string; body: string }
export type HandoutBox = { x: number; y: number; w: number; h: number; z: number }
export type HandoutLayout = { mode: 'auto' | 'row' | 'stack' } | { mode: 'custom'; boxes: HandoutBox[] }
export type HandoutSet = { others: Handout[]; layout: HandoutLayout }
export type HandoutDisplay = Handout & { handouts?: HandoutSet }
export const maxHandouts = 8
export const minHandoutSide = 0.08
export const autoLayout: HandoutLayout = { mode: 'auto' }

// Select public fields explicitly. Never publish a journal ID, a file name,
// the GM's source selection or extra properties from an imported backup.
export function content({ image, caption, body }: Handout): Handout {
  return { image, caption, body }
}
export function displayedItems(d: HandoutDisplay): Handout[] {
  return d.image || d.body ? [content(d), ...(d.handouts?.others.map(content) ?? [])] : []
}
export function readLayout(input: unknown, count: number): HandoutLayout | null {
  if (!Number.isInteger(count) || count < 1 || count > maxHandouts || !input || typeof input !== 'object')
    return null
  const { mode, boxes } = input as { mode: unknown; boxes: unknown }
  if (mode === 'auto' || mode === 'row' || mode === 'stack') return { mode }
  if (mode !== 'custom' || !Array.isArray(boxes) || boxes.length !== count) return null
  const clean: HandoutBox[] = []
  for (const box of boxes) {
    if (!box || typeof box !== 'object') return null
    const { x, y, w, h, z } = box
    if (
      ![x, y, w, h, z].every(Number.isFinite) ||
      x < 0 ||
      y < 0 ||
      w < minHandoutSide ||
      h < minHandoutSide ||
      x + w > 1 + 1e-8 ||
      y + h > 1 + 1e-8 ||
      !Number.isInteger(z) ||
      z < 0 ||
      z >= count ||
      clean.some(b => b.z === z)
    )
      return null
    clean.push({ x, y, w, h, z })
  }
  return { mode, boxes: clean }
}
export function storeHandouts(d: HandoutDisplay, items: Handout[], layout: HandoutLayout = autoLayout) {
  if (items.length > maxHandouts) throw Error('Too many handouts.')
  const first = items[0] || { image: '', caption: '', body: '' }
  Object.assign(d, content(first))
  if (items.length > 1 || (items.length && layout.mode === 'custom'))
    d.handouts = { others: items.slice(1).map(content), layout }
  else delete d.handouts
}

// Fractions of the available display, independent of browser zoom and the
// map camera. Reflow automatic layouts when a player turns their device.
export function handoutBoxes(n: number, layout: HandoutLayout, aspect: number): HandoutBox[] {
  if (!n) return []
  if (layout.mode === 'custom' && layout.boxes.length === n) return layout.boxes
  if (n === 1) return [{ x: 0, y: 0, w: 1, h: 1, z: 0 }]
  const landscape = aspect >= 1
  const columns =
    layout.mode === 'row'
      ? n
      : layout.mode === 'stack'
        ? 1
        : n === 2
          ? landscape
            ? 2
            : 1
          : landscape
            ? n <= 4
              ? 2
              : Math.ceil(n / 2)
            : n <= 3
              ? 1
              : 2
  const rows = Math.ceil(n / columns)
  const dx = 0.018 / Math.max(1, aspect),
    dy = 0.018 * Math.min(1, aspect)
  const w = (1 - (columns + 1) * dx) / columns,
    h = (1 - (rows + 1) * dy) / rows
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / columns)
    const used = Math.min(columns, n - row * columns)
    const pad = ((columns - used) * (w + dx)) / 2
    return { x: pad + dx + (i % columns) * (w + dx), y: dy + row * (h + dy), w, h, z: i }
  })
}

export function adjustHandout(
  boxes: HandoutBox[],
  index: number,
  resize: boolean,
  dx: number,
  dy: number,
): HandoutLayout {
  const start = boxes[index]
  // Avoid a subpixel overshoot at the right and bottom edges.
  const change = resize
    ? {
        w: clamp(start.w + dx, minHandoutSide, Math.max(minHandoutSide, 1 - start.x)),
        h: clamp(start.h + dy, minHandoutSide, Math.max(minHandoutSide, 1 - start.y)),
      }
    : {
        x: clamp(start.x + dx, 0, 1 - start.w),
        y: clamp(start.y + dy, 0, 1 - start.h),
      }
  return {
    mode: 'custom',
    boxes: boxes.map((b, i) =>
      i === index ? { ...start, ...change, z: boxes.length - 1 } : b.z > start.z ? { ...b, z: b.z - 1 } : b,
    ),
  }
}

// Preserve manual edits when changing the selection. Look for an unoccupied
// corner, then place a new item on top where it can be dragged immediately.
export function addToLayout(layout: HandoutLayout): HandoutLayout {
  if (layout.mode !== 'custom') return layout
  const boxes = layout.boxes
  const candidates = [0.03, 0.31, 0.59].flatMap(x =>
    [0.03, 0.26, 0.49].map(y => ({ x, y, w: 0.38, h: 0.48, z: boxes.length })),
  )
  const free = candidates.find(p =>
    boxes.every(b => b.x + b.w <= p.x || b.x >= p.x + p.w || b.y + b.h <= p.y || b.y >= p.y + p.h),
  )
  return { mode: 'custom', boxes: [...boxes, free || candidates[(boxes.length + 3) % candidates.length]] }
}
export function removeFromLayout(layout: HandoutLayout, index: number): HandoutLayout {
  if (layout.mode !== 'custom') return layout
  const z = layout.boxes[index].z
  const boxes = layout.boxes.filter((_, i) => i !== index).map(b => (b.z > z ? { ...b, z: b.z - 1 } : b))
  return boxes.length ? { mode: 'custom', boxes } : autoLayout
}
