import type { ComponentChildren } from 'preact'
import { useMemo, useRef, useState, useEffect, useLayoutEffect } from 'preact/hooks'
import { movementBlocked } from '../server/geometry.mjs'
import {
  buildWalls,
  clearsBarriers,
  corner,
  joins,
  draftWalls,
  distanceInCells,
  hitWall,
  isLit,
  opening,
  openingSpan,
  visibility,
  partySight,
  wallPoint,
  type WallTool,
} from './vision'
import { AssetLayer, PlacementBar, commitAsset, editAsset } from './assets'
import { assetPosition } from './props'
import { GridOpacity, torchStyle } from './scene-controls'
import { GridAlignment } from './alignment'
import { steady } from './performance'
import { AddVault, preview } from './lights'
import { monitor } from './television'
import { dragCenter, viewportOnMap, type PlacementGuide } from './tabletop'
import { TokenHUD } from './token-hud'
import { MiniatureBar, miniatureSeats, moveMiniature } from './miniatures'
import { Barriers, Construction, WallPalette, toggleDoor } from './barriers'
import {
  BrickWall,
  Ellipsis,
  Check,
  CloudFog,
  MonitorUp,
  Crosshair,
  Pause,
  Play,
  Eye,
  EyeOff,
  Flame,
  Footprints,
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
  revision,
  aimCamera,
  actor,
  hooks,
  movementPaused,
  tableProtected,
  toggleMovement,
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

type Tool =
  | 'move'
  | 'draw'
  | 'erase'
  | 'measure'
  | 'hide'
  | 'reveal'
  | 'ping'
  | 'walls'
  | 'place'
  | 'asset'
  | 'camera'
  | 'minis'
const guestTools: [Tool, LucideIcon, string][] = [
  ['move', Hand, 'Move tokens and pan'],
  ['measure', Ruler, 'Measure distance'],
  ['ping', MapPin, 'Ping the map'],
]
const colors = ['#efc076', '#e67372', '#68cacf', '#74dc9a', '#fbfcff']
export type Pin = Point & { at: number; label: string }
export const pins = { current: null as Pin | null, send: (_p: Pin) => {} }
let pingTimer = 0
const toolTips: Record<string, string> = {
  'Move tokens and pan': 'Drag a piece, right-click a token for actions, or pan empty space.',
  'Measure distance': 'Drag between two points on the map.',
  Draw: 'Choose a color and draw freehand.',
  'Erase a drawing': 'Touch a stroke to erase it.',
  'Fog of war': 'Cover or reveal the map, one area at a time.',
  'Ping the map': 'Click to signal a location without changing the view.',
  'Pan player view': 'Shift-click to center the TV and online maps. Shift-drag to pan.',
  'Track miniatures': 'Pick a seat or press 1–9, then tap a square. Drag to pan your own map.',
  'Pause token movement': 'Space · Lock all tokens. Leave the camera and timers running.',
  'Resume token movement': 'Space · Allow the table to move tokens again.',
  'More map tools': 'Draw, ping, edit walls, adjust lighting or manage tokens and the grid.',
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
// Keep common play tools in the same order. Map preparation and drawing
// commands only mount when the GM asks for them.
type ToolAction = {
  name: string
  short?: string
  icon: LucideIcon
  run: () => void
  pressed?: boolean
  disabled?: boolean
}
type ToolGroup = { title: string; items: ToolAction[] }

function ToolKey({ action, full }: { action: ToolAction; full?: boolean }) {
  const { name, short, icon: Icon, run, pressed, disabled } = action
  return (
    <button
      class={(full ? 'tool-command' : 'icon-btn tool-key') + (pressed ? ' active' : '')}
      aria-label={name}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={run}
      title={full ? toolTips[name] : name}
    >
      <Icon size={18} />
      <span>{full ? name : short}</span>
    </button>
  )
}

function MapTools({
  children,
  groups,
  active,
}: {
  children: ComponentChildren
  groups?: ToolGroup[]
  active?: ToolAction
}) {
  const host = !!groups
  const [expanded, expand] = useState(false)
  const drawer = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [hint, show] = useState<{ name: string; top: number } | null>(null)
  function dismiss() {
    expand(false)
    trigger.current?.focus({ preventScroll: true })
    show(null)
  }
  useEffect(() => {
    if (!expanded) return
    const outside = (e: Event) => {
      if (
        e.target instanceof Node &&
        !drawer.current?.contains(e.target) &&
        !trigger.current?.contains(e.target)
      )
        expand(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopImmediatePropagation()
      dismiss()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    document.addEventListener('keydown', escape, true)
    drawer.current
      ?.querySelector<HTMLButtonElement>('.tool-command:not(:disabled)')
      ?.focus({ preventScroll: true })
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      document.removeEventListener('keydown', escape, true)
    }
  }, [expanded])
  function explain(target: EventTarget | null, keyboard = false) {
    const button = target instanceof Element ? target.closest('button') : null
    const name = button?.getAttribute('aria-label')
    if (!button || !name || (keyboard && !button.matches(':focus-visible'))) return show(null)
    const group = button.closest('.tools-wrap')
    if (!group) return
    const box = button.getBoundingClientRect(),
      bounds = group.getBoundingClientRect()
    show({ name, top: clamp(box.top - bounds.top + box.height / 2, 35, Math.max(35, bounds.height - 35)) })
  }
  function navigate(e: KeyboardEvent & { currentTarget: HTMLDivElement }) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
    const i = buttons.indexOf(e.target as HTMLButtonElement)
    if (i < 0) return
    e.stopPropagation()
    e.preventDefault()
    const n = buttons.length
    buttons[
      e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (i + n + (e.key === 'ArrowDown' ? 1 : -1)) % n
    ].focus()
  }
  return (
    <>
      <div
        class={'map-tools glass' + (host ? ' play-tools' : '')}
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
        onKeyDown={navigate}
      >
        {children}
        {host && (
          <>
            {active && <ToolKey action={active} />}
            <button
              ref={trigger}
              class={'icon-btn tool-key' + (expanded ? ' active' : '')}
              aria-expanded={expanded}
              aria-label="More map tools"
              onClick={() => expand(!expanded)}
            >
              <Ellipsis size={19} />
              <span>More</span>
            </button>
            <div class="undo-tools">
              <IconBtn
                label="Undo map change"
                icon={Undo2}
                size={15}
                onClick={() => undo()}
                disabled={!history.undo.length}
              />
              <IconBtn
                label="Redo map change"
                icon={Redo2}
                size={15}
                onClick={() => undo(true)}
                disabled={!history.redo.length}
              />
            </div>
          </>
        )}
      </div>
      {groups && expanded && (
        <>
          <div class="drawer-shade" aria-hidden="true" />
          <div
            ref={drawer}
            class="map-drawer"
            role="group"
            aria-label="More map tools"
            onKeyDown={navigate}
            onClick={e => {
              if (e.target instanceof Element && e.target.closest('.tool-command')) dismiss()
            }}
          >
            <IconBtn label="Close map tools" icon={X} onClick={dismiss} size={16} />
            {groups.map(group => (
              <div key={group.title} class="command-group">
                <strong>{group.title}</strong>
                {group.items.map(item => (
                  <ToolKey key={item.name} action={item} full />
                ))}
              </div>
            ))}
          </div>
        </>
      )}
      {hint && !expanded && (
        <div aria-hidden="true" class="tool-tip" style={{ top: hint.top + 'px' }}>
          <strong>{hint.name}</strong>
          <small>
            {!host && hint.name === 'Move tokens and pan'
              ? 'Drag your assigned token or pan empty space. Shift-click to ping.'
              : hint.name === 'Pan player view' && game.display.tableLock
                ? net.room
                  ? 'Pan the online view. The TV is locked.'
                  : 'Use TV setup to reposition a locked map.'
                : toolTips[hint.name]}
          </small>
        </div>
      )}
    </>
  )
}
function GMTools({
  tool,
  fog,
  paused,
  free,
  pick,
}: {
  tool: Tool
  fog: boolean
  paused: boolean
  free: boolean
  pick: (t: Tool) => void
}) {
  const b = board(),
    locked = !!game.display.tableLock
  function option(key: Tool, name: string, short: string, icon: LucideIcon, toggle = false): ToolAction {
    const pressed = key === tool || (key === 'hide' && fog)
    return { name, short, icon, pressed, run: () => pick(toggle && pressed ? 'move' : key) }
  }
  const primary: ToolAction[] = [
    option('move', 'Move tokens and pan', 'Move', Hand),
    option('measure', 'Measure distance', 'Measure', Ruler),
    option('hide', 'Fog of war', 'Fog', CloudFog),
    option('minis', 'Track miniatures', 'Minis', Footprints, true),
    {
      ...option('camera', 'Pan player view', net.room ? 'Players' : 'Pan TV', MonitorUp, true),
      disabled: locked && !net.room,
    },
    {
      name: paused ? 'Resume token movement' : 'Pause token movement',
      short: paused ? 'Resume' : 'Pause',
      icon: paused ? Play : Pause,
      pressed: paused,
      run: toggleMovement,
    },
  ]
  const walls = option('walls', 'Walls', 'Walls', BrickWall, true)
  const drawing = [
    option('draw', 'Draw', 'Draw', Pencil),
    option('erase', 'Erase a drawing', 'Erase', Eraser),
    option('ping', 'Ping the map', 'Ping', MapPin),
  ]
  const groups: ToolGroup[] = [
    { title: 'Draw & mark', items: drawing },
    {
      title: 'Map setup',
      items: [
        walls,
        { name: 'Lighting', icon: Flame, run: () => open('lighting') },
        { name: 'Map assets', icon: Package, run: () => open('assets') },
        {
          name: 'Toggle grid',
          icon: Grid3X3,
          pressed: b.grid,
          run: () => {
            checkpoint()
            b.grid = !b.grid
            change()
          },
        },
        { name: 'Map settings', icon: Settings2, run: () => open('boardSettings') },
      ],
    },
    {
      title: 'Characters',
      items: [
        { name: 'Manage tokens', icon: UsersRound, run: () => open('tokens') },
        {
          name: 'GM free move',
          icon: Ghost,
          disabled: paused || tool === 'minis',
          pressed: free,
          run: toggleFreedom,
        },
        { name: 'Preview player sight', icon: Eye, run: () => preview() },
      ],
    },
  ]
  return (
    <MapTools groups={groups} active={walls.pressed ? walls : drawing.find(t => t.pressed)}>
      {primary.map(item => (
        <ToolKey action={item} key={item.name} />
      ))}
    </MapTools>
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
  paused?: boolean
  moveStamp?: string
  camera?: Point & { key: string }
  panDisplay?: (p: Point) => void
  guides?: PlacementGuide[]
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
  if (!token || movementPaused() || (player && token.hidden)) return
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
  paused = false,
  moveStamp = '',
  camera,
  panDisplay,
  guides,
}: MapProps) {
  const host = mode === 'gm',
    screen = mode === 'screen'
  const locked = host && !!game.display.tableLock
  const [hud, showHUD] = useState<{ id: string; x: number; y: number } | null>(null)
  const [cameraDrag, moveCamera] = useState<Point | null>(null)
  const [focusMark, focusAt] = useState<Point | null>(null)
  const focusTimer = useRef(0)
  const [ignored, ignoreCamera] = useState('')
  const holdTimer = useRef(0)
  const previewFrame = useRef(0)
  const hudToken = hud && host && b.tokens.find(t => t.id === hud.id)
  const hudActor = hudToken && actor(hudToken.id)
  const [box, size] = useSize<HTMLDivElement>()
  const plane = useRef<HTMLDivElement>(null)
  const viewing = host && !!ui.eyes
  const placing = host ? people.find(a => ui.placement === a.id) : undefined
  const [chosen, toolSet] = useState<Tool>(() => (host && ui.wallEditor === game.scene ? 'walls' : 'move')),
    [color, setColor] = useState(colors[0])
  const placingAsset = host && !viewing ? ui.assetDraft : null
  const [assetCursor, pointAsset] = useState<Point | null>(null)
  const [draggedAsset, dragAsset] = useState<MapAsset | null>(null)
  const tool = placingAsset
    ? 'asset'
    : placing
      ? 'place'
      : viewing || (chosen === 'camera' && locked && !net.room)
        ? 'move'
        : chosen
  const mini = host && tool === 'minis'
  const physical = host && game.display.minis
  const free = host && !paused && ui.ignoreWalls && !mini
  const [selectedMini, selectMini] = useState('')
  const [revealMini, setRevealMini] = useState(false)
  const roster = useMemo(() => (physical ? miniatureSeats(b) : []), [physical, b, revision])
  const selected = roster.find(s => s.a.id === selectedMini)
  const shared = physical && b.tracking === 'party' && b.partyMarker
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
    moveStamp: string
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
  const sentCenter = camera && ignored !== camera.key ? camera : undefined
  const target = screen ? (follow ? b.tokens.find(t => t.id === turn) || center : center) : sentCenter
  const direction = rotate ? -1 : 1
  const dx =
    screen && cameraDrag
      ? (0.5 - cameraDrag.x) * w
      : pan.x + (offset.x / 100) * size.width * direction + (target ? (0.5 - target.x) * w : 0)
  const dy =
    screen && cameraDrag
      ? (0.5 - cameraDrag.y) * h
      : pan.y + (offset.y / 100) * size.height * direction + (target ? (0.5 - target.y) * h : 0)
  const tvView = host ? viewportOnMap(b, game.display, monitor, scene().tvCenter) : null
  function directCamera(p: Point) {
    if (locked && !net.room) return
    aimCamera(p)
    focusAt(p)
    clearTimeout(focusTimer.current)
    focusTimer.current = window.setTimeout(() => focusAt(null), 1450)
  }
  function cameraStart() {
    if (screen) return { x: 0.5 - dx / (w || 1), y: 0.5 - dy / (h || 1) }
    const active =
      game.display.follow &&
      !game.display.minis &&
      game.display.initiative &&
      b.tokens.find(
        t =>
          t.id === turn &&
          sight.visible.has(t.id) &&
          (game.display.enemyOrder || actor(t.id)?.kind !== 'Enemy'),
      )
    const view = active ? viewportOnMap(b, game.display, monitor, active) : tvView!
    return { x: view.x, y: view.y }
  }
  useLayoutEffect(() => {
    if (screen && !panDisplay && gesture.current?.mode === 'camera') {
      gesture.current = null
      contacts.current.clear()
      moveCamera(null)
    }
  }, [screen, !!panDisplay])
  useLayoutEffect(() => {
    if (!camera) return
    // A camera jump changes the map coordinate under a held pointer. Release
    // the draft so a player's mouse-up cannot send an unintended token move.
    gesture.current = null
    contacts.current.clear()
    setGhost(null)
    measure([])
    setPan({ x: 0, y: 0 })
  }, [camera?.key])
  useLayoutEffect(() => {
    if (gesture.current?.token && gesture.current.mode === 'move') {
      gesture.current = null
      clearTimeout(holdTimer.current)
      setGhost(null)
    }
  }, [paused, moveStamp])
  useEffect(
    () => () => {
      clearTimeout(focusTimer.current)
      clearTimeout(holdTimer.current)
      cancelAnimationFrame(previewFrame.current)
      if (host && gesture.current?.mode === 'camera') hooks.panTV(null)
    },
    [],
  )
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
    if (camera) ignoreCamera(camera.key)
    zoomSet(1)
    setPan({ x: 0, y: 0 })
  }
  function pick(t: Tool) {
    if (t === 'minis' && ui.ignoreWalls) {
      ui.ignoreWalls = false
      toast('Miniature moves follow walls and painted fog.')
    }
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
      if (hud || (e.key === 'Escape' && document.querySelector('.map-drawer'))) return
      if (
        !ui.stack.length &&
        !viewing &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        !(e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]')) &&
        physical &&
        (mini || tool === 'move') &&
        b.tracking !== 'party' &&
        b.tracking !== 'manual' &&
        /^[1-9]$/.test(e.key) &&
        !e.repeat &&
        !gesture.current
      ) {
        const seat = roster.find(s => s.number === Number(e.key))
        e.preventDefault()
        selectMini(seat?.a.id || '')
        if (!seat) return toast('No visible miniature in seat ' + e.key + '.')
        pick('minis')
        return
      }
      if (e.key === 'Escape' && !ui.stack.length && mini) {
        e.preventDefault()
        gesture.current = null
        pick('move')
        return
      }
      if (
        e.key === 'Escape' &&
        !ui.stack.length &&
        (tool === 'camera' || gesture.current?.mode === 'camera')
      ) {
        e.preventDefault()
        gesture.current = null
        moveCamera(null)
        hooks.panTV(null)
        focusAt(null)
        if (tool === 'camera') pick('move')
        return
      }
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
  }, [host, tool, anchor, viewing, hud, physical, roster])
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
    if (token && game.movementPaused) return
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
    if ((screen && !panDisplay) || e.button > 1 || hud) return
    e.preventDefault()
    if (locked && !net.room && e.button === 0 && (tool === 'camera' || (e.shiftKey && !viewing))) {
      toast('Table locked. Use Reposition miniatures to move the TV map.')
      return
    }
    const p = local(e)
    const first = { x: e.clientX, y: e.clientY }
    contacts.current.set(e.pointerId, first)
    e.currentTarget.setPointerCapture(e.pointerId)
    if (contacts.current.size >= 2) {
      clearTimeout(holdTimer.current)
      if (host && gesture.current?.mode === 'camera') hooks.panTV(null)
      moveCamera(null)
      pinch.current = { d: distance() || 1, z: zoom }
      gesture.current = null
      pick(placing || placingAsset ? 'move' : tool)
      return
    }
    const el = (e.target as Element).closest<HTMLElement>('[data-token]')
    const token =
      !screen && !viewing && !placing && e.button === 0 && el && (host || el.dataset.token === controlled)
        ? b.tokens.find(t => t.id === el.dataset.token)
        : undefined
    const mode: Tool = screen
      ? 'camera'
      : e.button === 1
        ? 'move'
        : e.shiftKey && !viewing
          ? host
            ? 'camera'
            : 'ping'
          : mini && physical && b.tracking === 'manual'
            ? revealMini
              ? 'reveal'
              : 'hide'
            : tool
    const prop = (e.target as Element).closest<HTMLElement>('[data-asset]')
    const asset =
      mode === 'move' && e.button === 0 && host && !viewing && prop && !token
        ? b.assets?.find(a => !a.locked && a.id === prop.dataset.asset)
        : undefined
    if (mode === 'camera') focusAt(null)
    if (mode === 'asset') pointAsset(assetPosition(b, p, free || e.altKey))
    const g = {
      id: e.pointerId,
      asset,
      start: first,
      origin: mode === 'camera' ? cameraStart() : pan,
      moveStamp,
      mode,
      token,
      wallStart: mode === 'walls' ? beginPoint(p, e.altKey) : p,
      path: { color, points: [p] },
      fog: new Set(mode === 'hide' || mode === 'reveal' ? b.fog : []),
      last: p,
      moved: false,
    }
    gesture.current = g
    if (host && token && e.pointerType === 'touch' && mode === 'move') {
      clearTimeout(holdTimer.current)
      holdTimer.current = window.setTimeout(() => {
        if (gesture.current !== g || g.moved) return
        gesture.current = null
        contacts.current.clear()
        showHUD({ id: token.id, ...first })
      }, 490)
    }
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
      if (screen) return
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
    clearTimeout(holdTimer.current)
    if (g.mode === 'camera') {
      const point = dragCenter(g.origin, dx, dy, w, h, rotate)
      moveCamera(point)
      // During a drag only the TV needs live point updates. Share one
      // full frame with the room on release, even on slow laptops.
      if (host && !locked) {
        cancelAnimationFrame(previewFrame.current)
        previewFrame.current = requestAnimationFrame(() => {
          if (gesture.current === g) hooks.panTV(point)
        })
      }
    } else if (g.mode === 'asset') pointAsset(assetPosition(b, p, free || e.altKey))
    else if (g.mode === 'move' || g.mode === 'minis') {
      if (g.asset)
        dragAsset({
          ...g.asset,
          ...assetPosition(b, { x: g.asset.x + dx / w, y: g.asset.y + dy / h }, free || e.altKey),
        })
      else if (g.mode === 'move' && g.token) {
        if (!paused && g.moveStamp === moveStamp)
          setGhost({ ...g.token, ...tokenTarget(b, p, g.token.size, free) })
      } else {
        // Pan limits belong to the map edges, even after a GM picks an
        // off-center starting point for a zoomed-in player.
        const x0 = (sentCenter?.x ?? 0.5) * w
        const y0 = (sentCenter?.y ?? 0.5) * h
        setPan({
          x: clamp(g.origin.x + dx, x0 - w - size.width * 0.32, x0 + size.width * 0.32),
          y: clamp(g.origin.y + dy, y0 - h - size.height * 0.32, y0 + size.height * 0.32),
        })
      }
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
    clearTimeout(holdTimer.current)
    const g = gesture.current
    if (!g || e.pointerId !== g.id) return
    const p = local(e)
    if (g.mode === 'camera') {
      moveCamera(null)
      if (e.type === 'pointerup') {
        const point = g.moved
          ? dragCenter(g.origin, e.clientX - g.start.x, e.clientY - g.start.y, w, h, rotate)
          : p
        if (screen) {
          if (g.moved) panDisplay?.(point)
        } else if (host) directCamera(point)
      } else if (host) hooks.panTV(null)
    } else if (e.type === 'pointerup') {
      if (g.mode === 'asset' && host && ui.assetDraft) {
        commitAsset(assetPosition(b, p, free || e.altKey))
        if (!ui.assetDraft) pick('move')
      } else if (g.mode === 'minis' && physical && !g.moved && g.moveStamp === moveStamp) {
        const door = hitWall(b, p, 0.2)
        if (door?.kind === 'door') toggleDoor(door)
        else if (plane.current?.contains(document.elementFromPoint(e.clientX, e.clientY)))
          moveMiniature(selected?.a.id || '', p)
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
        if (g.moved) {
          if (!paused && g.moveStamp === moveStamp) move?.(g.token.id, p)
        } else if (host) open('quick', g.token.id)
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
      fogRuns(veil ? [...veil] : b.fog, b)
        .map(r => 'M' + r.x + ',' + r.y + 'h' + (r.length + 0.01) + 'v1.01H' + r.x + 'z')
        .join(''),
    [veil, b.fog, cols, b.gridOrigin],
  )
  const miniFog = mini && physical && b.tracking === 'manual'
  const isFog = tool === 'hide' || tool === 'reveal' || miniFog
  const making = tool === 'walls'
  const origin = ghost && b.tokens.find(t => t.id === ghost.id)
  const blocked =
    !free && origin && ghost && movementBlocked(b, origin, ghost) ? { from: origin, to: ghost } : null
  const trace = ghost && !blocked ? { ...b, tokens: b.tokens.map(t => (t.id === ghost.id ? ghost : t)) } : b
  // Local camera motion changes only the projection. GM mutations increment
  // revision, token previews change the trace, and guests receive fresh boards.
  const viewer = viewing && ui.eyes !== '*' ? ui.eyes : ''
  const sight = useMemo(
    () => (shared && !viewer ? partySight(trace, people) : visibility(trace, people, viewer)),
    [trace, people, viewer, shared, revision],
  )
  const eyes = !viewing
    ? []
    : people.filter(
        a =>
          !a.hidden &&
          b.tokens.some(
            t => t.id === a.id && !t.hidden && (t.sight ?? a.kind !== 'Enemy') && !fogged(b, t),
          ),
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
  const targetMark = host && (cameraDrag || focusMark || (tool === 'camera' ? cameraStart() : null))
  const cursor = wallTool === 'adjust' ? undefined : walls[0]?.b
  const wallLen = walls.length && cursor ? distanceInCells(b, walls[0].a, cursor) * b.scale : 0
  return (
    <div
      style={margins}
      data-paused={paused ? 'true' : undefined}
      data-drag-screen={screen && panDisplay ? 'true' : undefined}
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
          const token = (e.target as Element).closest<HTMLElement>('[data-token]')
          if (host && !viewing && token?.dataset.token) {
            clearTimeout(holdTimer.current)
            gesture.current = null
            contacts.current.clear()
            setGhost(null)
            showHUD({ id: token.dataset.token, x: e.clientX, y: e.clientY })
            return
          }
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
              <pattern
                id={gridId}
                width="1"
                height="1"
                patternUnits="userSpaceOnUse"
                patternTransform={
                  b.gridOrigin ? 'translate(' + b.gridOrigin.x + ' ' + b.gridOrigin.y + ')' : undefined
                }
              >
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
          {guides && (
            <div class="placement-guides" aria-label="Miniature positions">
              {guides.map(g => (
                <span
                  key={g.number}
                  style={{
                    top: g.y * 100 + '%',
                    left: g.x * 100 + '%',
                    width: (g.size * w) / cols + 'px',
                    fontSize: clamp(((g.size * w) / cols) * 0.48, 10, 54) + 'px',
                    transform: 'translate(-50%,-50%)' + (rotate ? ' rotate(180deg)' : ''),
                  }}
                >
                  {g.number}
                </span>
              ))}
            </div>
          )}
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
              {(tool === 'move' || (mini && !miniFog)) &&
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
            if (viewing && shared && !viewer && a.kind !== 'Enemy') return null
            const pos = !blocked && ghost?.id === t.id ? ghost : t
            const px = (0.9 * t.size * w) / cols
            const classes = [
              'map-token',
              a.kind,
              turn === t.id ? 'turn' : '',
              a.hidden || t.hidden || fogged(b, t) || (host && !sight.visible.has(t.id)) ? 'hidden' : '',
              controlled === t.id ? 'owned' : '',
              mini && physical && !shared && !miniFog && t.id === selected?.a.id ? 'mini-active' : '',
              shared && !viewing && a.kind !== 'Enemy' ? 'individual-position' : '',
            ].join(' ')
            return (
              <button
                data-token={t.id}
                key={t.id}
                type="button"
                tabIndex={!viewing && (host || controlled === t.id) ? 0 : -1}
                aria-label={a.name + ' token'}
                title={
                  a.name +
                  (a.conditions.length ? ' · ' + a.conditions.join(', ') : '') +
                  (host && !viewing ? ' · Right-click for actions' : '')
                }
                aria-haspopup={host && !viewing ? 'dialog' : undefined}
                aria-keyshortcuts={host && !viewing ? 'Shift+F10' : undefined}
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
                  if (host && (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) {
                    e.preventDefault()
                    e.stopPropagation()
                    const r = e.currentTarget.getBoundingClientRect()
                    showHUD({ id: t.id, x: r.x + r.width / 2, y: r.y + r.height / 2 })
                    return
                  }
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
                    if (!paused) move?.(t.id, { x: t.x + d[e.key][0] / cols, y: t.y + d[e.key][1] / rows })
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
          {shared && !viewing && (
            <span
              class="party-marker"
              aria-label="Party position"
              title="Party marker"
              style={{ top: shared.y * 100 + '%', left: shared.x * 100 + '%', width: w / cols + 'px' }}
            >
              <UsersRound size="64%" />
            </span>
          )}
          {line.length === 2 && (
            <div class="measure-label" style={{ top: line[1].y * 100 + '%', left: line[1].x * 100 + '%' }}>
              {+(pointsDistance(line[0], line[1], cols, rows) * b.scale).toFixed(1)} {b.unit}
            </div>
          )}
          {targetMark && tvView && (
            <div
              class="camera-target"
              style={{ left: targetMark.x * 100 + '%', top: targetMark.y * 100 + '%' }}
              aria-hidden="true"
            >
              {tvView.w > 0 && tvView.h > 0 && (
                <span style={{ width: tvView.w * w + 'px', height: tvView.h * h + 'px' }} />
              )}
              <Crosshair size={31} />
              <b>Player view</b>
            </div>
          )}
          {pin && (
            <div key={pin.at} class="ping" style={{ top: pin.y * 100 + '%', left: pin.x * 100 + '%' }}>
              <span>{pin.label}</span>
            </div>
          )}
        </div>
      </div>
      {hud && hudActor && hudToken && !viewing && host && (
        <TokenHUD a={hudActor} token={hudToken} point={hud} dismiss={() => showHUD(null)} />
      )}
      {!host && paused && (
        <div class="movement-notice" role="status">
          <Pause size={14} fill="currentColor" /> Movement paused
        </div>
      )}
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
              {tool === 'camera' && host && (
                <div class="tool-extra glass camera-tool">
                  <MonitorUp size={16} />
                  <strong>{locked ? 'Online only' : 'Player view'}</strong>
                  <small>Click to center · Drag to pan</small>
                  <button onClick={() => directCamera({ x: 0.5, y: 0.5 })}>Recenter</button>
                  <button aria-label="Finish panning" title="Finish panning" onClick={() => pick('move')}>
                    <X size={16} />
                  </button>
                </div>
              )}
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
              {mini && (
                <MiniatureBar
                  roster={roster}
                  selected={selected}
                  choose={s => selectMini(s.a.id)}
                  reveal={revealMini}
                  paint={setRevealMini}
                  coverAll={() => fogAll(true)}
                  exit={() => pick('move')}
                />
              )}
              {isFog && !mini && (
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
              {host ? (
                <GMTools tool={tool} fog={isFog && !mini} paused={paused} free={free} pick={pick} />
              ) : (
                <MapTools>
                  {guestTools.map(([k, Icon, title]) => (
                    <IconBtn
                      key={k}
                      label={title}
                      icon={Icon}
                      active={k === tool}
                      pressed={k === tool}
                      onClick={() => pick(k)}
                    />
                  ))}
                </MapTools>
              )}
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
      paused={movementPaused()}
      moveStamp={ui.moveStamp}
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
  const [aligning, align] = useState(false)
  const original = useRef({ columns: b.columns, fog: b.fog, aspect: b.aspect, gridOrigin: b.gridOrigin })
  const locked = !!game.display.tableLock
  const protect = !!(net.room || net.display || b.fog.length)
  function setMap(image: string) {
    if (b.image === image || tableProtected()) return
    checkpoint()
    const blank = !image || image === 'paper'
    const keepAspect = blank && (!b.image || b.image === 'paper')
    b.image = image
    delete b.gridOrigin
    b.columns = Math.round(b.columns)
    delete b.tracking
    delete b.partyMarker
    for (const t of b.tokens) delete t.explored
    if (!keepAspect) b.aspect = game.files[image]?.aspect || 1.5
    b.fog = protect ? coveredGrid(b) : []
    original.current = { columns: b.columns, fog: b.fog, aspect: b.aspect, gridOrigin: b.gridOrigin }
    change()
    if (protect) toast('New map covered. Use Fog of war to reveal it.')
  }
  const choices = [
    ...maps,
    ...Object.values(game.files)
      .filter(f => !f.audio && !f.pdf)
      .map(f => [f.name, f.id]),
  ]
  if (aligning)
    return (
      <GridAlignment
        b={b}
        cancel={() => align(false)}
        apply={grid => {
          if (tableProtected()) return
          checkpoint()
          b.fog = remapFog(b, grid)
          Object.assign(b, grid)
          original.current = { columns: b.columns, fog: b.fog, aspect: b.aspect, gridOrigin: b.gridOrigin }
          align(false)
          change()
        }}
      />
    )
  return (
    <Modal
      title="Map settings"
      icon={Settings2}
      footer={
        <>
          <Button label="New map" icon={MapPlus} disabled={locked} click={() => open('newMap')} />
          <div class="fill" />
          <Button primary label="Done" click={back} />
        </>
      }
    >
      <Section
        title="Background"
        action={
          <FileBtn label="Upload map" cls="small" disabled={locked} onFile={f => upload(f, setMap)} />
        }
      >
        <div class="map-library">
          {choices.map(([name, id]) => (
            <button
              disabled={locked}
              class={'map-choice ' + (b.image === id ? 'chosen' : '')}
              onClick={() => setMap(id)}
            >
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
        {b.image && b.image !== 'paper' && (
          <Button
            label="Align printed grid"
            disabled={locked}
            icon={Grid3X3}
            click={() => {
              ui.toast = ''
              align(true)
            }}
          />
        )}
        {locked && <small>Unlock the table in TV setup to change the background or grid dimensions.</small>}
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
          disabled={!!game.movementPaused}
          hint={
            game.movementPaused
              ? 'Resume movement to use GM free move.'
              : 'GM only. Drag pieces through barriers or place them off grid. Resets when you change scenes.'
          }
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
            value={+b.columns.toFixed(3)}
            step={b.gridOrigin ? 0.01 : 1}
            disabled={locked}
            min={4}
            max={80}
            set={v => {
              if (v !== b.columns && !tableProtected()) {
                checkpoint()
                b.fog = remapFog(original.current, { ...b, columns: v })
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
          Scroll to zoom. Hold Shift for finer changes. Shift-click to center the player view or Shift-drag
          to pan it. Right-click a token for actions or empty space to return to the hand tool.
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
              delete b.tracking
              delete b.partyMarker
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
                  disabled={!!game.movementPaused}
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
  const [image, setImage] = useState(initial)
  const [aligning, align] = useState(false)
  const [gridOrigin, origin] = useState<Point | undefined>()
  function background(key: string) {
    if (key !== image) {
      origin(undefined)
      across(Math.round(columns))
    }
    setImage(key)
  }
  const [cover, setCover] = useState(!!(net.room || net.display))
  const file =
    game.files[image] || (image && image !== 'paper' ? { aspect: 1.5, name: 'Map background' } : undefined)
  const aspect = file?.aspect || columns / rows
  const valid = aspect >= 1 / 6 && aspect <= 6
  function create() {
    if (!valid || tableProtected()) return
    if (game.scenes.length >= 300) {
      toast('Make room for another scene first.', true)
      return
    }
    const s = makeScene(name.trim() || 'Untitled map', scene().art)
    s.mapFirst = true
    const b = s.board
    Object.assign(b, { columns, aspect, scale, unit, image, gridOrigin, vision: 'day' })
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
  if (aligning)
    return (
      <GridAlignment
        b={{ image, columns, aspect, gridOrigin }}
        cancel={() => align(false)}
        apply={grid => {
          across(grid.columns)
          origin(grid.gridOrigin)
          align(false)
        }}
      />
    )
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
      {file && <Button label="Align printed grid" icon={Grid3X3} click={() => align(true)} />}
      <div class="line">
        <Num
          label="Columns"
          min={4}
          max={80}
          value={+columns.toFixed(3)}
          step={gridOrigin ? 0.01 : 1}
          set={across}
        />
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
