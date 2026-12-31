import {
  activeScene,
  advance,
  endCombat,
  phase,
  newCampaign,
  removeFromEncounters,
  removeInitiative,
  sameGrid,
  uid,
  type Actor,
  type Board,
  type MapAsset,
  type LightSettings,
  type Token,
  type Point,
  type Campaign,
  type Entry,
} from './model'
import {
  download,
  index,
  loadGame,
  campaignBackup,
  readBackup,
  readMedia,
  resolve,
  startStorage,
  volatile,
  writeGame,
} from './storage'
import { rollDice } from '../server/dice.mjs'
import { withCampfire } from './camp'
import type { CampCue } from './camp-scene'
import { partyHex, type StopEdit } from './journey'
import { sameHexGrid } from './hex'
import { recordExploration } from './lighting'
import { tokenStart } from './vision'
import { lockTable, placementPieces, type Reposition } from './tabletop'
import { storeHandouts, autoLayout, type Handout, type HandoutLayout } from './handouts'

export let game: Campaign
export type PanelName = 'Turns' | 'Scenes' | 'Party' | 'Journal' | 'Travel' | 'Dice' | 'Audio' | 'Chat'
export type Menu =
  | 'finder'
  | 'campaigns'
  | 'hexTravel'
  | 'hexRoute'
  | 'camp'
  | 'calendar'
  | 'announcement'
  | 'files'
  | 'performance'
  | 'editScene'
  | 'newScene'
  | 'newMap'
  | 'party'
  | 'actor'
  | 'newActor'
  | 'quick'
  | 'note'
  | 'newNote'
  | 'systems'
  | 'settings'
  | 'help'
  | 'initiative'
  | 'add'
  | 'display'
  | 'reposition'
  | 'room'
  | 'atmosphere'
  | 'boardSettings'
  | 'mapLight'
  | 'tokenVision'
  | 'barrier'
  | 'lighting'
  | 'tokenLight'
  | 'tokens'
  | 'assets'
  | 'asset'
  | 'confirm'
  | 'timer'
  | 'rename'
  | 'profile'
  | 'handouts'
  | 'sort'
  | 'cues'
  | 'encounters'
export type Page = { name: Menu; id: string }
// Local to this visit. No filters, drafts or positions in saves or player frames.
function newPanelState() {
  return {
    searches: { Scenes: '', Party: '', Journal: '', group: 'All' },
    scroll: { Scenes: 0, Party: 0, Journal: 0 },
    Audio: 'Music',
    Dice: 'Roll',
  }
}
export const ui = {
  stack: [] as Page[],
  announcing: false,
  // Live stage decisions and encounter messages stay out of backups.
  campsite: false,
  campCue: null as CampCue,
  toast: '',
  error: false,
  temporary: false,
  saving: false,
  focused: false,
  mobile: false,
  sidebarHidden: false,
  panel: 'Turns' as PanelName,
  panels: newPanelState(),
  privateRoll: false,
  mapTool: null as null | { scene: string; tool: import('./map-tools').Tool; party?: boolean },
  calibrate: false,
  handoutSession: '',
  reposition: null as Reposition | null,
  ignoreWalls: false,
  // Moves are valid only for one uninterrupted period of play.
  moveStamp: uid(),
  camera: null as (Point & { key: string; map: string }) | null,
  libraryFolder: '',
  librarySelection: '',
  eyes: '',
  placement: '',
  assetDraft: null as MapAsset | null,
  assetRepeat: false,
  hideNewAssets: false,
  hideNewTokens: false,
  wallEditor: '',
  stopEdit: null as StopEdit | null,
  lightDefaults: null as LightSettings | null,
  roll: null as Entry | null,
  confirm: null as { title: string; message: string; label: string; do: () => void } | null,
  lastEffect: '',
}
const subscribers = new Set<() => void>()
export const subscribe = (fn: () => void) => {
  subscribers.add(fn)
  return () => {
    subscribers.delete(fn)
  }
}
export const refresh = () => subscribers.forEach(f => f())
export const hooks = {
  share: () => {},
  message: (_e: Entry) => {},
  cue: () => {},
  switch: () => {},
  close: () => {},
  panTV: (_center: Point | null) => {},
  updateTV: () => {},
}
let timer = 0,
  announcer = 0,
  rollTimer = 0
// A GM edit may change a token or a barrier in place. The map uses this
// revision to keep visibility current without tracing walls on camera pans.
export let revision = 0
export function toast(s: string, err = false) {
  ui.toast = s
  ui.error = err
  clearTimeout(announcer)
  announcer = window.setTimeout(
    () => {
      ui.toast = ''
      refresh()
    },
    err ? 5700 : 2900,
  )
  refresh()
}
export function failure(err: unknown) {
  toast(err instanceof Error ? err.message : 'Something went wrong. Please retry.', true)
}
export const sheet = () => ui.stack.at(-1)
export function open(name: Menu, id = '', replace = false) {
  if (!ui.error) ui.toast = ''
  if (replace) ui.stack.pop()
  ui.stack.push({ name, id })
  refresh()
}
export function back() {
  ui.stack.pop()
  refresh()
}
export function close() {
  ui.stack = []
  refresh()
}
// Only the large editors use the dialog stack. A panel can stay beside a live map.
export function showPanel(panel: PanelName, subpanel = '') {
  ui.stack = []
  ui.focused = false
  ui.mobile = innerWidth <= 850
  ui.sidebarHidden = false
  ui.panel = panel
  if (subpanel && (panel === 'Audio' || panel === 'Dice')) ui.panels[panel] = subpanel
  refresh()
}
// An editor may be launched from the scene artwork, before the map is mounted.
// The GM map consumes this once. A scene or campaign change clears the request.
export function selectMapTool(tool: import('./map-tools').Tool, party = false) {
  ui.eyes = ui.placement = ''
  ui.assetDraft = null
  ui.stopEdit = null
  ui.mobile = false
  ui.mapTool = { scene: game.scene, tool, party }
  const switched = game.view !== 'board'
  game.view = 'board'
  close()
  if (switched) change()
}
export function hidePanel() {
  ui.mobile = false
  if (innerWidth > 850) ui.sidebarHidden = true
  refresh()
}
export function confirm(title: string, message: string, label: string, perform: () => void) {
  ui.confirm = { title, message, label, do: perform }
  open('confirm')
}
export function go(name: Menu, id = '') {
  ui.stack = []
  open(name, id)
}
export function imageSrc(src: string) {
  return resolve(game, src)
}
export async function upload(f: File, done: (id: string) => void, pad = false) {
  const c = game
  try {
    const media = await readMedia(f, pad)
    if (c !== game) return
    c.files[media.id] = media
    done(media.id)
    change()
  } catch (e) {
    failure(e)
  }
}
export const scene = () => activeScene(game)
export const actor = (id: string) => game.actors.find(a => a.id === id)
export const board = () => activeScene(game).board
export async function boot() {
  game = await startStorage()
  game.display.tokenTimers ??= game.display.torch
  ui.temporary = volatile
  if (volatile) toast('Browser storage is unavailable. Export your campaign before closing.', true)
}
export async function flush() {
  clearTimeout(timer)
  const current = ++revision
  try {
    await writeGame(game)
    if (current === revision) {
      ui.saving = false
      ui.temporary = volatile
      refresh()
    }
    return true
  } catch {
    ui.saving = false
    ui.temporary = true
    toast('Could not save to this browser. Export a backup before closing.', true)
    return false
  }
}
export function change() {
  if (game.view === 'board' && !game.display.blank && !ui.campsite && !inHandout() && board().remember) {
    const shared = game.display.minis && board().tracking === 'party'
    const lit = withCampfire(game, board())
    recordExploration(lit, game.actors, shared)
    if (shared && net.room) recordExploration(lit, game.actors)
  }
  ui.saving = true
  revision++
  refresh()
  hooks.share()
  clearTimeout(timer)
  timer = window.setTimeout(flush, 155)
}
export function exportGame() {
  download(
    (game.name.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'campaign') + '.adventure.json',
    campaignBackup(game),
  )
  toast('Campaign backup downloaded')
}
export function hideCampsite() {
  ui.campsite = false
  ui.campCue = null
}
export async function switchGame(target: Campaign | string) {
  if (tableProtected()) return
  try {
    if (!(await flush())) return
    const c = typeof target === 'string' ? await loadGame(target) : target
    c.display.tokenTimers ??= c.display.torch
    await writeGame(c)
    hooks.switch()
    game = c
    ui.moveStamp = uid()
    ui.camera = null
    ui.temporary = volatile
    c.display.blank = false
    ui.announcing = false
    hideCampsite()
    ui.handoutSession = ''
    storeHandouts(c.display, [])
    ui.focused = false
    ui.libraryFolder = ''
    ui.librarySelection = ''
    ui.calibrate = false
    ui.stack = []
    ui.roll = null
    ui.mobile = false
    ui.sidebarHidden = false
    ui.panel = 'Turns'
    ui.panels = newPanelState()
    ui.privateRoll = false
    clearHistory()
    change()
    toast('Opened ' + c.name)
  } catch (err) {
    failure(err)
  }
}
export async function importGame(f: File) {
  try {
    const c = await readBackup(f)
    if (index.some(s => s.name === c.name)) c.name = c.name.slice(0, 75) + ' (copy)'
    await switchGame(c)
  } catch (e) {
    failure(e)
  }
}
export function startCampaign(name: string, demo = false) {
  return switchGame(newCampaign(name, demo))
}
export function chooseScene(
  id: string,
  view: 'art' | 'board' = game.scenes.find(s => s.id === id)?.mapFirst ? 'board' : 'art',
) {
  ui.mobile = false
  if (id === game.scene && game.view === view && !inHandout()) {
    close()
    return
  }
  if (!game.scenes.some(s => s.id === id)) return
  if (tableProtected()) return
  if (game.scene !== id) {
    ui.camera = null
    hideCampsite()
    ui.moveStamp = uid()
  }
  game.scene = id
  game.view = view
  clearHandouts()
  game.display.offset = { x: 0, y: 0 }
  game.display.zoom = 100
  if (game.autoCue && scene().cue) hooks.cue()
  clearHistory()
  close()
  change()
}
export function selectScene(delta: number) {
  const i = game.scenes.indexOf(scene())
  chooseScene(game.scenes[(i + delta + game.scenes.length) % game.scenes.length].id)
}
export function toggleMovement() {
  if (ui.reposition) return
  game.movementPaused = !game.movementPaused
  ui.stopEdit = null
  ui.moveStamp = uid()
  if (game.movementPaused) {
    ui.ignoreWalls = false
    if (board().tokens.some(t => t.id === ui.placement)) ui.placement = ''
  }
  change()
}
export const movementPaused = () => !!game.movementPaused || !!ui.reposition
export function tableProtected() {
  if (!game.display.tableLock) return false
  toast('Table locked. Unlock in Player display → TV setup before changing the map.')
  return true
}
export function setTableLock(locked: boolean) {
  if (ui.reposition) return
  if (locked) {
    if (game.view !== 'board' || inHandout() || game.display.blank)
      return toast('Show the battle map before locking the table.')
    hooks.panTV(null)
    ui.calibrate = false
    lockTable(game)
  } else delete game.display.tableLock
  change()
}
export function startReposition() {
  if (!game.display.tableLock || !net.display || game.view !== 'board' || inHandout() || game.display.blank)
    return toast('Open the player display and show the locked battle map first.')
  ui.reposition = { step: 'lift', pieces: placementPieces(game) }
  ui.moveStamp = uid()
  open('reposition')
  hooks.share()
}
export function endReposition(save: boolean) {
  const guide = ui.reposition
  if (!guide) return
  if (save && guide.center) {
    scene().tvCenter = guide.center
    game.display.offset = { x: 0, y: 0 }
  }
  ui.reposition = null
  ui.moveStamp = uid()
  close()
  change()
}
export function aimCamera(p: Point, everyone = true) {
  const center = { x: Math.max(0, Math.min(1, p.x)), y: Math.max(0, Math.min(1, p.y)) }
  if (!game.display.tableLock) {
    scene().tvCenter = center
    game.display.follow = false
    game.display.offset = { x: 0, y: 0 }
  } else if (!everyone || !net.room) return
  // A new instruction supersedes personal panning exactly once. Ordinary
  // status updates must never pull a guest back to the GM's previous location.
  // A blackout or handout withholds the camera until the map returns.
  if (everyone) {
    ui.camera = { ...center, map: game.scene, key: uid() }
  }
  change()
}
export function toggleToken(t: Token) {
  checkpoint()
  t.hidden = !t.hidden
  if (ui.eyes === t.id && t.hidden) ui.eyes = '*'
  change()
}
export function addMapToken(id: string) {
  const b = board()
  const p = tokenStart(b)
  if (!p) {
    placeOnMap(id)
    toast('No clear starting square. Pick a position on the map.', true)
    return false
  }
  checkpoint()
  b.tokens.push({ id, ...p, size: 1, hidden: ui.hideNewTokens })
  change()
  return true
}
export function placeOnMap(id: string) {
  if (id && game.movementPaused && board().tokens.some(t => t.id === id))
    return toast('Resume token movement to reposition a token.')
  ui.assetDraft = null
  ui.placement = id
  ui.eyes = ''
  if (id) {
    ui.mobile = false
    game.view = 'board'
  }
  close()
  if (id) change()
}
export function showHandout(image: string, caption = '', body = '') {
  if (image || body) game.display.blank = false
  shareHandouts(image || body ? [{ image, caption, body }] : [])
}
export function clearHandouts() {
  ui.handoutSession = ''
  storeHandouts(game.display, [])
}
export function shareHandouts(items: Handout[], layout: HandoutLayout = autoLayout) {
  ui.handoutSession = ''
  storeHandouts(game.display, items, layout)
  change()
  const label = items.length === 1 ? 'Handout' : items.length + ' handouts'
  toast(
    !items.length
      ? 'Returned to the table'
      : label + (game.display.blank ? ' ready behind blackout' : ' on the player view'),
  )
}
export const inHandout = () => !!(game.display.image || game.display.body)
export function toggleBlackout() {
  ui.handoutSession = ''
  game.display.blank = !game.display.blank
  change()
}
export function addToOrder(a: Actor) {
  if (!game.order.includes(a.id)) game.order.push(a.id)
  if (!game.active && phase(game) !== 'idle') game.active = a.id
  change()
}
export function deleteActor(id: string) {
  removeInitiative(game, id)
  removeFromEncounters(game, id)
  if (game.display.table) game.display.table.zones = game.display.table.zones.filter(z => z.id !== id)
  if (game.catalog) delete game.catalog['sheet:' + id]
  game.actors = game.actors.filter(a => a.id !== id)
  for (const s of game.scenes) s.board.tokens = s.board.tokens.filter(t => t.id !== id)
  clearHistory()
  close()
  change()
}
export function finishCombat() {
  endCombat(game)
  close()
  change()
  toast(
    phase(game) === 'crawl'
      ? 'Combat ended. Crawling initiative resumed.'
      : 'Combat ended. The roster is saved.',
  )
}
export function toggleTracker() {
  game.combatPane = game.combatPane === false
  change()
}
export function setTurn(delta: number) {
  if (phase(game) === 'idle') return
  advance(game, delta)
  change()
}
export const history = { undo: [] as Board[], redo: [] as Board[] }
export function clearHistory() {
  ui.mapTool = null
  ui.stopEdit = null
  ui.lightDefaults = null
  ui.assetDraft = null
  ui.assetRepeat = ui.hideNewAssets = ui.hideNewTokens = false
  ui.ignoreWalls = false
  ui.placement = ''
  ui.eyes = ''
  history.undo = []
  history.redo = []
}
export function checkpoint() {
  history.redo = []
  history.undo.push(structuredClone(board()))
  if (history.undo.length > 24) history.undo.shift()
}
export function undo(redo = false) {
  const from = redo ? history.redo : history.undo,
    to = redo ? history.undo : history.redo
  const b = from.at(-1)
  if (!b) return
  const current = board()
  if (
    game.movementPaused &&
    current.partyMarker &&
    b.partyMarker &&
    (current.partyMarker.x !== b.partyMarker.x || current.partyMarker.y !== b.partyMarker.y)
  ) {
    return toast('Resume token movement to undo or redo a move.')
  }
  const realigned = current.hex && b.hex && !sameHexGrid(current.hex, b.hex)
  if (realigned && tableProtected()) return
  if (
    game.movementPaused &&
    (partyHex(current.hex) !== partyHex(b.hex) || (realigned && partyHex(current.hex)))
  )
    return toast('Resume movement before changing the travel marker.')
  if ((current.image !== b.image || !sameGrid(current, b)) && tableProtected()) return
  if (
    game.movementPaused &&
    board().tokens.some(t => b.tokens.some(v => v.id === t.id && (t.x !== v.x || t.y !== v.y)))
  ) {
    toast('Resume token movement to undo or redo a move.')
    return
  }
  from.pop()
  to.push(board())
  ui.stopEdit = null
  scene().board = b
  change()
}
export function addLog(e: Entry, publish = true) {
  if (game.entries.some(x => x.id === e.id)) return
  game.entries = [e, ...game.entries].slice(0, 140)
  if (e.roll) {
    ui.roll = e
    clearTimeout(rollTimer)
    rollTimer = window.setTimeout(() => {
      ui.roll = null
      refresh()
      hooks.share()
    }, 5200)
  }
  if (!e.secret && publish) hooks.message(e)
  change()
}
export function roll(formula: string, label = '', secret = false, name = game.gm) {
  try {
    const result = rollDice(formula)
    addLog({ name, id: uid(), text: label, roll: result, secret, at: Date.now() })
    return result
  } catch (e) {
    failure(e)
  }
}
export function publicRoll() {
  return ui.roll?.secret ? null : ui.roll
}
export function setupSave() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && ui.saving) void flush()
  })
  window.addEventListener('pagehide', () => {
    if (ui.saving) void flush()
    hooks.close()
  })
}

export const net = {
  room: '',
  ready: false,
  people: 0,
  unread: 0,
  display: false,
  chatOpen: false,
}
