import { throwDie } from '../server/dice.mjs'
import { setHealth } from '../server/rules.mjs'
import { type Calendar, stepDate } from './almanac'
import { mod, shadow, type Actor, type Board, type Campaign, type Point } from './model'
import { torchPreset } from './vision'

// The GM advances these watches in game time. Nothing here uses the real-time torch clock.
export const tasks = {
  Rest: { abilities: [], fire: false, benefit: 'Skip the task check and rest as usual.' },
  'Bed Down': {
    abilities: ['WIS', 'CON'],
    fire: true,
    benefit: 'Keep the benefits of rest without a check if your sleep is interrupted.',
  },
  Cook: {
    abilities: ['INT', 'WIS'],
    fire: true,
    benefit: 'Everyone who eats a ration gains 2 temporary HP for one day.',
  },
  Craft: {
    abilities: ['DEX'],
    fire: true,
    benefit: 'Make 2d4 pieces of ammunition, make one torch or repair a mundane item.',
  },
  Entertain: { abilities: ['CHA'], fire: true, benefit: 'Give one luck token to another character.' },
  Firewood: {
    abilities: ['STR', 'CON'],
    fire: false,
    benefit: 'Light a free campfire for this rest. Resolve this before fire-dependent tasks.',
  },
  Hunt: {
    abilities: ['STR', 'DEX'],
    fire: false,
    benefit: 'Find 1d4 rations. You cannot hunt after pushing during today’s travel.',
  },
  'Keep Watch': {
    abilities: ['WIS'],
    fire: true,
    benefit: 'You cannot be surprised during the half of the rest you choose.',
  },
  Predict: {
    abilities: ['INT', 'WIS'],
    fire: false,
    benefit: 'After learning tomorrow’s weather, you can require a reroll.',
  },
}
export type Task = keyof typeof tasks
export const taskNames = Object.keys(tasks) as Task[]
export const products = ['Ammunition', 'Torch', 'Repair'] as const
export type TaskResult = { order: number; dice: number[]; bonus: number; reward: number[] }
export type Camper = {
  id: string
  task: Task
  ability: string
  dc: number
  pushed: boolean
  product: (typeof products)[number]
  target: string
  half: number
  detail: string
  sharedTask?: string
  result?: TaskResult
  ate: boolean
  restore: boolean
}
export type Watch = {
  ids: string[]
  notes: string
  interrupted: boolean
  roll?: number
  prompt?: number
  storyDone?: boolean
}
export const campsites = ['Forest', 'Jungle', 'Dungeon', 'Road'] as const
export type Campsite = (typeof campsites)[number]
type Stock = { torches: number; rations: number; ammo: number }
export type Camp = {
  environment?: Campsite
  roleplay?: boolean
  storySeed?: number
  visualFire?: boolean
  shadow: boolean
  stage: 'tasks' | 'watches' | 'dawn' | 'done'
  members: Camper[]
  stock: Stock
  fire: 'none' | 'torches' | 'wood'
  attended: boolean
  spot?: Point & { scene: string }
  watches: Watch[]
  hours: number
  index: number
  share: boolean
  manual?: boolean
  advance: boolean
  forecastsUsed: number
}
export function camper(id: string): Camper {
  return {
    id,
    task: 'Rest',
    dc: 12,
    ability: '',
    pushed: false,
    product: 'Ammunition',
    target: '',
    half: 0,
    detail: '',
    ate: false,
    restore: false,
  }
}
export function watchList(n: number): Watch[] {
  return Array.from({ length: n }, () => ({ ids: [], notes: '', interrupted: false }))
}
export function newCamp(c: Campaign): Camp {
  const mode = c.system === 'shadow'
  const old = c.camp
  return {
    environment: old?.environment || 'Forest',
    roleplay: !!old?.roleplay,
    storySeed: Math.floor(Math.random() * 10000),
    shadow: mode,
    stage: 'tasks',
    members: c.actors.filter(a => a.kind === 'Hero').map(a => camper(a.id)),
    stock: old?.shadow && old.stage === 'done' ? balance(old) : { torches: 0, rations: 0, ammo: 0 },
    fire: 'none',
    attended: true,
    watches: watchList(mode ? 2 : 4),
    hours: mode ? 4 : 2,
    index: 0,
    share: false,
    manual: !!old?.manual,
    advance: !!c.calendar,
    forecastsUsed: 0,
  }
}
export function taskChoices(m: Camper): string[] {
  return tasks[m.task].abilities
}
export function chooseTask(m: Camper, task: Task, actor: Actor) {
  if (m.result) return
  m.task = task
  m.ability = [...taskChoices(m)].sort((a, b) => mod(actor, shadow, b) - mod(actor, shadow, a))[0] || ''
}
export const pendingChecks = (c: Camp) => c.members.filter(m => m.task !== 'Rest' && !m.result)
export const campfireLit = (c: Camp) =>
  c.shadow && c.fire !== 'none' && c.attended && (c.stage === 'tasks' || c.stage === 'watches')
export const disadvantage = (c: Camp, m: Camper) => tasks[m.task].fire && !campfireLit(c)
export const checkTotal = (r: TaskResult) => Math.min(...r.dice) + r.bonus
export const passed = (m: Camper) => !!m.result && checkTotal(m.result) >= m.dc
export const earned = (m: Camper) => m.result?.reward.reduce((sum, v) => sum + v, 0) || 0
export const benefits = (c: Camp, t: Task) => c.members.filter(m => m.task === t && passed(m))
export const watchName = (c: Camp, i: number) =>
  c.shadow ? (i === 0 ? 'First watch' : 'Second watch') : 'Watch ' + (i + 1) + ' of ' + c.watches.length
export const watchTime = (c: Camp, i: number) => i * c.hours + '–' + (i + 1) * c.hours + ' h'
export function publicCamp(c?: Camp) {
  if (!c?.share || c.stage === 'done') return
  if (c.stage === 'watches') return watchName(c, c.index) + ' · ' + watchTime(c, c.index)
  return c.stage === 'tasks' ? 'Making camp' : 'Breaking camp'
}

// Derive stock from the checks and meals. Reopening the camp, editing a watch or
// reviewing a completed rest cannot award loot or debit torches a second time.
export function balance(c: Camp): Stock {
  const s = { ...c.stock }
  // Firewood pays for the same fire even if another PC lit it earlier.
  if (c.fire === 'torches' && !benefits(c, 'Firewood').length) s.torches -= 3
  for (const m of c.members) {
    if (m.ate) s.rations--
    if (!passed(m)) continue
    if (m.task === 'Hunt') s.rations += earned(m)
    if (m.task === 'Craft') {
      if (m.product === 'Torch') s.torches++
      if (m.product === 'Ammunition') s.ammo += earned(m)
    }
  }
  return s
}
export function lightCamp(c: Camp) {
  if (c.stage !== 'tasks' || !c.shadow || c.fire !== 'none' || balance(c).torches < 3) return false
  c.fire = 'torches'
  c.attended = true
  return true
}
// The fire is an ephemeral light inside the regular wall, fog and sight pipeline.
// It never uses up a lamp slot, mutates the map or follows a token around.
export function withCampfire(c: Campaign, b: Board): Board {
  const camp = c.camp,
    spot = camp?.spot
  if (!camp || !spot || spot.scene !== c.scene || !campfireLit(camp)) return b
  const { lit, bright, range, color } = torchPreset('shadow', b.scale, b.unit)
  return {
    ...b,
    lights: [
      ...(b.lights || []),
      {
        id: '@camp',
        x: spot.x,
        y: spot.y,
        flame: { lit, bright, range, color },
        brightness: 100,
        arc: 360,
        direction: 0,
      },
    ],
  }
}
export const rewardCount = (m: Camper) =>
  m.task === 'Hunt' ? 1 : m.task === 'Craft' && m.product === 'Ammunition' ? 2 : 0
export function taskProblem(c: Camp, m: Camper) {
  if (m.task === 'Hunt' && m.pushed) return 'Choose another task. This PC pushed during travel today.'
  if (m.task === 'Entertain' && !c.members.some(other => other.id !== m.id && other.id === m.target))
    return 'Choose another camper to receive the luck token.'
  if (m.task === 'Craft' && m.product === 'Repair' && !m.detail.trim())
    return 'Name the mundane item to repair.'
  return ''
}
const integer = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max
const validDice = (values: number[], sides: number, count: number) =>
  Array.isArray(values) && values.length === count && values.every(d => integer(d, 1, sides))
export function resolveTask(c: Camp, actor: Actor, die: (sides: number) => number = throwDie) {
  const m = c.members.find(m => m.id === actor.id)
  if (
    !c.shadow ||
    c.stage !== 'tasks' ||
    !m ||
    m.result ||
    m.task === 'Rest' ||
    taskProblem(c, m) ||
    !taskChoices(m).includes(m.ability)
  )
    return false
  const dice = [die(20)]
  if (disadvantage(c, m)) dice.push(die(20))
  if (!validDice(dice, 20, dice.length)) return false
  const bonus = mod(actor, shadow, m.ability)
  const count = Math.min(...dice) + bonus >= m.dc ? rewardCount(m) : 0
  const reward = Array.from({ length: count }, () => die(4))
  if (!validDice(reward, 4, count)) return false
  m.result = { order: c.members.filter(a => a.result).length + 1, dice, bonus, reward }
  if (m.task === 'Firewood' && passed(m) && c.fire === 'none') {
    c.fire = 'wood'
    c.attended = true
  }
  return true
}
// Only the latest check is reversible. Another check may already have used
// its fire, and torches that have been burnt cannot be removed from stock.
export function canUndoTask(c: Camp, m: Camper) {
  if (c.stage !== 'tasks' || !m.result || m.result.order !== c.members.filter(a => a.result).length)
    return false
  return balance({ ...c, members: c.members.filter(v => v !== m) }).torches >= 0
}
export function undoTask(c: Camp, m: Camper) {
  if (!canUndoTask(c, m)) return false
  if (m.task === 'Firewood' && passed(m) && c.fire === 'wood' && benefits(c, 'Firewood').length === 1)
    c.fire = 'none'
  delete m.result
  return true
}
export function beginWatches(game: Campaign) {
  const c = game.camp
  if (!c || c.stage !== 'tasks' || pendingChecks(c).length || !c.members.length) return false
  if (c.shadow) {
    for (const m of c.members) {
      if (m.task === 'Keep Watch') c.watches[m.half].ids.push(m.id)
      if (m.task === 'Entertain' && passed(m)) {
        const recipient = game.actors.find(a => a.id === m.target)
        if (recipient) recipient.luck = true
      }
    }
  }
  c.stage = 'watches'
  return true
}
export function nextWatch(c: Camp) {
  if (c.stage !== 'watches') return
  if (c.index + 1 < c.watches.length) c.index++
  else c.stage = 'dawn'
}
export function advanceDay(game: Campaign, date: Calendar) {
  const old = game.calendar
  if (
    old &&
    (date.year > old.year ||
      (date.year === old.year &&
        (date.month > old.month || (date.month === old.month && date.day > old.day))))
  ) {
    for (const a of game.actors) delete a.tempHP
    const report = game.camp
    if (report?.stage === 'done') report.forecastsUsed = benefits(report, 'Predict').length
  }
  game.calendar = date
}
export function finishCamp(game: Campaign) {
  const c = game.camp
  if (!c || c.stage !== 'dawn' || balance(c).rations < 0) return false
  if (c.advance && game.calendar) advanceDay(game, stepDate(game.calendar, 1))
  const cooked = benefits(c, 'Cook').length > 0
  // At the next dawn the previous day's meal wears off, even without a calendar.
  for (const a of game.actors) delete a.tempHP
  for (const m of c.members) {
    const a = game.actors.find(a => a.id === m.id)
    if (!a) continue
    if (cooked && m.ate) a.tempHP = 2
    if (m.restore) {
      setHealth(a, a.max)
      a.spells.forEach(s => (s.lost = false))
      a.spent.fill(0)
    }
  }
  c.stage = 'done'
  c.share = false
  return true
}

const key = (v: string) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v)
const bool = (v: boolean) => typeof v === 'boolean'
const note = (v: string, len: number) => typeof v === 'string' && v.length <= len
const unit = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1
export function validCamp(c: Camp): boolean {
  if (
    !c ||
    (c.environment !== undefined && !campsites.includes(c.environment)) ||
    (c.roleplay !== undefined && !bool(c.roleplay)) ||
    (c.visualFire !== undefined && !bool(c.visualFire)) ||
    (c.storySeed !== undefined && !integer(c.storySeed, 0, 9999)) ||
    !bool(c.shadow) ||
    !['tasks', 'watches', 'dawn', 'done'].includes(c.stage) ||
    !bool(c.share) ||
    (c.manual !== undefined && !bool(c.manual)) ||
    !bool(c.attended) ||
    !bool(c.advance) ||
    !Array.isArray(c.members) ||
    !integer(c.members.length, 1, 600) ||
    !c.stock ||
    ![c.stock.torches, c.stock.rations, c.stock.ammo].every(n => integer(n, 0, 1e12)) ||
    !['none', 'torches', 'wood'].includes(c.fire) ||
    (!c.shadow && c.fire !== 'none') ||
    !Array.isArray(c.watches) ||
    !integer(c.watches.length, 1, 8) ||
    !integer(c.hours, 1, 8) ||
    (c.shadow && (c.watches.length !== 2 || c.hours !== 4)) ||
    !integer(c.index, 0, c.watches.length - 1) ||
    (c.spot !== undefined && (!c.spot || !key(c.spot.scene) || !unit(c.spot.x) || !unit(c.spot.y)))
  )
    return false

  const ids = new Set<string>(),
    orders = new Set<number>()
  for (const m of c.members) {
    if (
      !m ||
      !key(m.id) ||
      ids.has(m.id) ||
      !taskNames.includes(m.task) ||
      !integer(m.dc, 1, 99) ||
      (m.task === 'Rest' ? m.ability !== '' : !c.shadow || !taskChoices(m).includes(m.ability)) ||
      !bool(m.pushed) ||
      !products.includes(m.product) ||
      (m.target !== '' && !key(m.target)) ||
      !integer(m.half, 0, 1) ||
      !note(m.detail, 320) ||
      (m.sharedTask !== undefined && !note(m.sharedTask, 320)) ||
      !bool(m.ate) ||
      !bool(m.restore) ||
      (m.ate && (!c.shadow || c.stage === 'tasks'))
    )
      return false
    ids.add(m.id)
    const r = m.result
    if (r !== undefined) {
      if (
        !r ||
        m.task === 'Rest' ||
        !integer(r.order, 1, c.members.length) ||
        orders.has(r.order) ||
        !integer(r.bonus, -505, 494) ||
        !Array.isArray(r.dice) ||
        !validDice(r.dice, 20, tasks[m.task].fire && r.dice.length === 2 ? 2 : 1) ||
        !validDice(r.reward, 4, passed(m) ? rewardCount(m) : 0)
      )
        return false
      orders.add(r.order)
    }
  }
  if (
    c.members.some(m => m.result && (m.result.order > orders.size || taskProblem(c, m))) ||
    (c.stage !== 'tasks' && pendingChecks(c).length) ||
    (c.fire === 'wood' && !benefits(c, 'Firewood').length) ||
    !integer(c.forecastsUsed, 0, benefits(c, 'Predict').length) ||
    balance(c).torches < 0 ||
    balance(c).rations < 0
  )
    return false
  return c.watches.every(
    w =>
      w &&
      bool(w.interrupted) &&
      (w.prompt === undefined || integer(w.prompt, 0, 9999)) &&
      (w.storyDone === undefined || bool(w.storyDone)) &&
      note(w.notes, 2000) &&
      (w.roll === undefined || integer(w.roll, 1, 6)) &&
      Array.isArray(w.ids) &&
      w.ids.length <= ids.size &&
      w.ids.every(id => ids.has(id)) &&
      new Set(w.ids).size === w.ids.length,
  )
}
