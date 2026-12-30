import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hexAt, hexCenter, hexId, hexDistance, hexCovered, steps } from '../server/hex.mjs'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'

const { outputFiles } = await build({
  stdin: {
    contents:
      "export * from './src/hex';export * from './src/vision';export * from './src/almanac';export * from './src/model';export * from './src/storage';",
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
