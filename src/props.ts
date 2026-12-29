import { clamp, fogged, uid, type Board, type MapAsset, type Point } from './model'
import type { Sight } from './vision'

export const atlas = 'art/props.webp'
export const props = [
  ['Treasure chest', 1.5],
  ['Wooden crate', 1.25],
  ['Ale barrel', 1.15],
  ['Map table', 3],
  ['Campfire', 2],
  ['Oak tree', 4],
  ['Mossy rocks', 2.5],
  ['Bedroll', 2],
  ['Stone pillar', 1.5],
  ['Trapdoor', 1.5],
  ['Bear trap', 1.1],
  ['Woven rug', 3.5],
] as const
export const assetLimit = 300
export const propIndex = (src: string) => props.findIndex((_, i) => src === 'prop:' + i)
export function makeAsset(src: string, name: string, width: number, aspect = 1, hidden = false): MapAsset {
  return {
    id: uid(),
    src,
    name: name.trim().slice(0, 90) || 'Artwork',
    width,
    aspect,
    x: 0.5,
    y: 0.5,
    angle: 0,
    opacity: 100,
    hidden,
    locked: false,
  }
}
export function assetPosition(b: Board, p: Point, free: boolean): Point {
  const align = (x: number, count: number, origin = 0) => {
    if (free || !b.snap || count < 1) return clamp(x, 0, 1)
    const cell =
      clamp(Math.floor(x * count - origin), origin ? -1 : 0, Math.ceil(count - origin) - 1) + origin
    return (Math.max(0, cell) + Math.min(cell + 1, count)) / (count * 2)
  }
  return { x: align(p.x, b.columns, b.gridOrigin?.x), y: align(p.y, b.columns / b.aspect, b.gridOrigin?.y) }
}
export function permittedAssets(b: Board, sight: Sight) {
  return (b.assets || []).filter(a => !a.hidden && !fogged(b, a) && sight.canSee(a))
}
// Reuse small images across simultaneous player renders. LRU eviction limits
// decoded pixel memory. Replacing an upload also changes the cache identity.
type Decoded = { source: string; ready: Promise<HTMLImageElement>; pixels: number }
const recent = new Map<string, Decoded>()
let pixelCount = 0
function decodeAsset(key: string, source: string) {
  const existing = recent.get(key)
  if (existing) {
    recent.delete(key)
    if (existing.source === source) {
      recent.set(key, existing)
      return existing.ready
    }
    pixelCount -= existing.pixels
  }
  const im = new Image()
  im.src = source
  const entry: Decoded = {
    source,
    pixels: 0,
    ready: im.decode().then(
      () => {
        if (recent.get(key) === entry) {
          entry.pixels = im.naturalWidth * im.naturalHeight
          pixelCount += entry.pixels
          while (recent.size > 12 || pixelCount > 4 * 1024 * 1024) {
            const oldest = recent.keys().next().value!
            pixelCount -= recent.get(oldest)!.pixels
            recent.delete(oldest)
          }
        }
        return im
      },
      e => {
        if (recent.get(key) === entry) recent.delete(key)
        throw e
      },
    ),
  }
  recent.set(key, entry)
  return entry.ready
}
// Only the GM ever sees filenames and object coordinates. The separate
// player maps receive pixels clipped by the same fog and wall masks as ink.
export async function paintAssets(ctx: CanvasRenderingContext2D, b: Board, src: (key: string) => string) {
  for (const a of b.assets || []) {
    if (a.hidden) continue
    const i = propIndex(a.src)
    const key = i < 0 ? a.src : atlas
    const im = await decodeAsset(key, src(key))
    const width = (a.width * ctx.canvas.width) / b.columns,
      height = width / a.aspect
    const sx = im.naturalWidth / (i < 0 ? 1 : 4),
      sy = im.naturalHeight / (i < 0 ? 1 : 3)
    ctx.save()
    ctx.translate(a.x * ctx.canvas.width, a.y * ctx.canvas.height)
    ctx.rotate((a.angle * Math.PI) / 180)
    if (a.flip) ctx.scale(-1, 1)
    ctx.globalAlpha = a.opacity / 100
    ctx.drawImage(
      im,
      i < 0 ? 0 : (i % 4) * sx,
      i < 0 ? 0 : Math.floor(i / 4) * sy,
      sx,
      sy,
      -width / 2,
      -height / 2,
      width,
      height,
    )
    ctx.restore()
  }
}
