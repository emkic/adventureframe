import type { ComponentChildren } from 'preact'
import { useRef, useState, useLayoutEffect } from 'preact/hooks'
import {
  BrickWall,
  ChevronRight,
  CloudFog,
  Ellipsis,
  Eraser,
  Eye,
  Flame,
  Footprints,
  Ghost,
  Grid3X3,
  Hexagon,
  Hand,
  Lightbulb,
  Map as MapIcon,
  MapPin,
  MonitorUp,
  Package,
  Pause,
  Pencil,
  Play,
  Redo2,
  Ruler,
  Settings2,
  Undo2,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-preact'
import { IconBtn } from './bits'
import { clamp } from './model'
import { preview } from './lights'
import {
  board,
  change,
  checkpoint,
  game,
  history,
  net,
  open,
  toggleMovement,
  toast,
  ui,
  undo,
} from './state'
import { groupedTools } from './tool-preferences'

export type Tool =
  | 'move'
  | 'draw'
  | 'erase'
  | 'measure'
  | 'hide'
  | 'reveal'
  | 'ping'
  | 'walls'
  | 'hex'
  | 'lights'
  | 'place'
  | 'asset'
  | 'camera'
  | 'minis'
const guestTools: [Tool, LucideIcon, string][] = [
  ['move', Hand, 'Move tokens and pan'],
  ['measure', Ruler, 'Measure distance'],
  ['ping', MapPin, 'Ping the map'],
]

export function toggleFreedom() {
  ui.ignoreWalls = !ui.ignoreWalls
  toast(
    ui.ignoreWalls ? 'GM free move on. Walls and snapping are bypassed.' : 'GM movement follows the map.',
  )
}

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
  'Token tools': 'Track miniatures, place tokens or pause movement.',
  'View tools': 'Control fog, pan the display or check lighting and sight.',
  'Drawing tools': 'Draw a line, erase ink or ping a spot on the map.',
  'Map tools': 'Place artwork and props or adjust the grid and map.',
  Lights: 'Place and edit map lights, set token vision or light the whole map.',
  Lighting: 'Set visibility, torch ranges, timers and flicker.',
  'Map assets': 'Place props and artwork, reveal secrets or edit layers.',
  'Manage tokens': 'Place, reposition or remove characters.',
  'GM free move': 'Ignore walls and grid snapping for GM moves.',
  'Preview player sight': 'Check party sight or select one character.',
  'Toggle grid': 'Show or hide grid lines. Snapping stays the same.',
  'Hex travel': 'Cycle hex cover, align the grid or place the party on the map.',
  'Map settings': 'Grid opacity, snapping, distance and background.',
  'Undo map change': 'Ctrl or Cmd + Z',
  'Redo map change': 'Ctrl or Cmd + Shift + Z',
}

type ToolAction = {
  name: string
  short?: string
  icon: LucideIcon
  run: () => void
  pressed?: boolean
  disabled?: boolean
}
type ToolGroup = { title: string; items: ToolAction[]; icon?: LucideIcon; short?: string; active?: boolean }

function ToolKey({ action, full }: { action: ToolAction; full?: boolean }) {
  const { name, short, icon: Icon, run, pressed, disabled } = action
  const mode = !full && (name === 'Walls' || name === 'Lights')
  return (
    <button
      class={
        (full ? 'tool-command' : 'icon-btn tool-key') +
        (mode ? ' tool-mode' : '') +
        (pressed ? ' active' : '')
      }
      aria-expanded={mode ? pressed : undefined}
      aria-label={name}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={e => {
        if (mode && !pressed && !e.detail) focusPalette(e.currentTarget)
        run()
      }}
      title={full ? toolTips[name] : name}
    >
      <Icon size={18} />
      <span>{full ? name : short}</span>
      {mode && groupedTools && <ChevronRight class="category-chevron" size={11} />}
    </button>
  )
}

// Keep arrow keys inside this tool strip. Other left/right key presses
// still navigate scenes, and Space remains the table movement shortcut.
export function navigateTools(e: KeyboardEvent & { currentTarget: HTMLDivElement }) {
  if (!(e.target instanceof HTMLButtonElement) || e.altKey || e.ctrlKey || e.metaKey) return
  const button = e.target
  const group = button.closest<HTMLElement>('.map-tools,.map-drawer,.mode-palette')
  if (!group) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'ArrowLeft') {
      if (group.matches('.map-drawer')) group.querySelector<HTMLButtonElement>('.icon-btn')?.click()
      else if (group.matches('.mode-palette'))
        e.currentTarget.querySelector<HTMLButtonElement>('.map-tools [aria-expanded=true]')?.focus()
    } else if (button.matches('[aria-expanded=false]')) button.click()
    else if (button.matches('.tool-mode')) focusPalette(button)
    return
  }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
  const buttons = Array.from(group.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
  const i = buttons.indexOf(button)
  if (i < 0) return
  e.preventDefault()
  e.stopPropagation()
  const n = buttons.length
  buttons[
    e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (i + n + (e.key === 'ArrowDown' ? 1 : -1)) % n
  ].focus()
}

function focusPalette(button: HTMLElement) {
  const tools = button.closest('.tools-wrap')
  requestAnimationFrame(() => tools?.querySelector<HTMLButtonElement>('.mode-palette button')?.focus())
}

function MapTools({
  children,
  groups,
  extra,
}: {
  children: ComponentChildren
  groups?: ToolGroup[]
  extra?: ToolAction[]
}) {
  const host = !!groups
  const grouped = host && groupedTools
  const [expanded, expand] = useState('')
  const drawer = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const [hint, show] = useState<{ name: string; top: number } | null>(null)
  function dismiss() {
    expand('')
    trigger.current?.focus({ preventScroll: true })
    show(null)
  }
  useLayoutEffect(() => {
    const menu = drawer.current
    const origin = trigger.current
    if (!expanded || !menu || !origin) return
    const outside = (e: Event) => {
      if (e.target instanceof Node && !menu.contains(e.target) && !bar.current?.contains(e.target))
        expand('')
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopImmediatePropagation()
      dismiss()
    }
    const place = () => {
      if (!grouped || !menu.parentElement) return
      const r = origin.getBoundingClientRect()
      const above = r.top + r.height / 2 - menu.parentElement.getBoundingClientRect().top
      menu.style.top =
        clamp(above - menu.offsetHeight / 2, 0, menu.parentElement.clientHeight - menu.offsetHeight) + 'px'
    }
    const observer = new ResizeObserver(place)
    observer.observe(menu.parentElement!)
    observer.observe(menu)
    place()
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    document.addEventListener('keydown', escape, true)
    menu.querySelector<HTMLButtonElement>('.tool-command:not(:disabled)')?.focus({ preventScroll: true })
    return () => {
      observer.disconnect()
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      document.removeEventListener('keydown', escape, true)
    }
  }, [expanded, grouped])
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
  function category(name: string, short: string, Icon: LucideIcon, active = false) {
    const shown = expanded === name
    return (
      <button
        key={name}
        class={'icon-btn tool-key tool-category' + (shown || active ? ' active' : '')}
        aria-label={name}
        aria-expanded={shown}
        title={name}
        onClick={e => {
          trigger.current = e.currentTarget
          expand(shown ? '' : name)
        }}
      >
        <Icon size={18} />
        <span>{short}</span>
        {grouped && <ChevronRight class="category-chevron" size={11} />}
      </button>
    )
  }
  return (
    <>
      <div
        ref={bar}
        class={'map-tools glass' + (host ? ' play-tools' : '') + (grouped ? ' grouped-tools' : '')}
        role="toolbar"
        aria-orientation="vertical"
        aria-label="Map tools"
        onPointerOver={e => {
          if (e.pointerType !== 'touch') explain(e.target)
        }}
        onPointerLeave={() => show(null)}
        onFocusIn={e => explain(e.target, true)}
        onFocusOut={() => show(null)}
        onScroll={() => {
          show(null)
          expand('')
        }}
        onClick={e => {
          show(null)
          if (!(e.target instanceof Element && e.target.closest('.tool-category'))) expand('')
        }}
      >
        {children}
        {groups && (
          <>
            {grouped ? (
              <>
                <div class="tool-divider" />
                {groups.filter(g => g.icon).map(g => category(g.title, g.short!, g.icon!, g.active))}
                {extra?.map(t => (
                  <ToolKey key={t.name} action={t} />
                ))}
              </>
            ) : (
              <>
                {extra?.map(t => (
                  <ToolKey key={t.name} action={t} />
                ))}
                {category('More map tools', 'More', Ellipsis)}
              </>
            )}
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
            key={expanded}
            class={'map-drawer' + (grouped ? ' tool-submenu' : '')}
            role="group"
            aria-label={expanded}
            onClick={e => {
              if (e.target instanceof Element && e.target.closest('.tool-command')) dismiss()
            }}
          >
            <IconBtn label="Close map tools" icon={X} onClick={dismiss} size={16} />
            {groups
              .filter(group => !grouped || group.title === expanded)
              .map(group => (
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

export function PlayerTools({ tool, pick }: { tool: Tool; pick: (t: Tool) => void }) {
  return (
    <MapTools>
      {guestTools.map(([k, Icon, title]) => (
        <IconBtn
          key={k}
          label={title}
          class="tool-key"
          active={k === tool}
          pressed={k === tool}
          onClick={() => pick(k)}
        >
          <Icon size={18} />
          <span>{k === 'measure' ? 'Ruler' : k === 'move' ? 'Pan' : 'Ping'}</span>
        </IconBtn>
      ))}
    </MapTools>
  )
}

export function GMTools({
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

  const pan = option('move', 'Move tokens and pan', groupedTools ? 'Pan' : 'Move', Hand)
  const measure = option('measure', 'Measure distance', groupedTools ? 'Ruler' : 'Measure', Ruler)
  const cover = option('hide', 'Fog of war', 'Fog', CloudFog)
  const mini = option('minis', 'Track miniatures', 'Minis', Footprints, true)
  const camera = {
    ...option('camera', 'Pan player view', net.room ? 'Players' : 'Pan TV', MonitorUp, true),
    disabled: locked && !net.room,
  }
  const pause = {
    name: paused ? 'Resume token movement' : 'Pause token movement',
    short: paused ? 'Resume' : 'Pause',
    icon: paused ? Play : Pause,
    pressed: paused,
    run: toggleMovement,
  }
  const walls = option('walls', 'Walls', 'Walls', BrickWall, true)
  const lights = option('lights', 'Lights', 'Lights', Lightbulb, true)
  const lighting = { name: 'Lighting', icon: Flame, run: () => open('lighting') }
  const map = [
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
    {
      name: 'Hex travel',
      icon: Hexagon,
      pressed: tool === 'hex',
      run: () => (b.hex?.active ? pick('hex') : open('hexTravel')),
    },
    { name: 'Map settings', icon: Settings2, run: () => open('boardSettings') },
  ]
  const tokens = [
    { name: 'Manage tokens', icon: UsersRound, run: () => open('tokens') },
    {
      name: 'GM free move',
      icon: Ghost,
      disabled: paused || tool === 'minis',
      pressed: free,
      run: toggleFreedom,
    },
  ]
  const sight = { name: 'Preview player sight', icon: Eye, run: () => preview() }
  const drawing = [
    option('draw', 'Draw', 'Draw', Pencil),
    option('erase', 'Erase a drawing', 'Erase', Eraser),
    option('ping', 'Ping the map', 'Ping', MapPin),
  ]
  const groups: ToolGroup[] = groupedTools
    ? [
        {
          title: 'Token tools',
          short: 'Tokens',
          icon: UsersRound,
          active: mini.pressed || paused || free,
          items: [mini, ...tokens, pause],
        },
        {
          title: 'View tools',
          short: 'View',
          icon: MonitorUp,
          active: cover.pressed || camera.pressed,
          items: [cover, camera, sight, lighting],
        },
        {
          title: 'Drawing tools',
          short: 'Draw',
          icon: Pencil,
          active: drawing.some(t => t.pressed),
          items: drawing,
        },
        { title: 'Map tools', short: 'Map', icon: MapIcon, items: map },
      ]
    : [
        { title: 'Draw & mark', items: drawing },
        { title: 'Map setup', items: [walls, lights, lighting, ...map] },
        { title: 'Characters', items: [...tokens, sight] },
      ]
  const main = groupedTools ? [pan, measure] : [pan, measure, cover, mini, camera, pause]
  return (
    <MapTools
      key={String(groupedTools)}
      groups={groups}
      extra={groupedTools ? [walls, lights] : [walls, lights, ...drawing].filter(t => t.pressed)}
    >
      {main.map(item => (
        <ToolKey action={item} key={item.name} />
      ))}
    </MapTools>
  )
}
