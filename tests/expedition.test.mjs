import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hexAt, hexCenter, hexId, hexDistance, hexCovered, steps } from '../server/hex.mjs'
import { adjustHealth } from '../server/rules.mjs'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'

const { outputFiles } = await build({
  stdin: {
    contents:
      "export * from './src/camp';export * from './src/camp-scene';export * from './src/hex';export * from './src/hex-fit';export * from './src/journey';export * from './src/vision';export * from './src/almanac';export * from './src/model';export * from './src/storage';",
    resolveDir: fileURLToPath(new URL('../', import.meta.url)),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
})
const app = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64')
)
const { calendarLabel, stepDate, readCalendar, calendarFile, maxYear, parseCampaign, newCampaign } = app

test('camp scenes keep drafts, hidden actors, checks and GM notes out of the public schedule', () => {
  const game = newCampaign()
  const c = (game.camp = app.newCamp(game))
  const [a, b] = c.members
  game.actors.find(hero => hero.id === b.id).hidden = true
  Object.assign(c, { environment: 'Road', roleplay: true, stage: 'watches' })
  a.detail = 'GM draft'
  a.sharedTask = 'Tend the horses'
  b.sharedTask = 'Secret actor'
  const w = c.watches[0]
  Object.assign(w, { ids: [b.id, a.id], notes: 'Hidden door', roll: 4 })
  w.prompt = app.story(c, 1).index
  const view = app.campScene(c, game.actors, null)
  assert.deepEqual(view.watches[0].duty, [0])
  assert.equal(view.actions[0].task, 'Tend the horses')
  assert.doesNotMatch(JSON.stringify(view), /GM draft|Secret actor|Hidden door|"roll"|"dc"|"id"/)
  assert.equal(view.moment, 'story')
  assert.equal(app.campScene(c, game.actors, { type: 'rolling' }).moment, 'rolling')
  assert.equal(app.campScene(c, game.actors, { type: 'rolling' }).prompt, '')
  const cue = { type: 'encounter', message: 'A branch snaps!' }
  const alert = app.campScene(c, game.actors, cue)
  assert.equal(alert.moment, 'encounter')
  assert.equal(alert.prompt, cue.message)
  assert.doesNotMatch(JSON.stringify(alert), /GM draft|Secret actor|Hidden door|"roll"/)
  assert.doesNotMatch(JSON.stringify(game), /A branch snaps/)
  assert.equal(app.campScene({ ...c, stage: 'done' }, game.actors, cue).prompt, '')
  app.nextWatch(c)
  assert.notEqual(app.story(c).text, view.prompt)
  assert.deepEqual(parseCampaign(JSON.stringify(game)).camp, c)
  assert.equal(app.validCamp({ ...c, environment: 'missing' }), false)
  assert.equal(app.validCamp({ ...c, roleplay: 'yes' }), false)
})

test('date arithmetic works across uneven months, years, single-day feasts and both date limits', () => {
  const a = readCalendar('month,days\nSnow,28\nFestival,1\nSun,4')
  assert.equal(calendarLabel(stepDate(a, -1)), '1 Snow, 1')
  assert.equal(calendarLabel(stepDate(a, 28)), '1 Festival, 1')
  assert.equal(calendarLabel(stepDate(a, 33)), '1 Snow, 2')
  assert.equal(calendarLabel(stepDate(stepDate(a, 66), -1)), '4 Sun, 2')
  assert.equal(calendarLabel(stepDate(a, 1e9)), '4 Sun, ' + maxYear)
  assert.equal(calendarLabel(stepDate(readCalendar('[{"name":"Only","days":1}]'), 33)), '1 Only, 34')
  assert.equal(calendarLabel(a), '1 Snow, 1')
})

test('a calendar imports and exports independently of the campaign, rejecting broken or excessive templates', async () => {
  const input = await readFile(new URL('../examples/Wayfarer.calendar.json', import.meta.url), 'utf8')
  const c = readCalendar(input)
  assert.equal(calendarLabel(c), '27 Rainmoot, 147')
  assert.deepEqual(readCalendar(calendarFile(c)), c)
  assert.equal(calendarLabel(readCalendar('name;days\r\n"Light, Night";22')), '1 Light, Night, 1')
  const broken = ['{}', 'null', '[{}]', '[', 'Crow,0', 'Crow,3000', 'bad,csv', 'Bad', 'a'.repeat(131073)]
  for (const s of broken) assert.throws(() => readCalendar(s))
  for (const patch of [
    { name: [] },
    { year: -1 },
    { day: 29 },
    { day: 1.2 },
    { month: 0 },
    { visible: 'false' },
    { months: Array(60).fill({ name: 'Sun', days: 4 }) },
  ]) {
    assert.throws(() => readCalendar(JSON.stringify({ ...c, ...patch })))
  }
})
test('backups preserve calendar, danger and typography, with strict validation and old defaults', () => {
  const c = newCampaign()
  assert.equal(parseCampaign(JSON.stringify(c)).calendar, undefined)
  c.calendar = readCalendar('First,14\nSecond,22')
  c.scenes[0].danger = 'Deadly'
  c.display.announcement = { text: 'At dawn', font: 'Inter', position: 'Top', size: 6 }
  const load = () => parseCampaign(JSON.stringify(c))
  let copy = load()
  assert.deepEqual(copy.calendar, c.calendar)
  assert.deepEqual(copy.display.announcement, c.display.announcement)
  assert.equal(copy.scenes[0].danger, 'Deadly')
  c.display.announcement.font = 'url(test)'
  assert.throws(load)
  c.display.announcement.font = 'Inter'
  c.scenes[0].danger = 'Custom'
  assert.throws(load)
  c.scenes[0].danger = 'Unsafe'
  c.calendar.day = 15
  assert.throws(load)
})

test('blank and black backdrops survive a backup without allowing arbitrary artwork URLs', () => {
  const c = newCampaign()
  c.scenes.push(app.makeScene('Bare stage'), app.makeScene('Darkness', 'dark'))
  const roundtrip = parseCampaign(JSON.stringify(c))
  assert.deepEqual(
    roundtrip.scenes.slice(-2).map(s => s.art),
    ['', 'dark'],
  )
  c.scenes.at(-1).art = 'https://example.invalid/cover.webp'
  assert.throws(() => parseCampaign(JSON.stringify(c)))
})

test('travel starts dark. A stroke cycles each crossed cell once without changing untouched terrain', () => {
  const b = app.makeBoard(),
    h = app.defaultHex(b)
  b.hex = h
  assert.equal(h.base, 'hidden')
  assert.equal(app.recording(h), false)
  assert.equal(app.partyHex(h), '')
  const p = { x: 0.1, y: 0.4 },
    end = { x: 0.64, y: 0.73 }
  const path = new Set()
  app.strokeCells(b, p, end, path)
  const once = Array.from(path)
  app.strokeCells(b, end, p, path)
  assert.deepEqual(Array.from(path), once)
  const a = once[0],
    z = once.at(-1)
  let state = app.markHexes(h, [a], 'dim')
  for (const [left, right] of [
    ['opaque', 'dim'],
    ['clear', 'opaque'],
    ['dim', 'clear'],
    ['opaque', 'dim'],
  ]) {
    state = app.markHexes(state, path, 'cycle')
    assert.equal(state.cells[a], left)
    assert.equal(state.cells[z], right)
    assert.equal(state.base, 'hidden')
  }
  assert.deepEqual(h.cells, {})
  assert.equal(app.markHexes(h, [a], 'hidden'), h)
  assert.deepEqual(app.markHexes(state, path, 'hidden'), h)
  const old = { ...h, base: 'clear' }
  assert.equal(app.markHexes(old, [a], 'cycle').cells[a], 'dim')
})
test('two printed centers recover orientation, spacing and phase from any of the six directions', () => {
  for (const aspect of [1 / 6, 0.61, 1, 1.5, 3, 6])
    for (const orientation of ['flat', 'pointy'])
      for (const angle of [-8.31, 0, 4.06]) {
        const b = app.makeBoard('', aspect)
        b.hex = { ...app.defaultHex(b), columns: 34.673, orientation, dx: -0.431, dy: 0.238, angle }
        const start = hexAt(b, { x: 0.41, y: 0.62 })
        const a = hexCenter(b, start)
        for (const [q, r] of steps)
          for (const n of [1, 6]) {
            const z = hexCenter(b, { q: start.q + n * q, r: start.r + n * r })
            const h = app.traceHex(app.defaultHex(b), aspect, a, z, n, !!angle)
            assert.ok(h && app.validHex(h, aspect))
            assert.equal(h.orientation, orientation)
            assert.ok(Math.abs(h.columns - b.hex.columns) < 1e-9)
            assert.ok(Math.abs(h.angle - angle) < 1e-8)
            // Independent far-away printed centers must still coincide.
            for (const point of [
              { x: 0.02, y: 0.04 },
              { x: 0.93, y: 0.96 },
              { x: 0.2, y: 0.8 },
            ]) {
              const p = hexCenter(b, hexAt(b, point)),
                other = { ...b, hex: h }
              const match = hexCenter(other, hexAt(other, p))
              assert.ok(Math.hypot(p.x - match.x, p.y - match.y) < 1e-10)
            }
          }
      }
  const h = app.defaultHex(app.makeBoard())
  const p = { x: 0.2, y: 0.3 }
  assert.equal(app.traceHex(h, 1, p, p, 1), null)
  assert.equal(app.traceHex(h, 1, p, { x: 0.4, y: 0.3 }, -1), null)
  assert.equal(app.traceHex(h, 1, p, { x: 0.4, y: 0.3 }, 1).orientation, 'pointy')
  assert.equal(app.traceHex(h, 1, p, { x: 0.4, y: 0.301 }, 1).angle, 0)
})
test('rotated stretched maps keep the same center targets for cover, route projection, snap and backups', () => {
  for (const aspect of [0.55, 1.5, 3])
    for (const orientation of ['flat', 'pointy'])
      for (const stretch of [0.77, 1.2]) {
        const game = newCampaign(),
          b = game.scenes[0].board
        b.aspect = aspect
        const center = { x: 0.53, y: 0.41 }
        const h = app.anchorHex(
          { ...app.defaultHex(b), orientation, stretch, angle: 7.25, columns: 19.42 },
          aspect,
          center,
        )
        b.hex = h
        const cell = hexAt(b, center),
          key = hexId(cell)
        assert.ok(app.validHex(h, aspect))
        const p = hexCenter(b, cell)
        assert.ok(Math.hypot(p.x - center.x, p.y - center.y) < 1e-12)
        assert.deepEqual(app.positionOnBoard(b, center), p)
        b.hex = app.markHexes(h, [key], 'clear')
        b.hex = app.placeParty(b.hex, key)
        assert.equal(hexCovered(b, p), false)
        for (const [q, r] of steps) {
          const z = hexCenter(b, { q: cell.q + q, r: cell.r + r })
          assert.ok(hexCovered(b, z))
        }
        const fresh = app.anchorHex({ ...b.hex, angle: -3.2, columns: 20 }, aspect, p)
        const guarded = app.realignHex(b, fresh, false),
          carried = app.realignHex(b, fresh, true)
        assert.equal(hexCovered({ ...b, hex: guarded }, p), true)
        assert.equal(hexCovered({ ...b, hex: carried }, p), false)
        assert.equal(app.partyHex(carried), hexId(hexAt({ ...b, hex: carried }, p)))
        b.hex = carried
        assert.deepEqual(parseCampaign(JSON.stringify(game)).scenes[0].board.hex, carried)
      }
})
test('a pin moves independently, editing a route changes only the chosen leg and earlier journeys still work', () => {
  let h = app.defaultHex(app.makeBoard())
  const a = '1,2',
    b = '2,2',
    c = '4,2',
    d = '6,2'
  h = app.placeParty(app.placeParty(h, a), b)
  assert.equal(app.partyHex(h), b)
  assert.deepEqual(h.route, [])
  h = app.recordJourney(h, true)
  h = app.placeParty(h, d)
  assert.deepEqual(h.route, [b, d])
  h = app.placeParty(h, c, { index: 0, action: 'insert' })
  assert.deepEqual(h.route, [b, c, d])
  h = app.placeParty(h, a, { index: 0, action: 'move' })
  assert.deepEqual(h.route, [a, c, d])
  assert.equal(app.partyHex(h), d)
  h = app.removeStop(h, 1)
  assert.deepEqual(h.route, [a, d])
  h = app.recordJourney(h, false)
  h = app.placeParty(h, c)
  assert.equal(app.partyHex(h), c)
  assert.deepEqual(h.route, [a, d])
  h = app.recordJourney(h, true)
  assert.deepEqual(h.route, [a, d, c])
  h = app.clearJourney(h)
  assert.equal(app.partyHex(h), c)
  assert.equal(app.recording(h), false)
  h = app.placeParty(h, '')
  assert.equal(app.partyHex(h), '')
  delete h.record
  delete h.pin
  h.route = [a, b]
  assert.equal(app.recording(h), true)
  assert.equal(app.partyHex(h), b)
  assert.ok(app.validHex(h))
  for (const patch of [
    { record: 'true' },
    { pin: 'x' },
    { pin: a, record: true },
    { stretch: 0 },
    { angle: 40 },
    { columns: 201 },
  ]) {
    assert.ok(!app.validHex({ ...h, ...patch }))
  }
})

test('hex picking, snap, path distance and paint strokes agree for both orientations on cropped images', () => {
  for (const orientation of ['pointy', 'flat']) {
    for (const aspect of [0.5, 1.5, 3.1]) {
      const b = app.makeBoard('', aspect)
      b.hex = { ...app.defaultHex(b), columns: 17.5, orientation, dx: 0.22, dy: -0.15 }
      const center = hexAt(b, { x: 0.5, y: 0.5 })
      const p = hexCenter(b, center)
      assert.equal(hexId(hexAt(b, p)), hexId(center))
      for (const [q, r] of steps) {
        const to = { q: center.q + q, r: center.r + r }
        const pt = hexCenter(b, to)
        assert.equal(hexDistance(to, center), 1)
        assert.deepEqual(app.positionOnBoard(b, pt), pt)
        const cells = new Set()
        const last = { q: center.q + q * 3, r: center.r + r * 3 }
        app.strokeCells(b, p, hexCenter(b, last), cells)
        assert.equal(cells.size, 4)
        assert.ok(cells.has(hexId(to)))
        assert.equal(app.journeyLength([hexId(center), hexId(to), hexId(last)]), 3)
      }
    }
  }
})
test('hidden and opaque hexes suppress sight, observers and lamps even when square lines are restored', () => {
  const c = newCampaign(),
    b = c.scenes[0].board,
    hero = b.tokens[0]
  b.hex = app.defaultHex(b)
  const cell = hexId(hexAt(b, hero))
  b.lights = [
    {
      id: 'a',
      x: hero.x,
      y: hero.y,
      flame: { lit: true, color: '#aacc00', range: 15, bright: 10 },
      brightness: 100,
      arc: 360,
      direction: 0,
    },
  ]
  for (const cover of ['opaque', 'hidden', 'dim', 'clear']) {
    b.hex = app.markHexes(b.hex, [cell], cover)
    for (const active of [true, false]) {
      b.hex.active = active
      const hidden = cover === 'opaque' || cover === 'hidden'
      const sight = app.visibility(b, c.actors)
      assert.equal(hexCovered(b, hero), hidden)
      assert.equal(sight.visible.has(hero.id), !hidden)
      assert.equal(
        sight.observers.some(t => t.id === hero.id),
        !hidden,
      )
      assert.equal(sight.lamps.length, hidden ? 0 : 1)
      assert.equal(sight.canSee(hero), !hidden)
    }
  }
  delete b.lights
  b.hex.base = 'hidden'
  b.hex = app.markHexes(b.hex, [cell], 'clear')
  assert.ok(!app.fogged(b, hero))
  assert.ok(app.fogged(b, b.tokens[1]))
  b.fog = [app.fogCell(b, hero)]
  assert.ok(app.fogged(b, hero))
  assert.deepEqual(parseCampaign(JSON.stringify(c)).scenes[0].board.hex, b.hex)
  b.hex.cells.bad = 'hidden'
  assert.throws(() => parseCampaign(JSON.stringify(c)))
})

function atCamp(count = 4, system = 'shadow') {
  const game = newCampaign('The hollow', false)
  if (system === 'shadow') game.rules.push(app.shadow)
  game.system = system
  const pcs = Array.from({ length: count }, (_, i) => app.makeActor('Hero ' + (i + 1)))
  game.actors.push(...pcs, app.makeActor('Sneak', undefined, 7, 'Enemy'))
  game.calendar = readCalendar('name,days\nWinter,1\nFeast,1')
  const camp = (game.camp = app.newCamp(game))
  const assign = (i, task, params = {}) => {
    const m = camp.members[i]
    app.chooseTask(m, task, pcs[i])
    Object.assign(m, params)
    return m
  }
  const roll = (i, ...dice) => app.resolveTask(camp, pcs[i], () => dice.shift())
  return { game, pcs, camp, assign, roll }
}
function restore(game) {
  const copy = parseCampaign(JSON.stringify(game))
  assert.deepEqual(copy.camp, JSON.parse(JSON.stringify(game.camp)))
  return copy
}
test('Shadowdark gives every PC one optional task, two halves, DC 12 and the supplied ability choices', () => {
  const { camp, assign, roll, game } = atCamp(4)
  assert.equal(camp.members.length, 4)
  assert.equal(camp.watches.length * camp.hours, 8)
  assert.equal(camp.members[0].dc, 12)
  assert.deepEqual(Object.fromEntries(app.taskNames.map(t => [t, app.tasks[t].abilities.join('/')])), {
    Rest: '',
    'Bed Down': 'WIS/CON',
    Cook: 'INT/WIS',
    Craft: 'DEX',
    Entertain: 'CHA',
    Firewood: 'STR/CON',
    Hunt: 'STR/DEX',
    'Keep Watch': 'WIS',
    Predict: 'INT/WIS',
  })
  assert.deepEqual(
    app.taskNames.filter(t => app.tasks[t].fire),
    ['Bed Down', 'Cook', 'Craft', 'Entertain', 'Keep Watch'],
  )
  const bed = assign(0, 'Bed Down')
  const watch = assign(1, 'Keep Watch', { half: 1 })
  assign(2, 'Keep Watch', { half: 0 })
  assert.equal(app.beginWatches(game), false)
  assert.ok(roll(1, 15, 19))
  assert.ok(roll(2, 12, 3))
  assert.ok(roll(0, 19, 1))
  assert.equal(app.passed(bed), false)
  assert.equal(app.passed(watch), true)
  assert.equal(app.undoTask(camp, watch), false)
  assert.ok(app.undoTask(camp, bed))
  assert.ok(roll(0, 12, 17))
  assert.ok(app.passed(bed))
  assert.equal(roll(0, 13, 20), false)
  assign(0, 'Predict')
  assert.equal(bed.task, 'Bed Down')
  assert.equal(app.publicCamp(camp), undefined)
  camp.share = true
  assert.ok(app.beginWatches(game))
  assert.equal(app.beginWatches(game), false)
  assert.deepEqual(
    camp.watches.map(w => w.ids),
    [[camp.members[2].id], [camp.members[1].id]],
  )
  assert.deepEqual(app.benefits(camp, 'Keep Watch'), [watch])
  assert.equal(app.undoTask(camp, bed), false)
  assert.equal(app.publicCamp(camp), 'First watch · 0–4 h')
  app.nextWatch(camp)
  assert.equal(app.publicCamp(camp), 'Second watch · 4–8 h')
  restore(game)
})
test('attended campfires spend three torches once, light a fixed near radius behind fog and walls, and expire after eight hours', () => {
  const { camp, game, pcs, assign, roll } = atCamp(2)
  const b = app.activeScene(game).board
  b.vision = 'dark'
  b.columns = 20
  b.tokens = [{ id: pcs[0].id, x: 0.2, y: 0.5, size: 1 }]
  camp.spot = { x: 0.2, y: 0.5, scene: game.scene }
  camp.stock.torches = 2
  assert.equal(app.lightCamp(camp), false)
  camp.stock.torches++
  assert.ok(app.lightCamp(camp))
  assert.equal(app.balance(camp).torches, 0)
  assert.equal(app.lightCamp(camp), false)
  const lit = app.withCampfire(game, b)
  assert.equal(lit.lights[0].flame.range, 30)
  assert.equal(lit.lights[0].flame.timer, undefined)
  assert.equal(b.lights, undefined)
  assert.equal(app.visibility(lit, pcs).canSee({ x: 0.48, y: 0.5 }), true)
  assert.equal(app.visibility(lit, pcs).canSee({ x: 0.52, y: 0.5 }), false)
  b.walls = [{ kind: 'wall', a: { x: 0.35, y: 0.15 }, b: { x: 0.35, y: 0.85 } }]
  assert.equal(app.visibility(app.withCampfire(game, b), pcs).canSee({ x: 0.42, y: 0.5 }), false)
  b.fog = [app.fogCell(b, camp.spot)]
  assert.equal(app.visibility(app.withCampfire(game, b), pcs).lamps.length, 0)
  b.fog = []
  camp.attended = false
  assert.equal(app.withCampfire(game, b), b)
  const cook = assign(0, 'Cook')
  assert.equal(app.disadvantage(camp, cook), true)
  assert.ok(roll(0, 18, 5))
  assert.equal(app.passed(cook), false)
  camp.attended = true
  assign(1, 'Cook')
  assert.ok(roll(1, 12))
  assert.ok(app.beginWatches(game))
  app.nextWatch(camp)
  assert.equal(app.campfireLit(camp), true)
  app.nextWatch(camp)
  assert.equal(app.withCampfire(game, b), b)
  assert.equal(app.campfireLit(camp), false)
  restore(game)
})
test('Firewood, Hunt and all Craft outcomes use a single ledger, allow duplicates and respect the travel restriction', () => {
  const { game, camp, assign, roll } = atCamp(6)
  const hunter = assign(0, 'Hunt', { pushed: true })
  assert.equal(roll(0, 19, 4), false)
  hunter.pushed = false
  assert.equal(roll(0, 19, 5), false)
  assert.ok(roll(0, 19, 3))
  const wood = assign(1, 'Firewood')
  assert.ok(roll(1, 12))
  assert.ok(app.campfireLit(camp))
  assert.ok(app.undoTask(camp, wood))
  assert.equal(app.campfireLit(camp), false)
  assert.ok(roll(1, 12))
  assign(2, 'Craft')
  assign(3, 'Craft', { product: 'Torch' })
  const repair = assign(4, 'Craft', { product: 'Repair' })
  assert.equal(roll(4, 14), false)
  repair.detail = 'Grapnel'
  assert.ok(roll(4, 14))
  assert.ok(roll(3, 19))
  assert.ok(roll(2, 19, 4, 3))
  assert.equal(roll(2, 19, 3, 3), false)
  const supplies = { torches: 1, rations: 3, ammo: 7 }
  assert.deepEqual(app.balance(camp), supplies)
  assert.deepEqual(app.balance(restore(game).camp), supplies)
  assert.equal(app.earned(camp.members[2]), 7)
  assert.ok(app.beginWatches(game))
  app.nextWatch(camp)
  app.nextWatch(camp)
  assert.ok(app.finishCamp(game))
  assert.deepEqual(app.newCamp(game).stock, supplies)
  assert.ok(game.actors.every(a => a.inventory === ''))
})

test('Entertain targets another PC, meals grant non-stacking temporary HP and only GM-approved rests restore resources', () => {
  const { game, pcs, camp, assign, roll } = atCamp(5)
  const entertain = assign(0, 'Entertain', { target: pcs[0].id })
  assert.equal(roll(0, 18, 16), false)
  entertain.target = pcs[1].id
  assert.ok(roll(0, 18, 16))
  assign(1, 'Cook')
  assign(2, 'Cook')
  assign(3, 'Predict')
  assert.ok(roll(1, 18, 19))
  assert.ok(roll(2, 17, 20))
  assert.ok(roll(3, 12))
  assert.equal(pcs[1].luck, false)
  camp.stock.rations = 2
  assert.ok(app.beginWatches(game))
  assert.equal(pcs[1].luck, true)
  pcs[1].luck = false
  assert.equal(app.beginWatches(game), false)
  assert.equal(pcs[1].luck, false)
  assert.equal(app.finishCamp(game), false)
  app.nextWatch(camp)
  app.nextWatch(camp)
  for (const i of [0, 1, 2]) {
    camp.members[i].ate = true
    pcs[i].hp = 3
    pcs[i].spells = [{ name: 'Light', tier: 1, lost: true }]
    pcs[i].slots[0] = pcs[i].spent[0] = 1
  }
  assert.equal(app.finishCamp(game), false)
  camp.members[2].ate = false
  camp.members[1].restore = true
  camp.stage = 'watches'
  restore(game)
  app.nextWatch(camp)
  assert.ok(app.finishCamp(game))
  assert.equal(app.finishCamp(game), false)
  assert.equal(app.balance(camp).rations, 0)
  assert.equal(app.calendarLabel(game.calendar), '1 Feast, 1')
  assert.equal(pcs[1].hp, pcs[1].max)
  assert.equal(pcs[1].spells[0].lost, false)
  assert.equal(pcs[1].spent[0], 0)
  assert.equal(pcs[0].spells[0].lost, true)
  assert.equal(pcs[0].spent[0], 1)
  assert.equal(pcs[0].tempHP, 2)
  assert.equal(pcs[1].tempHP, 2)
  assert.equal(app.viewSheet(pcs[1]).tempHP, 2)
  assert.equal(pcs[2].tempHP, undefined)
  adjustHealth(pcs[0], -1)
  assert.equal(pcs[0].hp, 3)
  assert.equal(pcs[0].tempHP, 1)
  adjustHealth(pcs[0], 1)
  assert.equal(pcs[0].tempHP, 1)
  adjustHealth(pcs[0], -3)
  assert.equal(pcs[0].hp, 2)
  assert.equal(pcs[0].tempHP, 0)
  assert.equal(app.benefits(camp, 'Predict').length, 1)
  assert.equal(camp.forecastsUsed, 0)
  restore(game)
  app.advanceDay(game, { ...game.calendar, visible: false })
  assert.equal(pcs[1].tempHP, 2)
  app.advanceDay(game, stepDate(game.calendar, 1))
  assert.equal(camp.forecastsUsed, 1)
  assert.equal(pcs[1].tempHP, undefined)
  assert.equal(app.calendarLabel(game.calendar), '1 Winter, 2')
  restore(game)
})
test('backups accept active free-form camps, reject invalid schedules, repeated results, stock and invalid rewards', () => {
  const plain = atCamp(2, 'free')
  plain.camp.members[0].detail = 'Dry rations'
  plain.camp.hours = 3
  plain.camp.watches = app.watchList(3)
  assert.ok(app.beginWatches(plain.game))
  plain.camp.watches[0].notes = 'Heavy rain'
  plain.camp.watches[0].ids = [plain.pcs[0].id]
  assert.equal(restore(plain.game).camp.watches[0].notes, 'Heavy rain')
  const { game, assign, roll } = atCamp(3)
  assign(0, 'Craft')
  assign(1, 'Bed Down')
  assert.ok(roll(0, 14, 13, 4, 3))
  assert.ok(roll(1, 17, 20))
  restore(game)
  for (const modify of [
    c => c.members.push(c.members[0]),
    c => (c.members[1].result.order = 1),
    c => (c.members[0].result.dice = [31]),
    c => (c.members[0].result.reward = [4, 5]),
    c => (c.members[0].task = 'toString'),
    c => (c.members[1].ability = 'STR'),
    c => (c.members[2].dc = 0),
    c => (c.stock.rations = -1),
    c => (c.stock.ammo = 2.5),
    c => (c.fire = 'wood'),
    c => (c.fire = 'torches'),
    c => (c.spot = { x: -1, y: 0, scene: game.scene }),
    c => (c.forecastsUsed = 1),
    c => (c.watches[0].ids = ['outsider']),
    c => (c.watches[1].roll = 7),
    c => (c.watches[0].notes = 'x'.repeat(2001)),
    c => c.watches.pop(),
    c => (c.index = 2),
  ]) {
    const copy = structuredClone(game)
    modify(copy.camp)
    assert.throws(() => parseCampaign(JSON.stringify(copy)), /camp/i, modify.toString())
  }
  game.actors[0].tempHP = 3
  assert.throws(() => parseCampaign(JSON.stringify(game)), /character/i)
})

test('successful Firewood covers one fire in either order, including edits and a correction of the final check', () => {
  const { game, camp, assign, roll } = atCamp(2)
  camp.stock.torches = 3
  assert.ok(app.lightCamp(camp))
  const wood = assign(0, 'Firewood')
  assert.ok(roll(0, 20))
  assert.equal(app.balance(camp).torches, 3)
  assert.ok(app.undoTask(camp, wood))
  assert.equal(app.balance(camp).torches, 0)
  assert.ok(app.campfireLit(camp))
  assert.ok(roll(0, 20))
  camp.stock.torches = 1
  assert.equal(app.canUndoTask(camp, wood), false)
  assign(1, 'Firewood')
  assert.ok(roll(1, 17))
  assert.equal(app.balance(camp).torches, 1)
  restore(game)
})

test('Rainmoot Crossing keeps the journey separate from sight, camp light and the hidden abbey entrance', async () => {
  const raw = await readFile(
    new URL('../examples/Rainmoot-Crossing.adventure.json', import.meta.url),
    'utf8',
  )
  const game = parseCampaign(raw)
  const [road, ring, abbey] = game.scenes
  const h = road.board.hex
  assert.equal(game.scene, road.id)
  assert.equal(app.journeyLength(h.route), 5)
  for (const [key, cover] of Object.entries(h.cells)) {
    const [q, r] = key.split(',').map(Number)
    assert.equal(hexCovered(road.board, hexCenter(road.board, { q, r })), cover !== 'dim')
  }
  assert.equal(game.camp.spot.scene, ring.id)
  assert.equal(app.lightCamp(game.camp), true)
  assert.equal(app.withCampfire(game, road.board), road.board)
  game.scene = ring.id
  const fire = app.visibility(app.withCampfire(game, ring.board), game.actors)
  assert.equal(fire.lamps.length, 2)
  assert.equal(fire.observers.length, 4)
  assert.deepEqual(
    game.camp.members.filter(m => m.task === 'Keep Watch').map(m => m.half),
    [0, 1],
  )
  assert.equal(calendarLabel(stepDate(game.calendar, 1)), '1 Apple Bloom, 147')
  game.scene = abbey.id
  const gate = abbey.board.walls.find(w => w.kind === 'door')
  assert.ok(gate.secret && gate.locked && !gate.open)
  const center = { x: 0.5, y: 0.5 }
  assert.equal(app.visibility(abbey.board, game.actors).canSee(center), false)
  Object.assign(gate, { secret: false, locked: false, open: true })
  assert.equal(app.visibility(abbey.board, game.actors).canSee(center), true)
})
