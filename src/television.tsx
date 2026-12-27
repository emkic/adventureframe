import { useRef, useState } from 'preact/hooks'
import {
  Check,
  Crosshair,
  Eye,
  EyeOff,
  Flame,
  LayoutGrid,
  LockKeyhole,
  Move,
  Plus,
  RotateCw,
  Ruler,
  Trash2,
} from 'lucide-preact'
import {
  actor,
  board,
  change,
  game,
  imageSrc,
  net,
  toast,
  ui,
  scene,
  aimCamera,
  hooks,
  refresh,
  endReposition,
  toggleBlackout,
} from './state'
import { type CardSettings, type TableSettings, type Point, type Zone, clamp } from './model'
import type { Frame } from './frame'
import { Button, CheckLine, IconBtn, Modal, Num, Picker, Section, Slider, TorchTime, useSize } from './bits'
import {
  calibratedDiagonal,
  cardDefaults,
  edgeZone,
  occupiedEdges,
  physicalCell,
  rotateZone,
  seats,
  tableDefaults,
  zoneStyle,
  viewportOnMap,
  type ScreenReport,
  type Seating,
} from './tabletop'

export let monitor: ScreenReport | null = null
export function reportDisplay(metrics: ScreenReport | null) {
  monitor = metrics
}
export function screenReport(layout = true): ScreenReport {
  const box = layout ? document.querySelector<HTMLElement>('.board-box') : null
  const full = !!document.fullscreenElement || window.matchMedia('(display-mode: fullscreen)').matches
  return {
    width: full ? window.innerWidth : window.screen.width || window.innerWidth,
    height: full ? window.innerHeight : window.screen.height || window.innerHeight,
    full,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    boardWidth: box?.clientWidth,
    boardHeight: box?.clientHeight,
    mapWidth: box?.querySelector('.plane')?.getBoundingClientRect().width,
    guidePx: layout ? document.querySelector('.ruler-guide')?.getBoundingClientRect().width || 0 : 0,
  }
}
function update(patch: Partial<TableSettings>) {
  game.display.table = { ...tableDefaults(), ...game.display.table, ...patch }
  change()
}
export function ScaleControls() {
  const t = game.display.table ?? tableDefaults()
  const [measured, measure] = useState(76.2)
  const px = monitor ? physicalCell(t, monitor) : 0
  const diagonal = monitor && calibratedDiagonal(monitor, measured)
  const guide = ui.calibrate && !!monitor?.guidePx
  return (
    <Section title="Miniature scale">
      <CheckLine
        label="Auto-size grid for miniatures"
        hint="Enter your display diagonal once. Each square defaults to 1 inch (25.4 mm) on every map."
        value={t.actualSize}
        set={actualSize => update({ actualSize })}
      />
      {t.actualSize && (
        <>
          <div class="line">
            <Num
              label="Screen diagonal (in)"
              min={5}
              max={400}
              step={0.01}
              value={t.diagonal}
              set={diagonal => update({ diagonal })}
            />
            <Num
              label="Base size (mm)"
              value={t.cellMM}
              min={10}
              max={100}
              step={0.1}
              set={cellMM => update({ cellMM })}
            />
          </div>
          <div class="wrap screen-presets">
            {[32, 43, 50, 55, 65, 75].map(d => (
              <button
                class={'btn small ' + (t.diagonal === d ? 'primary' : '')}
                onClick={() => update({ diagonal: d })}
              >
                {d}″
              </button>
            ))}
            <Button label="1 inch" icon={Ruler} cls="small" click={() => update({ cellMM: 25.4 })} />
          </div>
          {monitor ? (
            <div class="panel-reading">
              <span class="state-light connected" />
              <div>
                <strong>
                  {monitor.width} × {monitor.height} · {monitor.full ? 'Full screen' : 'Windowed'} ·{' '}
                  {px.toFixed(1)} px per cell
                </strong>
                <small>
                  Full grid needs {((board().columns * t.cellMM) / 25.4).toFixed(1)} ×{' '}
                  {((board().columns * t.cellMM) / board().aspect / 25.4).toFixed(1)} inches. Oversized maps
                  crop at the edges. Use Map position to pan.
                </small>
              </div>
            </div>
          ) : (
            <small>
              Open the display and move it to your TV. Screen resolution is read from that window.
            </small>
          )}
          <small>
            For best accuracy, use full screen, 100% browser zoom and no TV overscan. Your browser cannot
            read a panel’s physical size. Switch on the reference squares to fine-tune the diagonal with a
            ruler.
          </small>
        </>
      )}
      {guide && (
        <div class="calibration-box">
          <strong>Calibrate with a ruler</strong>
          <small>
            Measure the combined width of all three squares on the display. The target is{' '}
            {(t.cellMM * 3).toFixed(1)} mm. Enter the width you actually measured.
          </small>
          <div class="line">
            <Num label="Measured width (mm)" min={1} max={2000} step={0.1} value={measured} set={measure} />
            <Button
              label="Calibrate"
              icon={Ruler}
              click={() => {
                if (!diagonal || diagonal < 5 || diagonal > 400)
                  return toast('Check the measured width of the three reference squares.', true)
                update({ actualSize: true, diagonal: +diagonal.toFixed(3) })
                toast('Scale calibrated. Measure again to check the result.')
              }}
            />
          </div>
        </div>
      )}
    </Section>
  )
}
function sizeFor(width: number, height: number, scale: number, preview = false) {
  const unit = (clamp(Math.min(width / 82, height / 43), preview ? 4 : 10, preview ? 8 : 32) * scale) / 100
  const w = Math.min(Math.max(40, width - 8), Math.max(40, height - 8), unit * 13.45)
  return { w, h: w / 2.74 }
}
export function AreaControls() {
  const table = game.display.table ?? tableDefaults()
  const { zones } = table
  const cards = table.cards ?? cardDefaults
  function setCards(patch: Partial<CardSettings>) {
    update({ cards: { ...cards, ...patch } })
  }
  const [selected, pick] = useState('')
  const [layout, orient] = useState<Seating>('Around')
  const [preview, size] = useSize<HTMLDivElement>()
  const [drag, move] = useState<Zone | null>(null)
  const dragId = useRef<number | null>(null)
  const concealed = new Set(
    board()
      .tokens.filter(t => t.hidden)
      .map(t => t.id),
  )
  const roster = game.actors.filter(a => a.kind !== 'Enemy' && !a.hidden && !concealed.has(a.id))
  const current = zones.find(z => z.id === selected) || zones[0]
  const free = roster.filter(a => !zones.some(z => z.id === a.id))
  const [pending, select] = useState('')
  const add = free.find(a => a.id === pending) || free[0]
  function put(z: Zone) {
    update({ zones: zones.map(previous => (previous.id === z.id ? z : previous)) })
  }
  function arrange() {
    const ids = roster.filter(a => a.kind === 'Hero').map(a => a.id)
    const next = seats(ids.length ? ids : roster.map(a => a.id), layout)
    pick(next[0]?.id || '')
    update({ areas: true, zones: next, ribbon: false })
  }
  const w = monitor?.viewportWidth || 16,
    h = monitor?.viewportHeight || 9
  const card = sizeFor(size.width, size.height, table.cardScale, true)
  return (
    <>
      <CheckLine
        label="Show player areas"
        value={table.areas}
        hint="Display character cards around a horizontal TV map. Cards face each seated player."
        set={areas => {
          if (areas && !zones.length) arrange()
          else update({ areas })
        }}
      />
      <CheckLine
        label="Reserve space for cards"
        hint={
          game.display.tableLock
            ? 'Table locked. Changes to card size or seating can cover the map. Unlock to update the margins.'
            : 'Keep cards at their facing edge and clear of the map. Turn off to place them freely.'
        }
        value={!!table.reserve}
        set={reserve => update({ reserve })}
      />
      <div class="line layout-choices">
        <Picker
          label="Seating layout"
          value={layout}
          items={['Around', 'Across', 'One side']}
          set={v => orient(v as Seating)}
        />
        <Button label="Seat party" icon={LayoutGrid} disabled={!roster.length} click={arrange} />
      </div>
      <div ref={preview} class="seat-preview" style={{ aspectRatio: w + '/' + h }}>
        <div class="seat-inner">
          <span>{net.display ? 'External display' : 'Table preview'}</span>
          <small>GM side ↓</small>
        </div>
        {zones.map(zone => {
          const z = drag?.id === zone.id ? drag : zone
          const a = actor(z.id)
          if (!a) return null
          return (
            <button
              key={z.id}
              class={
                'seat-card ' +
                (current?.id === z.id ? 'editing ' : '') +
                (a.hidden || concealed.has(a.id) ? 'secret' : '')
              }
              style={zoneStyle(table.reserve ? edgeZone(z) : z, card.w, card.h)}
              aria-label={'Place ' + a.name + ' area'}
              title={a.name + (a.hidden || concealed.has(a.id) ? ' · Hidden from players' : '')}
              onClick={() => pick(z.id)}
              onPointerDown={e => {
                dragId.current = e.pointerId
                e.currentTarget.setPointerCapture(e.pointerId)
                pick(z.id)
                move(z)
              }}
              onPointerMove={e => {
                if (dragId.current !== e.pointerId || !e.currentTarget.hasPointerCapture(e.pointerId))
                  return
                const r = preview.current!.getBoundingClientRect()
                move({
                  ...z,
                  x: clamp((e.clientX - r.left) / r.width, 0, 1),
                  y: clamp((e.clientY - r.top) / r.height, 0, 1),
                })
              }}
              onPointerUp={e => {
                if (dragId.current === e.pointerId && drag) put(drag)
                dragId.current = null
                move(null)
              }}
              onPointerCancel={() => {
                dragId.current = null
                move(null)
              }}
              onKeyDown={e => {
                const p: Record<string, number[]> = {
                  ArrowLeft: [-1, 0],
                  ArrowRight: [1, 0],
                  ArrowUp: [0, -1],
                  ArrowDown: [0, 1],
                }
                if (!p[e.key]) return
                e.preventDefault()
                put({
                  ...z,
                  x: clamp(z.x + p[e.key][0] * 0.02, 0, 1),
                  y: clamp(z.y + p[e.key][1] * 0.02, 0, 1),
                })
              }}
            >
              <img alt="" src={imageSrc(a.portrait)} draggable={false} />
              <strong>{a.name.split(' ')[0]}</strong>
            </button>
          )
        })}
      </div>
      <small>
        Drag a card or use its arrow keys. Seat party resets positions and hides the TV ribbon. Only visible
        heroes and allies appear.
      </small>
      {current && (
        <div class="zone-edit">
          <div class="line layout-choices">
            <Picker
              label="Selected area"
              items={zones.map(z => [z.id, actor(z.id)?.name || 'Character'])}
              value={current.id}
              set={pick}
            />
            <IconBtn
              label="Rotate area"
              icon={RotateCw}
              class="btn"
              onClick={() => put(rotateZone(current))}
            />
            <IconBtn
              label="Remove area"
              icon={Trash2}
              class="btn"
              onClick={() => update({ zones: zones.filter(z => z !== current) })}
            />
          </div>
          <div class="wrap">
            {(
              [
                ['Bottom', 0],
                ['Left', 90],
                ['Top', 180],
                ['Right', 270],
              ] as const
            ).map(([label, angle]) => (
              <button
                class={'btn small ' + (current.angle === angle ? 'primary' : '')}
                onClick={() => put(edgeZone({ ...current, angle }))}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {free.length > 0 && zones.length < 16 && (
        <div class="line layout-choices">
          <Picker label="Add character" items={free.map(a => [a.id, a.name])} value={add.id} set={select} />
          <Button
            label="Add area"
            icon={Plus}
            click={() => {
              pick(add.id)
              update({ areas: true, zones: [...zones, { id: add.id, x: 0.5, y: 0.5, angle: 0 }] })
            }}
          />
        </div>
      )}
      <Section title={'Card size · ' + table.cardScale + '%'}>
        <Slider
          label="Card size"
          min={60}
          max={175}
          step={5}
          value={table.cardScale}
          set={cardScale => update({ cardScale })}
        />
      </Section>
      <CheckLine
        label="Show TV turn ribbon"
        hint="Keep the central map clear when using seat cards. Turn details follow Visibility settings."
        value={table.ribbon}
        set={ribbon => update({ ribbon })}
      />
      <CheckLine
        label="Hide digital tokens"
        hint="Use physical miniatures on this TV."
        value={game.display.minis}
        set={v => {
          game.display.minis = v
          change()
        }}
      />
      <Section title="Seat cards">
        <Picker
          label="Card layout"
          value={cards.layout}
          items={[
            ['auto', 'Follow play'],
            ['exploration', 'Exploration'],
            ['combat', 'Combat'],
          ]}
          set={layout => setCards({ layout: layout as CardSettings['layout'] })}
        />
        <small>
          Follow play puts light and resources first during exploration, then HP and initiative in combat.
          Cards keep their size.
        </small>
        <CheckLine label="Show HP on cards" value={cards.hp} set={hp => setCards({ hp })} />
        <CheckLine
          label="Show conditions on cards"
          value={cards.conditions}
          set={conditions => setCards({ conditions })}
        />
        <CheckLine
          label="Show current turn"
          hint="Includes each seat’s initiative or crawl position."
          value={cards.turns}
          set={turns => setCards({ turns })}
        />
        <CheckLine
          label="Show next turn"
          hint="Follows the public turn order. Turn indicators require Show initiative in Visibility."
          value={cards.next}
          set={next => setCards({ next })}
        />
        <CheckLine
          label="Show light timers on cards"
          hint="Requires Show torch countdowns in Visibility."
          value={cards.timers}
          set={timers => setCards({ timers })}
        />
        <CheckLine
          label="Show system resources"
          hint="Show Shadowdark luck or remaining 5e spell slots to everyone at the TV."
          value={cards.resources}
          set={resources => setCards({ resources })}
        />
      </Section>
      <small>
        Player areas are for the TV battle map only. Showing a handout or blacking out the screen hides the
        areas.
      </small>
    </>
  )
}

export function areaInsets(
  t: TableSettings,
  ribbon: boolean,
  edges = occupiedEdges(t),
  screen?: ScreenReport | null,
  scale = t.cardScale,
) {
  const width = screen?.viewportWidth || innerWidth,
    height = screen?.viewportHeight || innerHeight
  const sideHeight = ribbon ? clamp(height * 0.106, 90, 140) : 0
  const { h } = sizeFor(width, height - sideHeight, scale)
  const reserve = Math.ceil(h + 10)
  return {
    left: (edges.left ? reserve : 0) + 'px',
    right: (edges.right ? reserve : 0) + 'px',
    top: (edges.top ? reserve : 0) + 'px',
    bottom: sideHeight + (edges.bottom ? reserve : 0) + 'px',
  }
}

export function SeatCards({ f, src }: { f: Frame; src: (key: string) => string }) {
  const [ref, size] = useSize<HTMLDivElement>()
  const t = f.table!
  const card = sizeFor(size.width, size.height, t.cardScale)
  const options = t.cards ?? cardDefaults
  const combat = options.layout === 'auto' ? f.phase === 'combat' : options.layout === 'combat'
  return (
    <div class={'seat-overlay ' + (combat ? 'combat' : 'exploration')} ref={ref} aria-label="Player areas">
      {t.zones.map(z => {
        const a = f.people.find(a => a.id === z.id)
        if (!a) return null
        const position = f.order.indexOf(z.id)
        const active = options.turns && z.id === f.active
        const next = options.next && a.upNext
        const slot =
          !options.turns || position < 0
            ? ''
            : f.phase === 'crawl'
              ? 'Crawl ' + (position + 1)
              : 'Init ' + a.initiative
        const hp = options.hp && a.hp !== null && a.max !== null
        const stats = [hp && a.hp + '/' + a.max + ' HP', slot].filter(Boolean).join(' · ')
        const conditions = options.conditions && a.conditions.join(' · ')
        return (
          <div
            key={z.id}
            class={'table-seat ' + (active ? 'acting' : next ? 'upcoming' : '')}
            style={{
              ...zoneStyle(t.reserve ? edgeZone(z) : z, card.w, card.h),
              fontSize: card.w / 13.45 + 'px',
            }}
          >
            <div class="seat-person">
              <img class="portrait" alt="" src={src(a.portrait)} />
              {(active || next) && <strong>{active ? 'Your turn' : 'Up next'}</strong>}
            </div>
            <div class="seat-details">
              <b>{a.name}</b>
              {stats && <span class="seat-stats">{stats}</span>}
              {(a.cardTimer || a.cardResource) && (
                <span class="seat-resources">
                  {a.cardTimer && (
                    <>
                      <Flame size="1em" />
                      <TorchTime timer={a.cardTimer} />
                    </>
                  )}
                  {a.cardTimer && a.cardResource && ' · '}
                  {a.cardResource}
                </span>
              )}
              {conditions && <small>{conditions}</small>}
            </div>
            {hp && <i style={{ width: clamp((100 * (a.hp || 0)) / (a.max || 1), 0, 100) + '%' }} />}
          </div>
        )
      })}
    </div>
  )
}

/** GM-only navigator. Its background is never included in a player frame. */
export function MapPosition() {
  const d = game.display
  const b = board()
  const location = scene()
  const guide = ui.reposition
  const [drag, preview] = useState<Point | null>(null)
  const pointer = useRef<number | null>(null)
  const view = viewportOnMap(
    b,
    guide?.center ? { ...d, offset: { x: 0, y: 0 } } : d,
    monitor,
    guide?.center || location.tvCenter,
  )
  const { w, h } = view
  const { x, y } = drag || view
  const follow = !d.minis && d.follow
  function point(el: HTMLElement, clientX: number, clientY: number) {
    const rect = el.getBoundingClientRect()
    return {
      x: clamp((clientX - rect.left) / rect.width, 0, 1),
      y: clamp((clientY - rect.top) / rect.height, 0, 1),
    }
  }
  function place(p: Point) {
    if (guide) {
      if (guide.step === 'move') {
        guide.center = p
        refresh()
        hooks.updateTV()
      }
      return
    }
    aimCamera(p, false)
  }
  return (
    <>
      <button
        class={'tv-navigator ' + (b.image === 'paper' ? 'paper' : '')}
        type="button"
        disabled={!!d.tableLock && guide?.step !== 'move'}
        aria-label="Choose TV map center"
        aria-describedby="tv-navigator-help"
        style={{ aspectRatio: b.aspect + '', width: 'min(100%,' + b.aspect * 205 + 'px)' }}
        onPointerDown={e => {
          if (pointer.current !== null || e.button !== 0) return
          pointer.current = e.pointerId
          e.currentTarget.setPointerCapture(e.pointerId)
          preview(point(e.currentTarget, e.clientX, e.clientY))
        }}
        onPointerMove={e => {
          if (pointer.current === e.pointerId) preview(point(e.currentTarget, e.clientX, e.clientY))
        }}
        onPointerUp={e => {
          if (pointer.current !== e.pointerId) return
          pointer.current = null
          preview(null)
          place(point(e.currentTarget, e.clientX, e.clientY))
        }}
        onPointerCancel={() => {
          pointer.current = null
          preview(null)
        }}
        onKeyDown={e => {
          const n: Record<string, number[]> = {
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
          }
          if (!n[e.key]) return
          e.preventDefault()
          const [dx, dy] = n[e.key]
          place({ x: clamp(x + dx / b.columns, 0, 1), y: clamp(y + (dy * b.aspect) / b.columns, 0, 1) })
        }}
        onClick={e => {
          if (e.detail === 0) place({ x: 0.5, y: 0.5 })
        }}
      >
        {b.image && b.image !== 'paper' ? (
          <img src={imageSrc(b.image)} draggable={false} alt="" />
        ) : (
          <i style={{ '--step': 100 / b.columns + 'cqw' }} />
        )}
        {b.walls?.length ? (
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {b.walls.map(l => (
              <line
                x1={l.a.x * 100}
                x2={l.b.x * 100}
                y1={l.a.y * 100}
                y2={l.b.y * 100}
                stroke="white"
                vector-effect="non-scaling-stroke"
              />
            ))}
          </svg>
        ) : null}
        {(!follow || drag) && (
          <>
            {w > 0 && h > 0 && (
              <span
                style={{
                  left: (x - w / 2) * 100 + '%',
                  top: (y - h / 2) * 100 + '%',
                  width: w * 100 + '%',
                  height: h * 100 + '%',
                }}
              />
            )}
            <Crosshair size={19} style={{ left: x * 100 + '%', top: y * 100 + '%' }} />
          </>
        )}
        {guide?.pieces.map(piece => (
          <b class="placement-number" style={{ left: piece.x * 100 + '%', top: piece.y * 100 + '%' }}>
            {piece.number}
          </b>
        ))}
      </button>
      <small id="tv-navigator-help">
        {guide
          ? 'Click or drag to center the TV. Arrow keys move one square. The outline shows the TV area.'
          : d.tableLock
            ? 'Position locked. Use Reposition miniatures to move the TV.'
            : (follow ? 'Following the active character. Choose a point to stop following. ' : '') +
              'Click or drag to center this scene on the TV. Arrow keys move one cell. The preview faces the GM. Fine-tune using the offsets below.'}
      </small>
    </>
  )
}

export function RepositionMenu() {
  const guide = ui.reposition!
  const { step, pieces, center } = guide
  const d = game.display,
    b = board()
  const view = viewportOnMap(
    b,
    center ? { ...d, offset: { x: 0, y: 0 } } : d,
    monitor,
    center || scene().tvCenter,
  )
  const lifting = step === 'lift',
    placing = step === 'place'
  const number = lifting ? 1 : placing ? 3 : 2
  const text = lifting
    ? 'Match each miniature to its number on the TV. Wait for everyone to lift their pieces before moving the map.'
    : placing
      ? 'Put each piece back on its numbered ring. Leave off-screen pieces aside. Finish when everyone is ready.'
      : 'Choose the new view. Keep all miniatures off the TV until the placement rings return.'
  function update(next: typeof step, p = guide.center) {
    guide.step = next
    guide.center = p
    refresh()
    hooks.updateTV()
  }
  function dismiss() {
    if (lifting) endReposition(!!guide.center)
    else if (placing) toast('Finish to keep this position, or lift all pieces again before moving.')
    else {
      delete guide.center
      update('place')
    }
  }
  return (
    <Modal
      title="Reposition miniatures"
      icon={Move}
      dismiss={dismiss}
      footer={
        <>
          <Button
            label={
              lifting
                ? center
                  ? 'Keep this view'
                  : 'Cancel'
                : placing
                  ? 'Lift again'
                  : 'Original position'
            }
            click={() => (placing ? update('lift') : dismiss())}
          />
          <div class="fill" />
          <Button
            primary
            label={lifting ? 'Pieces lifted' : placing ? 'Finish & lock' : 'Place pieces'}
            icon={placing ? LockKeyhole : Check}
            disabled={d.blank}
            click={() => (placing ? endReposition(true) : update(lifting ? 'move' : 'place'))}
          />
        </>
      }
    >
      <ol class="lift-steps">
        {['Lift', 'Move map', 'Place'].map((label, i) => (
          <li aria-current={number === i + 1 ? 'step' : undefined}>
            {i + 1} · {label}
          </li>
        ))}
      </ol>
      <p>{text}</p>
      {step === 'move' && <MapPosition />}
      {!!pieces.length && (
        <div class="piece-list" aria-label="Recorded positions">
          {pieces.map(piece => {
            const outside =
              !d.blank &&
              view.w > 0 &&
              view.h > 0 &&
              (Math.abs(piece.x - view.x) + piece.size / (2 * b.columns) > view.w / 2 + 1e-5 ||
                Math.abs(piece.y - view.y) + (piece.size * b.aspect) / (2 * b.columns) > view.h / 2 + 1e-5)
            return (
              <button
                disabled={step !== 'move'}
                key={piece.number}
                title={step === 'move' ? 'Center on this piece' : undefined}
                onClick={() => update('move', { x: piece.x, y: piece.y })}
              >
                <b class="placement-number">{piece.number}</b>
                <span>{piece.id ? actor(piece.id)?.name : 'Party marker'}</span>
                {outside && <small>Off screen</small>}
              </button>
            )
          })}
        </div>
      )}
      {!pieces.length && <small>No visible tokens to number. Keep track of unmarked pieces by hand.</small>}
      <div class="wrap">
        <Button
          label={d.blank ? 'Reveal screen' : 'Black out'}
          icon={d.blank ? Eye : EyeOff}
          click={toggleBlackout}
        />
        <small>Movement paused · Clocks keep running</small>
      </div>
    </Modal>
  )
}
