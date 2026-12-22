import { useLayoutEffect, useRef, useMemo } from 'preact/hooks'
import {
  BrickWall,
  DoorClosed,
  Eraser,
  Grid3X3,
  Move,
  PanelsTopLeft,
  SquareDashed,
  type LucideIcon,
} from 'lucide-preact'
import type { Barrier, Board, Point } from './model'
import { LightingRenderer, paintWalls } from './lighting'
import { dynamic, visionKey, type Sight, type WallTool } from './vision'
import { change, checkpoint, toast } from './state'
import { quality, steady } from './performance'
import { torchStyle } from './scene-controls'
import { IconBtn } from './bits'

const wallTools: [WallTool, LucideIcon, string, string][] = [
  ['wall', BrickWall, 'Wall', 'Drag a line or tap two endpoints.'],
  ['room', SquareDashed, 'Room', 'Drag a rectangle or tap opposite corners.'],
  ['door', DoorClosed, 'Door', 'Tap a wall for a door. Drag along it to set the width.'],
  ['window', PanelsTopLeft, 'Window', 'Tap a wall or drag to draw. Windows block movement only.'],
  ['adjust', Move, 'Adjust', 'Drag an endpoint to move all the edges joined there.'],
  ['remove', Eraser, 'Remove', 'Tap a barrier to remove it.'],
]
export function WallPalette({
  tool,
  set,
  snap,
  toggle,
  started,
}: {
  tool: WallTool
  set: (tool: WallTool) => void
  snap: boolean
  toggle: () => void
  started: boolean
}) {
  return (
    <div class="wall-controls">
      <small>
        {started ? 'Choose the other endpoint. Escape cancels.' : wallTools.find(x => x[0] === tool)?.[3]}
      </small>
      <div class="tool-extra glass wall-palette">
        {wallTools.map(([key, Icon, name]) => (
          <button
            type="button"
            aria-label={name}
            title={name}
            aria-pressed={tool === key}
            class={tool === key ? 'selected' : ''}
            onClick={() => set(key)}
          >
            <Icon size={16} />
            <span>{name}</span>
          </button>
        ))}
        <span class="vline" />
        <IconBtn label="Snap walls to grid" pressed={snap} active={snap} icon={Grid3X3} onClick={toggle} />
      </div>
    </div>
  )
}

export function toggleDoor(w: Barrier) {
  checkpoint()
  w.open = !w.open
  change()
  toast(w.open ? 'Door opened.' : 'Door closed.')
}
export function Barriers({
  b,
  sight,
  edit,
  preview,
  w,
}: {
  b: Board
  sight: Sight
  edit: boolean
  preview: boolean
  w: number
}) {
  const element = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<LightingRenderer | null>(null)
  const stamp = useMemo(() => visionKey(b, sight), [b, sight])
  const motion = useRef<HTMLCanvasElement>(null)
  const animate = !!(
    dynamic(b) &&
    b.flicker?.enabled &&
    b.flicker.intensity &&
    sight.lamps.length &&
    !steady()
  )
  // Bucket resolution changes, so scrolling does not allocate one texture for
  // every wheel event. Drawing a draft uses a separate light SVG overlay.
  const longest = Math.min(quality().map, Math.max(960, Math.ceil(Math.max(w, w / b.aspect) / 320) * 320))
  const width = Math.round(longest * Math.min(1, b.aspect))
  const height = Math.round(width / b.aspect)
  useLayoutEffect(() => {
    const canvas = element.current
    if (!canvas) return
    renderer.current ??= new LightingRenderer()
    const art = canvas.parentElement?.querySelector<HTMLImageElement>('.battle-art')
    const paint = () => {
      const ctx = renderer.current!.render(
        canvas,
        b,
        sight,
        width,
        height,
        !preview,
        art,
        false,
        motion.current || undefined,
      )
      if (!preview && b.walls?.length) paintWalls(ctx, b, b.walls, edit)
      // Player outlines belong behind the opaque fog.
      if (preview && b.drawWalls !== false && b.walls?.length) {
        ctx.save()
        ctx.globalCompositeOperation = 'destination-over'
        paintWalls(ctx, b, b.walls)
        ctx.restore()
      }
    }
    paint()
    if (!art || art.complete || !b.remember || !preview) return
    art.addEventListener('load', paint)
    return () => art.removeEventListener('load', paint)
  }, [stamp, edit, preview, width, height, b.grid, b.gridOpacity, b.image, b.remember, animate, b.fog])
  if (!dynamic(b) && !b.walls?.length && !edit) return null
  return (
    <>
      <canvas ref={element} class="light-layer" aria-hidden="true" />
      {animate && (
        <canvas
          ref={motion}
          class="light-layer flicker-layer"
          style={torchStyle(b.flicker!)}
          aria-hidden="true"
        />
      )}
    </>
  )
}

export function Construction({
  b,
  start,
  draft,
  blocked,
}: {
  b: Board
  start: Point | null
  draft: Barrier[]
  blocked: { from: Point; to: Point } | null
}) {
  const c = b.columns,
    r = c / b.aspect
  const coord = (p: Point) => ({ cx: p.x * c, cy: p.y * r })
  if (!draft.length && !start && !blocked) return null
  return (
    <svg class="wall-draft" viewBox={'0 0 ' + c + ' ' + r} preserveAspectRatio="none" aria-hidden="true">
      {draft.map(({ a, b: z }) => (
        <g>
          <line
            x1={a.x * c}
            y1={a.y * r}
            x2={z.x * c}
            y2={z.y * r}
            stroke="#181317"
            stroke-width=".19"
            stroke-linecap="round"
          />
          <line
            x1={a.x * c}
            y1={a.y * r}
            x2={z.x * c}
            y2={z.y * r}
            stroke="#ffdd8d"
            stroke-width=".09"
            stroke-dasharray=".22 .12"
            stroke-linecap="round"
          />
          {[a, z].map(p => (
            <circle {...coord(p)} r=".089" fill="#171415" stroke="#ffffdd" stroke-width=".04" />
          ))}
        </g>
      ))}
      {start && !draft.length && (
        <circle {...coord(start)} r=".12" fill="#171415" stroke="#ffcf75" stroke-width=".047" />
      )}
      {blocked && (
        <g stroke="#ff8c7d" stroke-width=".06">
          <line
            x1={blocked.from.x * c}
            y1={blocked.from.y * r}
            x2={blocked.to.x * c}
            y2={blocked.to.y * r}
            stroke-dasharray=".2 .1"
          />
          <circle {...coord(blocked.to)} r=".37" fill="#4a152591" />
          <path
            transform={'translate(' + blocked.to.x * c + ' ' + blocked.to.y * r + ')'}
            d="M-.26 -.26L.26 .26"
          />
        </g>
      )}
    </svg>
  )
}
