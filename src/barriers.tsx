import { useLayoutEffect, useRef, useMemo, useState } from 'preact/hooks'
import {
  BrickWall,
  DoorClosed,
  DoorOpen,
  Check,
  LockKeyhole,
  EyeOff,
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
import { back, board, change, checkpoint, open, toast } from './state'
import { quality, steady } from './performance'
import { torchStyle } from './scene-controls'
import { Button, CheckLine, Modal } from './bits'

const wallTools: [WallTool, LucideIcon, string, string][] = [
  ['wall', BrickWall, 'Wall', 'Drag a wall. Right-click or hold a segment to change its type.'],
  ['room', SquareDashed, 'Room', 'Drag a rectangle or tap opposite corners.'],
  ['door', DoorClosed, 'Door', 'Tap a wall for a door. Drag along it to set the width.'],
  ['window', PanelsTopLeft, 'Window', 'Tap a wall or drag to draw. Windows block movement only.'],
  ['adjust', Move, 'Adjust', 'Drag an endpoint to move all the edges joined there.'],
  ['remove', Eraser, 'Remove', 'Tap a barrier to remove it.'],
]
export type DoorFlags = { locked: boolean; secret: boolean }
export function WallPalette({
  tool,
  set,
  snap,
  toggle,
  started,
  door,
  flags,
  finish,
}: {
  tool: WallTool
  set: (tool: WallTool) => void
  snap: boolean
  toggle: () => void
  started: boolean
  door: DoorFlags
  flags: (next: DoorFlags) => void
  finish: () => void
}) {
  const hint = started
    ? 'Choose the other endpoint. Escape cancels.'
    : wallTools.find(x => x[0] === tool)?.[3]
  return (
    <>
      <div class="mode-palette glass" role="group" aria-label="Build walls">
        {wallTools.map(([key, Icon, name, hint]) => (
          <button
            key={key}
            aria-label={name}
            title={name + ' · ' + hint}
            aria-pressed={tool === key}
            onClick={() => set(key)}
          >
            <Icon size={17} />
            <span>{name}</span>
          </button>
        ))}
        <div class="tool-divider" />
        <button
          title="Snap walls to grid"
          aria-label="Snap walls to grid"
          aria-pressed={snap}
          onClick={toggle}
        >
          <Grid3X3 size={17} />
          <span>Snap</span>
        </button>
        <button title="Finish walls" aria-label="Finish walls" onClick={finish}>
          <Check size={17} />
          <span>Done</span>
        </button>
      </div>
      <div class="mode-hint tool-extra glass">
        {tool === 'door' ? (
          <>
            <button
              aria-label="Place locked doors"
              title="Place locked doors"
              aria-pressed={door.locked}
              onClick={() => flags({ ...door, locked: !door.locked })}
            >
              <LockKeyhole size={15} /> Locked
            </button>
            <button
              aria-label="Place secret doors"
              title="Place secret doors"
              aria-pressed={door.secret}
              onClick={() => flags({ ...door, secret: !door.secret })}
            >
              <EyeOff size={15} /> Secret
            </button>
            <small>{started ? hint : 'Tap a wall to add a door or a door to edit it.'}</small>
          </>
        ) : (
          <>
            <strong>Build walls</strong>
            <small>{hint}</small>
          </>
        )}
      </div>
    </>
  )
}

export function editBarrier(w: Barrier) {
  const index = board().walls?.indexOf(w)
  if (index !== undefined && index >= 0) open('barrier', String(index))
}
export function toggleDoor(w: Barrier) {
  if (w.kind !== 'door') return
  if (w.locked || w.secret) return editBarrier(w)
  checkpoint()
  w.open = !w.open
  change()
  toast(w.open ? 'Door opened.' : 'Door closed.')
}
const materials = [
  ['wall', BrickWall, 'Wall', 'Stops movement, light and sight.'],
  ['window', PanelsTopLeft, 'Window', 'Lets light and sight through but stops movement.'],
  ['door', DoorClosed, 'Door', ''],
] as const

export function BarrierEditor({ edge }: { edge: Barrier }) {
  const [kind, choose] = useState(edge.kind)
  const [secret, hide] = useState(!!edge.secret)
  const [locked, lock] = useState(!!edge.locked)
  const [opened, swing] = useState(!!edge.open)
  const selected = materials.find(([key]) => key === kind)!
  function apply() {
    const edges = board().walls
    const index = edges?.indexOf(edge) ?? -1
    if (!edges || index < 0) return back()
    const next: Barrier = { a: edge.a, b: edge.b, kind }
    if (kind === 'door') Object.assign(next, { open: opened && !secret && !locked, locked, secret })
    if (
      kind !== edge.kind ||
      !!next.open !== !!edge.open ||
      !!next.secret !== !!edge.secret ||
      !!next.locked !== !!edge.locked
    ) {
      checkpoint()
      edges[index] = next
      change()
    }
    back()
  }
  return (
    <Modal
      title={selected[2] + ' settings'}
      icon={selected[1]}
      small
      footer={
        <>
          <Button label="Cancel" click={back} />
          <Button label={'Save ' + kind} primary click={apply} />
        </>
      }
    >
      <div class="barrier-choices" role="group" aria-label="Wall type">
        {materials.map(([key, Icon, name]) => (
          <button key={key} class="btn" aria-pressed={key === kind} onClick={() => choose(key)}>
            <Icon size={18} />
            {name}
          </button>
        ))}
      </div>
      {kind !== 'door' ? (
        <p class="hint">{selected[3]}</p>
      ) : (
        <>
          <CheckLine
            label="Secret door"
            value={secret}
            set={v => {
              hide(v)
              if (v) swing(false)
            }}
            hint="Players see a wall. Turn this off to reveal the doorway."
          />
          <CheckLine
            label="Locked door"
            value={locked}
            set={v => {
              lock(v)
              if (v) swing(false)
            }}
            hint="A locked door stays closed until you unlock it here."
          />
          <CheckLine
            label="Open door"
            value={opened}
            disabled={secret || locked}
            set={swing}
            hint={
              secret || locked
                ? 'Reveal and unlock the door before opening it.'
                : 'An open door lets movement, sight and light pass through.'
            }
          />
        </>
      )}
      <small>Applies to this entire segment. Both endpoints stay in place.</small>
    </Modal>
  )
}

export function DoorControls({ b, width, edit }: { b: Board; width: number; edit: boolean }) {
  return (
    <>
      {b.walls
        ?.filter(w => w.kind === 'door')
        .map((door, i) => {
          const Icon = door.secret ? EyeOff : door.locked ? LockKeyhole : door.open ? DoorOpen : DoorClosed
          const label =
            (door.secret ? 'Secret' : door.locked ? 'Locked' : door.open ? 'Close' : 'Open') +
            ' door ' +
            (i + 1)
          const style = {
            left: (door.a.x + door.b.x) * 50 + '%',
            top: (door.a.y + door.b.y) * 50 + '%',
            width: Math.min(Math.max(width * 0.56, 14), 27) + 'px',
          }
          const cls =
            'door-hit ' + (door.secret ? 'secret' : door.locked ? 'locked' : door.open ? 'opened' : '')
          const symbol = <Icon size={15} />
          if (edit)
            return (
              <span key={i} class={cls} aria-hidden="true" style={style}>
                {symbol}
              </span>
            )
          return (
            <button
              key={i}
              class={cls}
              title={label + ' · Right-click for door settings'}
              aria-label={label}
              style={style}
              onPointerDown={e => e.stopPropagation()}
              onClick={() => toggleDoor(door)}
              onContextMenu={e => {
                e.preventDefault()
                e.stopPropagation()
                editBarrier(door)
              }}
            >
              {symbol}
            </button>
          )
        })}
    </>
  )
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
        !!b.lights?.length,
        motion.current || undefined,
      )
      if (edit && !preview && b.walls?.length) paintWalls(ctx, b, b.walls, true)
      if (preview && b.drawWalls && sight.outlines.length) renderer.current!.previewWalls(ctx, b, sight)
    }
    paint()
    if (!art || art.complete || !b.remember || !preview) return
    art.addEventListener('load', paint)
    return () => art.removeEventListener('load', paint)
  }, [stamp, edit, preview, width, height, b.grid, b.gridOpacity, b.image, b.remember, animate, b.fog])
  if (!dynamic(b) && !edit && !(preview && b.drawWalls && b.walls?.length)) return null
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
