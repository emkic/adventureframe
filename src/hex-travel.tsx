import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import {
  Check,
  Crosshair,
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
  Repeat,
  Plus,
  Move,
  Trash2,
  Route,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-preact'
import { hexAt, hexCenter, hexDistance, hexId, readHex } from '../server/hex.mjs'
import {
  defaultHex,
  hasHexCover,
  journeyLabel,
  journeyLength,
  markHexes,
  maxHexColumns,
  paintHexCover,
  paintHexGrid,
  sameHexGrid,
  type HexTravel,
  type Cover,
  type HexBrush,
} from './hex'
import { realignHex } from './hex-fit'
import { HexAlignment } from './hex-alignment'
import {
  clearJourney,
  maxStops,
  partyHex,
  placeParty,
  recording,
  recordJourney,
  removeStop,
  type StopEdit,
} from './journey'
import { clamp, fogged, fullyFogged, uid, type Board, type Point } from './model'
import {
  board,
  back,
  change,
  checkpoint,
  close,
  game,
  open,
  refresh,
  scene,
  selectMapTool,
  ui,
  toast,
  movementPaused,
} from './state'
import { Button, CheckLine, Field, IconBtn, Modal, Num, Picker, Slider } from './bits'
import { quality } from './performance'

export type HexTool = HexBrush | 'party'
export function enterHexes() {
  if (!board().hex?.active) return open('hexTravel')
  selectMapTool('hex')
}

export function HexSetup({ alignFirst = false }: { alignFirst?: boolean }) {
  const b = board()
  const original = b.hex
  const locked = !!game.display.tableLock
  const [draft, set] = useState<HexTravel>(() => original || defaultHex(b))
  const [show, grid] = useState(original ? b.grid : true)
  const [aligning, align] = useState(alignFirst && !locked)
  const [visibility, cover] = useState<Cover | 'keep' | null>(null)
  const [remember, record] = useState(recording(draft))
  const [remove, forget] = useState(false)
  const [replace, swapFog] = useState(!original)
  const patch = (v: Partial<HexTravel>) => set(old => ({ ...old, ...v }))
  const shifted = !!original && !sameHexGrid(draft, original)
  const painted = !!original && !!Object.keys(original.cells).length
  const protect = shifted && painted
  const start = visibility ?? (!original || protect ? 'hidden' : 'keep')
  // A live background change starts with a solid square mask. Exchange
  // it atomically for darkness so the first hex reveal actually works.
  const full = fullyFogged(b)
  const canSwap = full && (start === 'hidden' || (start === 'keep' && draft.base === 'hidden' && !painted))
  const paused = movementPaused()
  const blocked = paused && ((shifted && !!partyHex(draft)) || remove || remember !== recording(draft))
  const ready = !!draft.unit.trim() && !blocked && !(locked && shifted)
  function apply() {
    if (!ready) return
    let next = shifted ? realignHex(b, draft, start === 'keep') : draft
    if (start !== 'keep') next = { ...next, base: start, cells: {} }
    if (remove) next = clearJourney(next)
    next = recordJourney(next, remember)
    if (remember && !recording(next))
      return toast('The route is full. Clear it or remove a stop first.', true)
    checkpoint()
    b.hex = { ...next, active: true, unit: draft.unit.trim() }
    if (canSwap && replace) b.fog = []
    b.grid = show
    ui.moveStamp = uid()
    // Persist the edited grid even when we are already on the battle map.
    game.view = 'board'
    enterHexes()
    change()
  }
  if (aligning)
    return (
      <HexAlignment
        b={b}
        initial={draft}
        cancel={() => align(false)}
        apply={hex => {
          set(hex)
          align(false)
        }}
      />
    )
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
                ui.stopEdit = null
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
      <div class="hex-map-summary">
        <div class="journey-heading">
          <small>Overland map</small>
          <h3>{scene().name}</h3>
          <small>
            {locked ? 'Unlock the table before aligning.' : 'Match two printed centers on your map.'}
          </small>
        </div>
        <Button
          label="Align to map"
          icon={Crosshair}
          click={() => {
            ui.toast = ''
            align(true)
          }}
          disabled={locked}
        />
      </div>
      <div class="line">
        <Picker
          label="Hex orientation"
          value={draft.orientation}
          disabled={locked}
          items={[
            ['pointy', 'Point up'],
            ['flat', 'Flat top'],
          ]}
          set={orientation => patch({ orientation: orientation as HexTravel['orientation'] })}
        />
        <Num
          label="Hex spacing across"
          min={2}
          max={maxHexColumns(b.aspect, draft.stretch)}
          step={0.01}
          disabled={locked}
          value={+draft.columns.toFixed(4)}
          set={columns => patch({ columns })}
        />
      </div>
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
      <div class="hex-start">
        <Picker
          label={original ? 'Map cover' : 'Starting cover'}
          value={start}
          items={[
            ...(original
              ? [
                  ['keep', protect ? 'Move painted cover to nearest hexes' : 'Keep current cover'] as [
                    string,
                    string,
                  ],
                ]
              : []),
            ['hidden', 'Dark · hide all hexes'],
            ['dim', 'Dim · tint all hexes'],
            ['opaque', 'Opaque · cover all hexes'],
            ['clear', 'Revealed · clear all hex cover'],
          ]}
          set={v => cover(v as Cover | 'keep')}
        />
        <small>
          {protect
            ? start === 'keep'
              ? 'Paint will move to the nearest cells. Check the edges privately before showing players.'
              : 'Applying a new grid replaces the painted cover. Choose the first option to move it instead.'
            : start === 'hidden'
              ? 'Players see darkness. Click a hex to dim it, make it opaque, then reveal it.'
              : start === 'dim'
                ? 'Dimmed terrain stays visible. Use Dark or Opaque to hide secrets.'
                : start === 'clear'
                  ? 'Reveals hexes. Square fog and lighting still apply.'
                  : start === 'opaque'
                    ? 'Solid, outlined tiles conceal terrain and pieces.'
                    : 'Click to cycle between dim, opaque and revealed.'}
        </small>
      </div>
      {canSwap ? (
        <CheckLine
          label="Replace full square fog with dark hexes"
          value={replace}
          set={swapFog}
          hint={
            replace
              ? 'The map stays dark. Reveal it one hex at a time.'
              : 'Square fog will block hex reveals until you clear it.'
          }
        />
      ) : (
        !!b.fog.length && (
          <small>
            {full
              ? 'Square fog covers the entire map. Choose Dark to replace it with hex cover.'
              : 'Square fog still hides parts of this map.'}{' '}
            Manage square fog in View → Fog of war.
          </small>
        )
      )}
      <CheckLine
        label="Show hex grid"
        value={show}
        set={grid}
        hint="Turn off the overlay if your map already has lines."
      />
      <CheckLine
        label="Record party route"
        value={remember}
        disabled={paused}
        hint={
          remember
            ? 'Each move adds a stop. Only the GM sees the trail.'
            : draft.route.length && !remove
              ? 'Move a single pin. Your previous route stays saved and hidden.'
              : 'Off by default. Place one pin without a trail.'
        }
        set={record}
      />
      {draft.route.length > 0 && (
        <CheckLine
          label="Clear party route"
          value={remove}
          set={v => {
            forget(v)
            if (v) record(false)
          }}
          disabled={paused}
          hint="Keep the current party location."
        />
      )}
      <details>
        <summary>Offsets and dimming</summary>
        <div class="line">
          <Num
            label="Horizontal offset"
            min={-1}
            max={1}
            step={0.001}
            disabled={locked}
            value={+draft.dx.toFixed(5)}
            set={dx => patch({ dx })}
          />
          <Num
            label="Vertical offset"
            min={-1}
            max={1}
            step={0.001}
            disabled={locked}
            value={+draft.dy.toFixed(5)}
            set={dy => patch({ dy })}
          />
        </div>
        <small>
          Offsets use fractions of one spacing. Match the map’s {+b.columns.toFixed(2)} columns for the
          calibrated scale.
        </small>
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
      </details>
      {shifted && !!partyHex(draft) && (
        <small>Locations and route stops will snap to the nearest new centers.</small>
      )}
      {!ready && (
        <small class="red">
          {blocked
            ? 'Resume movement before changing the party location.'
            : locked && shifted
              ? 'Unlock the table first.'
              : 'Enter a travel unit.'}
        </small>
      )}
    </Modal>
  )
}
const tools = [
  ['cycle', Repeat, 'Cycle', 'Click a hex to cycle its cover. Drag to cycle each crossed hex once.'],
  ['party', MapPin, 'Party pin', 'Place the party pin. Turn on Record route to connect stops.'],
  ['dim', Contrast, 'Dim', 'Tint the map. Players can still see this terrain.'],
  ['opaque', Shield, 'Opaque', 'Cover with solid, outlined tiles.'],
  ['clear', Eye, 'Reveal', 'Remove hex cover. Square fog and lighting remain.'],
  ['hidden', EyeOff, 'Hide', 'Return hexes to darkness.'],
] as const
function applyJourney(next: HexTravel) {
  if (movementPaused()) return toast('Resume movement before changing the party location.')
  if (next === board().hex) return
  checkpoint()
  board().hex = next
  ui.stopEdit = null
  change()
}
export function cancelStopEdit() {
  ui.stopEdit = null
  refresh()
}
function toggleRecord(h: HexTravel) {
  const next = recordJourney(h, !recording(h))
  if (next === h) return toast('The route is full. Clear it or remove a stop first.')
  applyJourney(next)
  if (!recording(next) && h.route.length)
    toast('Route hidden and saved. Move the pin without adding stops.')
}
export function HexPalette({
  tool,
  preview,
  set,
  finish,
}: {
  tool: HexTool
  preview?: HexTravel
  set: (t: HexTool) => void
  finish: () => void
}) {
  const h = board().hex!,
    active = recording(h)
  const route = preview?.route ?? h.route
  const label = active && route.length > 1 ? journeyLabel(journeyLength(route), h) : ''
  const caption = tools.find(([k]) => k === tool)![3]
  const edit = tool === 'party' && active ? ui.stopEdit : null
  const paused = movementPaused()
  return (
    <>
      <div class="mode-palette glass hex-palette" role="group" aria-label="Hex travel tools">
        {tools.map(([key, Icon, name, hint]) => (
          <button
            key={key}
            aria-pressed={key === tool}
            aria-label={key === 'party' ? name : name + ' hexes'}
            title={hint}
            onClick={() => set(key)}
          >
            <Icon size={17} />
            <span>{name}</span>
          </button>
        ))}
        <div class="tool-divider" />
        <button
          aria-label="Align hex grid"
          disabled={!!game.display.tableLock}
          title={
            game.display.tableLock
              ? 'Unlock the table to align the grid.'
              : 'Match hexes to the printed grid.'
          }
          onClick={() => open('hexTravel', 'align')}
        >
          <Crosshair size={17} />
          <span>Align</span>
        </button>
        <button
          aria-label="Hex settings"
          title="Grid, distance, cover and party settings"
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
      <div class={'mode-hint tool-extra glass hex-hint' + (tool === 'party' ? ' party-tools' : '')}>
        {tool !== 'party' ? (
          <>
            <strong>{label || 'Hex travel'}</strong>
            {tool === 'cycle' ? (
              <small>Click to cycle · Dim → Opaque → Revealed</small>
            ) : (
              <small>{caption}</small>
            )}
          </>
        ) : preview ? (
          <div class="party-how">
            <strong>{label || 'Party pin'}</strong>
            <span class="party-prompt">Release to place · Esc to cancel</span>
          </div>
        ) : edit ? (
          <>
            <span class="party-prompt">
              {edit.action === 'move' ? 'Choose a new hex for stop ' : 'Click to insert after stop '}
              {edit.index + 1}
            </span>
            <button onClick={cancelStopEdit}>
              <X size={14} />
              Cancel
            </button>
          </>
        ) : (
          <>
            <div class="party-how">
              <strong>{label || (active ? 'Recording route' : 'Pin only')}</strong>
              <small>
                {paused
                  ? 'Movement paused'
                  : !active
                    ? 'Click to place or move the pin'
                    : h.route.length
                      ? 'Click to add a stop · Drag a stop to move it'
                      : 'Click the first stop'}
              </small>
            </div>
            <button
              role="switch"
              aria-checked={active}
              class="record-journey"
              aria-label="Record route"
              disabled={paused}
              onClick={() => toggleRecord(h)}
            >
              <Route size={15} />
              Record route<span>{active ? 'On' : 'Off'}</span>
            </button>
            {active && !!h.route.length && (
              <button
                aria-label="Backtrack one hex stop"
                title="Remove last stop"
                disabled={paused}
                onClick={() => applyJourney(removeStop(h, h.route.length - 1))}
              >
                <Undo2 size={15} />
                <span>Back</span>
              </button>
            )}
            {active && !!h.route.length && (
              <button aria-label="Edit route" onClick={() => open('hexRoute')}>
                Edit route
              </button>
            )}
            {!active && !!partyHex(h) && (
              <button
                aria-label="Remove party pin"
                disabled={paused}
                onClick={() => applyJourney(placeParty(h, ''))}
              >
                <X size={14} />
                Remove pin
              </button>
            )}
          </>
        )}
      </div>
    </>
  )
}

export function RouteEditor() {
  const h = board().hex!
  const last = h.route.length - 1
  const pageSize = 7
  const endPage = Math.max(0, Math.floor(last / pageSize))
  const [selected, select] = useState(endPage)
  const page = Math.min(endPage, selected),
    start = page * pageSize
  const paused = movementPaused()
  function choose(index: number, action: StopEdit['action']) {
    ui.stopEdit = { index, action }
    back()
  }
  return (
    <Modal
      title="Edit route"
      icon={Footprints}
      cls="route-editor"
      footer={
        <>
          <Button
            label="Clear route"
            disabled={paused || !h.route.length}
            icon={Trash2}
            click={() => {
              applyJourney(clearJourney(h))
              back()
              toast('Trail cleared. The party pin stays in place.')
            }}
          />
          <div class="fill" />
          <Button label="Done" primary click={back} />
        </>
      }
    >
      <div class="journey-heading">
        <small>GM only · {h.route.length} stops</small>
        <h3>{journeyLabel(journeyLength(h.route), h)}</h3>
      </div>
      <p>
        Choose <strong>Move</strong> or <strong>Insert after</strong>, then click a hex on the map. The
        party is at the last stop. Clearing the route keeps the pin.
      </p>
      <div class="stop-list">
        {h.route.slice(start, start + pageSize).map((id, offset) => {
          const i = start + offset
          const length = i ? hexDistance(readHex(h.route[i - 1]), readHex(id)) : 0
          return (
            <div class="route-stop" key={i}>
              <b>{i + 1}</b>
              <div>
                <strong>{i === last ? 'Party' : i ? 'Stop ' + (i + 1) : 'Start'}</strong>
                <small>{i ? '+' + +(length * h.scale).toFixed(2) + ' ' + h.unit : '0 ' + h.unit}</small>
              </div>
              <button
                aria-label={'Move stop ' + (i + 1)}
                class="btn small"
                disabled={paused}
                onClick={() => choose(i, 'move')}
              >
                <Move size={15} /> Move
              </button>
              <button
                aria-label={'Insert after stop ' + (i + 1)}
                class="btn small"
                disabled={paused || h.route.length >= maxStops}
                onClick={() => choose(i, 'insert')}
              >
                <Plus size={15} /> Insert after
              </button>
              <IconBtn
                label={'Remove stop ' + (i + 1)}
                icon={Trash2}
                disabled={paused}
                onClick={() => {
                  applyJourney(removeStop(h, i))
                  if (last === 0) back()
                }}
              />
            </div>
          )
        })}
      </div>
      {endPage > 0 && (
        <div class="line">
          <IconBtn
            label="Previous stops"
            icon={ChevronLeft}
            disabled={!page}
            onClick={() => select(page - 1)}
          />
          <span>
            Page {page + 1} of {endPage + 1}
          </span>
          <IconBtn
            label="Next stops"
            icon={ChevronRight}
            disabled={page === endPage}
            onClick={() => select(page + 1)}
          />
        </div>
      )}
      <small>Use Undo map change to reverse a route edit. Pin only hides the saved route.</small>
    </Modal>
  )
}

// Resolve drops identically during a private drag and on pointer-up. Only
// committing a drop checkpoints the board or sends an updated player frame.
export function planParty(b: Board, key: string, from?: Point) {
  const h = b.hex!
  const marker = hexCenter(b, readHex(key))
  const index = from && recording(h) ? h.route.lastIndexOf(hexId(hexAt(b, from))) : -1
  const edit: StopEdit | undefined = ui.stopEdit ?? (index < 0 ? undefined : { index, action: 'move' })
  if (marker.x < 0 || marker.y < 0 || marker.x > 1 || marker.y > 1)
    return { next: h, error: 'Choose a hex centered on the map.' }
  if (recording(h) && h.route.length >= maxStops && edit?.action !== 'move')
    return { next: h, error: 'Route full. Remove a stop or clear the route first.' }
  return { next: placeParty(h, key, edit), marker, error: '' }
}

export function commitHex(b: Board, tool: HexTool, keys: Set<string>, p: Point, from?: Point) {
  const h = b.hex
  if (!h?.active) return
  if (tool === 'party') {
    if (movementPaused()) return toast('Resume movement before moving the travel party.')
    const key = hexId(hexAt(b, p))
    const { next, marker, error } = planParty(b, key, from)
    if (!marker) return toast(error)
    if (next === h) {
      if (ui.stopEdit) cancelStopEdit()
      return
    }
    applyJourney(next)
    if (key === partyHex(next) && fogged(b, marker))
      toast('Pin hidden from players. Reveal this hex to show the party.')
  } else {
    if (!keys.size) return
    const next = markHexes(h, keys, tool)
    if (next === h) return
    checkpoint()
    b.hex = next
    change()
  }
}
export function HexLayer({
  b,
  width,
  mask,
  gm,
  draft,
  paint,
}: {
  b: Board
  width: number
  mask: boolean
  gm: boolean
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
    } else paintHexGrid(ctx, b)
  }, [
    h.columns,
    h.dx,
    h.dy,
    h.orientation,
    h.angle,
    h.stretch,
    h.base,
    h.shade,
    mask && h.cells,
    b.aspect,
    b.grid,
    b.gridOpacity,
    max,
    draft,
    paint,
    gm,
    mask,
  ])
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
export function TravelMarker({
  b,
  gm,
  width,
  editing = false,
}: {
  b: Board
  gm: boolean
  width: number
  editing?: boolean
}) {
  const h = b.hex!,
    last = partyHex(h)
  if (!h.active || !last) return null
  const p = hexCenter(b, readHex(last))
  const size = clamp((width / h.columns) * 0.66, 14, 54)
  const stops = gm && recording(h) ? h.route.map(k => hexCenter(b, readHex(k))) : []
  return (
    <>
      {stops.length > 1 && (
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
            points={stops.map(v => v.x * h.columns + ',' + (v.y * h.columns) / b.aspect).join(' ')}
          />
        </svg>
      )}
      <div
        class={'travel-pin' + (gm && fogged(b, p) ? ' covered' : '')}
        aria-label="Travel party"
        style={{
          top: p.y * 100 + '%',
          left: p.x * 100 + '%',
          width: size + 'px',
          height: size + 'px',
        }}
      >
        <MapPin size="66%" />
      </div>
      {editing &&
        stops.length > 0 &&
        stops.map((v, i) => {
          const hot = ui.stopEdit?.index === i
          if (!hot && i < stops.length - 100) return null
          return (
            <span
              key={i}
              class={
                'route-index' + (hot ? ' chosen' : '') + (i === stops.length - 1 ? ' destination' : '')
              }
              style={{ left: v.x * 100 + '%', top: v.y * 100 + '%' }}
            >
              {i + 1}
            </span>
          )
        })}
    </>
  )
}
