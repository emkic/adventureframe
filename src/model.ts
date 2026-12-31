import { rollDice } from '../server/dice.mjs'
import type { Camp } from './camp'
import type { Announcement, Calendar, Danger } from './almanac'
import { hexCovered } from '../server/hex.mjs'
import type { HexTravel } from './hex'
import type { HandoutSet } from './handouts'
import { positionOnBoard as snapPoint, gridBounds, fogCell } from '../server/geometry.mjs'
export { gridBounds, fogCell }

export const uid = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(14))
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
export const signed = (num: number) => (num >= 0 ? '+' : '') + num
export const timeLabel = (s: number) =>
  [
    Math.floor(s / 60),
    Math.floor(s % 60)
      .toString()
      .padStart(2, '0'),
  ].join(':')
export const skyNames = ['Clear', 'Rain', 'Snow', 'Mist', 'Embers', 'Storm'] as const
export const times = ['Day', 'Dusk', 'Night', 'Dawn'] as const
export const themes = [
  'High Fantasy',
  'Dark Fantasy',
  'Enchanted Forest',
  'Arcane',
  'Royal Court',
  'OSR Ink',
] as const
export const ambiences = ['Rain', 'Fire', 'Wind', 'Forest', 'Thunder', 'River', 'Night', 'Cavern'] as const
export const sounds = [
  'Thunderclap',
  'Crossed swords',
  'Door creak',
  'Spell cast',
  'War horn',
  'Footsteps',
  'Church bell',
  'Arrow',
  'Wolf howl',
  'Coins',
  'Heartbeat',
  'Rumbling',
] as const
export type Mood = (typeof skyNames)[number]
export type Light = (typeof times)[number]
export type Theme = (typeof themes)[number]
export type Loop = (typeof ambiences)[number]
export type Sound = (typeof sounds)[number]
export type Point = { x: number; y: number }
export type TokenLight = {
  lit: boolean
  bright: number
  range: number
  color: string
  timer?: Torch
}
export const mapLightLimit = 64
export type LightSettings = {
  flame: Omit<TokenLight, 'timer'>
  brightness: number
  arc: number
  direction: number
}
export type MapLight = Point & LightSettings & { id: string }
export type Token = Point & {
  id: string
  size: number
  hidden?: boolean
  flame?: TokenLight
  sight?: boolean
  sightRange?: number
  darkvision?: number
  explored?: string
}
export type MapAsset = Point & {
  id: string
  src: string
  name: string
  width: number
  aspect: number
  angle: number
  opacity: number
  hidden: boolean
  locked: boolean
  flip?: boolean
}
export type Barrier = {
  a: Point
  b: Point
  kind: 'wall' | 'door' | 'window'
  open?: boolean
  locked?: boolean
  secret?: boolean
}
export type VisionMode = 'off' | 'day' | 'dark'
export type Tracking = 'manual' | 'party' | 'individual'
export type Path = { color: string; points: Point[] }
export type Board = {
  hex?: HexTravel
  image: string
  aspect: number
  columns: number
  gridOrigin?: Point
  grid: boolean
  gridOpacity?: number
  flicker?: Flicker
  snap: boolean
  scale: number
  unit: string
  tokens: Token[]
  assets?: MapAsset[]
  paths: Path[]
  fog: string[]
  walls?: Barrier[]
  lights?: MapLight[]
  vision?: VisionMode
  individual?: boolean
  drawWalls?: boolean
  remember?: boolean
  tracking?: Tracking
  partyMarker?: Point & { explored?: string }
}
export type Scene = {
  id: string
  name: string
  art: string
  light: Light
  sky: Mood
  board: Board
  mapFirst?: boolean
  hideTitle?: boolean
  danger?: Danger
  tvCenter?: Point
  note: string
  cue?: Pick<Mixer, 'track' | 'loops' | 'repeat'>
}
export type SheetAction = { name: string; formula: string }
export type Spell = { name: string; tier: number; lost: boolean }
export type Actor = {
  id: string
  name: string
  title: string
  portrait: string
  kind: 'Hero' | 'Enemy' | 'Ally'
  level: number
  hp: number
  tempHP?: number
  max: number
  ac: number
  initiative: number
  bonus: number
  hidden: boolean
  conditions: string[]
  attributes: Record<string, number>
  proficient: string[]
  luck: boolean
  xp: number
  slots: number[]
  spent: number[]
  spells: Spell[]
  casting: string
  successes: number
  failures: number
  actions: SheetAction[]
  inventory: string
  notes: string
}
export type Encounter = {
  id: string
  name: string
  round: number
  active: string
  members: { id: string; score: number }[]
}
export type Note = { id: string; title: string; body: string; image: string }
export type Media = {
  id: string
  name: string
  src: string
  aspect: number
  audio: boolean
  duration: number
  pad?: boolean
  pdf?: boolean
}
export type Track = { title: string; category: string; src: string; cover: string; duration: number }
export type DiceResult = ReturnType<typeof rollDice>
export type Entry = {
  id: string
  name: string
  text: string
  at: number
  roll?: DiceResult
  secret?: boolean
  sender?: string
  recipient?: string
}
export type System = {
  id: string
  name: string
  description: string
  attributes: string[]
  modifier: 'score' | 'direct'
  dice: string
  initiative: string
  conditions: string[]
  guide: string
}
export type Torch = { duration: number; until: number; remaining: number }
export type Flicker = { enabled: boolean; intensity: number; speed: number }
export type Zone = Point & { id: string; angle: 0 | 90 | 180 | 270 }
export type TableLock = {
  ribbon: boolean
  edges: { top: boolean; right: boolean; bottom: boolean; left: boolean }
  cardScale: number
}
export type CardSettings = {
  layout: 'auto' | 'exploration' | 'combat'
  hp: boolean
  conditions: boolean
  turns: boolean
  next: boolean
  timers: boolean
  resources: boolean
}
export type TableSettings = {
  actualSize: boolean
  diagonal: number
  cellMM: number
  areas: boolean
  reserve?: boolean
  zones: Zone[]
  cardScale: number
  ribbon: boolean
  cards?: CardSettings
}
export type PlayPhase = 'idle' | 'crawl' | 'combat'
export type Folder = { id: string; name: string; parent: string }
export type FileLabel = { folder?: string; star?: boolean; tags?: string[] }
export type DisplaySettings = {
  announcement?: Announcement
  table?: TableSettings
  title: boolean
  initiative: boolean
  rolls: boolean
  enemyHP: boolean
  enemyOrder: boolean
  torch: boolean
  tokenTimers: boolean
  blank: boolean
  zoom: number
  offset: Point
  minis: boolean
  lockPan?: boolean
  tableLock?: TableLock
  rotate: boolean
  follow: boolean
  image: string
  caption: string
  body: string
  handouts?: HandoutSet
}
export type Mixer = {
  track: string
  volume: number
  ambience: number
  effects: number
  loops: Partial<Record<Loop, number>>
  repeat: boolean
}
export type Campaign = {
  camp?: Camp
  calendar?: Calendar
  version: 1
  id: string
  name: string
  theme: Theme
  scenes: Scene[]
  scene: string
  view: 'art' | 'board'
  actors: Actor[]
  order: string[]
  active: string
  round: number
  skipDown: boolean
  autoCue: boolean
  dock: boolean
  encounters?: Encounter[]
  phase?: PlayPhase
  crawl?: Encounter
  combatPane?: boolean
  movementPaused?: boolean
  folders?: Folder[]
  catalog?: Record<string, FileLabel>
  notes: Note[]
  entries: Entry[]
  macros: SheetAction[]
  rules: System[]
  system: string
  files: Record<string, Media>
  display: DisplaySettings
  mixer: Mixer
  torch: Torch
  gm: string
  avatar: string
}
export const gallery = [
  ['Emberfall Keep', 'art/emberfall.webp'],
  ['Whisperwood', 'art/land-0.webp'],
  ['The Gilded Stag', 'art/land-1.webp'],
  ['Moonrise Abbey', 'art/land-2.webp'],
  ['The Iron Gate', 'art/land-3.webp'],
]
// Empty scenes have no media reference. Only small thumbnail slots (including
// covers for custom audio) need an image URL for these two solid backgrounds.
export const plainScene = (art: string) => art === '' || art === 'dark'
export const sceneColor = (art: string) => (art === 'dark' ? '#000000' : '#646b76')
export const sceneCover = (art: string) =>
  plainScene(art)
    ? 'data:image/svg+xml,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"><rect width="16" height="9" fill="' +
          sceneColor(art) +
          '"/></svg>',
      )
    : art
export const portraits = Array.from({ length: 9 }, (_, i) => 'art/face-' + i + '.webp')
export const maps = [
  ["King's Crossing", 'art/bridge.webp'],
  ['Stone Circle', 'art/woods.webp'],
  ['Taproom', 'art/inn.webp'],
  ['Abbey Nave', 'art/abbey.webp'],
  ['The Vault', 'art/vault.webp'],
  ['Slate grid', ''],
  ['Parchment', 'paper'],
]
export const tracks: Track[] = [
  ['Beyond the Vale', 'Exploration', 0, 111.17],
  ['Copper & Clover', 'Tavern', 2, 84.5],
  ['Beneath the Hollow', 'Dungeon', 1, 109.22],
  ['The Iron March', 'Combat', 4, 91.77],
  ['The Last Lantern', 'Reflection', 3, 100.5],
].map(([title, category, cover, duration], i) => ({
  title: String(title),
  category: String(category),
  src: 'audio/' + i + '.mp3',
  cover: gallery[+cover][1],
  duration: +duration,
}))
export const base: System = {
  id: 'free',
  name: 'System Neutral',
  description: 'Freeform characters, custom rolls and manual initiative.',
  attributes: [],
  modifier: 'direct',
  dice: 'd20',
  initiative: '',
  conditions: ['Wounded', 'Stunned', 'Poisoned', 'Hidden', 'Prone', 'Unconscious'],
  guide:
    'Set initiative scores by hand or roll using the initiative bonus. Add any dice formula as a character action. Use the dice tray to save your own shortcuts.',
}
const attributes = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA']
export const dnd: System = {
  id: '5e',
  name: 'D&D 5e',
  description: 'Ability checks, saves, skills, proficiency, spell slots and death saves.',
  attributes,
  modifier: 'score',
  dice: 'd20',
  initiative: 'DEX',
  conditions: [
    'Blinded',
    'Charmed',
    'Deafened',
    'Frightened',
    'Grappled',
    'Incapacitated',
    'Invisible',
    'Paralyzed',
    'Petrified',
    'Poisoned',
    'Prone',
    'Restrained',
    'Stunned',
    'Unconscious',
    'Concentrating',
    'Exhausted',
  ],
  guide:
    'Roll a d20 plus the ability modifier. Add your proficiency bonus for proficient skills or saves. Match or exceed the DC or Armor Class. With advantage, keep the higher of two d20s. With disadvantage, keep the lower. Toggle training on the sheet. Set spell slots by level and mark them spent when casting.',
}
export const shadow: System = {
  id: 'shadow',
  name: 'Shadowdark',
  description: 'Real-time torch, clockwise initiative, luck, gear, XP and spell checks.',
  attributes,
  modifier: 'score',
  dice: 'd20',
  initiative: 'DEX',
  conditions: [
    'Hidden',
    'Blinded',
    'Surprised',
    'Prone',
    'Paralyzed',
    'Poisoned',
    'Unconscious',
    'Dying',
    'Dead',
  ],
  guide:
    'Roll a d20 plus the relevant ability modifier against a DC. Common difficulties are 9, 12, 15 and 18. Arrange the party clockwise for crawling. In combat the highest total starts. Enemies share one GM roll. End combat to resume the crawl. Light a torch for one real hour. Spellcasting uses INT or WIS against 10 + spell tier. Failed spells become unavailable until rest. Resolve special outcomes at the table.',
}
export const skills: Record<string, string> = {
  Acrobatics: 'DEX',
  'Animal Handling': 'WIS',
  Arcana: 'INT',
  Athletics: 'STR',
  Deception: 'CHA',
  History: 'INT',
  Insight: 'WIS',
  Intimidation: 'CHA',
  Investigation: 'INT',
  Medicine: 'WIS',
  Nature: 'INT',
  Perception: 'WIS',
  Performance: 'CHA',
  Persuasion: 'CHA',
  Religion: 'INT',
  'Sleight of Hand': 'DEX',
  Stealth: 'DEX',
  Survival: 'WIS',
}
export const activeScene = (c: Campaign) => c.scenes.find(s => s.id === c.scene) || c.scenes[0]
export const activeSystem = (c: Campaign) => c.rules.find(s => s.id === c.system) || base
export const ordered = (c: Campaign) => c.order.map(id => c.actors.find(a => a.id === id)!).filter(Boolean)
export const getTracks = (c: Campaign) =>
  tracks.concat(
    Object.values(c.files)
      .filter(f => f.audio && !f.pad)
      .map(f => ({
        src: f.id,
        title: f.name,
        category: 'My library',
        cover: sceneCover(activeScene(c).art),
        duration: f.duration,
      })),
  )
export const proficiency = (level: number) => Math.min(6, Math.ceil(level / 4) + 1)
export const attribute = (a: Pick<Actor, 'attributes'>, rule: System, key: string) =>
  a.attributes[key] ?? (rule.modifier === 'score' ? 10 : 0)
export function mod(a: Pick<Actor, 'attributes'>, rule: System, key: string) {
  if (!key) return 0
  const score = attribute(a, rule, key)
  return rule.modifier === 'score' ? Math.floor((score - 10) / 2) : score
}
export const initBonus = (a: Actor, r: System) => a.bonus + mod(a, r, r.initiative)
export const formulaFor = (dice: string, mode: string, bonus: number) =>
  dice.replace(/^1?d20$/i, mode === 'high' ? '2d20kh1' : mode === 'low' ? '2d20kl1' : '1d20') +
  (bonus ? signed(bonus) : '')
export const torchStarted = (t: Torch) => !!t.until || t.remaining < t.duration
export const torchLeft = (t: Torch) =>
  Math.max(0, t.until ? Math.ceil((t.until - Date.now()) / 1000) : t.remaining)
export const makeBoard = (image = maps[0][1], aspect = 1.5): Board => ({
  image,
  aspect,
  columns: 21,
  grid: true,
  gridOpacity: 40,
  snap: true,
  scale: 5,
  unit: 'ft',
  tokens: [],
  paths: [],
  fog: [],
})
export function makeScene(name: string, art = ''): Scene {
  const pos = gallery.findIndex(([, src]) => src === art)
  const b = makeBoard(maps[pos]?.[1] || '')
  b.columns = [21, 18, 15, 21, 27][pos] ?? 21
  return { id: uid(), name, art, sky: 'Clear', light: 'Day', board: b, note: '' }
}
export function makeActor(
  name: string,
  portrait = portraits[0],
  hp = 10,
  kind: Actor['kind'] = 'Hero',
  title = '',
  init = 0,
  stats = [10, 10, 10, 10, 10, 10],
  ac = 12,
): Actor {
  return {
    id: uid(),
    name,
    title,
    kind,
    portrait,
    hp,
    max: hp,
    level: 1,
    ac,
    initiative: init,
    bonus: 0,
    hidden: false,
    conditions: [],
    attributes: Object.fromEntries(attributes.map((k, i) => [k, stats[i]])),
    proficient: [],
    luck: false,
    xp: 0,
    slots: Array(9).fill(0),
    spent: Array(9).fill(0),
    casting: 'INT',
    spells: [],
    successes: 0,
    failures: 0,
    actions: [],
    inventory: '',
    notes: '',
  }
}
export function newCampaign(name = 'The Shattered Crown', demo = true): Campaign {
  const actors = demo
    ? [
        makeActor(
          'Lyra Ashwood',
          portraits[0],
          24,
          'Hero',
          'Elven ranger',
          19,
          [11, 17, 14, 12, 15, 10],
          15,
        ),
        makeActor(
          'Theron Vale',
          portraits[1],
          32,
          'Hero',
          'Human fighter',
          16,
          [17, 13, 16, 9, 11, 12],
          18,
        ),
        makeActor('Goblin Scout', portraits[4], 12, 'Enemy', 'Skirmisher', 14, [8, 14, 10, 10, 8, 8], 13),
        makeActor(
          'Brom Ironhide',
          portraits[2],
          36,
          'Hero',
          'Dwarven warrior',
          11,
          [16, 11, 17, 11, 13, 9],
          16,
        ),
        makeActor('Selene Voss', portraits[3], 18, 'Hero', 'Human mage', 8, [8, 14, 12, 17, 13, 13], 12),
      ]
    : []
  const scenes = gallery.slice(0, demo ? 5 : 1).map(([name, art]) => makeScene(name, art))
  if (demo) {
    const [lyra, theron, goblin, brom, selene] = actors
    lyra.hp = 20
    theron.hp = 27
    goblin.hp = 7
    selene.hp = 14
    actors.forEach((a, i) => {
      a.level = i === 2 ? 1 : 3
      const [name, atk, damage] = [
        ['Longbow', '1d20+5', '1d8+3'],
        ['Longsword', '1d20+5', '1d8+3'],
        ['Dagger', '1d20+4', '1d4+2'],
        ['Warhammer', '1d20+5', '1d10+3'],
        ['Arcane bolt', '1d20+5', '1d10'],
      ][i]
      a.actions = [
        { name, formula: atk },
        { name: name + ' damage', formula: damage },
      ]
      a.inventory = [
        ['Longbow', 'Quiver', 'Rope', 'Torch'],
        ['Longsword', 'Shield', 'Lantern'],
        ['Dagger', 'Stolen signet ring'],
        ['Warhammer', 'Rations', 'Iron spikes'],
        ['Oak staff', 'Spellbook', 'Candle'],
      ][i].join('\n')
    })
    lyra.proficient = ['DEX', 'Survival', 'Stealth', 'Perception']
    theron.proficient = ['STR', 'CON', 'Athletics']
    brom.proficient = ['STR', 'CON', 'Intimidation']
    selene.proficient = ['INT', 'WIS', 'Arcana']
    selene.slots[0] = 4
    selene.slots[1] = 2
    selene.spells = [
      { name: 'Light', tier: 1, lost: false },
      { name: 'Invisibility', tier: 2, lost: false },
    ]
    scenes[0].light = 'Dusk'
    scenes[3].light = 'Night'
    scenes[4].sky = 'Embers'
    const hooks = [
      'Three bells across the water. A frightened scout crouches by the overturned cart. He will trade a stolen ring for a promise that he can leave unharmed. The seal is split, just like the crown on the gatehouse.\n\nGive the players a choice. Follow the red scarf into Whisperwood, or ask the ferryman at the Gilded Stag why he cut the ferry rope.',
      'The stones answer a spoken name with the voice of someone who has forgotten it. A strip of red wool flutters inside the ring. The missing courier left a warning scratched into the smallest stone.\n\n“Never wear the ring. The Keeper can hear you through it.” If a character puts it on, have the Keeper greet them by name. The voice comes from Moonrise Abbey.',
      'Under the merriment, someone knocks a steady rhythm on a table. It is the ferryman. He has the courier’s satchel and refuses to cross the water again.\n\nOffer him an escort, join his rhythm, or win a game of dice to get the satchel. Show A letter from the abbey from the Journal. The innkeeper knows a path across the exposed reef at low tide.',
      'The sea is rising. The letter’s wax fits the carving in the floor. A cold voice asks what a crown is worth to a hungry child. Any honest answer opens the stair.\n\nEach lie brings another wave through the walls. After three, the passage floods. The courier can still be heard beneath the floor. A drain in the eastern pool leads to the vault.',
      'The courier waits in the western cell. The Keeper has placed the two halves of the crown over the fault. Flame moves between them like a living thing.\n\nDestroy the ring and the fault cools, sealing the treasury. Wear it to command the Keeper, then decide whose voice the next ruler will hear. If the courier leaves alive, the scout keeps his promise and meets the party at the bridge.',
    ]
    const cues: [number, Partial<Record<Loop, number>>][] = [
      [0, { River: 0.37, Wind: 0.46 }],
      [0, { Forest: 0.8, Wind: 0.4 }],
      [1, { Fire: 0.8 }],
      [4, { Night: 0.58, River: 0.56 }],
      [2, { Cavern: 0.6, Fire: 0.51 }],
    ]
    scenes.forEach((s, i) => {
      s.note = hooks[i]
      s.cue = { track: tracks[cues[i][0]].src, loops: cues[i][1], repeat: true }
      if (!i) return
      const cols = s.board.columns
      const start = [
        [0, 0],
        [6, 9],
        [6, 7],
        [10, 11],
        [21, 14],
      ][i]
      s.board.tokens = actors
        .filter(a => a.kind === 'Hero')
        .map((a, j) => ({
          id: a.id,
          x: (start[0] + (j % 2) + 0.5) / cols,
          y: (start[1] + Math.floor(j / 2) + 0.5) / (cols / 1.5),
          size: 1,
        }))
    })
    scenes[0].board.tokens = actors.map((a, i) => ({
      id: a.id,
      x: [9.5, 10.5, 14.5, 9.5, 7.5][i] / 21,
      y: [5.5, 6.5, 6.5, 7.5, 6.5][i] / 14,
      size: 1,
    }))
  }
  return {
    id: uid(),
    version: 1,
    name,
    theme: themes[0],
    scenes,
    scene: scenes[0].id,
    view: 'art',
    actors,
    order: actors.map(a => a.id),
    active: actors[0]?.id || '',
    round: 1,
    skipDown: false,
    autoCue: false,
    dock: false,
    encounters: [],
    phase: demo ? 'combat' : 'idle',
    notes: demo
      ? [
          {
            id: uid(),
            title: 'The missing courier',
            body: 'A signet has been stolen from Emberfall. The last person to see the courier was the ferryman. His red scarf now hangs from a branch at the edge of Whisperwood.\n\nThe goblin scout knows a passage under the bridge. Offer safe passage in exchange for the route.',
            image: '',
          },
          {
            id: uid(),
            title: 'A letter from the abbey',
            body: 'Come to the water when the moon rises. Bring the ring. Leave your torches at the door.\n\n— The Keeper',
            image: gallery[3][1],
          },
        ]
      : [],
    entries: [],
    macros: [
      { name: 'Advantage', formula: '2d20kh1' },
      { name: 'Disadvantage', formula: '2d20kl1' },
    ],
    rules: [],
    system: 'free',
    files: {},
    gm: 'Game Master',
    avatar: portraits[6],
    display: {
      title: true,
      initiative: true,
      rolls: true,
      enemyHP: false,
      enemyOrder: true,
      torch: true,
      tokenTimers: true,
      blank: false,
      zoom: 100,
      offset: { x: 0, y: 0 },
      minis: false,
      rotate: false,
      follow: false,
      image: '',
      caption: '',
      body: '',
    },
    mixer: { track: tracks[0].src, volume: 0.65, ambience: 0.48, effects: 0.72, loops: {}, repeat: true },
    torch: { duration: 3600, until: 0, remaining: 3600 },
  }
}
export function phase(c: Campaign): PlayPhase {
  return c.phase ?? (c.order.length ? 'combat' : 'idle')
}
export function activeTurn(c: Campaign) {
  return phase(c) === 'idle' ? '' : c.active
}
// Preserve the party's place in the crawl even if combat changes the
// initiative order, lasts many rounds, or removes a character.
export function startCombat(c: Campaign, ids = c.order) {
  if (c.system === 'shadow' && phase(c) === 'crawl' && c.order.length)
    c.crawl = encounterSnapshot(c, 'Crawling initiative')
  c.phase = 'combat'
  c.order = ids.slice()
  c.round = 1
  c.active = c.order[0] || ''
  c.combatPane = true
}
export function startCrawl(c: Campaign) {
  const previous = c.crawl
  delete c.crawl
  c.phase = 'crawl'
  if (previous && restoreEncounter(c, previous)) return
  const party = ordered(c).filter(a => a.kind !== 'Enemy')
  c.order = (party.length ? party : c.actors.filter(a => a.kind === 'Hero')).map(a => a.id)
  c.round = 1
  c.active = c.order[0] || ''
}
export function endCombat(c: Campaign) {
  if (c.system === 'shadow') startCrawl(c)
  else {
    c.phase = 'idle'
    c.round = 1
    c.active = ''
    delete c.crawl
  }
}
export function switchRules(c: Campaign, system: string) {
  if (system === c.system) return
  if (c.system === 'shadow' && phase(c) === 'crawl') {
    c.phase = 'idle'
    c.active = ''
  }
  delete c.crawl
  c.system = system
  if (system === 'shadow') startCrawl(c)
}
export function advance(c: Campaign, delta: number) {
  if (phase(c) === 'idle') return
  const line = ordered(c)
  if (!line.length) return
  const current = line.findIndex(a => a.id === c.active)
  const direction = delta < 0 ? -1 : 1
  for (let step = 1; step <= line.length; step++) {
    const i = (current === -1 && direction === -1 ? line.length : current) + direction * step
    const next = line[(i + line.length) % line.length]
    if (c.skipDown && next.hp <= 0) continue
    if (current !== -1) c.round = clamp(c.round + (i >= line.length ? 1 : i < 0 ? -1 : 0), 1, 100000)
    c.active = next.id
    return
  }
}
export function removeInitiative(c: Campaign, id: string) {
  const i = c.order.indexOf(id)
  c.order = c.order.filter(a => a !== id)
  if (id === c.active) c.active = c.order[i] || c.order[0] || ''
}
export function rollInitiative(c: Campaign, ids = c.order) {
  startCombat(c, ids)
  const system = activeSystem(c)
  const actors = ordered(c)
  const enemyBonus = Math.max(...actors.filter(a => a.kind === 'Enemy').map(a => initBonus(a, system)))
  let enemyRoll: number | undefined
  for (const a of actors) {
    const shared = system.id === 'shadow' && a.kind === 'Enemy'
    const bonus = shared ? enemyBonus : initBonus(a, system)
    a.initiative = shared && enemyRoll !== undefined ? enemyRoll : rollDice(system.dice).total + bonus
    if (shared) enemyRoll = a.initiative
  }
  const sorted = actors.slice().sort((a, b) => b.initiative - a.initiative)
  if (system.id !== 'shadow') c.order = sorted.map(a => a.id)
  else {
    const firstEnemy = actors.findIndex(a => a.kind === 'Enemy')
    if (firstEnemy !== -1) {
      const party = actors.filter(a => a.kind !== 'Enemy')
      party.splice(firstEnemy, 0, ...actors.filter(a => a.kind === 'Enemy'))
      c.order = party.map(a => a.id)
    }
    const first = c.order.indexOf(sorted[0]?.id)
    if (first > 0) c.order = c.order.slice(first).concat(c.order.slice(0, first))
  }
  c.active = ordered(c).find(a => !c.skipDown || a.hp > 0)?.id || c.order[0] || ''
  c.round = 1
}
export function positionOnBoard(board: Board, p: Point, size = 1): Point {
  return snapPoint(board, p, size)
}
// At most 32 KiB of bits per observer, independent of the artwork resolution.
export function explorationSize(aspect: number) {
  const width = Math.round(512 * Math.min(aspect, 1))
  const height = Math.round(512 * Math.min(1 / aspect, 1))
  return { width, height, bytes: Math.ceil((width * height) / 8) }
}
export const fogged = (b: Board, t: Point) => hexCovered(b, t) || b.fog.includes(fogCell(b, t))

// Coordinates in a scene use fractions of the image. When a grid changes,
// cover every new cell touching an existing mask, including partial edge cells.
export type Grid = Pick<Board, 'columns' | 'aspect' | 'gridOrigin'>
export function sameGrid(a: Grid, b: Grid) {
  return (
    a.aspect === b.aspect &&
    a.columns === b.columns &&
    (a.gridOrigin?.x || 0) === (b.gridOrigin?.x || 0) &&
    (a.gridOrigin?.y || 0) === (b.gridOrigin?.y || 0)
  )
}
export function coveredGrid(b: Grid) {
  const { cols, rows } = gridBounds(b)
  return Array.from({ length: cols * rows }, (_, i) => (i % cols) + ',' + Math.floor(i / cols))
}
export function fullyFogged(b: Grid & { fog: string[] }) {
  const { cols, rows } = gridBounds(b)
  return b.fog.length >= cols * rows && new Set(b.fog).size === cols * rows
}
export function remapFog(before: Grid & { fog: string[] }, next: number | Grid) {
  const after = typeof next === 'number' ? { columns: next, aspect: before.aspect } : next
  if (sameGrid(before, after) || !before.fog.length) return before.fog
  const covered = new Set<string>()
  const old = gridBounds(before),
    target = gridBounds(after)
  const scaleX = after.columns / before.columns
  const scaleY = (scaleX * before.aspect) / after.aspect
  const column = (x: number) => (x + old.x) * scaleX - target.x
  const row = (y: number) => (y + old.y) * scaleY - target.y
  for (const key of before.fog) {
    const [x, y] = key.split(',').map(Number)
    const left = Math.max(0, Math.floor(column(x) + 1e-9))
    const top = Math.max(0, Math.floor(row(y) + 1e-9))
    const right = Math.min(target.cols, Math.ceil(column(x + 1) - 1e-9))
    const bottom = Math.min(target.rows, Math.ceil(row(y + 1) - 1e-9))
    for (let v = top; v < bottom; v++) for (let u = left; u < right; u++) covered.add(u + ',' + v)
  }
  return Array.from(covered)
}

// A covered board can contain thousands of cells. Merge adjacent cells into
// horizontal runs for both the SVG overlay and the image sent to players.
export function fogRuns(cells: string[], grid: number | Grid) {
  const bounds = typeof grid === 'number' ? { x: 0, y: 0, cols: grid } : gridBounds(grid)
  const columns = bounds.cols
  const ordered = cells
    .map(key => {
      const [x, y] = key.split(',').map(Number)
      return y * columns + x
    })
    .sort((a, b) => a - b)
  const lines: { x: number; y: number; length: number }[] = []
  for (const n of ordered) {
    const x = n % columns,
      y = Math.floor(n / columns)
    const last = lines.at(-1)
    if (last && last.y === y && last.x + last.length === x) last.length++
    else lines.push({ x, y, length: 1 })
  }
  if (bounds.x || bounds.y)
    for (const line of lines) {
      line.x += bounds.x
      line.y += bounds.y
    }
  return lines
}

// A saved encounter references the campaign roster, so restoring a turn never
// undoes damage, discloses hidden participants or resets spent resources.
export function encounterSnapshot(c: Campaign, name: string, fromMap = false): Encounter {
  const tokens = new Set(activeScene(c).board.tokens.map(t => t.id))
  const participants = fromMap ? c.actors.filter(a => tokens.has(a.id)) : ordered(c)
  return {
    id: uid(),
    name,
    round: fromMap ? 1 : c.round,
    active: !fromMap && participants.some(a => a.id === c.active) ? c.active : participants[0]?.id || '',
    members: participants.map(a => ({ id: a.id, score: a.initiative })),
  }
}
export function loadEncounter(c: Campaign, entry: Encounter) {
  if (!entry.members.some(m => c.actors.some(a => a.id === m.id))) return false
  startCombat(c)
  return restoreEncounter(c, entry)
}
function restoreEncounter(c: Campaign, entry: Encounter) {
  const roster = new Map(c.actors.map(a => [a.id, a]))
  const members = entry.members.filter(m => roster.has(m.id))
  if (!members.length) return false
  c.order = members.map(m => m.id)
  c.active = c.order.includes(entry.active) ? entry.active : c.order[0]
  c.round = entry.round
  for (const m of members) roster.get(m.id)!.initiative = m.score
  return true
}
export function removeFromEncounters(c: Campaign, id: string) {
  for (const e of [...(c.encounters || []), ...(c.crawl ? [c.crawl] : [])]) {
    e.members = e.members.filter(m => m.id !== id)
    if (e.active === id) e.active = e.members[0]?.id || ''
  }
  if (!c.crawl?.members.length) delete c.crawl
  c.encounters = c.encounters?.filter(e => e.members.length)
}

export type PlaySheet = Omit<Actor, 'notes' | 'hidden' | 'initiative'>
export function viewSheet(a: Actor): PlaySheet {
  // The same allowlist is used for player downloads and assigned seats.
  const {
    id,
    name,
    title,
    kind,
    portrait,
    hp,
    max,
    level,
    ac,
    bonus,
    conditions,
    attributes,
    proficient,
    luck,
    xp,
    slots,
    spent,
    casting,
    spells,
    successes,
    failures,
    actions,
    inventory,
  } = a
  return {
    id,
    name,
    title,
    kind,
    portrait,
    hp,
    max,
    level,
    ac,
    bonus,
    conditions,
    attributes,
    proficient,
    luck,
    xp,
    slots,
    spent,
    casting,
    spells,
    successes,
    failures,
    actions,
    inventory,
    ...(a.tempHP ? { tempHP: a.tempHP } : {}),
  }
}
