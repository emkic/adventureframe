import { calendarLabel } from './almanac'
import { useEffect, useRef, useState } from 'preact/hooks'
import {
  ArrowRight,
  ArrowDownWideNarrow,
  AudioLines,
  BookOpen,
  BookOpenText,
  PanelRight,
  FolderOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  CloudRain,
  Compass,
  Ellipsis,
  EyeOff,
  Flame,
  Globe,
  Image,
  Images,
  Layers,
  Library,
  Map,
  Maximize,
  Minimize,
  Monitor,
  Megaphone,
  LockKeyhole,
  Moon,
  Sun,
  NotebookPen,
  Pause,
  Play,
  Plus,
  Settings,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Footprints,
  Flag,
  PanelTopClose,
  PanelTopOpen,
  Settings2,
  Swords,
  Trees,
  Users,
  UsersRound,
  Volume1,
  Volume2,
  VolumeX,
  Wind,
  X,
  type LucideIcon,
} from 'lucide-preact'
import {
  activeSystem,
  activeTurn,
  phase,
  clamp,
  ordered,
  sceneCover,
  timeLabel,
  torchStarted,
  type Actor,
  type Loop,
} from './model'
import {
  actor,
  change,
  chooseScene,
  close,
  game,
  finishCombat,
  toggleTracker,
  go,
  imageSrc,
  inHandout,
  net,
  open,
  refresh,
  scene,
  selectScene,
  setTurn,
  showHandout,
  toggleBlackout,
  toggleMovement,
  ui,
} from './state'
import {
  activate,
  audioState,
  currentTrack,
  mix,
  player,
  seek,
  skipTrack,
  toggleLoop,
  toggleMute,
  togglePlay,
} from './audio'
import { D20, Face, Gem, IconBtn, Sigil, Slider, TorchTime } from './bits'
import { Backdrop, RollToast, skyIcon, timeIcon } from './art'
import { BattleMap } from './map'

export function Header() {
  const remote = !!net.room,
    d = game.display
  return (
    <header class="topbar">
      <button class="brand" onClick={() => open('campaigns')} title="My campaigns">
        <Sigil size={43} />
        <span>Adventure Frame</span>
      </button>
      <span class="vline brand-line" />
      <button class="campaign" onClick={() => open('campaigns')} title="Switch campaign">
        <BookOpen size={18} />
        <span>{game.name}</span>
        <ChevronDown size={15} />
      </button>
      <div class="fill" />
      <div class="header-actions">
        <button class="room-link" aria-label="Online room" onClick={() => open('room')} title="Online play">
          <Globe size={16} />
          <span>Online room</span>
          {remote && <i class={'state-light ' + (net.ready ? 'connected' : '')} />}
        </button>
        {remote && (
          <button class="room-link" aria-label="Table chat" onClick={() => open('room', 'Chat')}>
            <Users size={17} />
            <span>Table chat</span>
            <b>{net.unread || net.people}</b>
          </button>
        )}
        <button
          class="display-link"
          onClick={() => open('display')}
          aria-label="Player display"
          title={d.tableLock ? 'Table locked · Player display' : 'Preview or open the TV window'}
        >
          {ui.announcing ? (
            <Megaphone size={17} />
          ) : d.tableLock ? (
            <LockKeyhole size={17} />
          ) : (
            <Monitor size={17} />
          )}
          <span>Player display</span>
          {net.display && (
            <small class="tv-state">
              <i class={'state-light ' + (d.blank ? '' : 'connected')} />
              {d.blank ? 'Hidden' : d.tableLock ? 'Locked' : 'Live'}
            </small>
          )}
        </button>
        <span class="vline" />
        <IconBtn label="Settings" icon={Settings} size={21} onClick={() => open('settings')} class="gear" />
        <button
          class="profile"
          title={game.gm + ' · Edit profile'}
          aria-label="GM profile"
          onClick={() => open('profile')}
        >
          <Face size={37} active />
        </button>
      </div>
    </header>
  )
}
export function Rail() {
  const items = [
    [
      PanelRight,
      'Turns',
      () => {
        close()
        if (innerWidth <= 850) ui.mobile = !ui.mobile
        else ui.sidebarHidden = !ui.sidebarHidden
        refresh()
      },
    ],
    [Images, 'Scenes', () => go('scenes')],
    [UsersRound, 'Party', () => go('party')],
    [BookOpenText, 'Journal', () => go('journal')],
    [Compass, 'Travel', () => go('travel')],
    [D20, 'Dice', () => go('dice')],
    [AudioLines, 'Audio', () => go('audio')],
    [FolderOpen, 'Files', () => go('files')],
    [Library, 'Systems', () => go('systems')],
  ] as const
  return (
    <nav class="rail" aria-label="Table tools">
      {items.map(([Icon, label, run], i) => (
        <button
          class={i === 0 ? 'table-rail ' + (ui.sidebarHidden ? '' : 'on') : ''}
          key={label}
          onClick={run}
          title={
            label === 'Turns'
              ? 'Show or hide turns and sound controls'
              : label + (label === 'Systems' ? ' · ' + activeSystem(game).name : '')
          }
        >
          <Icon size={label === 'Dice' ? 25 : 22} />
          <span>{label}</span>
        </button>
      ))}
      <div class="fill" />
      <button class="rail-settings" onClick={() => open('settings')} title="Settings">
        <Settings size={21} />
        <span>Settings</span>
      </button>
      <button class="help" onClick={() => open('help')} title="Help and shortcuts">
        <CircleHelp size={21} />
        <span>Help</span>
      </button>
    </nav>
  )
}
function TopActions() {
  const location = scene()
  const mode = location.board.vision
  const active = actor(activeTurn(game))
  return (
    <div class="stage-actions">
      <div class="views glass">
        <button
          title="Scene view"
          class={game.view === 'art' ? 'active' : ''}
          aria-pressed={game.view === 'art'}
          onClick={() => {
            game.view = 'art'
            change()
          }}
        >
          <Image size={16} />
          Scene
        </button>
        <button
          title="Battle map"
          class={game.view === 'board' ? 'active' : ''}
          aria-pressed={game.view === 'board'}
          onClick={() => {
            game.view = 'board'
            change()
          }}
        >
          <Map size={16} />
          Battle map
        </button>
      </div>
      <div class="stage-status">
        {game.system === 'shadow' && (
          <button
            class="glass torch"
            title="Party torch timer"
            aria-label="Party torch timer"
            onClick={() => open('timer')}
          >
            <Flame size={17} />
            {torchStarted(game.torch) ? (
              <TorchTime timer={game.torch} />
            ) : (
              <span class="torch-label">Party torch</span>
            )}
          </button>
        )}
        {game.movementPaused && (
          <button
            class="movement-notice"
            aria-label="Resume movement"
            onClick={toggleMovement}
            title="Resume token movement (Space)"
          >
            <Pause size={14} fill="currentColor" />
            <strong>
              <span>Movement </span>paused
            </strong>
            <span>Resume</span>
            <kbd>Space</kbd>
          </button>
        )}
        {!game.display.blank && inHandout() ? (
          <button
            class="glass restore"
            aria-label={game.display.handouts?.others.length ? 'End handouts' : 'End handout'}
            title="Return to the table"
            onClick={() => showHandout('')}
          >
            <X size={16} />
            <span>{game.display.handouts?.others.length ? 'End handouts' : 'End handout'}</span>
          </button>
        ) : null}
      </div>
      <div class="fill stage-center">
        {ui.focused && active && game.combatPane !== false ? (
          <div class="glass focus-turn">
            <button title="Manage current turn" onClick={() => open('quick', active.id)}>
              <Face a={active} size={24} />
              <span>{active.name}</span>
            </button>
            <button onClick={() => setTurn(1)} title="Next turn (N)">
              Next turn <ArrowRight size={15} />
            </button>
          </div>
        ) : (
          game.view === 'board' && (
            <button class="map-identity" title="Map lighting settings" onClick={() => open('lighting')}>
              <span>{location.name}</span>
              <small>
                {mode === 'dark' ? (
                  <Moon size={14} />
                ) : mode === 'day' ? (
                  <Sun size={14} />
                ) : (
                  <Map size={14} />
                )}
                {mode === 'dark' ? 'Darkness' : mode === 'day' ? 'Global light' : 'Manual'}
              </small>
            </button>
          )
        )}
      </div>
      <div class="glass stage-buttons">
        {ui.focused ? (
          <IconBtn
            icon={game.display.tableLock ? LockKeyhole : Monitor}
            label="Player display"
            size={18}
            onClick={() => open('display')}
          />
        ) : (
          <IconBtn
            label="Scene settings"
            icon={Settings2}
            size={18}
            onClick={() => open('editScene', location.id)}
          />
        )}
        <button
          class={'stage-blackout icon-btn' + (game.display.blank ? ' active' : '')}
          aria-label={game.display.blank ? 'Reveal player screen' : 'Black out player screen'}
          title={game.display.blank ? 'Reveal player screen (B)' : 'Hide the TV and online views (B)'}
          onClick={toggleBlackout}
        >
          {game.display.blank ? <Monitor size={17} /> : <EyeOff size={17} />}
          <span>{game.display.blank ? 'Reveal' : 'Black out'}</span>
        </button>
        <span class="vline" />
        <button
          class="icon-btn focus-switch"
          aria-label={ui.focused ? 'Exit focus mode' : 'Focus mode'}
          title={
            ui.focused
              ? 'Exit focus mode (F)'
              : 'Hide side panels and keep the map, turns and TV controls (F)'
          }
          onClick={() => {
            ui.focused = !ui.focused
            ui.mobile = false
            refresh()
          }}
        >
          {ui.focused ? <Minimize size={17} /> : <Maximize size={17} />}
          <span>{ui.focused ? 'Exit focus' : 'Focus'}</span>
        </button>
      </div>
    </div>
  )
}
function SceneStrip() {
  const ref = useRef<HTMLDivElement>(null)
  const s = scene()
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('.scene-thumb.current')
    if (el && ref.current)
      ref.current.scrollLeft = el.offsetLeft - (ref.current.clientWidth - el.clientWidth) / 2
  }, [game.scene, game.id, game.dock])
  return (
    <div
      class={'thumb-track ' + (game.scenes.length > 5 ? 'scrollable' : '')}
      ref={ref}
      onWheel={e => {
        if (ref.current && e.deltaY) ref.current.scrollLeft += e.deltaY
      }}
    >
      {game.scenes.map((item, i) => (
        <button
          key={item.id}
          class={'scene-thumb ' + (item === s ? 'current' : '')}
          title={item.name}
          aria-pressed={s === item}
          onClick={() => chooseScene(item.id)}
          onDblClick={() => open('editScene', item.id)}
          onContextMenu={e => {
            e.preventDefault()
            open('editScene', item.id)
          }}
        >
          <img
            src={imageSrc(sceneCover(item.art))}
            loading={i > 5 ? 'lazy' : 'eager'}
            alt=""
            draggable={false}
          />
          {item === s && (
            <span class="current-gem">
              <Gem />
            </span>
          )}
          <span class="thumb-label">{item.name}</span>
        </button>
      ))}
      <button class="add-scene" title="Add scene" aria-label="Add scene" onClick={() => open('newScene')}>
        <Plus size={24} />
      </button>
    </div>
  )
}
function SceneCaption() {
  const s = scene(),
    i = game.scenes.indexOf(s)
  const Weather = skyIcon[s.sky],
    Time = timeIcon[s.light]
  return (
    <div class="scene-caption">
      <div class="scene-kicker">
        <Gem />
        <span>Scene {String(i + 1).padStart(2, '0')}</span>
        {game.calendar || s.danger ? (
          <button class="gm-date" onClick={() => open('travel')} title="Travel and time">
            {game.calendar && <span>{calendarLabel(game.calendar)}</span>}
            {s.danger && <strong data-danger={s.danger}>{s.danger}</strong>}
          </button>
        ) : (
          <i />
        )}
      </div>
      <div class="caption-main">
        <button class="scene-title" title="Edit current scene" onClick={() => open('editScene', s.id)}>
          <h1>{s.name}</h1>
        </button>
        <div class="scene-step">
          <IconBtn
            label="Previous scene"
            icon={ChevronLeft}
            size={20}
            onClick={() => selectScene(-1)}
            disabled={game.scenes.length < 2}
          />
          <IconBtn
            label="Next scene"
            icon={ChevronRight}
            size={20}
            onClick={() => selectScene(1)}
            disabled={game.scenes.length < 2}
          />
        </div>
      </div>
      <div class="scene-meta">
        <button onClick={() => open('atmosphere', 'time')} title="Time of day">
          <Time size={18} />
          {s.light}
          <ChevronDown size={13} />
        </button>
        <span class="vline" />
        <button onClick={() => open('atmosphere', 'weather')} title="Weather">
          <Weather size={18} />
          {s.sky === 'Clear' ? 'Clear skies' : s.sky}
          <ChevronDown size={13} />
        </button>
        <span class="vline" />
        <button class="note-link" aria-label="Scene notes" onClick={() => open('note', 'scene')}>
          <NotebookPen size={16} />
          Scene notes
        </button>
      </div>
    </div>
  )
}
export function Stage() {
  const s = scene()
  return (
    <main class={'stage ' + (game.view === 'board' ? 'map-stage' : '')}>
      {game.view === 'art' ? (
        <>
          <Backdrop art={imageSrc(s.art)} name={s.name} light={s.light} sky={s.sky} />
          <div class="art-shade" />
        </>
      ) : (
        <BattleMap key={s.id} />
      )}
      <TopActions />
      {game.view === 'art' && (
        <div class="stage-bottom">
          <SceneCaption />
          {game.dock && <SceneStrip />}
        </div>
      )}
      {ui.roll && <RollToast entry={ui.roll} />}
      <button
        class="mobile-panel-link glass"
        aria-label="Initiative and audio"
        onClick={() => {
          ui.mobile = true
          refresh()
        }}
      >
        <Swords size={18} />
        {actor(activeTurn(game))?.name || 'Initiative'}
        <span class="vline" />
        <AudioLines size={18} />
      </button>
    </main>
  )
}
export function Health({ a }: { a: Actor }) {
  const ratio = clamp(a.hp / a.max, 0, 1)
  return (
    <div
      class={'health ' + (ratio <= 0.25 ? 'low' : a.kind === 'Enemy' ? 'foe' : ratio < 0.5 ? 'hurt' : '')}
    >
      <span class="bar">
        <i style={{ width: ratio * 100 + '%' }} />
      </span>
      <span class="numbers">
        {a.hp}
        <span>/{a.max}</span>
        {a.tempHP ? (
          <b title="Temporary HP" class="gold">
            +{a.tempHP}
          </b>
        ) : null}
      </span>
    </div>
  )
}
function InitiativeNumber({ a }: { a: Actor }) {
  const [editing, edit] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  const crawl = phase(game) === 'crawl'
  const rank = game.order.indexOf(a.id)
  const value = crawl ? rank + 1 : a.initiative
  const label = (crawl ? 'Crawling seat' : 'Initiative score') + ' · ' + a.name
  useEffect(() => {
    if (!editing || !ref.current) return
    ref.current.value = String(value)
    ref.current.focus()
    ref.current.select()
  }, [editing])
  if (!editing)
    return (
      <button
        class="initiative-number"
        title={'Edit ' + label.toLowerCase()}
        aria-label={'Edit ' + label}
        onClick={() => edit(true)}
      >
        {value}
      </button>
    )
  return (
    <input
      type="number"
      ref={ref}
      class="initiative-draft"
      aria-label={label}
      min={crawl ? 1 : -9999}
      max={crawl ? game.order.length : 99999}
      inputMode={crawl ? 'numeric' : 'decimal'}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === 'Escape') {
          e.preventDefault()
          if (e.key === 'Escape') e.currentTarget.value = ''
          e.currentTarget.blur()
        }
      }}
      onBlur={e => {
        edit(false)
        const input = e.currentTarget
        if (!Number.isFinite(input.valueAsNumber)) return
        const next = clamp(Math.round(input.valueAsNumber), Number(input.min), Number(input.max))
        if (next === value || rank < 0) return
        if (crawl) {
          game.order.splice(rank, 1)
          game.order.splice(next - 1, 0, a.id)
        } else a.initiative = next
        change()
      }}
    />
  )
}
function OrderRow({ a }: { a: Actor }) {
  const active = activeTurn(game) === a.id
  const hidden = a.hidden
    ? 'Character hidden in all scenes'
    : scene().board.tokens.some(t => t.id === a.id && t.hidden)
      ? 'Token hidden in this scene'
      : ''
  return (
    <div class={'order-row ' + (active ? 'active ' : '') + (a.hp === 0 ? 'down' : '')} key={a.id}>
      <InitiativeNumber a={a} />
      <button class="row-action" aria-label={'Manage ' + a.name} onClick={() => open('quick', a.id)}>
        <Face a={a} active={active} size={40} />
        <div class="actor-meta">
          <div class="actor-line">
            <strong>{a.name}</strong>
            {hidden && (
              <span class="concealed-info" title={hidden} aria-label={hidden}>
                <EyeOff size={13} />
              </span>
            )}
          </div>
          <Health a={a} />
        </div>
      </button>
      {a.conditions.length > 0 && (
        <button title={a.conditions.join(', ')} class="statuses" onClick={() => open('quick', a.id)}>
          {a.conditions.length}
        </button>
      )}
      <IconBtn label={a.name + ' character sheet'} icon={Ellipsis} onClick={() => open('actor', a.id)} />
    </div>
  )
}
export function Initiative() {
  const order = ordered(game),
    ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const active = ref.current?.querySelector<HTMLElement>('.order-row.active')
    if (active && ref.current) {
      const box = ref.current
      if (
        active.offsetTop + active.offsetHeight > box.scrollTop + box.clientHeight ||
        active.offsetTop < box.scrollTop
      )
        box.scrollTop = active.offsetTop - (box.clientHeight - active.offsetHeight) / 2
    }
  }, [game.active, order.length, ui.mobile])
  const mode = phase(game),
    crawl = mode === 'crawl',
    idle = mode === 'idle'
  if (game.combatPane === false)
    return (
      <div class="collapsed-tracker">
        <button class="btn" onClick={toggleTracker}>
          <PanelTopOpen size={17} />
          Show combat pane
        </button>
        <IconBtn label="Initiative options" icon={Ellipsis} onClick={() => open('initiative')} />
      </div>
    )
  return (
    <section
      class={'initiative-block phase-' + mode}
      aria-label={crawl ? 'Crawling initiative' : idle ? 'Combat ready' : 'Combat initiative'}
    >
      <div class="side-head">
        {crawl ? <Footprints size={21} /> : <Swords size={21} />}
        <h2>{crawl ? 'Crawling' : idle ? 'Party' : game.system === 'shadow' ? 'Combat' : 'Initiative'}</h2>
        {!idle && (
          <button class="round" title="Round and turn settings" onClick={() => open('initiative')}>
            {crawl ? 'Cycle' : 'Round'} {game.round}
          </button>
        )}
        <div class="fill" />
        <IconBtn label="Add combatant" icon={Plus} size={20} onClick={() => open('add')} />
        <IconBtn label="Initiative options" icon={Ellipsis} size={20} onClick={() => open('initiative')} />
      </div>
      <div class="order-list" ref={ref} data-count={order.length}>
        {order.map(a => (
          <OrderRow a={a} key={a.id} />
        ))}
        {!order.length && (
          <button class="empty-order" onClick={() => open('add')}>
            <Plus size={22} /> Add a combatant
          </button>
        )}
      </div>
      <div class="turn-controls">
        {idle ? (
          <button class="btn primary" disabled={!order.length} onClick={() => open('sort')}>
            <Swords size={16} />
            Start combat
          </button>
        ) : (
          <div class="turn-actions">
            <IconBtn
              label="Previous turn"
              icon={ChevronLeft}
              class="btn"
              size={19}
              onClick={() => setTurn(-1)}
              disabled={!order.length}
            />
            <button class="btn primary next-turn" disabled={!order.length} onClick={() => setTurn(1)}>
              Next turn <ArrowRight size={17} />
            </button>
            {!crawl && (
              <IconBtn
                label="Roll initiative"
                class="btn"
                onClick={() => open('sort')}
                disabled={!order.length}
              >
                <D20 size={20} />
              </IconBtn>
            )}
          </div>
        )}
        <div key={mode} class="phase-actions">
          {crawl ? (
            <button onClick={() => open('sort')}>
              <Swords size={14} />
              Start combat
            </button>
          ) : idle ? (
            <button onClick={() => open('encounters')}>
              <Layers size={14} />
              Encounters
            </button>
          ) : (
            <button onClick={finishCombat}>
              <Flag size={14} />
              End combat
            </button>
          )}
          {!crawl && order.length > 1 && (
            <button
              aria-label="Sort tracker by score"
              title="Sort by score and keep the current turn"
              onClick={() => {
                game.order = ordered(game)
                  .sort((a, b) => b.initiative - a.initiative)
                  .map(a => a.id)
                change()
              }}
            >
              <ArrowDownWideNarrow size={14} />
              Sort
            </button>
          )}
          <button onClick={toggleTracker} aria-label="Hide combat pane">
            <PanelTopClose size={14} />
            Hide pane
          </button>
        </div>
      </div>
    </section>
  )
}
export function NowPlaying({
  detailed = false,
  compact = false,
}: {
  detailed?: boolean
  compact?: boolean
}) {
  const track = currentTrack(),
    playing = audioState.playing
  const [elapsed, tick] = useState(0)
  useEffect(() => {
    if (compact) return
    const update = () => tick(player.currentTime || 0)
    update()
    update()
    player.addEventListener('timeupdate', update)
    return () => player.removeEventListener('timeupdate', update)
  }, [compact])
  return (
    <>
      <div class="music">
        <button
          class="song-info"
          title="Open music library"
          onClick={() => {
            if (!detailed) open('audio', 'Music')
          }}
          disabled={detailed}
        >
          <img alt="" src={imageSrc(track.cover)} width="45" height="45" />
          <span>
            <strong>{track.title}</strong>
            <small>{track.category}</small>
          </span>
        </button>
        <div class="transport">
          <IconBtn label="Previous track" icon={SkipBack} size={15} onClick={() => skipTrack(-1)} />
          <IconBtn
            label={playing ? 'Pause music' : 'Play music'}
            class="play"
            onClick={() => void togglePlay()}
          >
            {playing ? <Pause size={15} /> : <Play size={16} />}
          </IconBtn>
          <IconBtn label="Next track" icon={SkipForward} size={15} onClick={() => skipTrack(1)} />
        </div>
      </div>
      {!compact && (
        <div class="timeline">
          <span>{timeLabel(elapsed)}</span>
          <Slider
            label="Track position"
            min={0}
            max={track.duration}
            step={0.1}
            value={elapsed}
            set={seek}
          />
          <span>{timeLabel(track.duration)}</span>
        </div>
      )}
    </>
  )
}
const quickLoops: [Loop, LucideIcon][] = [
  ['Rain', CloudRain],
  ['Fire', Flame],
  ['Wind', Wind],
  ['Forest', Trees],
]
export function Atmosphere() {
  const m = game.mixer
  const [expanded, expand] = useState(false)
  return (
    <section class={'atmos-block' + (expanded ? ' expanded' : '')} aria-label="Audio controls">
      <div class="side-head">
        <button
          class="sound-toggle"
          aria-expanded={expanded}
          aria-label={expanded ? 'Collapse audio controls' : 'Expand audio controls'}
          onClick={() => expand(!expanded)}
        >
          <AudioLines size={19} /> Sound <ChevronDown size={16} />
        </button>
        <div class="fill" />
        <button class="soundboard-link" onClick={() => open('audio', 'Soundboard')}>
          <Layers size={15} /> Soundboard
        </button>
      </div>
      <NowPlaying compact={!expanded} />
      {expanded && (
        <>
          <div class="sub-head">
            <span>Ambience</span>
            <div class="fill" />
            {!audioState.enabled && Object.keys(m.loops).length > 0 && (
              <button
                class="resume-layers"
                onClick={() => {
                  activate()
                  change()
                }}
                title="Resume saved ambience"
              >
                <Play size={12} /> Resume
              </button>
            )}
            <button onClick={() => open('audio', 'Ambience')}>
              View all <ChevronRight size={13} />
            </button>
          </div>
          <div class="quick-loops">
            {quickLoops.map(([key, Icon]) => (
              <button
                class={'loop-tile ' + key + (key in m.loops ? ' active' : '')}
                title={'Toggle ' + key}
                aria-pressed={key in m.loops}
                onClick={() => toggleLoop(key)}
              >
                <Icon size={19} />
                {key}
              </button>
            ))}
          </div>
          <div class="sound-footer">
            <button
              class="soundboard-link"
              aria-label="Open audio mixer"
              onClick={() => open('audio', 'Mixer')}
            >
              <SlidersHorizontal size={16} /> Mixer
            </button>
            <div class="fill" />
            <div class="volume-mini">
              <IconBtn
                label={audioState.muted ? 'Unmute' : 'Mute audio'}
                icon={audioState.muted || m.volume === 0 ? VolumeX : m.volume > 0.5 ? Volume2 : Volume1}
                size={17}
                onClick={toggleMute}
              />
              <Slider
                label="Music volume"
                value={audioState.muted ? 0 : m.volume}
                set={v => {
                  m.volume = v
                  audioState.muted = false
                  mix()
                  change()
                }}
              />
            </div>
          </div>
        </>
      )}
    </section>
  )
}
export function Sidebar() {
  return (
    <>
      {ui.mobile && (
        <button
          class="mobile-shade"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => {
            ui.mobile = false
            refresh()
          }}
        />
      )}
      <aside class={'sidebar ' + (ui.mobile ? 'show' : '')}>
        <div class="mobile-close">
          <span>Table controls</span>
          <IconBtn
            label="Close sidebar"
            icon={X}
            onClick={() => {
              ui.mobile = false
              refresh()
            }}
          />
        </div>
        <Initiative />
        <Atmosphere />
      </aside>
    </>
  )
}
