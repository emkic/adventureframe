import {
  AreaControls,
  areaInsets,
  MapPosition,
  ScaleControls,
  SeatCards,
  reportDisplay,
  screenReport,
} from './television'
import { physicalCell, type ScreenReport } from './tabletop'
import { useEffect, useRef, useState } from 'preact/hooks'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eye,
  EyeOff,
  Flame,
  Image,
  LockKeyhole,
  Move,
  Maximize,
  Minus,
  Monitor,
  MonitorOff,
  MonitorUp,
  Plus,
  RotateCcw,
  ScreenShare,
  SlidersHorizontal,
  Swords,
  Tv,
} from 'lucide-preact'
import { clamp, uid, type Point } from './model'
import {
  back,
  aimCamera,
  hooks,
  change,
  game,
  imageSrc,
  inHandout,
  net,
  open,
  refresh,
  scene,
  ui,
  showHandout,
  setTableLock,
  startReposition,
  endReposition,
  toast,
  toggleBlackout,
} from './state'
import { snapshot, type Frame } from './frame'
import { builtIn } from './storage'
import { Button, CheckLine, IconBtn, Modal, Num, Section, Sigil, Slider, Tabs, TorchTime } from './bits'
import { Backdrop, RollToast } from './art'
import { MapSurface, type Pin } from './map'

const origin = location.protocol === 'file:' || location.origin === 'null' ? '*' : location.origin
const orphaned = 'This player window has lost its GM. Reopen it from Player display.'
let external: Window | null = null
let channel = '',
  watch = 0,
  generation = 0
let sent = new Set<string>()
export function initDisplay() {
  hooks.updateTV = () => void sendDisplay()
  hooks.panTV = p => {
    if ((!p || !game.display.tableLock) && external && !external.closed && net.display) {
      external.postMessage({ type: 'pan', channel, boardId: game.scene, center: p }, origin)
    }
  }
  window.addEventListener('message', e => {
    if (
      e.source !== external ||
      e.data?.channel !== channel ||
      !external ||
      (origin !== '*' && e.origin !== origin)
    )
      return
    if (e.data.type === 'pan') {
      const p = e.data.center
      if (
        !game.display.lockPan &&
        !game.display.tableLock &&
        game.view === 'board' &&
        !game.display.blank &&
        !inHandout() &&
        e.data.boardId === game.scene &&
        Number.isFinite(p?.x) &&
        Number.isFinite(p?.y)
      ) {
        aimCamera({ x: p.x, y: p.y }, false)
      }
      return
    }
    if (e.data.type === 'metrics') {
      reportDisplay(e.data.screen)
      refresh()
    }
    if (e.data.type === 'ready') {
      net.display = true
      sent.clear()
      refresh()
      void sendDisplay()
    }
  })
}
export async function sendDisplay() {
  if (!external || external.closed || !net.display) return
  const rev = ++generation
  const { frame, media } = await snapshot()
  if (!external || rev !== generation) return
  const fresh = Object.fromEntries(Object.entries(media).filter(([name]) => !sent.has(name)))
  external.postMessage({ type: 'frame', channel, frame, media: fresh }, origin)
  sent = new Set(Object.keys(media))
}
export function closeDisplay() {
  if (external && !external.closed) external.close()
  external = null
  net.display = false
  // Preserve a view where pieces may already have been put back.
  if (ui.reposition) endReposition(ui.reposition.step !== 'move')
  reportDisplay(null)
  ui.calibrate = false
  sent.clear()
  clearInterval(watch)
  refresh()
}
function openDisplay() {
  if (external && !external.closed) {
    external.focus()
    return
  }
  const url = new URL(location.href)
  channel = uid()
  url.hash = 'display=' + channel
  const w = window.open(url.href, 'af-display-' + channel, 'popup=yes,width=1152,height=720,resizable=yes')
  if (!w) {
    toast('Allow pop-ups for Adventure Frame, then choose Open display again.', true)
    return
  }
  external = w
  clearInterval(watch)
  watch = window.setInterval(() => {
    if (!external || external.closed) closeDisplay()
  }, 1100)
}
type Placement = {
  label: string
  availLeft: number
  availTop: number
  availWidth: number
  availHeight: number
}
async function placeWindow() {
  const get = (
    window as Window & {
      getScreenDetails?: () => Promise<{ screens: Placement[]; currentScreen: Placement }>
    }
  ).getScreenDetails
  if (!get || !external) return
  try {
    const details = await get.call(window)
    const target = details.screens.find(s => s !== details.currentScreen)
    if (!target) {
      toast('No extended monitor detected. You can drag the window instead.')
      return
    }
    external.moveTo(target.availLeft, target.availTop)
    external.resizeTo(target.availWidth, target.availHeight)
    external.focus()
    toast('Double-click the player window for full screen.')
  } catch {
    toast('Move the player window to the second screen by dragging it.')
  }
}
export function AudienceControls() {
  const d = game.display
  return (
    <div class="stack">
      <CheckLine
        label="Show scene title"
        value={d.title}
        set={v => {
          d.title = v
          change()
        }}
      />
      <CheckLine
        label="Show initiative"
        value={d.initiative}
        set={v => {
          d.initiative = v
          change()
        }}
      />
      <CheckLine
        label="Include enemies in turn order"
        value={d.enemyOrder}
        set={v => {
          d.enemyOrder = v
          change()
        }}
      />
      <CheckLine
        label="Show enemy HP"
        hint="When off, enemy hit points stay on your screen."
        value={d.enemyHP}
        set={v => {
          d.enemyHP = v
          change()
        }}
      />
      <CheckLine
        label="Share GM rolls"
        hint="Show rolls from GM tools to the party. Private GM rolls stay here. Rolls sent directly in chat use the selected audience."
        value={d.rolls}
        set={v => {
          d.rolls = v
          change()
        }}
      />
      {game.scenes.some(s => s.board.tokens.some(t => t.flame?.timer)) && (
        <CheckLine
          label="Show torch countdowns"
          hint="Show each token’s remaining burn time."
          value={d.tokenTimers}
          set={v => {
            d.tokenTimers = v
            change()
          }}
        />
      )}
      {game.system === 'shadow' && (
        <CheckLine
          label="Show party torch timer"
          hint="Show the separate Shadowdark clock once it starts."
          value={d.torch}
          set={v => {
            d.torch = v
            change()
          }}
        />
      )}
    </div>
  )
}
export function DisplayMenu() {
  const [tab, pick] = useState(ui.stack.at(-1)?.id || 'Display')
  const d = game.display
  function nudge(x: number, y: number) {
    d.offset = { x: clamp(d.offset.x + x, -150, 150), y: clamp(d.offset.y + y, -150, 150) }
    change()
  }
  const { zoom } = d
  const live = inHandout()
  useEffect(
    () => () => {
      ui.calibrate = false
      void sendDisplay()
    },
    [tab],
  )
  return (
    <Modal
      title="Player display"
      icon={Monitor}
      footer={
        <>
          {net.display ? (
            <Button label="Close display" danger icon={MonitorOff} click={closeDisplay} />
          ) : (
            <Button label="Open display" icon={MonitorUp} primary click={openDisplay} />
          )}
          <div class="fill" />
          <Button label="Done" primary={net.display} click={back} />
        </>
      }
    >
      <Tabs value={tab} set={pick} items={['Display', 'Visibility', 'Projector', 'Areas']} />
      {tab === 'Display' && (
        <>
          <div class="display-preview">
            {d.blank ? (
              <div class="blackout">
                <EyeOff size={21} />
                Screen blacked out
              </div>
            ) : live ? (
              <div class="preview-picture">
                {d.image ? <img src={imageSrc(d.image)} alt="Handout" /> : <p>{d.caption || 'Handout'}</p>}
              </div>
            ) : game.view === 'art' ? (
              <Backdrop
                art={imageSrc(scene().art)}
                sky={scene().sky}
                light={scene().light}
                name={scene().name}
              />
            ) : (
              <div class="preview-picture">
                <p>Battle map · {scene().name}</p>
              </div>
            )}
            <span class="pill">
              <span class={'state-light ' + (net.display ? 'connected' : '')} />
              {net.display ? 'Display open' : 'Preview'}
            </span>
          </div>
          <div class="wrap">
            <Button
              label={d.blank ? 'Reveal screen' : 'Black out'}
              icon={d.blank ? Eye : EyeOff}
              click={toggleBlackout}
            />
            <Button label="Show artwork" icon={Image} click={() => open('handouts')} />
            {live && <Button label="End handout" click={() => showHandout('')} />}
          </div>
          {d.tableLock && (
            <Button
              label="Table locked · Projector settings"
              icon={LockKeyhole}
              click={() => pick('Projector')}
            />
          )}
          <div class="hint">
            <Tv size={18} />
            <div>
              <strong>Using a TV or second monitor</strong>
              <br />
              {d.tableLock
                ? 'Lift the pieces and unlock the table before moving the display or entering full screen.'
                : 'Choose extended desktop mode. Open the player display, drag it to your other screen and double-click for full screen.'}{' '}
              Sound plays only on this device.
            </div>
          </div>
          {net.display && 'getScreenDetails' in window && (
            <Button
              label="Move to second screen"
              icon={ScreenShare}
              disabled={!!d.tableLock}
              click={() => void placeWindow()}
            />
          )}
          <small>
            What players see also applies to an online room. Individual sheets, unrevealed characters and GM
            notes stay private.
          </small>
        </>
      )}
      {tab === 'Visibility' && <AudienceControls />}
      {tab === 'Areas' && <AreaControls />}
      {tab === 'Projector' && (
        <>
          <div class={'lock-panel' + (d.tableLock ? ' locked' : '')}>
            <CheckLine
              label="Lock table"
              hint={
                d.tableLock
                  ? 'TV position, rotation and scale are fixed. Your map and online players can still pan.'
                  : 'Protect the map under physical pieces from TV drags and GM camera commands.'
              }
              value={!!d.tableLock}
              disabled={!d.tableLock && (game.view !== 'board' || live || d.blank)}
              set={setTableLock}
            />
            {d.tableLock && (
              <div class="wrap">
                <Button
                  primary
                  label="Reposition miniatures"
                  icon={Move}
                  disabled={!net.display || game.view !== 'board' || live || d.blank}
                  click={startReposition}
                />
                <Button
                  label={d.blank ? 'Reveal screen' : 'Black out'}
                  icon={d.blank ? Eye : EyeOff}
                  click={toggleBlackout}
                />
              </div>
            )}
          </div>
          <CheckLine
            label="Use physical miniatures"
            hint="Hide TV tokens and keep the board steady when combat ends or a character is hidden."
            value={d.minis}
            set={v => {
              d.minis = v
              change()
            }}
          />
          {game.view !== 'board' || live || d.blank ? (
            <Button
              label="Show battle map"
              icon={Monitor}
              click={() => {
                game.view = 'board'
                d.blank = false
                showHandout('')
              }}
            />
          ) : (
            <CheckLine
              label="Show reference squares"
              disabled={!!d.tableLock}
              hint="The guide disappears when you leave this panel."
              value={ui.calibrate}
              set={v => {
                ui.calibrate = v
                refresh()
                void sendDisplay()
              }}
            />
          )}
          <fieldset class="geometry-controls" disabled={!!d.tableLock}>
            <ScaleControls />
            {!d.table?.actualSize && (
              <Section title={'Map scale · ' + zoom + '%'}>
                <div class="line">
                  <IconBtn
                    label="Reduce scale by 1%"
                    icon={Minus}
                    onClick={() => {
                      d.zoom = Math.max(25, zoom - 1)
                      change()
                    }}
                  />
                  <Slider
                    label="Projection scale"
                    min={25}
                    max={400}
                    step={1}
                    value={zoom}
                    set={n => {
                      d.zoom = n
                      change()
                    }}
                  />
                  <IconBtn
                    label="Increase scale by 1%"
                    icon={Plus}
                    onClick={() => {
                      d.zoom = Math.min(400, zoom + 1)
                      change()
                    }}
                  />
                </div>
              </Section>
            )}
            <Section title="Map position">
              <MapPosition />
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
                <Button
                  label="Reset"
                  icon={RotateCcw}
                  click={() => {
                    delete scene().tvCenter
                    d.follow = false
                    d.zoom = 100
                    d.offset = { x: 0, y: 0 }
                    change()
                  }}
                />
              </div>
            </Section>
            <Section title="At the physical table">
              <CheckLine
                label="Lock display dragging"
                hint="Prevent accidental drags on a tabletop TV. You can still pan from the GM map with Shift."
                value={!!d.lockPan}
                set={v => {
                  d.lockPan = v
                  change()
                }}
              />
              <CheckLine
                label="Rotate map 180°"
                hint="Face the map toward players sitting opposite you."
                value={d.rotate}
                set={v => {
                  d.rotate = v
                  change()
                }}
              />
              <CheckLine
                label="Center on active token"
                hint="Follow visible turns while initiative is shown."
                disabled={d.minis}
                value={!d.minis && d.follow}
                set={v => {
                  d.follow = v
                  change()
                }}
              />
            </Section>
          </fieldset>
          <Button
            label="Set grid size and units"
            icon={SlidersHorizontal}
            click={() => open('boardSettings')}
          />
        </>
      )}
    </Modal>
  )
}
export function TurnRibbon({
  frame: f,
  src,
  small = false,
}: {
  frame: Frame
  src: (s: string) => string
  small?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('.current')
    if (el && ref.current)
      ref.current.scrollLeft = el.offsetLeft - ref.current.clientWidth / 2 + el.clientWidth / 2
  }, [f.active, f.order.length])
  return (
    <div class={'ribbon ' + (small ? 'compact' : '')}>
      <div class="round-label">
        {f.phase === 'crawl' ? <Flame size={18} /> : <Swords size={18} />}
        {f.phase === 'crawl' ? 'Crawl' : 'Round'} {f.round}
      </div>
      <div class="ribbon-list" ref={ref}>
        {f.order.map(id => {
          const a = f.people.find(p => p.id === id)
          return (
            a && (
              <div class={'member ' + (id === f.active ? 'current' : '')} key={a.id}>
                <img alt="" class="portrait" src={src(a.portrait)} />
                <div>
                  <strong>{a.name}</strong>
                  <small>
                    {f.phase === 'crawl'
                      ? 'Seat ' + (f.order.indexOf(id) + 1)
                      : a.initiative !== null
                        ? 'Init ' + a.initiative
                        : ''}
                    {a.hp !== null ? ' · ' + a.hp + '/' + a.max + ' HP' : ''}
                  </small>
                  {a.conditions.length > 0 && <small>{a.conditions.join(' · ')}</small>}
                </div>
              </div>
            )
          )
        })}
      </div>
    </div>
  )
}
type StageProps = {
  frame: Frame
  src: (s: string) => string
  online?: boolean
  showRibbon?: boolean
  previewCenter?: Point | null
  panDisplay?: (p: Point) => void
  controlled?: string
  move?: (id: string, p: Point) => void
  mark?: (p: Point) => void
  pin?: Pin | null
}
export function PlayerStage({
  frame: f,
  src,
  online = false,
  controlled,
  move,
  mark,
  pin,
  showRibbon = true,
  previewCenter,
  panDisplay,
}: StageProps) {
  // Keep the same CSS-pixel viewport across resizes, blackout and handouts.
  // Unlocking deliberately resumes normal responsive layout on the new screen.
  const locked = useRef<ScreenReport | null>(null)
  if (!f.tableLocked) locked.current = null
  else if (!locked.current && f.kind === 'board') locked.current = screenReport(false)
  const screen = locked.current
  const ribbon = showRibbon && !!f.order.length && f.table?.ribbon !== false
  const reserveRibbon = f.fixed?.ribbon ?? ribbon
  if (f.kind === 'blank') return <div class="blackout" aria-label="Screen blacked out" />
  if (f.kind === 'handout')
    return (
      <div class={'handout ' + (f.body ? 'with-text' : '')}>
        {f.image && <img src={src(f.image)} alt={f.scene || 'Handout'} />}
        {(f.scene || f.body) && (
          <div>
            <h1>{f.scene}</h1>
            {f.body && <p>{f.body}</p>}
          </div>
        )}
      </div>
    )
  return (
    <div
      style={
        screen
          ? {
              width: screen.viewportWidth + 'px',
              height: screen.viewportHeight + 'px',
              '--strip': clamp(screen.viewportHeight * 0.106, 90, 140) + 'px',
            }
          : undefined
      }
      class={
        'projection ' +
        (reserveRibbon ? 'with-turns ' : '') +
        (online ? 'remote' : 'local') +
        ' projection-' +
        f.kind
      }
    >
      {f.kind === 'board' && f.board ? (
        <MapSurface
          key={f.boardId}
          b={f.board}
          people={f.people}
          paused={f.movementPaused && !f.reposition}
          guides={f.reposition?.step !== 'move' ? f.reposition?.guides : undefined}
          moveStamp={f.moveStamp}
          camera={f.camera}
          panDisplay={!f.lockPan ? panDisplay : undefined}
          turn={f.active}
          mode={online ? 'player' : 'screen'}
          src={src}
          controlled={controlled}
          move={move}
          mark={mark}
          pin={pin || f.pin}
          scale={f.zoom}
          glow={f.glow}
          margins={
            f.table && ((f.table.reserve && f.table.areas) || f.tableLocked)
              ? areaInsets(f.table, reserveRibbon, f.fixed?.edges, screen, f.fixed?.cardScale)
              : undefined
          }
          cellPx={f.table?.actualSize ? physicalCell(f.table, screen || screenReport(false)) : 0}
          offset={previewCenter && !f.tableLocked ? undefined : f.offset}
          center={(!f.tableLocked && previewCenter) || f.tvCenter}
          rotate={f.rotate}
          follow={!previewCenter && f.follow}
          calibrate={f.calibrate}
        />
      ) : (
        <Backdrop art={src(f.image)} name={f.scene} sky={f.sky} light={f.light} />
      )}
      {f.reposition && f.reposition.step !== 'place' && (
        <div class="lift-notice" role="status">
          <Move size={23} />
          {f.reposition.step === 'lift'
            ? 'Lift your miniatures'
            : 'Moving the map · Keep pieces off the table'}
        </div>
      )}
      {!f.reposition && f.showTitle && f.scene && (
        <div class="stage-title">
          <h1>{f.scene}</h1>
        </div>
      )}
      {!f.reposition && f.torch && (
        <div class="glass torch" title="Party torch timer">
          <Flame size={19} />
          <TorchTime timer={f.torch} />
        </div>
      )}
      {!f.reposition && f.table?.areas && !f.calibrate && <SeatCards f={f} src={src} />}
      {!f.reposition && ribbon && <TurnRibbon frame={f} src={src} small={online} />}
      {!f.reposition && f.roll && !online && <RollToast entry={f.roll} />}
    </div>
  )
}
export function Display({ id }: { id: string }) {
  const [preview, previewAt] = useState<{ id: string; p: Point } | null>(null)
  const [frame, show] = useState<Frame | null>(null),
    [lost, setLost] = useState(false),
    [hud, reveal] = useState(true)
  const [, measure] = useState(0)
  const schedule = useRef<() => void>(() => {})
  const files = useRef<Record<string, string>>({}),
    timer = useRef(0)
  function wake() {
    reveal(true)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => reveal(false), 2200)
  }
  useEffect(() => {
    const host = window.opener
    if (!host) {
      setLost(true)
      return
    }
    const message = (e: MessageEvent) => {
      if (e.source !== host || e.data?.channel !== id || (origin !== '*' && e.origin !== origin)) return
      if (e.data.type === 'pan') {
        previewAt(e.data.center ? { id: e.data.boardId, p: e.data.center } : null)
        return
      }
      if (e.data.type !== 'frame') return
      previewAt(null)
      const data = e.data.frame as Frame
      Object.assign(files.current, e.data.media)
      for (const k of Object.keys(files.current)) if (!data.ids.includes(k)) delete files.current[k]
      show(data)
      document.documentElement.dataset.theme = data.theme
    }
    let previous = '',
      lastScreen = '',
      task = 0
    function report() {
      const metrics = screenReport()
      const key = JSON.stringify(metrics)
      if (key === previous) return
      previous = key
      const keySize =
        metrics.width + 'x' + metrics.height + '@' + metrics.viewportWidth + 'x' + metrics.viewportHeight
      if (keySize !== lastScreen) measure(v => v + 1)
      lastScreen = keySize
      host.postMessage({ type: 'metrics', channel: id, screen: metrics }, origin)
    }
    const queue = () => {
      cancelAnimationFrame(task)
      task = requestAnimationFrame(report)
    }
    schedule.current = queue
    window.addEventListener('resize', queue)
    document.addEventListener('fullscreenchange', queue)
    window.addEventListener('message', message)
    host.postMessage({ type: 'ready', channel: id }, origin)
    wake()
    report()
    const t = setInterval(() => {
      const m = screenReport(false)
      if (
        !host.closed &&
        lastScreen !== m.width + 'x' + m.height + '@' + m.viewportWidth + 'x' + m.viewportHeight
      )
        queue()
      if (host.closed) {
        setLost(true)
        clearInterval(t)
      }
    }, 1000)
    return () => {
      window.removeEventListener('message', message)
      window.removeEventListener('resize', queue)
      document.removeEventListener('fullscreenchange', queue)
      schedule.current = () => {}
      cancelAnimationFrame(task)
      clearInterval(t)
      clearTimeout(timer.current)
    }
  }, [])
  // Observe dimensions only. Torch countdowns and other live text can
  // change each second without affecting the projector calibration.
  useEffect(() => {
    const resize = new ResizeObserver(() => schedule.current())
    for (const el of document.querySelectorAll('.board-box, .ruler-guide, .plane')) resize.observe(el)
    schedule.current()
    return () => resize.disconnect()
  }, [frame?.kind, frame?.calibrate, frame?.boardId])
  async function fullscreen() {
    if (frame?.tableLocked) return
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      toast('Use your browser’s full-screen command.')
    }
    wake()
  }
  return (
    <div
      class={'audience ' + (hud ? '' : 'idle')}
      onDblClick={fullscreen}
      onPointerMove={wake}
      onPointerDown={wake}
    >
      {lost || !frame ? (
        <div class="connecting">
          <Sigil size={65} />
          <h2>Adventure Frame</h2>
          <p>{lost ? orphaned : 'Connecting to the table…'}</p>
        </div>
      ) : (
        <PlayerStage
          frame={frame}
          src={k => files.current[k] || builtIn(k)}
          previewCenter={preview?.id === frame.boardId ? preview.p : null}
          panDisplay={p => {
            previewAt({ id: frame.boardId, p })
            window.opener?.postMessage(
              { type: 'pan', channel: id, boardId: frame.boardId, center: p },
              origin,
            )
          }}
        />
      )}
      {frame?.kind !== 'blank' && !frame?.tableLocked && (
        <button
          class="fullscreen-btn glass"
          aria-label="Toggle full screen"
          onClick={fullscreen}
          onDblClick={e => e.stopPropagation()}
        >
          <Maximize size={19} />
          Full screen
        </button>
      )}
    </div>
  )
}
