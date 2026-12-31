import {
  AreaControls,
  areaInsets,
  TVSetup,
  SeatCards,
  monitor,
  reportDisplay,
  screenReport,
} from './television'
import { physicalCell, type ScreenReport } from './tabletop'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import {
  ChevronRight,
  Eye,
  EyeOff,
  Flame,
  Footprints,
  Image,
  LockKeyhole,
  Map,
  Maximize,
  Megaphone,
  Monitor,
  Move,
  MonitorOff,
  MonitorUp,
  ScreenShare,
  Swords,
  Tv,
  UsersRound,
} from 'lucide-preact'
import { clamp, uid, type Point } from './model'
import {
  back,
  aimCamera,
  hooks,
  change,
  clearHandouts,
  game,
  inHandout,
  net,
  open,
  refresh,
  ui,
  endReposition,
  toast,
  toggleBlackout,
} from './state'
import { snapshot, type Frame, type Snapshot } from './frame'
import { builtIn } from './storage'
import { Button, CheckLine, Modal, Sigil, TorchTime, useSize } from './bits'
import { Backdrop, RollToast } from './art'
import { MapSurface, type Pin } from './map'
import { AnnouncementBanner, endAnnouncement } from './announcements'
import { HandoutStage } from './handout-stage'
import { CampStage } from './camp-stage'
import { autoLayout, displayedItems, readLayout, storeHandouts, type HandoutLayout } from './handouts'

const origin = location.protocol === 'file:' || location.origin === 'null' ? '*' : location.origin
const orphaned = 'This player window has lost its GM. Reopen it from Player display.'
let external: Window | null = null
let channel = '',
  watch = 0,
  generation = 0
let sent = new Set<string>()
let preview: ((shot: Snapshot) => void) | undefined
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
    if (e.data.type === 'handout-layout') {
      // Only the GM can supply content. The current display may return
      // coordinates while the GM explicitly allows this editing session.
      if (
        !net.display ||
        !ui.handoutSession ||
        ui.handoutSession !== e.data.session ||
        !inHandout() ||
        game.display.blank
      )
        return
      if (e.data.done === true) {
        ui.handoutSession = ''
        refresh()
        hooks.updateTV()
        return
      }
      const items = displayedItems(game.display)
      const layout = readLayout(e.data.layout, items.length)
      if (!layout) return
      storeHandouts(game.display, items, layout)
      change()
      return
    }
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
  if (!preview && (!external || external.closed || !net.display)) return
  const rev = ++generation
  const shot = await snapshot()
  if (rev !== generation) return
  preview?.(shot)
  if (!external || external.closed || !net.display) return
  const { frame, media } = shot
  const fresh = Object.fromEntries(Object.entries(media).filter(([name]) => !sent.has(name)))
  external.postMessage(
    {
      type: 'frame',
      channel,
      frame,
      media: fresh,
      handoutSession: frame.kind === 'handout' ? ui.handoutSession : '',
    },
    origin,
  )
  sent = new Set(Object.keys(media))
}
export function closeDisplay() {
  if (external && !external.closed) external.close()
  external = null
  net.display = false
  ui.handoutSession = ''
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
// Render only the same filtered snapshot the TV receives. Subscribe while the
// Overview is visible and reuse outgoing updates, even with no second monitor.
function ScreenPreview() {
  const [shot, setShot] = useState<Snapshot | null>(null)
  const [failed, fail] = useState(false)
  const [box, size] = useSize<HTMLDivElement>()
  useLayoutEffect(() => {
    const receive = (s: Snapshot) => setShot(s)
    preview = receive
    const rev = generation
    void snapshot()
      .then(s => {
        if (preview === receive && rev === generation) receive(s)
      })
      .catch(() => {
        if (preview === receive && rev === generation) fail(true)
      })
    return () => {
      if (preview === receive) preview = undefined
    }
  }, [])
  const screen = monitor ?? {
    width: 1280,
    height: 720,
    viewportWidth: 1280,
    viewportHeight: 720,
    full: false,
    guidePx: 0,
  }
  const { viewportWidth: w, viewportHeight: h } = screen
  const scale = Math.min(size.width / w, size.height / h)
  return (
    <div ref={box} class="screen-preview" role="img" aria-label="TV preview">
      {game.display.blank ? (
        <div class="screen-hidden">
          <EyeOff size={26} />
          <strong>Screen blacked out</strong>
          <small>The TV and online players see a black screen.</small>
        </div>
      ) : shot && shot.frame.kind !== 'blank' ? (
        <div
          class="preview-content"
          inert
          aria-hidden="true"
          style={{
            width: w + 'px',
            height: h + 'px',
            transform: 'translate(-50%, -50%) scale(' + scale + ')',
          }}
        >
          <PlayerStage
            frame={shot.frame}
            src={k => shot.media[k] || builtIn(k)}
            screen={(shot.frame.tableLocked && monitor?.frozen) || screen}
            still
          />
        </div>
      ) : (
        <small>{failed ? 'Preview unavailable' : 'Preparing preview…'}</small>
      )}
    </div>
  )
}

const displayPages = [
  ['Overview', Monitor, 'Preview & share'],
  ['TV setup', Tv, 'Scale, position & lock'],
  ['Seat cards', UsersRound, 'Around the TV'],
  ['Visibility', Eye, 'TV & online players'],
] as const

export function DisplayMenu() {
  const [tab, pick] = useState(ui.stack.at(-1)?.id || 'Overview')
  const d = game.display
  const handout = inHandout()
  const board = game.view === 'board'
  const count = (d.handouts?.others.length || 0) + 1
  const showing = d.blank
    ? 'Blackout'
    : handout
      ? count > 1
        ? count + ' handouts'
        : 'Handout'
      : ui.campsite
        ? 'Campsite'
        : board
          ? 'Battle map'
          : 'Scene artwork'
  useLayoutEffect(
    () => () => {
      if (ui.handoutSession) {
        ui.handoutSession = ''
        hooks.updateTV()
      }
    },
    [tab],
  )
  return (
    <Modal
      title="Player display"
      icon={Monitor}
      cls="display-menu"
      wide
      footer={
        <>
          <button
            class={'btn screen-blank' + (d.blank ? ' active' : '')}
            aria-label={d.blank ? 'Reveal screen' : 'Black out'}
            title="Hide or reveal the TV and online views (B)"
            onClick={toggleBlackout}
          >
            {d.blank ? <Eye size={16} /> : <EyeOff size={16} />}
            {d.blank ? 'Reveal screen' : 'Black out'} <kbd>B</kbd>
          </button>
          <div class="fill" />
          {net.display ? (
            <>
              <Button label="Close display" icon={MonitorOff} cls="close-display" click={closeDisplay} />
              <Button label="Done" primary click={back} />
            </>
          ) : (
            <Button label="Open display" icon={MonitorUp} primary click={openDisplay} />
          )}
        </>
      }
    >
      <nav class="display-pages" aria-label="Display settings">
        {displayPages.map(([name, Icon, hint]) => (
          <button key={name} aria-label={name} aria-pressed={tab === name} onClick={() => pick(name)}>
            <Icon size={18} />
            <span>
              {name}
              <small>{hint}</small>
            </span>
          </button>
        ))}
        <div class="screen-status" role="status">
          <strong>
            <i class={'state-light ' + (net.display ? 'connected' : '')} />
            {net.display ? 'Display open' : 'Display closed'}
          </strong>
          {net.display && monitor && (
            <small>
              {monitor.full ? 'Full screen' : 'Windowed'} · {monitor.viewportWidth} ×{' '}
              {monitor.viewportHeight}
            </small>
          )}
          {net.room && <small>Online room connected</small>}
          {d.tableLock && (
            <small>
              <LockKeyhole size={13} /> Table locked
            </small>
          )}
        </div>
      </nav>
      <div class="display-page" key={tab}>
        {tab === 'Overview' && (
          <>
            <div class="screen-heading">
              <h3>{net.display ? 'On the TV' : 'TV preview'}</h3>
              <span>
                {showing}
                {ui.announcing && !d.blank && ' · Announcement'}
              </span>
            </div>
            <ScreenPreview />
            <div class="wrap screen-sharing">
              {handout ? (
                <Button
                  label={count > 1 ? 'End handouts' : 'End handout'}
                  click={() => {
                    clearHandouts()
                    change()
                  }}
                />
              ) : ui.campsite ? (
                <>
                  <Button label="Back to camp" click={() => open('camp')} />
                  <Button
                    label="Hide campsite"
                    click={() => {
                      ui.campsite = ui.rollingEvents = false
                      change()
                    }}
                  />
                </>
              ) : (
                <Button
                  label={board ? 'Show scene art' : 'Show battle map'}
                  icon={board ? Image : Map}
                  disabled={d.blank}
                  click={() => {
                    game.view = board ? 'art' : 'board'
                    change()
                  }}
                />
              )}
              <Button
                label={handout ? 'Edit handouts' : 'Share handout'}
                icon={Image}
                click={() => open('handouts')}
              />
              <Button
                label={ui.announcing ? 'Edit announcement' : 'Announce'}
                icon={Megaphone}
                click={() => open('announcement')}
              />
              {ui.announcing && <Button label="End announcement" click={endAnnouncement} />}
              {handout && net.display && !d.blank && (
                <button
                  class={'btn' + (ui.handoutSession ? ' primary' : '')}
                  aria-pressed={!!ui.handoutSession}
                  onClick={() => {
                    ui.handoutSession = ui.handoutSession ? '' : uid()
                    refresh()
                    hooks.updateTV()
                  }}
                >
                  <Move size={16} />
                  {ui.handoutSession ? 'Finish arranging' : 'Arrange on TV'}
                </button>
              )}
              {net.display && 'getScreenDetails' in window && !d.tableLock && !handout && (
                <Button label="Move to second screen" icon={ScreenShare} click={() => void placeWindow()} />
              )}
            </div>
            <p class="screen-instruction">
              {ui.handoutSession ? (
                'Drag the handouts or their corners directly on the TV. Choose Done there to hide the handles.'
              ) : d.blank ? (
                'Press B to show the ' +
                (handout ? (count > 1 ? 'handouts' : 'handout') : board ? 'battle map' : 'scene artwork') +
                ' again. Movement and clocks continue during blackout.'
              ) : handout && net.display ? (
                'Edit handouts to add, move or resize them privately. Arrange on TV lets you adjust them directly on the display.'
              ) : d.tableLock ? (
                'The TV map stays fixed. Lift your pieces before changing screens or entering full screen.'
              ) : !net.display ? (
                <>
                  Extend your desktop to keep GM notes private. Choose <strong>Open display</strong>, move
                  the new window to the TV and double-click it for full screen.
                </>
              ) : !monitor?.full ? (
                'Drag the player window to the TV and double-click it for full screen. Sound plays on the GM computer.'
              ) : (
                'Your players see this view on the TV. GM notes stay on this screen. Sound plays on the GM computer.'
              )}
            </p>
            {net.room && (
              <small>
                Switching views, sharing a handout or using blackout also changes the online view. Online
                players may have individual sight.
              </small>
            )}
            <button class="screen-next" onClick={() => pick('TV setup')}>
              {d.tableLock ? <LockKeyhole size={20} /> : <Footprints size={21} />}
              <span>
                <strong>{d.tableLock ? 'Table locked' : 'Playing with miniatures?'}</strong>
                <small>
                  {d.tableLock
                    ? 'Reposition pieces or unlock the TV map.'
                    : 'Hide the digital pieces, size the grid and lock the map.'}
                </small>
              </span>
              <b>TV setup</b>
              <ChevronRight size={16} />
            </button>
          </>
        )}
        {tab === 'Visibility' && (
          <>
            <div class="screen-heading">
              <h3>What players can see</h3>
            </div>
            <p>
              These switches affect the TV and online players. Hidden characters and GM notes stay private.
            </p>
            <AudienceControls />
          </>
        )}
        {tab === 'TV setup' && <TVSetup />}
        {tab === 'Seat cards' && <AreaControls />}
      </div>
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
    const list = ref.current
    const el = list?.querySelector<HTMLElement>('.current')
    if (!list || !el) return
    const follow = () => {
      list.scrollLeft = el.offsetLeft - (list.clientWidth - el.clientWidth) / 2
    }
    follow()
    if (!small) return
    const observer = new ResizeObserver(follow)
    observer.observe(list)
    return () => observer.disconnect()
  }, [small, f.active, f.order.length])
  return (
    <div class={'ribbon ' + (small ? 'compact' : '')}>
      <div class="round-label">
        {f.phase === 'crawl' ? <Flame size={18} /> : <Swords size={18} />}
        {f.phase === 'crawl' ? 'Crawl' : 'Round'} {f.round}
      </div>
      <div
        class="ribbon-list"
        ref={ref}
        tabIndex={small ? 0 : undefined}
        role={small ? 'region' : undefined}
        aria-label={small ? 'Turn order' : undefined}
      >
        {f.order.map(id => {
          const a = f.people.find(p => p.id === id)
          return (
            a && (
              <div
                class={'member ' + (id === f.active ? 'current' : '')}
                key={a.id}
                aria-current={id === f.active ? 'step' : undefined}
              >
                <img alt="" class="portrait" src={src(a.portrait)} />
                <div>
                  <strong>{a.name}</strong>
                  <small>
                    {f.phase === 'crawl'
                      ? 'Seat ' + (f.order.indexOf(id) + 1)
                      : a.initiative !== null
                        ? 'Init ' + a.initiative
                        : ''}
                    {a.hp !== null
                      ? ' · ' + a.hp + '/' + a.max + ' HP' + (a.tempHP ? ' +' + a.tempHP : '')
                      : ''}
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
  arrange?: (layout: HandoutLayout) => void
  src: (s: string) => string
  screen?: ScreenReport
  still?: boolean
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
  arrange,
  src,
  screen,
  still,
  online = false,
  controlled,
  move,
  mark,
  pin,
  showRibbon = true,
  previewCenter,
  panDisplay,
}: StageProps) {
  const ribbon = showRibbon && !!f.order.length && f.table?.ribbon !== false
  const reserveRibbon = f.fixed?.ribbon ?? ribbon
  if (f.kind === 'blank') return <div class="blackout" aria-label="Screen blacked out" />
  if (f.kind === 'camp' && f.campsite)
    return (
      <>
        <CampStage view={f.campsite} date={f.date} danger={f.danger} still={still} />
        {f.announcement && <AnnouncementBanner message={f.announcement} />}
      </>
    )
  if (f.kind === 'handout')
    return (
      <>
        <HandoutStage
          key={arrange ? 'editing' : 'published'}
          items={[{ image: f.image, caption: f.scene, body: f.body }, ...(f.handouts?.others || [])]}
          layout={f.handouts?.layout || autoLayout}
          src={src}
          arrange={arrange}
        />
        {f.announcement && <AnnouncementBanner message={f.announcement} />}
      </>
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
        <Backdrop
          art={f.image === 'dark' ? 'dark' : src(f.image)}
          name={f.scene}
          sky={f.sky}
          light={f.light}
          still={still}
        />
      )}
      {f.reposition && f.reposition.step !== 'place' && (
        <div class="lift-notice" role="status">
          <Move size={23} />
          {f.reposition.step === 'lift'
            ? 'Lift your miniatures'
            : 'Moving the map · Keep pieces off the table'}
        </div>
      )}
      {!f.reposition && !f.calibrate && ((f.showTitle && f.scene) || f.danger || f.date || f.camp) && (
        <div class="stage-title">
          {(f.danger || f.date || f.camp) && (
            <div class="scene-almanac">
              {f.date && <span>{f.date}</span>}
              {f.camp && <span>{f.camp}</span>}
              {f.danger && <strong data-danger={f.danger}>Danger · {f.danger}</strong>}
            </div>
          )}
          {f.showTitle && f.scene && <h1>{f.scene}</h1>}
        </div>
      )}
      {f.announcement && <AnnouncementBanner message={f.announcement} />}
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
  const [session, edit] = useState('')
  // The TV is the only editor during this session. Apply key repeats and
  // successive drags immediately, even while the GM is returning a frame.
  const [placement, place] = useState<{ session: string; layout: HandoutLayout } | null>(null)
  function sendLayout(layout?: HandoutLayout) {
    if (!session || !window.opener || window.opener.closed) return
    window.opener.postMessage(
      { type: 'handout-layout', channel: id, session, layout, done: !layout },
      origin,
    )
    if (layout) place({ session, layout })
    else edit('')
  }
  const [preview, previewAt] = useState<{ id: string; p: Point } | null>(null)
  const [frame, show] = useState<Frame | null>(null),
    [lost, setLost] = useState(false),
    [hud, reveal] = useState(true)
  const [, measure] = useState(0)
  const schedule = useRef<() => void>(() => {})
  // Keep the same CSS-pixel viewport across resizes, blackout and handouts.
  // Report it alongside the current window size so the GM preview crops it
  // exactly as the TV does. Unlocking resumes normal responsive layout.
  const locked = useRef<ScreenReport | undefined>(undefined)
  if (!frame?.tableLocked) locked.current = undefined
  else if (!locked.current && frame.kind === 'board') locked.current = screenReport(false)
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
      edit(data.kind === 'handout' ? e.data.handoutSession || '' : '')
      Object.assign(files.current, e.data.media)
      for (const k of Object.keys(files.current)) if (!data.ids.includes(k)) delete files.current[k]
      show(data)
      document.documentElement.dataset.theme = data.theme
    }
    let previous = '',
      lastScreen = '',
      task = 0
    function report() {
      const metrics = { ...screenReport(), frozen: locked.current }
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
  }, [frame?.kind, frame?.calibrate, frame?.boardId, frame?.tableLocked])
  async function fullscreen() {
    if (frame?.tableLocked || session) return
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
      class={'audience ' + (hud || session ? '' : 'idle')}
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
          frame={
            session && placement?.session === session
              ? { ...frame, handouts: { others: frame.handouts?.others || [], layout: placement.layout } }
              : frame
          }
          arrange={session ? sendLayout : undefined}
          screen={locked.current}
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
      {session && !lost && (
        <div class="glass handout-bar">
          <Button label="Auto arrange" click={() => sendLayout(autoLayout)} />
          <Button label="Done" primary click={() => sendLayout()} />
        </div>
      )}
      {!session && frame?.kind !== 'blank' && !frame?.tableLocked && (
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
