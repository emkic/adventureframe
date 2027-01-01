import {
  explorationSize,
  fogRuns,
  type Actor,
  type Board,
  type Barrier,
  type MapLight,
  type Point,
} from './model'
import { paintHexCover, paintHexGrid } from './hex'
import { dynamic, nightRange, partySight, visibility, visionKey, type Sight } from './vision'

type Context = CanvasRenderingContext2D
const night = '#080a10'
function surface(canvas: HTMLCanvasElement, width: number, height: number, clear = true) {
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  if (clear) ctx.clearRect(0, 0, width, height)
  return ctx
}
function grid(ctx: Context, b: Board) {
  const x = b.columns,
    y = x / b.aspect
  ctx.setTransform(ctx.canvas.width / x, 0, 0, ctx.canvas.height / y, 0, 0)
  return { x, y }
}

export function paintGrid(ctx: Context, b: Board) {
  if (b.hex?.active) return paintHexGrid(ctx, b)
  ctx.save()
  const { x, y } = grid(ctx, b)
  ctx.beginPath()
  for (let i = b.gridOrigin?.x || 0; i <= x; i++) {
    ctx.moveTo(i, 0)
    ctx.lineTo(i, y)
  }
  for (let i = b.gridOrigin?.y || 0; i <= y; i++) {
    ctx.moveTo(0, i)
    ctx.lineTo(x, i)
  }
  ctx.lineWidth = 0.038
  ctx.globalAlpha *= (b.gridOpacity ?? 40) / 100
  ctx.strokeStyle = '#100e11bf'
  ctx.stroke()
  ctx.lineWidth = 0.017
  ctx.strokeStyle = '#ffffff'
  ctx.stroke()
  ctx.restore()
}

// Draw in grid units, including for maps with a partial final row.
export function paintWalls(ctx: Context, b: Board, walls: Barrier[], edit = false, draft = false) {
  ctx.save()
  const { x, y } = grid(ctx, b)
  for (const w of walls) {
    const dx = (w.b.x - w.a.x) * x,
      dy = (w.b.y - w.a.y) * y
    const len = Math.hypot(dx, dy)
    if (!len) continue
    ctx.save()
    ctx.translate(w.a.x * x, w.a.y * y)
    ctx.rotate(Math.atan2(dy, dx))
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    const stroke = (color: string, width: number) => {
      ctx.lineWidth = width
      ctx.strokeStyle = color
      ctx.stroke()
    }
    const gold = draft ? '#ffffe0' : '#ffd07c'
    const frame = '#1c1720'
    if (w.kind === 'wall' || (!edit && w.secret)) {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(len, 0)
      stroke('#12111adb', edit ? 0.18 : 0.148)
      stroke(draft ? '#ffffea' : edit ? '#ffda88' : '#c6ac83', edit ? 0.087 : 0.055)
    } else if (w.kind === 'window') {
      ctx.beginPath()
      for (const k of [-0.065, 0.065]) {
        ctx.moveTo(0, k)
        ctx.lineTo(len, k)
      }
      stroke(frame, 0.093)
      stroke('#96e9fc', 0.042)
      ctx.beginPath()
      for (const k of [0, len / 2, len]) {
        ctx.moveTo(k, -0.108)
        ctx.lineTo(k, 0.108)
      }
      stroke(frame, 0.07)
      stroke('#96e9fc', 0.036)
    } else {
      if (w.open) {
        const r = Math.min(0.62, len)
        ctx.beginPath()
        ctx.arc(0, 0, r, 0, Math.PI / 2)
        ctx.moveTo(0, 0)
        ctx.lineTo(len, 0)
        ctx.setLineDash([0.078, 0.069])
        stroke('#102319', 0.076)
        stroke('#a8ffd0', 0.034)
        ctx.setLineDash([])
        ctx.rotate(Math.PI / 2)
      }
      const l = w.open ? Math.min(0.62, len) : len
      ctx.fillStyle = w.open
        ? '#85d8ad'
        : edit && w.secret
          ? '#c8acff'
          : edit && w.locked
            ? '#ff937a'
            : gold
      ctx.beginPath()
      ctx.rect(0.03, -0.081, Math.max(0.02, l - 0.06), 0.162)
      stroke(frame, 0.095)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(l * 0.23, 0)
      ctx.lineTo(l * 0.77, 0)
      stroke('#523e30', 0.04)
      if (w.open) ctx.rotate(-Math.PI / 2)
      for (const k of [0, len]) {
        ctx.beginPath()
        ctx.rect(k - 0.045, -0.13, 0.09, 0.26)
        stroke(frame, 0.058)
        ctx.fill()
      }
    }
    if (edit) {
      for (const k of [0, len]) {
        ctx.beginPath()
        ctx.arc(k, 0, 0.083, 0, Math.PI * 2)
        ctx.fillStyle = frame
        ctx.fill()
        stroke(draft ? 'white' : gold, 0.033)
      }
    }
    ctx.restore()
  }
  ctx.restore()
}

// Extrude each solid edge away from the source. The bisector keeps the outer
// edge beyond the board even for a wall spanning almost 180 degrees. Consistent
// winding unions overlapping shadows, including intersecting walls and corners.
function shadows(ctx: Context, b: Board, origin: Point, walls: Barrier[], radius: number) {
  if (!walls.length) return
  const { x, y } = grid(ctx, b)
  const ox = origin.x * x,
    oy = origin.y * y
  const far = Math.hypot(x, y) * 2
  ctx.beginPath()
  for (const { a, b: z } of walls) {
    let ax = a.x * x - ox,
      ay = a.y * y - oy,
      bx = z.x * x - ox,
      by = z.y * y - oy
    if (
      Math.min(ax, bx) > radius ||
      Math.max(ax, bx) < -radius ||
      Math.min(ay, by) > radius ||
      Math.max(ay, by) < -radius
    )
      continue
    const det = ax * by - ay * bx
    if (Math.abs(det) < 1e-10) continue
    if (det < 0) {
      ;[ax, bx] = [bx, ax]
      ;[ay, by] = [by, ay]
    }
    const al = Math.hypot(ax, ay),
      bl = Math.hypot(bx, by)
    const ux = ax / al,
      uy = ay / al,
      vx = bx / bl,
      vy = by / bl
    const r = far / (Math.hypot(ux + vx, uy + vy) || 1)
    ctx.moveTo(ox + ax, oy + ay)
    ctx.lineTo(ox + bx, oy + by)
    ctx.lineTo(ox + vx * far, oy + vy * far)
    ctx.lineTo(ox + (ux + vx) * r, oy + (uy + vy) * r)
    ctx.lineTo(ox + ux * far, oy + uy * far)
    ctx.closePath()
  }
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = 'black'
  ctx.fill()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
}

// The same compositing pass runs for GM previews, the projector and the
// flattened guest image. Reuse scratch buffers as the party moves.
export class LightingRenderer {
  private view = document.createElement('canvas')
  private mask = document.createElement('canvas')
  private source = document.createElement('canvas')
  private fields: Partial<Record<'torch' | 'glow', { key: string; canvas: HTMLCanvasElement }>> = {}
  constructor(readPixels = false) {
    if (readPixels) {
      this.view.getContext('2d', { willReadFrequently: true })
      this.mask.getContext('2d', { willReadFrequently: true })
      this.source.getContext('2d', { willReadFrequently: true })
    }
  }
  previewWalls(out: Context, b: Board, sight: Sight) {
    // Paint the outline and its center stroke in their normal order before
    // placing the combined result behind the same shadows as the TV map.
    const lines = surface(this.source, out.canvas.width, out.canvas.height)
    paintWalls(lines, b, sight.outlines)
    out.save()
    out.globalCompositeOperation = 'destination-over'
    out.drawImage(this.source, 0, 0)
    out.restore()
  }
  coverage(b: Board, sight: Sight, width: number, height: number, reuse = false) {
    const view = surface(this.view, width, height)
    const mask = surface(this.mask, width, height)
    const single = (
      target: Context,
      p: Point,
      radius = Infinity,
      kind: 'eye' | 'torch' | 'glow' | 'night' = 'eye',
      lamp?: MapLight,
    ) => {
      // Only occlusion needs a temporary layer. On open ground a light
      // can be painted straight onto the shared field.
      const occluded = sight.opaque.length > 0
      const ctx = occluded ? surface(this.source, width, height, false) : target
      const { x, y } = grid(ctx, b)
      const ox = p.x * x,
        oy = p.y * y
      const left = Math.max(0, Math.floor(((ox - radius) * width) / x) - 1)
      const top = Math.max(0, Math.floor(((oy - radius) * height) / y) - 1)
      const w = Math.min(width, Math.ceil(((ox + radius) * width) / x) + 1) - left
      const h = Math.min(height, Math.ceil(((oy + radius) * height) / y) + 1) - top
      if (occluded) {
        // Clip shadows to the same pixel bounds that will be composited.
        // A small lamp on a large board never needs a full-size clear.
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(left, top, w, h)
        ctx.beginPath()
        ctx.rect(left, top, w, h)
        ctx.clip()
        grid(ctx, b)
      }
      if (kind === 'eye') ctx.fillStyle = 'white'
      else {
        const grad = ctx.createRadialGradient(ox, oy, 0, ox, oy, radius)
        if (kind === 'glow') {
          const color = lamp!.flame.color
          grad.addColorStop(0, color + '85')
          grad.addColorStop(0.21, color + '5a')
          grad.addColorStop(0.65, color + '27')
          grad.addColorStop(1, color + '00')
        } else if (kind === 'night') {
          grad.addColorStop(0, '#ffffffd6')
          grad.addColorStop(0.88, '#ffffffae')
          grad.addColorStop(1, '#ffffff72')
        } else {
          const fraction = Math.min(1, lamp!.flame.bright / lamp!.flame.range)
          grad.addColorStop(0, 'white')
          grad.addColorStop(fraction * 0.9, 'white')
          grad.addColorStop((1 + fraction) / 2, '#ffffffc6')
          grad.addColorStop(1, '#ffffff75')
        }
        ctx.fillStyle = grad
      }
      if (radius === Infinity) ctx.fillRect(0, 0, x, y)
      else {
        ctx.beginPath()
        if (lamp && lamp.arc < 360) {
          const start = ((lamp.direction - lamp.arc / 2) * Math.PI) / 180
          ctx.moveTo(ox, oy)
          ctx.arc(ox, oy, radius, start, start + (lamp.arc * Math.PI) / 180)
        } else ctx.arc(ox, oy, radius, 0, Math.PI * 2)
        if (lamp) ctx.globalAlpha = lamp.brightness / 100
        ctx.fill()
        ctx.globalAlpha = 1
      }
      if (!occluded) {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        return
      }
      shadows(ctx, b, p, sight.opaque, radius)
      ctx.restore()
      target.drawImage(this.source, left, top, w, h, left, top, w, h)
    }
    for (const t of sight.observers) {
      single(view, t, (t.sightRange || Infinity) / b.scale)
      if (!sight.opaque.length && !t.sightRange) break
    }
    // Keep the fixed lamps on one reusable layer. Walking with a torch
    // changes the carried sources and the eyes, not the room's lights.
    // Without fixed lamps, individual views can share the entire field.
    const split = !reuse ? sight.lamps.length : sight.carried < sight.lamps.length ? sight.carried : 0
    const shared = sight.lamps.slice(split)
    const key = shared.length
      ? width + 'x' + height + visionKey(b, { ...sight, observers: [], lamps: shared }, false)
      : ''
    if (!key) this.fields = {}
    const lamps = (kind: 'torch' | 'glow') => {
      for (let i = 0; i < split; i++) {
        const t = sight.lamps[i]
        single(mask, t, t.flame.range / b.scale, kind, t)
      }
      if (!key) return
      const field = (this.fields[kind] ??= { key: '', canvas: document.createElement('canvas') })
      if (field.key !== key) {
        const target = surface(field.canvas, width, height)
        for (const t of shared) single(target, t, t.flame.range / b.scale, kind, t)
        field.key = key
      }
      mask.drawImage(field.canvas, 0, 0)
    }
    const dark = b.vision === 'dark'
    if (dark) {
      lamps('torch')
      mask.globalCompositeOperation = 'destination-in'
      mask.drawImage(this.view, 0, 0)
      mask.globalCompositeOperation = 'source-over'
      for (const t of sight.observers) if (t.darkvision) single(mask, t, nightRange(t) / b.scale, 'night')
    }
    return { lamps, mask, dark, visible: dark ? mask : view }
  }
  render(
    output: HTMLCanvasElement,
    b: Board,
    sight: Sight,
    width: number,
    height: number,
    gm: boolean,
    art?: HTMLImageElement | null,
    reuse = false,
    motion?: HTMLCanvasElement,
  ) {
    const out = surface(output, width, height)
    if (!dynamic(b)) return out
    const { lamps, mask, dark, visible } = this.coverage(b, sight, width, height, reuse)
    out.fillStyle = gm ? '#070b16a6' : night
    out.fillRect(0, 0, width, height)
    if (!gm && b.remember) paintMemory(out, b, sight, art)
    out.globalCompositeOperation = 'destination-out'
    out.drawImage(visible.canvas, 0, 0)
    out.globalCompositeOperation = 'source-over'
    if (sight.lamps.length) {
      mask.clearRect(0, 0, width, height)
      lamps('glow')
      mask.globalCompositeOperation = 'destination-in'
      mask.drawImage(this.view, 0, 0)
      out.globalAlpha = dark ? 1 : 0.34
      out.drawImage(this.mask, 0, 0)
      // Cache a small texture containing just the permitted, coloured light.
      // Changing its opacity on the client never moves a shadow boundary.
      if (motion) {
        const ratio = Math.min(1, 560 / Math.max(width, height))
        const glow = surface(motion, Math.round(width * ratio), Math.round(height * ratio))
        glow.globalAlpha = out.globalAlpha
        glow.drawImage(this.mask, 0, 0, motion.width, motion.height)
        const cell = motion.width / b.columns
        const row = (motion.height * b.aspect) / b.columns
        for (const r of fogRuns(b.fog, b))
          glow.clearRect(
            Math.floor(r.x * cell) - 1,
            Math.floor(r.y * row) - 1,
            Math.ceil(r.length * cell) + 3,
            Math.ceil(row) + 3,
          )
        paintHexCover(glow, b, 'erase')
      }
      out.globalAlpha = 1
    }
    return out
  }
}

function decodeTrail(s: string | undefined, length: number) {
  if (!s) return new Uint8Array(length)
  const binary = atob(s)
  const result = new Uint8Array(length)
  for (let i = 0; i < length; i++) result[i] = binary.charCodeAt(i)
  return result
}
function encodeTrail(bits: Uint8Array) {
  let output = ''
  for (let i = 0; i < bits.length; i += 4096) output += String.fromCharCode(...bits.subarray(i, i + 4096))
  return btoa(output)
}

let archive: LightingRenderer | undefined
const remembered = new WeakMap<object, string>()
// Only committed positions leave footprints. Each observer stores a compact
// binary mask in its own token, never the source artwork, monsters or GM ink.
export function recordExploration(b: Board, actors: Actor[], sharedMarker = false) {
  if (!b.remember || !dynamic(b)) return
  const marker = sharedMarker && b.tracking === 'party' && b.partyMarker
  const sight = marker ? partySight(b, actors) : visibility(b, actors)
  if (!sight.observers.length) return
  const { width, height, bytes } = explorationSize(b.aspect)
  const fog = b.fog.join('|')
  let runs: ReturnType<typeof fogRuns> | undefined
  archive ??= new LightingRenderer(true)
  for (const t of sight.observers) {
    const owner = marker || t
    const solo = { ...sight, observers: [t] }
    const key = visionKey(b, solo, false) + fog
    if (owner.explored && remembered.get(owner) === key) continue
    runs ??= fogRuns(b.fog, b)
    const { visible } = archive.coverage(b, solo, width, height, true)
    const w = width / b.columns,
      h = (height * b.aspect) / b.columns
    for (const r of runs)
      visible.clearRect(
        Math.floor(r.x * w),
        Math.floor(r.y * h),
        Math.ceil(r.length * w) + 1,
        Math.ceil(h) + 1,
      )
    paintHexCover(visible, b, 'erase')
    const pixels = visible.getImageData(0, 0, width, height).data
    const bits = decodeTrail(owner.explored, bytes)
    let dirty = false
    // Leave a narrow margin around the edge of sight. Upscaling a tiny
    // remembered mask must never light pixels just beyond a closed door.
    for (let j = width + 1; j < (height - 1) * width - 1; j++) {
      const at = j * 4 + 3
      if (
        !(bits[j >> 3] & (1 << (j % 8))) &&
        pixels[at] >= 96 &&
        pixels[at - 4] >= 96 &&
        pixels[at + 4] >= 96 &&
        pixels[at - width * 4] >= 96 &&
        pixels[at + width * 4] >= 96
      ) {
        bits[j >> 3] |= 1 << (j % 8)
        dirty = true
      }
    }
    if (dirty || !owner.explored) owner.explored = encodeTrail(bits)
    remembered.set(owner, key)
  }
}

function paintMemory(out: Context, b: Board, sight: Sight, art?: HTMLImageElement | null) {
  if (!sight.observers.some(t => t.explored)) return
  const { width, height, bytes } = explorationSize(b.aspect)
  const combined = new Uint8Array(bytes)
  for (const t of sight.observers) {
    if (!t.explored) continue
    const bits = decodeTrail(t.explored, bytes)
    for (let i = 0; i < bytes; i++) combined[i] |= bits[i]
  }
  const c = document.createElement('canvas')
  const ctx = surface(c, width, height)
  const pixels = ctx.createImageData(width, height)
  for (let i = 0; i < width * height; i++)
    if (combined[i >> 3] & (1 << (i % 8))) pixels.data[i * 4 + 3] = 255
  ctx.putImageData(pixels, 0, 0)
  ctx.globalCompositeOperation = 'source-in'
  if (art?.complete && art.naturalWidth) ctx.drawImage(art, 0, 0, width, height)
  else {
    ctx.fillStyle = b.image === 'paper' ? '#d7b482' : '#565b66'
    ctx.fillRect(0, 0, width, height)
  }
  ctx.globalCompositeOperation = 'source-atop'
  if (b.grid) paintGrid(ctx, b)
  ctx.fillStyle = '#5a729240'
  ctx.fillRect(0, 0, width, height)
  out.save()
  out.globalAlpha = 0.32
  out.drawImage(c, 0, 0, out.canvas.width, out.canvas.height)
  out.restore()
}
