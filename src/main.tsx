import { PerformanceMenu, initPerformance } from './performance'
import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { Files } from './files'
import { CalendarMenu } from './calendar'
import { HexSetup, RouteEditor } from './hex-travel'
import { Camping } from './camping'
import { AnnouncementEditor } from './announcements'
import { Handouts } from './handout-editor'
import { Stage } from './table'
import { Header } from './topbar'
import { GMDesk } from './gm-desk'
import { useSmallTable } from './desk'
import { Finder } from './finder'
import { Sigil } from './bits'
import { sounds, torchLeft, type Campaign } from './model'
import { startStorage } from './storage'
import { FirstCampaign } from './first-campaign'
import { expireTorches } from './vision'
import {
  actor,
  board,
  boot,
  change,
  game,
  hooks,
  net,
  open,
  refresh,
  selectScene,
  setTurn,
  setupSave,
  sheet,
  showPanel,
  subscribe,
  toggleBlackout,
  toggleMovement,
  toast,
  ui,
  undo,
} from './state'
import { SceneCues } from './tools'
import { effect, playSceneCue, togglePlay } from './audio'
import { AssetEditor, AssetLibrary } from './assets'
import { BoardSettings, TokenManager, NewMap } from './map'
import { BarrierEditor } from './barriers'
import { Lighting, TokenLighting, TokenVision } from './lights'
import { MapLightEditor } from './map-lights'
import {
  Campaigns,
  Confirmation,
  EditScene,
  Editor,
  Help,
  Profile,
  Rename,
  SettingsMenu,
  Weather,
} from './library'
import { ActorSheet, Systems, Timer } from './systems'
import {
  AddCombatant,
  Encounters,
  InitiativeRoll,
  InitiativeSettings,
  NewActor,
  Party,
  Quick,
} from './encounter'
import { Display, DisplayMenu } from './display'
import { RepositionMenu } from './television'
import { Guest, OnlineMenu } from './online'
import { initRooms, room } from './room'

function Panel() {
  const page = sheet()
  if (!page) return null
  const { name, id } = page,
    a = actor(id)
  switch (name) {
    case 'finder':
      return <Finder />
    case 'assets':
      return <AssetLibrary initial={id} />
    case 'asset': {
      const asset = board().assets?.find(a => a.id === id)
      return asset ? <AssetEditor key={id} a={asset} /> : <AssetLibrary initial="placed" />
    }
    case 'files':
      return <Files />
    case 'performance':
      return <PerformanceMenu />
    case 'confirm':
      return <Confirmation />
    case 'hexTravel':
      return <HexSetup alignFirst={id === 'align'} />
    case 'hexRoute':
      return <RouteEditor />
    case 'camp':
      return <Camping />
    case 'calendar':
      return <CalendarMenu />
    case 'announcement':
      return <AnnouncementEditor />
    case 'campaigns':
      return <Campaigns />
    case 'rename':
      return <Rename />
    case 'editScene':
    case 'newScene':
      return <EditScene id={id} />
    case 'newMap':
      return <NewMap initial={id} />
    case 'atmosphere':
      return <Weather />
    case 'cues':
      return <SceneCues />
    case 'note':
    case 'newNote':
      return <Editor id={id} />
    case 'systems':
      return <Systems />
    case 'settings':
      return <SettingsMenu />
    case 'profile':
      return <Profile />
    case 'help':
      return <Help />
    case 'barrier': {
      const w = board().walls?.[Number(id)]
      return w ? <BarrierEditor key={id} edge={w} /> : null
    }
    case 'lighting':
      return <Lighting />
    case 'mapLight':
      return <MapLightEditor id={id} />
    case 'tokenVision':
    case 'tokenLight': {
      const token = board().tokens.find(t => t.id === id)
      if (token && a && name === 'tokenVision') return <TokenVision t={token} />
      return token && a ? <TokenLighting t={token} /> : <Lighting />
    }
    case 'boardSettings':
      return <BoardSettings alignFirst={id === 'align'} />
    case 'tokens':
      return <TokenManager />
    case 'timer':
      return <Timer />
    case 'party':
      return <Party />
    case 'newActor':
      return <NewActor from={id} />
    case 'actor':
      return a ? <ActorSheet a={a} /> : <Party />
    case 'quick':
      return a ? <Quick a={a} /> : <InitiativeSettings />
    case 'add':
      return <AddCombatant />
    case 'initiative':
      return <InitiativeSettings />
    case 'encounters':
      return <Encounters />
    case 'sort':
      return <InitiativeRoll />
    case 'handouts':
      return <Handouts />
    case 'display':
      return <DisplayMenu />
    case 'reposition':
      return <RepositionMenu />
    case 'room':
      return <OnlineMenu initial={id} />
    default:
      return null
  }
}
function onKey(e: KeyboardEvent) {
  const el = e.target
  if (
    e.defaultPrevented ||
    document.querySelector('.token-hud[open]') ||
    (el instanceof Element && el.closest('input,textarea,select,[contenteditable]'))
  )
    return
  if (e.key === ' ' && el instanceof Element && el.closest('.desk button,.table-menu button')) return
  if (e.repeat) {
    if (e.key === ' ' && !sheet() && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey)
      e.preventDefault()
    return
  }
  if (sheet()) {
    if (
      ['display', 'reposition', 'handouts', 'announcement', 'camp'].includes(sheet()!.name) &&
      e.key.toLowerCase() === 'b' &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey
    ) {
      e.preventDefault()
      toggleBlackout()
    }
    if (document.querySelector('.sound-pads') && /^[1-9]$/.test(e.key) && !e.metaKey && !e.ctrlKey)
      effect(sounds[Number(e.key) - 1])
    return
  }
  if (
    e.key === '/' ||
    ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !e.shiftKey && !e.altKey)
  ) {
    e.preventDefault()
    open('finder')
    return
  }
  if (e.metaKey || e.ctrlKey) {
    if (game.view === 'board' && ['z', 'y'].includes(e.key.toLowerCase())) {
      e.preventDefault()
      undo(e.key.toLowerCase() === 'y' || e.shiftKey)
    }
    return
  }
  if (e.altKey) return
  if (/^[1-9]$/.test(e.key) && document.querySelector('.desk .sound-pads')) {
    effect(sounds[Number(e.key) - 1])
    return
  }
  const key = e.key.toLowerCase()
  switch (key) {
    case 'escape':
      if (ui.mobile) {
        ui.mobile = false
        refresh()
        break
      }
      if (ui.assetDraft) {
        ui.assetDraft = null
        refresh()
        break
      }
      if (ui.placement) {
        ui.placement = ''
        refresh()
        break
      }
      if (ui.eyes) {
        ui.eyes = ''
        refresh()
        break
      }
      ui.focused = ui.mobile = false
      refresh()
      break
    case ' ':
      if (e.shiftKey) return
      toggleMovement()
      break
    case 'n':
      setTurn(e.shiftKey ? -1 : 1)
      break
    case 'arrowleft':
      selectScene(-1)
      break
    case 'arrowright':
      selectScene(1)
      break
    case 'd':
      showPanel('Dice', 'Roll')
      break
    case 'j':
      showPanel('Journal')
      break
    case 's':
      showPanel('Audio', 'Soundboard')
      break
    case 'k':
      void togglePlay()
      break
    case 'f':
      ui.focused = !ui.focused
      ui.mobile = false
      refresh()
      break
    case 'b':
      toggleBlackout()
      break
    case 'm':
      ui.mobile = false
      game.view = game.view === 'board' ? 'art' : 'board'
      change()
      break
    case '?':
      open('help')
      break
    default:
      return
  }
  e.preventDefault()
}
function Table() {
  const small = useSmallTable()
  useEffect(() => {
    if (!small) ui.mobile = false
  }, [small])
  useEffect(() => {
    window.addEventListener('keydown', onKey)
    const clock = setInterval(() => {
      const expired = expireTorches(game.scenes.map(s => s.board))
      if (expired.length) {
        const owner = actor(expired[0])
        toast(
          expired.length === 1 && owner
            ? owner.name + '’s torch has gone out.'
            : expired.length + ' torches have gone out.',
          true,
        )
        change()
      }
      if (game.system === 'shadow' && game.torch.until && torchLeft(game.torch) === 0) {
        game.torch.until = game.torch.remaining = 0
        toast('The torch has gone out.', true)
        change()
      }
    }, 1000)
    return () => {
      window.removeEventListener('keydown', onKey)
      clearInterval(clock)
    }
  }, [])
  document.documentElement.dataset.theme = game.theme
  const page = sheet()
  return (
    <>
      <div class={'layout worktable ' + (ui.focused ? 'focus' : '')}>
        {!ui.focused && <Header />}
        <Stage covered={small && ui.mobile} />
        {!ui.focused && <GMDesk key={game.id} small={small} />}
      </div>
      {!page && ui.toast && (
        <div class={'notice ' + (ui.error ? 'err' : '')} role="status">
          {ui.toast}
        </div>
      )}
      {!page && ui.temporary && (
        <button class="storage-warning" onClick={() => open('campaigns')}>
          Storage unavailable · Export a backup
        </button>
      )}
      {!page && net.room && !net.ready && room.error && (
        <button class="storage-warning" onClick={() => open('room')}>
          {room.error}
        </button>
      )}
      {page && <Panel key={page.name + page.id + ui.stack.length} />}
    </>
  )
}
const root = document.getElementById('app')!
const args = new URLSearchParams(location.hash.slice(1))
const join = args.get('join'),
  display = args.get('display')
function App() {
  const [, tick] = useState(0)
  useEffect(() => subscribe(() => tick(n => n + 1)), [])
  if (display) return <Display id={display} />
  if (join) return <Guest id={join} />
  return <Table />
}
function enterTable(c: Campaign) {
  boot(c)
  initRooms()
  setupSave()
  hooks.cue = playSceneCue
  render(<App />, root)
}
async function main() {
  initPerformance()
  window.addEventListener('hashchange', () => location.reload())
  if (display || join) render(<App />, root)
  else {
    const current = await startStorage()
    if (current) enterTable(current)
    else render(<FirstCampaign ready={enterTable} />, root)
  }
  if (!window.__files && 'serviceWorker' in navigator && location.protocol !== 'file:') {
    void navigator.serviceWorker.register('./sw.js').catch(() => {})
  }
}
main().catch(e => {
  console.error(e)
  render(
    <div class="connecting">
      <Sigil />
      <h2>Adventure Frame</h2>
      <p>Could not load this table. Try opening your campaign in its original browser.</p>
      <button class="btn primary" onClick={() => location.reload()}>
        Try again
      </button>
    </div>,
    root,
  )
})
