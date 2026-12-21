import type { ComponentChildren } from 'preact'
import { useMemo, useRef, useState, useEffect } from 'preact/hooks'
import { movementBlocked } from '../server/geometry.mjs'
import {
  buildWalls,
  clearsBarriers,
  corner,
  joins,
  draftWalls,
  distanceInCells,
  dynamic,
  hitWall,
  isLit,
  opening,
  openingSpan,
  visibility,
  wallPoint,
  type WallTool,
} from './vision'
import { AssetLayer, PlacementBar, commitAsset, editAsset } from './assets'
import { assetPosition } from './props'
import { GridOpacity, torchStyle } from './scene-controls'
import { steady } from './performance'
import { AddVault, preview } from './lights'
import { Barriers, Construction, WallPalette, toggleDoor } from './barriers'
import {
  BrickWall,
  Check,
  CloudFog,
  Eye,
  EyeOff,
  Flame,
  X,
  Eraser,
  Grid3X3,
  Hand,
  Ghost,
  MapPin,
  Package,
  MapPlus,
  Minus,
  Pencil,
  Plus,
  Redo2,
  Ruler,
  Scan,
  Settings2,
  Trash2,
  Undo2,
  UserPlus,
  UsersRound,
  type LucideIcon,
} from 'lucide-preact'
import {
  clamp,
  activeTurn,
  coveredGrid,
  remapFog,
  fogRuns,
  fogCell,
  fogged,
  maps,
  makeScene,
  positionOnBoard,
  type Actor,
  type Barrier,
  type Board,
  type Path,
  type Point,
  type Token,
  type MapAsset,
} from './model'
import {
  addMapToken,
  back,
  board,
  change,
  checkpoint,
  chooseScene,
  confirm,
  game,
  history,
  imageSrc,
  net,
  open,
  placeOnMap,
  refresh,
  scene,
  toast,
  toggleToken,
  ui,
  undo,
  upload,
} from './state'
import { Button, CheckLine, Field, FileBtn, IconBtn, Modal, Num, Section, TorchTime, useSize } from './bits'

type Tool = 'move' | 'draw' | 'erase' | 'measure' | 'hide' | 'reveal' | 'ping' | 'walls' | 'place' | 'asset'
const tools: [Tool, LucideIcon, string][] = [
  ['move', Hand, 'Move tokens and pan'],
  ['measure', Ruler, 'Measure distance'],
  ['draw', Pencil, 'Draw'],
  ['erase', Eraser, 'Erase a drawing'],
  ['hide', CloudFog, 'Fog of war'],
  ['ping', MapPin, 'Ping the map'],
]
const colors = ['#efc076', '#e67372', '#68cacf', '#74dc9a', '#fbfcff']
export type Pin = Point & { at: number; label: string }
export const pins = { current: null as Pin | null, send: (_p: Pin) => {} }
let pingTimer = 0
const toolTips: Record<string, string> = {
  'Move tokens and pan': 'Drag a piece, pan empty space or open a door.',
  'Measure distance': 'Drag between two points on the map.',
  Draw: 'Choose a color and draw freehand.',
  'Erase a drawing': 'Touch a stroke to erase it.',
  'Fog of war': 'Cover or reveal the map, one area at a time.',
  'Ping the map': 'Click to signal a location. Shift-click works with any tool.',
  Walls: 'Draw rooms and barriers. Add doors or windows.',
  Lighting: 'Set visibility, torch ranges, timers and flicker.',
  'Map assets': 'Place props and artwork, reveal secrets or edit layers.',
  'Manage tokens': 'Place, reposition or remove characters.',
  'GM free move': 'Ignore walls and grid snapping for GM moves.',
  'Preview player sight': 'Check party sight or select one character.',
  'Toggle grid': 'Show or hide grid lines. Snapping stays the same.',
  'Map settings': 'Grid opacity, snapping, distance and background.',
  'Undo map change': 'Ctrl or Cmd + Z',
  'Redo map change': 'Ctrl or Cmd + Shift + Z',
}
// Keep hover and keyboard feedback local to the toolbar, without
// recalculating map geometry when the pointer crosses a button.
function MapTools({ children }: { children: ComponentChildren }) {
  const [hint, show] = useState<{ name: string; top: number } | null>(null)
  function explain(target: EventTarget | null, keyboard = false) {
    const button = target instanceof Element ? target.closest('button') : null
    const name = button?.getAttribute('aria-label')
    if (!button || !name || (keyboard && !button.matches(':focus-visible'))) return show(null)
    const group = button.parentElement?.parentElement
    if (!group) return
    const box = button.getBoundingClientRect(),
      bounds = group.getBoundingClientRect()
    show({ name, top: clamp(box.top - bounds.top + box.height / 2, 35, Math.max(35, bounds.height - 35)) })
  }
  return (
    <>
      <div
        class="map-tools glass"
        role="toolbar"
        aria-orientation="vertical"
        aria-label="Map tools"
        onPointerOver={e => {
          if (e.pointerType !== 'touch') explain(e.target)
        }}
        onPointerLeave={() => show(null)}
        onFocusIn={e => explain(e.target, true)}
        onFocusOut={() => show(null)}
        onScroll={() => show(null)}
        onClick={() => show(null)}
        onKeyDown={e => {
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
          const buttons = Array.from(
            e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
          )
          const i = buttons.indexOf(e.target as HTMLButtonElement)
          if (i < 0) return
          e.stopPropagation()
          e.preventDefault()
          const n = buttons.length
          buttons[
            e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (i + n + (e.key === 'ArrowDown' ? 1 : -1)) % n
          ].focus()
        }}
      >
        {children}
      </div>
      {hint && (
        <div aria-hidden="true" class="tool-tip" style={{ top: hint.top + 'px' }}>
          <strong>{hint.name}</strong>
          <small>{toolTips[hint.name]}</small>
        </div>
      )}
    </>
  )
}
export function ping(p: Point, label: string, send = true) {
  const pin = { x: p.x, y: p.y, label, at: Date.now() }
  pins.current = pin
  clearTimeout(pingTimer)
  pingTimer = window.setTimeout(() => {
    pins.current = null
    refresh()
  }, 2700)
  if (send) pins.send(pin)
  refresh()
}
type Figure = Pick<Actor, 'id' | 'name' | 'kind' | 'portrait' | 'hidden' | 'conditions'>
type MapProps = {
  b: Board
  people: Figure[]
  turn: string
  mode: 'gm' | 'screen' | 'player'
  src: (key: string) => string
  controlled?: string
  move?: (id: string, p: Point) => void
  mark?: (p: Point) => void
  pin?: Pin | null
  scale?: number
  margins?: { top: string; bottom: string; left: string; right: string }
  cellPx?: number
  glow?: string
  center?: Point
  offset?: Point
  calibrate?: boolean
  rotate?: boolean
  follow?: boolean
}
function drawCoords(p: Point, columns: number, rows: number) {
  return p.x * columns + ',' + p.y * rows
}
const pointsDistance = (a: Point, b: Point, cols: number, rows: number) =>
  Math.hypot((a.x - b.x) * cols, (a.y - b.y) * rows)
export function fogAll(fill: boolean) {
  checkpoint()
  const b = board()
  b.fog = fill ? coveredGrid(b) : []
  change()
}
function toggleFreedom() {
  ui.ignoreWalls = !ui.ignoreWalls
  toast(
    ui.ignoreWalls ? 'GM free move on. Walls and snapping are bypassed.' : 'GM movement follows the map.',
  )
}
function tokenTarget(b: Board, p: Point, size: number, free: boolean) {
  return positionOnBoard(free ? { ...b, snap: false } : b, p, size)
}
export function moveToken(id: string, p: Point, player = false) {
  const b = board(),
    token = b.tokens.find(t => t.id === id)
  if (!token || (player && token.hidden)) return
  const free = !player && ui.ignoreWalls
  const target = tokenTarget(b, p, token.size, free)
  if (!free && movementBlocked(b, token, target)) {
    if (!player) toast('A barrier blocks this move.', true)
    return
  }
  if (player && fogged(b, { ...token, ...target })) return
  if (target.x === token.x && target.y === token.y) return
  checkpoint()
  Object.assign(token, target)
  change()
}
function segmentDistance(p: Point, start: Point, end: Point, cols: number, rows: number) {
  const dx = (end.x - start.x) * cols,
    dy = (end.y - start.y) * rows
  const f = clamp(
    ((p.x - start.x) * cols * dx + (p.y - start.y) * rows * dy) / (dx * dx + dy * dy || 1),
    0,
    1,
  )
  return pointsDistance(p, { x: start.x + (dx * f) / cols, y: start.y + (dy * f) / rows }, cols, rows)
}
export function MapSurface({
  b,
  people,
  turn,
  mode,
  src,
  controlled,
  move,
  mark,
  pin,
  scale = 100,
  cellPx = 0,
  margins,
  glow = '',
  center,
  offset = { x: 0, y: 0 },
  calibrate = false,
  rotate = false,
  follow = false,
}: MapProps) {
  const host = mode === 'gm',
    screen = mode === 'screen'
  const free = host && ui.ignoreWalls
  const [box, size] = useSize<HTMLDivElement>()
  const plane = useRef<HTMLDivElement>(null)
  const viewing = host && !!ui.eyes
  const placing = host ? people.find(a => ui.placement === a.id) : undefined
  const [chosen, toolSet] = useState<Tool>(() => (host && ui.wallEditor === game.scene ? 'walls' : 'move')),
    [color, setColor] = useState(colors[0])
  const placingAsset = host && !viewing ? ui.assetDraft : null
  const [assetCursor, pointAsset] = useState<Point | null>(null)
  const [draggedAsset, dragAsset] = useState<MapAsset | null>(null)
  const tool = placingAsset ? 'asset' : placing ? 'place' : viewing ? 'move' : chosen
  const [wallTool, setWallTool] = useState<WallTool>('wall')
  const [wallSnap, snapWalls] = useState(true)
  const [anchor, setAnchor] = useState<Point | null>(null)
  const [walls, drawWalls] = useState<Barrier[]>([])
  const [zoom, zoomSet] = useState(1),
    [pan, setPan] = useState({ x: 0, y: 0 })
  const [draft, sketch] = useState<Path | null>(null),
    [veil, setVeil] = useState<Set<string> | null>(null)
  const [line, measure] = useState<Point[]>([]),
    [ghost, setGhost] = useState<Token | null>(null)
  const gesture = useRef<{
    id: number
    start: Point
    origin: Point
    mode: Tool
    token?: Token
    asset?: MapAsset
    wallStart: Point
    path: Path
    fog: Set<string>
    last: Point
    moved: boolean
  } | null>(null)
  const contacts = useRef(new Map<number, Point>()),
    pinch = useRef({ d: 0, z: 1 })
  const cols = b.columns,
    rows = b.columns / b.aspect
  const w =
      screen && cellPx
        ? cols * cellPx
        : (Math.min(size.width, size.height * b.aspect) * zoom * scale) / 100,
    h = w / b.aspect
  const target = screen && follow ? b.tokens.find(t => t.id === turn) || center : center
  const direction = rotate ? -1 : 1
  const dx = pan.x + (offset.x / 100) * size.width * direction + (target ? (0.5 - target.x) * w : 0)
  const dy = pan.y + (offset.y / 100) * size.height * direction + (target ? (0.5 - target.y) * h : 0)
  const zoomTo = (v: number, focal?: Point) => {
    const point = focal || { x: size.width / 2, y: size.height / 2 }
    const z = clamp(v, 0.4, 6),
      mult = z / zoom
    zoomSet(z)
    setPan({
      x: pan.x * mult + (point.x - size.width / 2) * (1 - mult),
      y: pan.y * mult + (point.y - size.height / 2) * (1 - mult),
    })
  }
  function fit() {
    zoomSet(1)
    setPan({ x: 0, y: 0 })
  }
  function pick(t: Tool) {
    toolSet(t)
    setAnchor(null)
    drawWalls([])
    measure([])
    sketch(null)
    setVeil(null)
    setGhost(null)
    pointAsset(null)
    dragAsset(null)
  }
  function finishAssets() {
    ui.assetDraft = null
    pick('move')
    refresh()
  }
  useEffect(() => {
    if (!host) return
    const cancel = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !ui.stack.length && ui.assetDraft) {
        e.preventDefault()
        gesture.current = null
        finishAssets()
        return
      }
      if (!ui.stack.length && e.key === 'Escape' && tool === 'walls' && !viewing) {
        e.preventDefault()
        gesture.current = null
        pick(anchor ? 'walls' : 'move')
      }
    }
    window.addEventListener('keydown', cancel, true)
    return () => window.removeEventListener('keydown', cancel, true)
  }, [host, tool, anchor, viewing])
  useEffect(() => {
    if (!host) return
    ui.wallEditor = ''
    return () => {
      ui.eyes = ui.placement = ''
      ui.assetDraft = null
    }
  }, [host])
  function positionHere(p: Point) {
    if (!placing) return
    const token = b.tokens.find(t => t.id === placing.id)
    const size = token?.size || 1
    const target = tokenTarget(b, p, size, free)
    if (!free && !clearsBarriers(b, target, size)) {
      toast('Choose a spot clear of the barrier.', true)
      return
    }
    checkpoint()
    if (token) Object.assign(token, target)
    else b.tokens.push({ id: placing.id, size, ...target, hidden: ui.hideNewTokens })
    ui.placement = ''
    pick('move')
    change()
  }
  function endPoint(p: Point, free: boolean) {
    return free ? p : wallPoint(b, p, wallSnap)
  }
  function beginPoint(p: Point, free: boolean) {
    return anchor || (wallTool === 'adjust' ? corner(b, p, 0.4) || p : endPoint(p, free))
  }
  function construction(start: Point, raw: Point, p: Point, free: boolean) {
    if ((wallTool === 'door' || wallTool === 'window') && !free) {
      const span = openingSpan(b, raw, p, wallTool, wallSnap)
      if (span) return [span]
    }
    return draftWalls(b, start, endPoint(p, free), wallTool)
  }
  function commitWalls(p: Point, start: Point, raw: Point, moved: boolean, free: boolean) {
    const hit = hitWall(b, p)
    if (wallTool === 'remove') {
      if (hit) {
        checkpoint()
        b.walls = b.walls!.filter(w => w !== hit)
        change()
      } else toast('Select a wall, door or window to remove it.')
      return
    }
    if (wallTool === 'adjust' && !b.walls?.some(w => joins(b, w, start))) {
      toast('Select a wall endpoint or corner to move it.')
      return
    }
    let additions: Barrier[]
    if (!moved && !anchor && hit && (wallTool === 'door' || wallTool === 'window')) {
      if (hit.kind === 'door' && wallTool === 'door') {
        toggleDoor(hit)
        return
      }
      additions = [opening(b, hit, p, wallTool)]
    } else if (!moved && !anchor) {
      setAnchor(start)
      return
    } else additions = construction(start, anchor || raw, p, free)
    setAnchor(null)
    if (!additions.length) return
    if (additions.some(w => distanceInCells(b, w.a, w.b) < 1e-5)) {
      toast('Use Remove to delete an edge.')
      return
    }
    const kept = wallTool === 'adjust' ? { ...b, walls: b.walls?.filter(w => !joins(b, w, start)) } : b
    const next = buildWalls(kept, additions)
    if (next.length > 1200) {
      toast('This map is limited to 1,200 barriers.', true)
      return
    }
    checkpoint()
    b.walls = next
    if (!b.vision) {
      b.vision = 'day'
      toast('Daylight sight on. Use Lighting to change the player view.')
    }
    change()
  }
  function local(e: PointerEvent) {
    const rect = plane.current!.getBoundingClientRect()
    return {
      x: clamp((e.clientX - rect.left) / (rect.width || 1), 0, 0.9999999),
      y: clamp((e.clientY - rect.top) / (rect.height || 1), 0, 0.9999999),
    }
  }
  function paint(p: Point, remove: boolean, cells: Set<string>) {
    const key = fogCell(b, p)
    if (remove) cells.delete(key)
    else cells.add(key)
  }
  const distance = () => {
    const [a, z] = Array.from(contacts.current.values())
    return Math.hypot(z.x - a.x, z.y - a.y)
  }
  function start(e: PointerEvent & { currentTarget: HTMLDivElement }) {
    if (screen || e.button > 1) return
    e.preventDefault()
    const p = local(e)
    const first = { x: e.clientX, y: e.clientY }
    contacts.current.set(e.pointerId, first)
    e.currentTarget.setPointerCapture(e.pointerId)
    if (contacts.current.size >= 2) {
      pinch.current = { d: distance() || 1, z: zoom }
      gesture.current = null
      pick(placing || placingAsset ? 'move' : tool)
      return
    }
    const el = (e.target as Element).closest<HTMLElement>('[data-token]')
    const token =
      !viewing && !placing && el && (host || el.dataset.token === controlled)
        ? b.tokens.find(t => t.id === el.dataset.token)
        : undefined
    const mode = e.shiftKey && !viewing ? 'ping' : e.button === 1 ? 'move' : tool
    const prop = (e.target as Element).closest<HTMLElement>('[data-asset]')
    const asset =
      mode === 'move' && host && !viewing && prop && !token
        ? b.assets?.find(a => !a.locked && a.id === prop.dataset.asset)
        : undefined
    if (mode === 'asset') pointAsset(assetPosition(b, p, free || e.altKey))
    const g = {
      id: e.pointerId,
      asset,
      start: first,
      origin: pan,
      mode,
      token,
      wallStart: mode === 'walls' ? beginPoint(p, e.altKey) : p,
      path: { color, points: [p] },
      fog: new Set(b.fog),
      last: p,
      moved: false,
    }
    gesture.current = g
    if (mode === 'measure') measure([p, p])
    if (mode === 'draw') sketch(g.path)
    if (mode === 'hide' || mode === 'reveal') {
      paint(p, mode === 'reveal', g.fog)
      setVeil(g.fog)
    }
  }
  function drag(e: PointerEvent & { currentTarget: HTMLDivElement }) {
    if (!contacts.current.has(e.pointerId)) {
      if (placingAsset) pointAsset(assetPosition(b, local(e), free || e.altKey))
      if (tool === 'walls' && anchor) drawWalls(construction(anchor, anchor, local(e), e.altKey))
      return
    }
    contacts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (contacts.current.size === 2) {
      zoomTo((pinch.current.z * distance()) / pinch.current.d)
      return
    }
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    const p = local(e)
    const dx = e.clientX - g.start.x,
      dy = e.clientY - g.start.y
    if (!g.moved && Math.hypot(dx, dy) < 4) return
    g.moved = true
    if (g.mode === 'asset') pointAsset(assetPosition(b, p, free || e.altKey))
    else if (g.mode === 'move') {
      if (g.asset)
        dragAsset({
          ...g.asset,
          ...assetPosition(b, { x: g.asset.x + dx / w, y: g.asset.y + dy / h }, free || e.altKey),
        })
      else if (g.token) setGhost({ ...g.token, ...tokenTarget(b, p, g.token.size, free) })
      else
        setPan({
          x: clamp(g.origin.x + dx, -w / 2 - size.width * 0.32, w / 2 + size.width * 0.32),
          y: clamp(g.origin.y + dy, -h / 2 - size.height * 0.32, h / 2 + size.height * 0.32),
        })
    } else if (g.mode === 'walls') {
      drawWalls(construction(g.wallStart, anchor || g.path.points[0], p, e.altKey))
    } else if (g.mode === 'draw' && g.path.points.length < 1500) {
      g.path.points.push(p)
      sketch({ ...g.path })
    } else if (g.mode === 'measure') measure([g.path.points[0], p])
    else if (g.mode === 'hide' || g.mode === 'reveal') {
      const steps = Math.ceil(pointsDistance(g.last, p, cols, rows) * 2)
      for (let i = 1; i <= steps; i++)
        paint(
          { x: g.last.x + ((p.x - g.last.x) * i) / steps, y: g.last.y + ((p.y - g.last.y) * i) / steps },
          g.mode === 'reveal',
          g.fog,
        )
      setVeil(new Set(g.fog))
    }
    g.last = p
  }
  function end(e: PointerEvent & { currentTarget: HTMLDivElement }) {
    contacts.current.delete(e.pointerId)
    const g = gesture.current
    if (!g || e.pointerId !== g.id) return
    const p = local(e)
    if (e.type === 'pointerup') {
      if (g.mode === 'asset' && host && ui.assetDraft) {
        commitAsset(assetPosition(b, p, free || e.altKey))
        if (!ui.assetDraft) pick('move')
      } else if (g.mode === 'place' && host) positionHere(p)
      else if (g.mode === 'move' && g.asset && host && !viewing) {
        if (g.moved)
          editAsset(
            g.asset,
            assetPosition(
              b,
              {
                x: g.asset.x + (e.clientX - g.start.x) / w,
                y: g.asset.y + (e.clientY - g.start.y) / h,
              },
              free || e.altKey,
            ),
          )
        else open('asset', g.asset.id)
      } else if (g.mode === 'move' && g.token) {
        if (g.moved) move?.(g.token.id, p)
        else if (host) open('quick', g.token.id)
      } else if (g.mode === 'move' && host && !viewing && !g.moved) {
        const hit = hitWall(b, p)
        if (hit?.kind === 'door') toggleDoor(hit)
      } else if (g.mode === 'walls' && host)
        commitWalls(p, g.wallStart, g.path.points[0], g.moved, e.altKey)
      else if (g.mode === 'ping') mark?.(p)
      else if (g.mode === 'draw' && host) {
        if (b.paths.length >= 600) toast('Clear a drawing to add more.', true)
        else {
          checkpoint()
          b.paths.push(g.path)
          change()
        }
      } else if (g.mode === 'erase' && host) {
        const i = b.paths.findLastIndex(l =>
          l.points.some((v, i) => segmentDistance(p, v, l.points[i - 1] || v, cols, rows) < 0.27),
        )
        if (i >= 0) {
          checkpoint()
          b.paths.splice(i, 1)
          change()
        }
      } else if ((g.mode === 'hide' || g.mode === 'reveal') && host) {
        checkpoint()
        b.fog = Array.from(g.fog)
        change()
      }
    }
    gesture.current = null
    drawWalls([])
    setGhost(null)
    dragAsset(null)
    sketch(null)
    setVeil(null)
  }
  function wheel(e: WheelEvent & { currentTarget: HTMLDivElement }) {
    if (screen) return
    e.preventDefault()
    const rect = box.current!.getBoundingClientRect()
    zoomTo(zoom * Math.exp(-clamp(e.deltaY, -120, 120) * (e.shiftKey ? 0.00025 : 0.0019)), {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    })
  }
  const gridId = 'grid-' + mode
  const mask = useMemo(
    () =>
      fogRuns(veil ? [...veil] : b.fog, cols)
        .map(r => 'M' + r.x + ',' + r.y + 'h' + (r.length + 0.01) + 'v1.01H' + r.x + 'z')
        .join(''),
    [veil, b.fog, cols],
  )
  const isFog = tool === 'hide' || tool === 'reveal'
  const making = tool === 'walls'
  const origin = ghost && b.tokens.find(t => t.id === ghost.id)
  const blocked =
    !free && origin && ghost && movementBlocked(b, origin, ghost) ? { from: origin, to: ghost } : null
  const trace = ghost && !blocked ? { ...b, tokens: b.tokens.map(t => (t.id === ghost.id ? ghost : t)) } : b
  const sight = visibility(trace, people, viewing && ui.eyes !== '*' ? ui.eyes : '')
  const eyes = people.filter(
    a =>
      !a.hidden &&
      b.tokens.some(t => t.id === a.id && !t.hidden && (t.sight ?? a.kind !== 'Enemy') && !fogged(b, t)),
  )
  const showTimers = !viewing || game.display.tokenTimers
  const smallClocks =
    showTimers && tool === 'move'
      ? b.tokens
          .filter(isLit)
          .filter(
            t => t.flame.timer && (0.9 * t.size * w) / cols < 28 && (!viewing || sight.visible.has(t.id)),
          )
      : []
  const cursor = wallTool === 'adjust' ? undefined : walls[0]?.b
  const wallLen = walls.length && cursor ? distanceInCells(b, walls[0].a, cursor) * b.scale : 0
  return (
    <div
      style={margins}
      class={'board-viewport mode-' + mode + ' tool-' + tool + (viewing ? ' previewing' : '')}
    >
      <div
        class="board-box"
        style={{ transform: rotate ? 'rotate(180deg)' : '' }}
        ref={box}
        onWheel={wheel}
        onPointerDown={start}
        onPointerMove={drag}
        onPointerUp={end}
        onPointerCancel={end}
        onPointerLeave={() => {
          if (placingAsset && !gesture.current) pointAsset(null)
        }}
        onContextMenu={e => {
          e.preventDefault()
          if (placingAsset) finishAssets()
          if (placing) placeOnMap('')
          if (!screen) pick(making && anchor ? 'walls' : 'move')
        }}
      >
        <div
          class={'plane ' + (b.image === 'paper' ? 'paper' : '')}
          style={{
            width: w + 'px',
            height: h + 'px',
            left: (size.width - w) / 2 + dx + 'px',
            top: (size.height - h) / 2 + dy + 'px',
          }}
          ref={plane}
        >
          {b.image && b.image !== 'paper' && (
            <img src={src(b.image)} class="battle-art" draggable={false} alt="Battle map" />
          )}
          {host && (
            <AssetLayer
              b={b}
              preview={viewing}
              sight={sight}
              interactive={tool === 'move' && !viewing}
              drag={draggedAsset}
              draft={placingAsset && assetCursor ? { ...placingAsset, ...assetCursor } : null}
            />
          )}
          <svg
            class="board-ink"
            viewBox={'0 0 ' + cols + ' ' + rows}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <pattern id={gridId} width="1" height="1" patternUnits="userSpaceOnUse">
                <path d="M0 1V0H1" stroke="#100e11" stroke-width=".076" opacity=".75" fill="none" />
                <path d="M0 1V0H1" stroke="#fff" stroke-width=".034" fill="none" />
              </pattern>
            </defs>
            {(b.grid || isFog || (making && wallSnap)) && (
              <rect
                class="grid-overlay"
                opacity={Math.max(
                  isFog || (making && wallSnap) ? 0.35 : 0,
                  b.grid ? (b.gridOpacity ?? 40) / 100 : 0,
                )}
                width={cols}
                height={rows}
                fill={'url(#' + gridId + ')'}
              />
            )}
            {[...b.paths, ...(draft ? [draft] : [])].map((path, i) => (
              <polyline
                key={i}
                points={
                  path.points.map(p => drawCoords(p, cols, rows)).join(' ') +
                  (path.points.length === 1 ? ' ' + drawCoords(path.points[0], cols, rows) : '')
                }
                stroke={path.color}
                stroke-width=".089"
                stroke-linecap="round"
                stroke-linejoin="round"
                fill="none"
              />
            ))}
          </svg>
          {!host && glow && b.flicker?.enabled && !steady() && (
            <img
              src={src(glow)}
              class="shared-light flicker-layer"
              alt=""
              draggable={false}
              style={torchStyle(b.flicker)}
            />
          )}
          {host && <Barriers b={trace} sight={sight} w={w} preview={viewing} edit={making} />}
          <svg
            class="board-top"
            viewBox={'0 0 ' + cols + ' ' + rows}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {mask && <path d={mask} fill="#090a0e" fill-opacity={host && !viewing ? 0.68 : 1} />}
            {line.length === 2 && (
              <line
                x1={line[0].x * cols}
                y1={line[0].y * rows}
                x2={line[1].x * cols}
                y2={line[1].y * rows}
                stroke="#f9d681"
                stroke-width=".081"
                stroke-dasharray=".23 .09"
                stroke-linecap="round"
              />
            )}
          </svg>
          {host && !viewing && (
            <>
              <Construction b={b} start={anchor} draft={walls} blocked={blocked} />
              {cursor && (
                <div
                  class="measure-label"
                  style={{ top: cursor.y * 100 + '%', left: cursor.x * 100 + '%' }}
                >
                  {+wallLen.toFixed(1)}
                  {walls.length === 4
                    ? ' × ' + +(distanceInCells(b, cursor, walls[1].b) * b.scale).toFixed(1)
                    : ''}{' '}
                  {b.unit}
                </div>
              )}
              {tool === 'move' &&
                b.walls
                  ?.filter(w => w.kind === 'door')
                  .map((door, i) => (
                    <button
                      class="door-hit"
                      title={door.open ? 'Close door' : 'Open door'}
                      aria-label={(door.open ? 'Close' : 'Open') + ' door ' + (i + 1)}
                      style={{
                        left: (door.a.x + door.b.x) * 50 + '%',
                        top: (door.a.y + door.b.y) * 50 + '%',
                        width: Math.min((w / cols) * 0.55, 25) + 'px',
                      }}
                      onClick={e => {
                        if (!e.detail) toggleDoor(door)
                      }}
                    />
                  ))}
            </>
          )}
          {b.tokens.map(t => {
            const a = people.find(x => x.id === t.id)
            if (!a || (!host && (a.hidden || t.hidden || fogged(b, t)))) return null
            if (viewing && !sight.visible.has(t.id)) return null
            const pos = !blocked && ghost?.id === t.id ? ghost : t
            const px = (0.9 * t.size * w) / cols
            const classes = [
              'map-token',
              a.kind,
              turn === t.id ? 'turn' : '',
              a.hidden || t.hidden || fogged(b, t) || (host && !sight.visible.has(t.id)) ? 'hidden' : '',
              controlled === t.id ? 'owned' : '',
            ].join(' ')
            return (
              <button
                data-token={t.id}
                key={t.id}
                type="button"
                tabIndex={!viewing && (host || controlled === t.id) ? 0 : -1}
                aria-label={a.name + ' token'}
                title={a.name + (a.conditions.length ? ' · ' + a.conditions.join(', ') : '')}
                class={classes}
                data-concealed={host && (a.hidden || t.hidden) ? 'true' : undefined}
                style={{
                  top: pos.y * 100 + '%',
                  left: pos.x * 100 + '%',
                  width: px + 'px',
                  height: px + 'px',
                  borderWidth: clamp(px * 0.048, 1.5, 5) + 'px',
                }}
                onKeyDown={e => {
                  if (viewing || (!host && controlled !== t.id)) return
                  if (e.key === 'Enter' && host) {
                    open('quick', t.id)
                    return
                  }
                  const d: Record<string, number[]> = {
                    ArrowLeft: [-1, 0],
                    ArrowRight: [1, 0],
                    ArrowUp: [0, -1],
                    ArrowDown: [0, 1],
                  }
                  if (d[e.key]) {
                    e.preventDefault()
                    e.stopPropagation()
                    move?.(t.id, { x: t.x + d[e.key][0] / cols, y: t.y + d[e.key][1] / rows })
                  }
                }}
              >
                <img draggable={false} alt="" src={src(a.portrait)} />
                {a.conditions.length > 0 && <i>{a.conditions.length}</i>}
                {host && !viewing && (a.hidden || t.hidden) && (
                  <span class="concealed-mark">
                    <EyeOff size={12} />
                  </span>
                )}
                {isLit(t) && px >= 9 && (
                  <>
                    <span class={'torch-mark' + (px < 28 ? ' tiny' : '')} style={{ color: t.flame.color }}>
                      <Flame size={13} fill="currentColor" />
                    </span>
                    {t.flame.timer && showTimers && px >= 28 && (
                      <span class="token-burn">
                        <TorchTime timer={t.flame.timer} />
                      </span>
                    )}
                  </>
                )}
              </button>
            )
          })}
          {line.length === 2 && (
            <div class="measure-label" style={{ top: line[1].y * 100 + '%', left: line[1].x * 100 + '%' }}>
              {+(pointsDistance(line[0], line[1], cols, rows) * b.scale).toFixed(1)} {b.unit}
            </div>
          )}
          {pin && (
            <div key={pin.at} class="ping" style={{ top: pin.y * 100 + '%', left: pin.x * 100 + '%' }}>
              <span>{pin.label}</span>
            </div>
          )}
        </div>
      </div>
      {!!smallClocks.length && (
        <div class="map-clocks glass" aria-label="Token timers">
          {smallClocks.map(t => {
            const a = people.find(a => a.id === t.id)
            if (!a || (!host && (a.hidden || t.hidden || fogged(b, t)))) return null
            return (
              <span class="small-clock" key={t.id} title={a.name}>
                <img
                  draggable={false}
                  src={src(a.portrait)}
                  alt={a.name}
                  width="21"
                  height="21"
                  style={{ borderColor: t.flame.color }}
                />
                <Flame size={13} color={t.flame.color} fill={t.flame.color} />
                <TorchTime timer={t.flame.timer!} />
              </span>
            )
          })}
        </div>
      )}
      {screen && calibrate && (
        <div class="ruler-card">
          <div class="ruler-guide" style={{ width: (w / cols) * 3 + 'px', height: w / cols + 'px' }}>
            <i />
            <i />
            <i />
          </div>
          <strong>3 grid squares</strong>
        </div>
      )}
      {!screen && (
        <>
          <div class="board-zoom glass">
            <IconBtn label="Zoom in" icon={Plus} onClick={() => zoomTo(zoom * 1.125)} />
            <span>{Math.round(zoom * 100)}%</span>
            <IconBtn label="Zoom out" icon={Minus} onClick={() => zoomTo(zoom / 1.125)} />
            <IconBtn label="Fit map" icon={Scan} onClick={fit} />
          </div>
          {free && !viewing && (
            <button class="free-badge glass" onClick={toggleFreedom} title="Disable free move">
              <Ghost size={15} /> GM free move <X size={14} />
            </button>
          )}
          {placingAsset ? (
            <div class="tools-wrap">
              <PlacementBar a={placingAsset} exit={finishAssets} />
            </div>
          ) : placing ? (
            <div class="tools-wrap">
              <div class="glass player-preview">
                <MapPin size={16} />
                <span>
                  Place {placing.name}
                  {placing.hidden || (b.tokens.find(t => t.id === placing.id)?.hidden ?? ui.hideNewTokens)
                    ? ' · GM only'
                    : ''}
                </span>
                <button onClick={() => placeOnMap('')}>
                  <X size={14} /> Cancel
                </button>
              </div>
            </div>
          ) : viewing ? (
            <div class="tools-wrap">
              <div class="glass player-preview">
                <Eye size={16} />
                <select
                  aria-label="Preview sight"
                  value={ui.eyes}
                  onChange={e => preview(e.currentTarget.value)}
                >
                  <option value="*">Party sight</option>
                  {eyes.map(a => (
                    <option value={a.id}>{a.name}</option>
                  ))}
                </select>
                <button onClick={() => preview('')}>
                  <X size={14} />
                  Exit preview
                </button>
              </div>
            </div>
          ) : (
            <div class="tools-wrap">
              {making && (
                <WallPalette
                  tool={wallTool}
                  set={t => {
                    pick('walls')
                    setWallTool(t)
                  }}
                  snap={wallSnap}
                  toggle={() => {
                    pick('walls')
                    snapWalls(!wallSnap)
                  }}
                  started={!!anchor}
                />
              )}
              {isFog && (
                <div class="tool-extra glass">
                  <button class={tool === 'hide' ? 'selected' : ''} onClick={() => pick('hide')}>
                    Cover
                  </button>
                  <button class={tool === 'reveal' ? 'selected' : ''} onClick={() => pick('reveal')}>
                    Reveal
                  </button>
                  <span class="vline" />
                  <button onClick={() => fogAll(true)}>Cover all</button>
                  <button onClick={() => fogAll(false)}>Reveal all</button>
                </div>
              )}
              {tool === 'draw' && (
                <div class="tool-extra glass">
                  {colors.map(c => (
                    <button
                      style={{ background: c }}
                      class={'swatch ' + (c === color ? 'selected' : '')}
                      aria-label={'Ink ' + c}
                      onClick={() => setColor(c)}
                    >
                      {color === c && <Check size={15} />}
                    </button>
                  ))}
                </div>
              )}
              {tool === 'erase' && (
                <div class="tool-extra glass">
                  <button
                    onClick={() => {
                      checkpoint()
                      b.paths = []
                      change()
                    }}
                  >
                    Clear drawings
                  </button>
                </div>
              )}
              <MapTools>
                {tools
                  .filter(([k]) => host || ['move', 'measure', 'ping'].includes(k))
                  .map(([k, Icon, title]) => (
                    <IconBtn
                      key={k}
                      label={title}
                      icon={Icon}
                      active={k === tool || (k === 'hide' && isFog)}
                      pressed={k === tool || (k === 'hide' && isFog)}
                      onClick={() => pick(k)}
                    />
                  ))}
                {host && (
                  <>
                    <span class="vline" />
                    <button
                      class={'build-tool' + (making ? ' active' : '')}
                      title="Walls"
                      aria-label="Walls"
                      aria-pressed={making}
                      onClick={() => pick(making ? 'move' : 'walls')}
                    >
                      <BrickWall size={17} />
                      <span>Walls</span>
                    </button>
                    <button
                      class={'build-tool' + (dynamic(b) ? ' active' : '')}
                      title="Lighting"
                      aria-label="Lighting"
                      onClick={() => open('lighting')}
                    >
                      <Flame size={17} />
                      <span>Lighting</span>
                    </button>
                    <span class="vline build-gap" />
                    <IconBtn label="Map assets" icon={Package} onClick={() => open('assets')} />
                    <IconBtn label="Manage tokens" icon={UsersRound} onClick={() => open('tokens')} />
                    <IconBtn
                      label="GM free move"
                      pressed={free}
                      active={free}
                      icon={Ghost}
                      onClick={toggleFreedom}
                    />
                    <IconBtn label="Preview player sight" icon={Eye} onClick={() => preview()} />
                    <IconBtn
                      label="Toggle grid"
                      icon={Grid3X3}
                      active={b.grid}
                      pressed={b.grid}
                      onClick={() => {
                        checkpoint()
                        b.grid = !b.grid
                        change()
                      }}
                    />
                    <IconBtn label="Map settings" icon={Settings2} onClick={() => open('boardSettings')} />
                    <span class="vline" />
                    <IconBtn
                      label="Undo map change"
                      icon={Undo2}
                      onClick={() => undo()}
                      disabled={!history.undo.length}
                    />
                    <IconBtn
                      label="Redo map change"
                      icon={Redo2}
                      onClick={() => undo(true)}
                      disabled={!history.redo.length}
                    />
                  </>
                )}
              </MapTools>
            </div>
          )}
        </>
      )}
    </div>
  )
}
export function BattleMap() {
  return (
    <MapSurface
      b={board()}
      mode="gm"
      people={game.actors}
      src={imageSrc}
      turn={activeTurn(game)}
      mark={p => ping(p, game.gm)}
      move={moveToken}
      pin={pins.current}
    />
  )
}
export function BoardSettings() {
  const b = board()
  const original = useRef({ columns: b.columns, fog: b.fog, aspect: b.aspect })
  const protect = !!(net.room || net.display || b.fog.length)
  function setMap(image: string) {
    if (b.image === image) return
    checkpoint()
    const blank = !image || image === 'paper'
    const keepAspect = blank && (!b.image || b.image === 'paper')
    b.image = image
    for (const t of b.tokens) delete t.explored
    if (!keepAspect) b.aspect = game.files[image]?.aspect || 1.5
    b.fog = protect ? coveredGrid(b) : []
    original.current = { columns: b.columns, fog: b.fog, aspect: b.aspect }
    change()
    if (protect) toast('New map covered. Use Fog of war to reveal it.')
  }
  const choices = [
    ...maps,
    ...Object.values(game.files)
      .filter(f => !f.audio && !f.pdf)
      .map(f => [f.name, f.id]),
  ]
  return (
    <Modal
      title="Map settings"
      icon={Settings2}
      footer={
        <>
          <Button label="New map" icon={MapPlus} click={() => open('newMap')} />
          <div class="fill" />
          <Button primary label="Done" click={back} />
        </>
      }
    >
      <Section
        title="Background"
        action={<FileBtn label="Upload map" cls="small" onFile={f => upload(f, setMap)} />}
      >
        <div class="map-library">
          {choices.map(([name, id]) => (
            <button class={'map-choice ' + (b.image === id ? 'chosen' : '')} onClick={() => setMap(id)}>
              {id && id !== 'paper' ? (
                <img src={imageSrc(id)} alt="" />
              ) : (
                <span class={'map-sample ' + id} />
              )}
              <strong>{name}</strong>
            </button>
          ))}
        </div>
        <small>
          Each scene keeps its own map. Resizing the grid keeps covered areas hidden.{' '}
          {protect
            ? 'New backgrounds start fully covered while a display, room or fog is active. Use Fog of war to reveal them.'
            : 'Undo restores the previous layout.'}
        </small>
      </Section>
      <Section title="Grid and ruler">
        <CheckLine
          label="Show grid"
          value={b.grid}
          set={v => {
            checkpoint()
            b.grid = v
            change()
          }}
        />
        <GridOpacity
          b={b}
          set={(v, first) => {
            if (first) checkpoint()
            b.gridOpacity = v
            change()
          }}
        />
        <CheckLine
          label="Ignore walls and snapping"
          hint="GM only. Drag pieces through barriers or place them off grid. Resets when you change scenes."
          value={ui.ignoreWalls}
          set={toggleFreedom}
        />
        <CheckLine
          label="Snap tokens to cells"
          value={b.snap}
          set={v => {
            checkpoint()
            b.snap = v
            change()
          }}
        />
        <div class="line">
          <Num
            label="Columns"
            value={b.columns}
            min={4}
            max={80}
            set={v => {
              if (v !== b.columns) {
                checkpoint()
                b.fog = remapFog(original.current, v)
                b.columns = v
                change()
              }
            }}
          />
          <Num
            label="Units per cell"
            value={b.scale}
            min={0.1}
            max={1000}
            step={0.1}
            set={v => {
              b.scale = v
              change()
            }}
          />
          <label class="field">
            <span>Unit</span>
            <input
              maxLength={10}
              value={b.unit}
              onInput={e => {
                b.unit = e.currentTarget.value
                change()
              }}
            />
          </label>
        </div>
        <small>
          Scroll to zoom. Hold Shift for finer changes. Shift-click to ping. Right-click to return to the
          hand tool.
        </small>
      </Section>
      <Button label="Lighting & vision" icon={Flame} click={() => open('lighting')} />
      <AddVault />
      <Button
        label="Clear map overlays"
        danger
        icon={Trash2}
        click={() =>
          confirm(
            'Clear map overlays?',
            'This removes tokens, assets, lights, drawings, walls and fog. The map background stays.',
            'Clear overlays',
            () => {
              checkpoint()
              b.tokens = []
              b.walls = []
              delete b.vision
              delete b.drawWalls
              delete b.individual
              delete b.remember
              b.paths = []
              b.assets = []
              b.fog = []
              change()
            },
          )
        }
      />
    </Modal>
  )
}
export function TokenManager() {
  const b = board()
  return (
    <Modal
      title="Map tokens"
      icon={UsersRound}
      footer={
        <>
          <Button label="New character" icon={UserPlus} click={() => open('newActor', 'token')} />
          <Button label="Done" primary click={back} />
        </>
      }
    >
      <small>
        Place adds a token near the center. Use the pin to pick a starting square. Select a token on the map
        to reposition it or edit its light.
      </small>
      <CheckLine
        label="Place new tokens hidden"
        hint="Keep new pieces private in this scene until you reveal them."
        value={ui.hideNewTokens}
        set={v => {
          ui.hideNewTokens = v
          refresh()
        }}
      />
      {game.actors.map(a => {
        const t = b.tokens.find(t => t.id === a.id)
        return (
          <div key={a.id} class="list-row token-settings-row">
            <img class="portrait" width="38" height="38" src={imageSrc(a.portrait)} alt="" />
            <div class="fill">
              <strong>{a.name}</strong>
              <small>
                {a.kind}
                {a.hidden
                  ? ' · Hidden character'
                  : t?.hidden
                    ? ' · Hidden token'
                    : t && fogged(b, t)
                      ? ' · In fog'
                      : ''}
              </small>
            </div>
            {t ? (
              <>
                <IconBtn
                  label={(t.hidden ? 'Reveal token for ' : 'Hide token for ') + a.name}
                  icon={t.hidden ? EyeOff : Eye}
                  active={!!t.hidden}
                  onClick={() => toggleToken(t)}
                />
                <select
                  value={String(t.size)}
                  aria-label={'Size of ' + a.name}
                  onChange={e => {
                    const size = +e.currentTarget.value
                    const next = tokenTarget(b, t, size, ui.ignoreWalls)
                    if (!ui.ignoreWalls && !clearsBarriers(b, next, size)) {
                      e.currentTarget.value = String(t.size)
                      toast('Move the token clear of the barrier before resizing it.', true)
                      return
                    }
                    checkpoint()
                    Object.assign(t, next, { size })
                    change()
                  }}
                >
                  {[0.5, 1, 2, 3, 4].map(x => (
                    <option value={x}>{x}×</option>
                  ))}
                </select>
                <IconBtn
                  label={'Light and vision for ' + a.name}
                  icon={Flame}
                  active={isLit(t)}
                  onClick={() => open('tokenLight', t.id)}
                />
                <IconBtn
                  label={'Remove ' + a.name + ' from map'}
                  icon={Trash2}
                  onClick={() => {
                    checkpoint()
                    b.tokens = b.tokens.filter(v => v !== t)
                    change()
                  }}
                />
              </>
            ) : (
              <>
                <Button label="Place" icon={Plus} cls="small" click={() => addMapToken(a.id)} />
                <IconBtn
                  label={'Choose starting square for ' + a.name}
                  icon={MapPin}
                  onClick={() => placeOnMap(a.id)}
                />
              </>
            )}
          </div>
        )
      })}
    </Modal>
  )
}

export function NewMap({ initial = '' }: { initial?: string }) {
  const [name, title] = useState(
    game.files[initial]?.name || maps.find(([, k]) => k && k === initial)?.[0] || '',
  )
  const [columns, across] = useState(24),
    [rows, down] = useState(16)
  const [scale, step] = useState(board().scale),
    [unit, units] = useState(board().unit)
  const [image, background] = useState(initial)
  const [cover, setCover] = useState(!!(net.room || net.display))
  const file =
    game.files[image] || (image && image !== 'paper' ? { aspect: 1.5, name: 'Map background' } : undefined)
  const aspect = file?.aspect || columns / rows
  const valid = aspect >= 1 / 6 && aspect <= 6
  function create() {
    if (!valid) return
    if (game.scenes.length >= 300) {
      toast('Make room for another scene first.', true)
      return
    }
    const s = makeScene(name.trim() || 'Untitled map', scene().art)
    s.mapFirst = true
    const b = s.board
    Object.assign(b, { columns, aspect, scale, unit, image, vision: 'day' })
    if (cover) b.fog = coveredGrid(b)
    ui.wallEditor = s.id
    game.scenes.push(s)
    chooseScene(s.id, 'board')
    toast(
      cover
        ? 'Map covered. Use Fog of war to reveal it.'
        : 'Daylight sight is on. Place a hero to reveal the map.',
    )
  }
  return (
    <Modal
      title="New map"
      icon={MapPlus}
      footer={
        <>
          <Button label="Cancel" click={back} />
          <Button label="Create map" primary icon={BrickWall} disabled={!valid} click={create} />
        </>
      }
    >
      <Field label="Map name" focus value={name} set={title} placeholder="Untitled map" />
      <div class="blank-boards">
        {[
          ['Slate grid', ''],
          ['Parchment', 'paper'],
        ].map(([label, key]) => (
          <button class={'map-choice ' + (image === key ? 'chosen' : '')} onClick={() => background(key)}>
            <span class={'map-sample ' + key} />
            <strong>{label}</strong>
          </button>
        ))}
        <div class="upload-blank">
          {file && <img src={imageSrc(image)} alt={file.name} />}
          <FileBtn label={file ? 'Replace image' : 'Upload map'} onFile={f => upload(f, background)} />
        </div>
      </div>
      <div class="line">
        <Num label="Columns" min={4} max={80} value={columns} set={across} />
        {file ? (
          <small class="fill">Image proportions · {+(columns / aspect).toFixed(1)} rows</small>
        ) : (
          <Num label="Rows" min={4} max={80} value={rows} set={down} />
        )}
      </div>
      {!valid && <small class="red">Keep the long side within six times the short side.</small>}
      <div class="line">
        <Num label="Units per cell" min={0.1} max={1000} step={0.1} value={scale} set={step} />
        <label class="field">
          <span>Unit</span>
          <input maxLength={10} value={unit} onInput={e => units(e.currentTarget.value)} />
        </label>
      </div>
      <CheckLine
        label="Cover with fog"
        hint="Keep the map covered until you reveal it."
        value={cover}
        set={setCover}
      />
      <small>
        This creates a separate scene and opens the wall tools. Daylight reveals only what your party can
        see. Change this under Lighting.
      </small>
    </Modal>
  )
}
