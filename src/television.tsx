import { groupedTools } from './tool-preferences'
import { useEffect, useRef, useState } from 'preact/hooks'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  Minus,
  RotateCcw,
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
  inHandout,
  clearHandouts,
  imageSrc,
  net,
  open,
  setTableLock,
  startReposition,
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

export let monitor: (ScreenReport & { frozen?: ScreenReport }) | null = null
export function reportDisplay(metrics: typeof monitor) {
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
function ScaleControls() {
  const t = game.display.table ?? tableDefaults()
  const [measured, measure] = useState(+(t.cellMM * 3).toFixed(1))
  useEffect(() => {
    measure(+(t.cellMM * 3).toFixed(1))
  }, [t.cellMM])
  useEffect(
    () => () => {
      if (!ui.calibrate) return
      ui.calibrate = false
      hooks.updateTV()
    },
    [],
  )
  const diagonal = monitor && calibratedDiagonal(monitor, measured)
  const guide = ui.calibrate && !!monitor?.guidePx
  const calibration = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (guide) calibration.current?.scrollIntoView({ block: 'nearest' })
  }, [guide])
  return (
    <>
      <CheckLine
        label="Auto-size grid for miniatures"
        hint={t.actualSize ? undefined : 'Match a square on the TV to a real base. One inch is 25.4 mm.'}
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
        </>
      )}
      {!t.actualSize && (
        <div class="line manual-scale">
          <span>Zoom · {game.display.zoom}%</span>
          <IconBtn
            label="Reduce scale by 1%"
            icon={Minus}
            onClick={() => {
              game.display.zoom = Math.max(25, game.display.zoom - 1)
              change()
            }}
          />
          <Slider
            label="Projection scale"
            min={25}
            max={400}
            step={1}
            value={game.display.zoom}
            set={n => {
              game.display.zoom = n
              change()
            }}
          />
          <IconBtn
            label="Increase scale by 1%"
            icon={Plus}
            onClick={() => {
              game.display.zoom = Math.min(400, game.display.zoom + 1)
              change()
            }}
          />
        </div>
      )}
      {game.view === 'board' &&
        !game.display.blank &&
        !inHandout() &&
        (net.display ? (
          <CheckLine
            label="Show reference squares"
            hint={
              'At 100% browser zoom, measure all three squares on the TV. Aim for ' +
              (t.cellMM * 3).toFixed(1) +
              ' mm across.'
            }
            value={ui.calibrate}
            set={v => {
              ui.calibrate = v
              refresh()
              hooks.updateTV()
            }}
          />
        ) : (
          <small>
            Choose <strong>Open display</strong> and move the window to the TV to check the scale with a
            ruler.
          </small>
        ))}
      {guide && (
        <div class="calibration-box" ref={calibration}>
          <strong>Calibrate with a ruler</strong>
          <small>If the three squares differ from the target, enter their actual combined width.</small>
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
    </>
  )
}
function PositionControls() {
  const d = game.display
  function nudge(x: number, y: number) {
    d.offset = { x: clamp(d.offset.x + x, -150, 150), y: clamp(d.offset.y + y, -150, 150) }
    change()
  }
  return (
    <>
      <MapPosition />
      <CheckLine
        label="Rotate map 180°"
        hint="Face the opposite side of the table."
        value={d.rotate}
        set={v => {
          d.rotate = v
          change()
        }}
      />
      {!d.minis && (
        <CheckLine
          label="Center on active token"
          hint="Follow each visible turn while initiative is shown."
          value={d.follow}
          set={v => {
            d.follow = v
            change()
          }}
        />
      )}
      <details class="fine-position">
        <summary>Fine adjustments</summary>
        <CheckLine
          label="Block dragging on TV"
          hint="Stops drags on the TV. The GM can still move the view. Use Lock table for real pieces."
          value={!!d.lockPan}
          set={v => {
            d.lockPan = v
            change()
          }}
        />
        <div class="line">
          <Num
            label="Horizontal %"
            value={d.offset.x}
            min={-150}
            max={150}
            set={v => {
              d.offset.x = v
              change()
            }}
          />
          <Num
            label="Vertical %"
            value={d.offset.y}
            min={-150}
            max={150}
            set={v => {
              d.offset.y = v
              change()
            }}
          />
        </div>
        <div class="wrap">
          <IconBtn label="Nudge left" class="btn" icon={ArrowLeft} onClick={() => nudge(-1, 0)} />
          <IconBtn label="Nudge up" class="btn" icon={ArrowUp} onClick={() => nudge(0, -1)} />
          <IconBtn label="Nudge down" class="btn" icon={ArrowDown} onClick={() => nudge(0, 1)} />
          <IconBtn label="Nudge right" class="btn" icon={ArrowRight} onClick={() => nudge(1, 0)} />
        </div>
      </details>
      <Button
        label="Reset position"
        icon={RotateCcw}
        cls="small"
        click={() => {
          delete scene().tvCenter
          d.follow = false
          d.zoom = 100
          d.offset = { x: 0, y: 0 }
          change()
        }}
      />
    </>
  )
}

export function TVSetup() {
  const d = game.display
  const t = d.table ?? tableDefaults()
  const locked = !!d.tableLock
  const [section, select] = useState(locked ? '' : 'Grid size')
  const ready = game.view === 'board' && !d.blank && !inHandout() && !ui.campsite
  const scale = t.actualSize ? t.cellMM + ' mm per square' : d.zoom + '% zoom'
  const pieces = (
    <CheckLine
      label="Use physical miniatures"
      value={d.minis}
      hint="Hide digital tokens on the TV. Keep them on the GM map to track sight and light."
      set={v => {
        d.minis = v
        change()
      }}
    />
  )
  const lock = (
    <CheckLine
      label="Lock table"
      value={locked}
      disabled={!ready && !locked}
      hint={
        locked
          ? 'Lift the pieces before unlocking. Your GM map still pans freely.'
          : 'Freeze the TV view before placing pieces. You can still pan the GM map.'
      }
      set={v => {
        select('')
        setTableLock(v)
      }}
    />
  )
  return (
    <>
      <div class="screen-heading">
        <h3>{locked ? 'Table locked' : 'Set up the TV map'}</h3>
        {!locked && <span class="setup-steps">Size → Position → Lock</span>}
      </div>
      {!ready && (
        <div class="setup-alert">
          {d.blank
            ? 'Use Reveal screen when you’re ready to show the map.'
            : inHandout()
              ? 'A handout is covering the map.'
              : ui.campsite
                ? 'The campsite is on the player display.'
                : 'The TV is set to scene artwork.'}
          {!d.blank && net.room && (
            <small>Showing the battle map also switches the online room to the map.</small>
          )}
          {!d.blank && (
            <Button
              label="Show battle map"
              cls="small"
              click={() => {
                clearHandouts()
                ui.campsite = ui.rollingEvents = false
                game.view = 'board'
                change()
              }}
            />
          )}
        </div>
      )}
      {locked ? (
        <>
          <div class="fixed-view">
            <LockKeyhole size={24} />
            <div>
              <strong>
                {scale}
                {d.rotate ? ' · Rotated 180°' : ''}
              </strong>
              <small>
                The TV will keep its position, size and rotation. Lift pieces first. Use the numbered guides
                to move the map safely.
              </small>
            </div>
            <Button
              label="Reposition miniatures"
              primary
              icon={Move}
              disabled={!net.display || !ready}
              click={startReposition}
            />
            {!net.display && <small>Open the display first to use the guides.</small>}
          </div>
          {pieces}
          {d.minis && (
            <p>
              On the GM map, choose <strong>{groupedTools ? 'Tokens → Track miniatures' : 'Minis'}</strong>.
              Pick a hero, then tap the new square. The TV cannot sense where pieces move.
            </p>
          )}
          {lock}
        </>
      ) : (
        <>
          {pieces}
          {(['Grid size', 'Map position'] as const).map((title, i) => {
            const current = section === title
            return (
              <section class="setup-section" key={title}>
                <button
                  class="setup-toggle"
                  aria-label={title}
                  aria-expanded={current}
                  onClick={e => {
                    const button = e.currentTarget
                    select(current ? '' : title)
                    if (!current)
                      requestAnimationFrame(() =>
                        button.closest('section')?.scrollIntoView({ block: 'start' }),
                      )
                  }}
                >
                  {i ? <Crosshair size={18} /> : <Ruler size={18} />}
                  <strong>{title}</strong>
                  <small>{i ? (d.rotate ? 'Rotated 180°' : 'Pan & rotate') : scale}</small>
                  <ChevronDown size={16} />
                </button>
                {current && <div class="setup-content">{i ? <PositionControls /> : <ScaleControls />}</div>}
              </section>
            )
          })}
          {lock}
          {monitor && t.actualSize && (
            <div class="panel-reading">
              <span class="state-light connected" />
              <div>
                <strong>
                  {monitor.width} × {monitor.height} · {monitor.full ? 'Full screen' : 'Windowed'} ·{' '}
                  {physicalCell(t, monitor).toFixed(1)} px per cell
                </strong>
                <small>
                  Full grid needs {((board().columns * t.cellMM) / 25.4).toFixed(1)} ×{' '}
                  {((board().columns * t.cellMM) / board().aspect / 25.4).toFixed(1)} inches. Oversized maps
                  crop at the edges. Use Map position to pan.
                </small>
              </div>
            </div>
          )}
          <button class="grid-settings-link" onClick={() => open('boardSettings')}>
            Align a printed map or change game units
          </button>
        </>
      )}
    </>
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
    const next = plan
    pick(next[0]?.id || '')
    update({ areas: true, zones: next, ribbon: false })
  }
  const ids = roster.filter(a => a.kind === 'Hero').map(a => a.id)
  const plan = seats(ids.length ? ids : roster.map(a => a.id), layout)
  const w = monitor?.viewportWidth || 16,
    h = monitor?.viewportHeight || 9
  const card = sizeFor(size.width, size.height, table.cardScale, true)
  return (
    <>
      <div class="screen-heading">
        <h3>Seat cards</h3>
        <span>TV only</span>
      </div>
      {!zones.length ? (
        <p>
          Optional character cards face each player. Preview a layout, then choose{' '}
          <strong>Seat party</strong> to show it on the TV.
        </p>
      ) : (
        <CheckLine
          label="Show seat cards"
          value={table.areas}
          hint="Hiding the cards keeps their positions."
          set={areas => {
            update({ areas })
          }}
        />
      )}
      <div class="line layout-choices">
        <Picker
          label="Seating layout"
          value={layout}
          items={['Around', 'Across', 'One side']}
          set={v => orient(v as Seating)}
        />
        <Button
          label="Seat party"
          primary={!zones.length}
          icon={LayoutGrid}
          disabled={!roster.length}
          click={arrange}
        />
      </div>
      {!roster.length && <small>Add a visible hero or ally to seat the party.</small>}
      <div
        ref={preview}
        class="seat-preview"
        hidden={!roster.length && !zones.length}
        style={{ aspectRatio: w + '/' + h, maxWidth: 'calc(clamp(160px, 29vh, 300px) * ' + w / h + ')' }}
      >
        <div class="seat-inner">
          <span>{!zones.length ? 'Layout preview' : !table.areas ? 'Cards hidden' : 'Seating plan'}</span>
          <small>GM side ↓</small>
        </div>
        {(zones.length ? zones : plan).map(zone => {
          const z = drag?.id === zone.id ? drag : zone
          const a = actor(z.id)
          if (!a) return null
          return (
            <button
              key={z.id}
              disabled={!zones.length}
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
        {zones.length > 0
          ? 'Drag a card or use the arrow keys. Seat party resets positions and hides the TV turn strip.'
          : 'Seat party hides the TV turn strip. You can turn it back on below.'}
      </small>
      {current && (
        <div class="zone-edit">
          <div class="line layout-choices">
            <Picker
              label="Selected card"
              items={zones.map(z => [z.id, actor(z.id)?.name || 'Character'])}
              value={current.id}
              set={pick}
            />
            <IconBtn
              label="Rotate card"
              icon={RotateCw}
              class="btn"
              onClick={() => put(rotateZone(current))}
            />
            <IconBtn
              label="Remove card"
              icon={Trash2}
              class="btn"
              onClick={() =>
                update({ zones: zones.filter(z => z !== current), areas: zones.length > 1 && table.areas })
              }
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
            label="Add card"
            icon={Plus}
            click={() => {
              pick(add.id)
              update({ areas: true, zones: [...zones, { id: add.id, x: 0.5, y: 0.5, angle: 0 }] })
            }}
          />
        </div>
      )}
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
        label="Show TV turn strip"
        hint="Show the turn order along the bottom of the map when initiative is visible."
        value={table.ribbon}
        set={ribbon => update({ ribbon })}
      />
      <details class="fine-position card-details">
        <summary>Choose what appears on cards</summary>
        <div class="stack">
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
        </div>
      </details>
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
        const stats = [hp && a.hp + '/' + a.max + ' HP' + (a.tempHP ? ' +' + a.tempHP : ''), slot]
          .filter(Boolean)
          .join(' · ')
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
              'Click or drag to center the TV. Arrow keys move one cell. This private map faces the GM.'}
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
