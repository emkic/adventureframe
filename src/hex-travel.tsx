import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import {
  Check,
  Eye,
  EyeOff,
  Footprints,
  Hexagon,
  MapPin,
  Settings2,
  Contrast,
  Shield,
  Grid3X3,
  Undo2,
} from 'lucide-preact'
import { hexAt, hexCenter, hexId, readHex } from '../server/hex.mjs'
import {
  defaultHex,
  hasHexCover,
  journeyLabel,
  journeyLength,
  markHexes,
  paintHexCover,
  paintHexGrid,
  sameHexGrid,
  type HexTravel,
  type Cover,
} from './hex'
import { clamp, fogged, uid, type Board, type Point } from './model'
import {
  board,
  back,
  change,
  checkpoint,
  close,
  game,
  open,
  scene,
  ui,
  toast,
  movementPaused,
} from './state'
import { Button, CheckLine, Field, Modal, Num, Picker, Slider } from './bits'
import { quality } from './performance'

export type HexTool = Cover | 'party'
export function enterHexes() {
  if (!board().hex?.active) return open('hexTravel')
  ui.hexEditor = scene().id
  ui.placement = ui.eyes = ''
  ui.assetDraft = null
  game.view = 'board'
  close()
  change()
}

export function HexSetup() {
  const b = board()
  const original = b.hex
  const [draft, set] = useState<HexTravel>(() => original || defaultHex(b))
  const [show, grid] = useState(original?.active ? b.grid : true)
  const [cover, hide] = useState(false)
  const [reset, clear] = useState(false)
  const [remove, forget] = useState(false)
  const patch = (v: Partial<HexTravel>) => set(old => ({ ...old, ...v }))
  const shifted = !!original && !sameHexGrid(draft, original)
  const protect = shifted && hasHexCover(original)
  const locked = !!game.display.tableLock
  const ready = !!draft.unit.trim() && !(movementPaused() && (shifted || remove) && !!draft.route.length)
  function apply() {
    if (!ready) return
    checkpoint()
    b.hex = {
      ...draft,
      active: true,
      unit: draft.unit.trim(),
      ...(protect || cover
        ? ({ base: 'hidden', cells: {} } as const)
        : reset
          ? ({ base: 'clear', cells: {} } as const)
          : {}),
      route: shifted || remove ? [] : draft.route,
    }
    b.grid = show
    ui.moveStamp = uid()
    enterHexes()
  }
  return (
    <Modal
      title="Hex travel"
      icon={Hexagon}
      cls="hex-setup"
      footer={
        <>
          {original?.active && (
            <Button
              label="Use squares"
              icon={Grid3X3}
              click={() => {
                checkpoint()
                b.hex = { ...original, active: false }
                ui.moveStamp = uid()
                close()
                change()
                if (hasHexCover(original))
                  toast('Square grid restored. Hex cover stays in place until you clear it.')
              }}
            />
          )}
          <div class="fill" />
          <Button label="Cancel" click={back} />
          <Button
            label={original?.active ? 'Apply hex settings' : 'Start hex travel'}
            primary
            click={apply}
            disabled={!ready}
          />
        </>
      }
    >
      <div class="journey-heading">
        <small>Overland map</small>
        <h3>{scene().name}</h3>
      </div>
      <div class="line">
        <Picker
          label="Hex orientation"
          value={draft.orientation}
          items={[
            ['pointy', 'Point up'],
            ['flat', 'Flat top'],
          ]}
          set={orientation => patch({ orientation: orientation as HexTravel['orientation'] })}
        />
        <Num
          label="Hex spacing across"
          value={+draft.columns.toFixed(2)}
          min={4}
          max={80}
          step={0.1}
          disabled={locked}
          set={columns => patch({ columns })}
        />
      </div>
      <small>
        Each hex is one step between centers. Match the map’s {+b.columns.toFixed(2)} columns to use the
        calibrated miniature scale.{locked ? ' Unlock the table before resizing.' : ''}
      </small>
      <div class="line">
        <Num
          label="Distance per hex"
          value={draft.scale}
          min={0.1}
          max={1000}
          step={0.1}
          set={scale => patch({ scale })}
        />
        <Field label="Travel unit" max={12} value={draft.unit} set={unit => patch({ unit })} />
      </div>
      <CheckLine
        label="Show hex grid"
        value={show}
        set={grid}
        hint="You can hide the lines and still paint or measure hexes."
      />
      <label class="field">
        <span>Dimmed hex opacity · {draft.shade}%</span>
        <Slider
          label="Dimmed hex opacity"
          min={5}
          max={95}
          step={5}
          value={draft.shade}
          set={shade => patch({ shade })}
        />
      </label>
      <details>
        <summary>Align an existing hex map</summary>
        <div class="line">
          <Num
            label="Horizontal offset"
            min={-1}
            max={1}
            step={0.01}
            disabled={locked}
            value={draft.dx}
            set={dx => patch({ dx })}
          />
          <Num
            label="Vertical offset"
            min={-1}
            max={1}
            step={0.01}
            disabled={locked}
            value={draft.dy}
            set={dy => patch({ dy })}
          />
        </div>
        <small>Shift by fractions of a hex. Square alignment and existing square fog stay in place.</small>
      </details>
      {protect ? (
        <p class="hint">
          Changing the grid resets the route and covers the new grid to protect previously hidden locations.
        </p>
      ) : (
        <>
          <CheckLine
            label="Hide all hexes"
            hint="Start under fog and reveal the places the party reaches."
            value={cover}
            set={v => {
              hide(v)
              clear(false)
            }}
          />
          {hasHexCover(original) && (
            <CheckLine
              label="Clear all hex cover"
              hint="Reveal all terrain except for square fog and lighting."
              value={reset}
              set={v => {
                clear(v)
                hide(false)
              }}
            />
          )}
        </>
      )}
      {!!draft.route.length && !shifted && (
        <CheckLine label="Clear party route" value={remove} set={forget} disabled={movementPaused()} />
      )}
      {shifted && !protect && !!draft.route.length && <small>Changing the grid resets your route.</small>}
      {!ready && (
        <small class="red">
          {draft.unit.trim()
            ? 'Resume movement before resetting the party marker.'
            : 'Enter a distance unit.'}
        </small>
      )}
      {!!b.fog.length && (
        <small>This map also has square fog. Manage it separately under View → Fog of war.</small>
      )}
    </Modal>
  )
}
const tools = [
  ['party', Footprints, 'Party', 'Tap hexes to mark your route. Only the current position is shared.'],
  ['hidden', EyeOff, 'Hide', 'Cover terrain with black fog. Drag across several hexes at once.'],
  ['opaque', Shield, 'Opaque', 'Completely conceal terrain with solid, outlined tiles.'],
  ['dim', Contrast, 'Dim', 'Tint terrain that players may still see. Adjust opacity in Setup.'],
  ['clear', Eye, 'Reveal', 'Remove hex cover. Square fog and lighting remain.'],
] as const

export function HexPalette({
  tool,
  set,
  finish,
}: {
  tool: HexTool
  set: (t: HexTool) => void
  finish: () => void
}) {
  const b = board(),
    h = b.hex!
  const label = journeyLabel(journeyLength(h.route), h)
  const caption = tools.find(([k]) => k === tool)![3]
  return (
    <>
      <div class="mode-palette glass" role="group" aria-label="Hex travel tools">
        {tools.map(([key, Icon, name, hint]) => (
          <button
            key={key}
            aria-pressed={key === tool}
            aria-label={key === 'party' ? 'Move travel party' : name + ' hexes'}
            title={hint}
            onClick={() => set(key)}
          >
            <Icon size={17} />
            <span>{name}</span>
          </button>
        ))}
        <div class="tool-divider" />
        <button
          aria-label="Hex settings"
          title="Distance, grid, visibility and route"
          onClick={() => open('hexTravel')}
        >
          <Settings2 size={17} />
          <span>Setup</span>
        </button>
        <button aria-label="Finish hex travel" title="Return to Pan" onClick={finish}>
          <Check size={17} />
          <span>Done</span>
        </button>
      </div>
      <div class="mode-hint tool-extra glass hex-hint">
        <strong>{h.route.length ? label : 'Hex travel'}</strong>
        {tool === 'party' && !!h.route.length && (
          <button
            aria-label="Backtrack one hex stop"
            title="Remove the last stop"
            disabled={movementPaused()}
            onClick={() => {
              checkpoint()
              b.hex = { ...h, route: h.route.slice(0, -1) }
              change()
            }}
          >
            <Undo2 size={15} />
          </button>
        )}
        <small>{caption}</small>
      </div>
    </>
  )
}

export function commitHex(b: Board, tool: HexTool, keys: Set<string>, p: Point) {
  const h = b.hex
  if (!h?.active) return
  if (tool === 'party') {
    if (movementPaused()) return toast('Resume movement before moving the travel party.')
    const key = hexId(hexAt(b, p))
    if (h.route.at(-1) === key) return
    const marker = hexCenter(b, readHex(key))
    if (marker.x < 0 || marker.y < 0 || marker.x > 1 || marker.y > 1)
      return toast('Choose a hex centered on the map.')
    if (h.route.length >= 2000) return toast('Start a new route in Hex settings.')
    checkpoint()
    b.hex = { ...h, route: [...h.route, key] }
    if (fogged(b, marker)) toast('Party under cover. Reveal the hex to show their position.')
  } else {
    if (!keys.size) return
    checkpoint()
    b.hex = markHexes(h, keys, tool)
  }
  change()
}

export function HexLayer({
  b,
  width,
  mask,
  gm,
  editing,
  draft,
  paint,
}: {
  b: Board
  width: number
  mask: boolean
  gm: boolean
  editing: boolean
  draft: Set<string> | null
  paint: HexTool
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const h = b.hex!
  const max = Math.min(
    quality().map,
    Math.max(1100, Math.ceil(Math.max(width, width / b.aspect) / 320) * 320),
  )
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ctx = el.getContext('2d')!
    ctx.clearRect(0, 0, el.width, el.height)
    if (mask) {
      const hex = draft && paint !== 'party' ? markHexes(h, draft, paint) : h
      paintHexCover(ctx, { ...b, hex }, gm ? 'gm' : 'player')
    } else paintHexGrid(ctx, b, Math.max(editing ? 35 : 0, b.grid ? (b.gridOpacity ?? 40) : 0))
  }, [h, b.aspect, b.grid, b.gridOpacity, max, draft, paint, editing, gm, mask])
  const w = Math.round(max * Math.min(1, b.aspect))
  return (
    <canvas
      class={'hex-layer ' + (mask ? 'hex-cover' : 'hex-grid')}
      ref={ref}
      width={w}
      height={Math.round(w / b.aspect)}
      aria-hidden="true"
      style={{ opacity: mask && gm ? 0.62 : 1 }}
    />
  )
}
export function TravelMarker({ b, gm, width }: { b: Board; gm: boolean; width: number }) {
  const h = b.hex!,
    last = h.route.at(-1)
  if (!h.active || !last) return null
  const p = hexCenter(b, readHex(last))
  const size = clamp((width / h.columns) * 0.66, 14, 54)
  return (
    <>
      {gm && h.route.length > 1 && (
        <svg
          viewBox={'0 0 ' + h.columns + ' ' + h.columns / b.aspect}
          class="hex-route"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polyline
            fill="none"
            stroke="#ffc667"
            stroke-linejoin="round"
            stroke-linecap="round"
            stroke-dasharray=".13 .16"
            stroke-width=".09"
            points={h.route
              .map(k => {
                const v = hexCenter(b, readHex(k))
                return v.x * h.columns + ',' + (v.y * h.columns) / b.aspect
              })
              .join(' ')}
          />
        </svg>
      )}
      <div
        class={'travel-pin' + (gm && fogged(b, p) ? ' covered' : '')}
        aria-label="Travel party"
        style={{ top: p.y * 100 + '%', left: p.x * 100 + '%', width: size + 'px', height: size + 'px' }}
      >
        <MapPin size="66%" />
      </div>
    </>
  )
}
