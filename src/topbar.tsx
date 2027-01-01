import { useState, useLayoutEffect, useRef } from 'preact/hooks'
import {
  BookOpen,
  ChevronDown,
  CircleHelp,
  EyeOff,
  FolderOpen,
  Globe,
  Image,
  Library,
  LockKeyhole,
  Map,
  Maximize,
  Megaphone,
  Minimize,
  Monitor,
  Search,
  Settings,
  Settings2,
} from 'lucide-preact'
import { Sigil, IconBtn, Face } from './bits'
import { activeSystem } from './model'
import { change, game, net, open, refresh, toggleBlackout, ui, type Menu } from './state'

function TableMenu() {
  const [visible, show] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (!visible) return
    function leave(e: Event) {
      if (!root.current?.contains(e.target as Node)) show(false)
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        // The first Escape belongs to this menu. Leave the chosen map tool in place.
        e.preventDefault()
        e.stopImmediatePropagation()
        trigger.current?.focus()
        show(false)
        return
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') e.preventDefault()
      if (e.key.length === 1 && e.key !== ' ') show(false)
      if (!e.defaultPrevented && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
        e.preventDefault()
        const items = Array.from(root.current!.querySelectorAll<HTMLButtonElement>('.table-links button'))
        const i = items.indexOf(e.target as HTMLButtonElement)
        items[
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? items.length - 1
              : e.key === 'ArrowUp' && i < 0
                ? items.length - 1
                : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
        ]?.focus()
      }
    }
    window.addEventListener('pointerdown', leave, true)
    window.addEventListener('focusin', leave, true)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('pointerdown', leave, true)
      window.removeEventListener('focusin', leave, true)
      window.removeEventListener('keydown', key, true)
    }
  }, [visible])
  const launch = (menu: Menu) => {
    show(false)
    trigger.current?.focus()
    open(menu)
  }
  return (
    <div class="table-menu" ref={root}>
      <button
        class="menu-toggle"
        ref={trigger}
        title="Table menu"
        aria-label="Table menu"
        aria-expanded={visible}
        onClick={() => show(!visible)}
      >
        <Sigil size={32} />
        <ChevronDown size={13} />
      </button>
      {visible && (
        <nav aria-label="Table menu" class="table-links">
          <strong>Adventure Frame</strong>
          <button onClick={() => launch('campaigns')} aria-label="Campaigns">
            <BookOpen size={17} />
            Campaigns<small>Import / export</small>
          </button>
          <button onClick={() => launch('files')}>
            <FolderOpen size={17} />
            Files
          </button>
          <button onClick={() => launch('systems')} aria-label="Systems">
            <Library size={17} />
            Systems<small>{activeSystem(game).name}</small>
          </button>
          <hr />
          <button onClick={() => launch('profile')} aria-label="GM profile">
            <Face size={21} />
            {game.gm}
            <small>GM profile</small>
          </button>
          <button onClick={() => launch('settings')}>
            <Settings size={17} />
            Settings
          </button>
          <button onClick={() => launch('help')} aria-label="Help">
            <CircleHelp size={17} />
            Help & shortcuts<kbd>?</kbd>
          </button>
        </nav>
      )}
    </div>
  )
}

export function ViewSwitch() {
  return (
    <div class={ui.focused ? 'views glass' : 'views'} role="group" aria-label="Table view">
      <button
        title="Scene view (M)"
        aria-label="Scene"
        class={game.view === 'art' ? 'active' : ''}
        aria-pressed={game.view === 'art'}
        onClick={() => {
          ui.mobile = false
          game.view = 'art'
          change()
        }}
      >
        <Image size={16} />
        <span>Scene</span>
      </button>
      <button
        title="Battle map (M)"
        aria-label="Battle map"
        class={game.view === 'board' ? 'active' : ''}
        aria-pressed={game.view === 'board'}
        onClick={() => {
          ui.mobile = false
          game.view = 'board'
          change()
        }}
      >
        <Map size={16} />
        <span>Battle map</span>
      </button>
    </div>
  )
}

export function ScreenButtons() {
  return (
    <>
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
    </>
  )
}

export function Header() {
  const d = game.display
  return (
    <header class="topbar desk-header">
      <div class="table-title">
        <TableMenu />
        <button class="campaign" onClick={() => open('campaigns')} title="Switch campaign">
          <span>{game.name}</span>
        </button>
        <button
          class="find-tools"
          aria-label="Find a tool"
          aria-keyshortcuts="/ Control+k Meta+k"
          title="Find a tool (/)"
          onClick={() => open('finder')}
        >
          <Search size={16} />
          <span>Find a tool</span>
          <kbd>/</kbd>
        </button>
      </div>
      <div class="view-controls">
        <ViewSwitch />
        <IconBtn
          label="Scene settings"
          icon={Settings2}
          size={17}
          onClick={() => open('editScene', game.scene)}
        />
      </div>
      <div class="header-actions">
        <button
          class="room-link"
          aria-label="Online room"
          onClick={() => open('room')}
          title={net.room ? 'Online room · ' + net.people + ' online' : 'Online room'}
        >
          <Globe size={17} />
          {net.room && (
            <>
              <i class={'state-light ' + (net.ready ? 'connected' : '')} />
              <small>{net.people}</small>
            </>
          )}
        </button>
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

        <ScreenButtons />
      </div>
    </header>
  )
}
