import { testTable } from './fixtures.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { readFile, readdir } from 'node:fs/promises'
import { rollDice, throwDie } from '../server/dice.mjs'
import {
  applyResource,
  castingStat,
  deathSave,
  resourceRequest,
  setHealth,
  spellFailed,
} from '../server/rules.mjs'

// Bundle the exact TypeScript used in the browser. Keep DOM-free logic testable in Node.
const { outputFiles } = await build({
  stdin: {
    contents:
      "export * from './src/model'; export * from './src/storage'; export * from './src/tabletop'; export * from './src/catalog'; export * from './src/props'; export * from './src/grid'; export * from './src/vision'; export * from './src/handouts'; export * from './src/find'",
    resolveDir: fileURLToPath(new URL('../', import.meta.url)),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
})
const {
  matches,
  handoutBoxes,
  readLayout,
  autoLayout,
  maxHandouts,
  minHandoutSide,
  storeHandouts,
  displayedItems,
  addToLayout,
  removeFromLayout,
  adjustHandout,
  newCampaign,
  startCombat,
  endCombat,
  activeTurn,
  phase,
  switchRules,
  tableDefaults,
  cardDefaults,
  cardResource,
  nextSeat,
  publicOrder,
  lockTable,
  placementPieces,
  placementGuides,
  gridBounds,
  alignedGrid,
  traceGrid,
  wallPoint,
  partySight,
  visibility,
  physicalCell,
  calibratedDiagonal,
  dragCenter,
  viewportOnMap,
  seats,
  edgeZone,
  rotateZone,
  occupiedEdges,
  parseSheet,
  sheetBackup,
  saveFolder,
  removeFolder,
  label,
  labels,
  fileFolder,
  importAsset,
  removeMedia,
  makeActor,
  makeBoard,
  makeAsset,
  permittedAssets,
  assetPosition,
  assetLimit,
  base,
  dnd,
  shadow,
  activeScene,
  activeSystem,
  proficiency,
  mod,
  attribute,
  initBonus,
  formulaFor,
  advance,
  removeInitiative,
  rollInitiative,
  positionOnBoard,
  fogCell,
  fogged,
  coveredGrid,
  fogRuns,
  remapFog,
  readRules,
  campaignBackup,
  readBackup,
  parseCampaign,
  torchLeft,
  encounterSnapshot,
  loadEncounter,
  removeFromEncounters,
  tracks,
  gallery,
  maps,
  portraits,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
const fixed =
  (...numbers) =>
  () =>
    numbers.shift()
test('dice notation handles mixed dice, penalties, percentiles, kept dice and natural results', () => {
  assert.deepEqual(rollDice(' 4 D6 kh3 + d8 - 2', fixed(6, 1, 3, 5, 7)), {
    formula: '4d6kh3+d8-2',
    total: 19,
    detail: '[6, 1, 3, 5] → 6, 5, 3 + [7] − 2',
    critical: '',
  })
  assert.equal(rollDice('2d20kl1+3', fixed(20, 1)).critical, 'Natural 1')
  assert.equal(rollDice('2d20kh1-7', fixed(20, 1)).critical, 'Natural 20')
  assert.equal(rollDice('d%-2d4+9', fixed(50, 1, 3)).total, 55)
  assert.equal(rollDice('-d4+10', fixed(3)).total, 7)
  assert.equal(rollDice('100d10000', () => 10000).total, 1_000_000)
  for (const sides of [2, 3, 4, 5, 6, 8, 12, 20, 100, 10000]) {
    for (let n = 0; n < 130; n++) {
      const result = throwDie(sides)
      assert.ok(Number.isInteger(result) && result >= 1 && result <= sides)
    }
  }
})
test('dice reject unsupported input and enforce bounds', () => {
  for (const invalid of [
    '',
    'd20+',
    '10',
    '0d6',
    '2d8kh3',
    '3d6kl0',
    'd1',
    '1d10001',
    '101d4',
    '90d6+11d20',
    '1d6+100001',
    '1d6*3',
    '1d6;alert(1)',
    'd6+'.repeat(32) + '1',
    'd6+-2',
    '1.5d4',
    'Infinityd6',
  ])
    assert.throws(() => rollDice(invalid), undefined, invalid)
  for (const sides of [0, 1, NaN, -5, 2.25, 10001]) assert.throws(() => throwDie(sides))
})
test('tool search ranks names before aliases and accepts task words in any order', () => {
  const tools = [
    { label: 'Map settings', terms: 'grid printed calibration', path: 'Battle map' },
    { label: 'Align hex grid', terms: 'alignment printed', path: 'Travel › Hex travel' },
    { label: 'Align printed grid', terms: 'square alignment', path: 'Battle map › Map settings' },
    { label: 'Music & ambience', terms: 'volumér', path: 'Audio' },
  ]
  const items = q => matches(tools, q).map(item => item.label)
  assert.equal(items('grid align printed')[0], 'Align printed grid')
  assert.deepEqual(items('align the hex grid'), ['Align hex grid'])
  assert.deepEqual(items('hex ali tra'), ['Align hex grid'])
  assert.deepEqual(items('AMBIÉNCE'), ['Music & ambience'])
  assert.deepEqual(items('volumer'), ['Music & ambience'])
  assert.equal(items('   ').length, 4)
  assert.deepEqual(items('['), [])
  assert.deepEqual(items('turn audio off'), [])
})
test('tool search understands plurals and puts visible controls ahead of related settings', () => {
  const tools = [
    { label: 'TV setup', terms: 'ruler lock table', path: 'Player display' },
    { label: 'Measure distance', terms: 'range', path: 'Battle map › Ruler' },
    { label: 'Announcement', terms: 'message', path: 'Player display' },
    { label: 'Calendar', terms: 'custom month', path: 'Travel' },
    { label: 'Initiative', terms: 'sort scores', path: 'Turns' },
  ]
  const best = q => matches(tools, q)[0]?.label
  assert.equal(best('Ruler'), 'Measure distance')
  assert.equal(best('TV ruler'), 'TV setup')
  assert.equal(best('announcements'), 'Announcement')
  assert.equal(best('custom months'), 'Calendar')
  assert.equal(best('sort by score'), 'Initiative')
  assert.equal(best('lock the table'), 'TV setup')
  assert.equal(best('move the table'), undefined)
})
test('only the separate Briar Bridge file supplies an example adventure', async () => {
  const examples = new URL('../examples/', import.meta.url)
  const files = (await readdir(examples)).filter(name => name.endsWith('.adventure.json'))
  assert.deepEqual(files, ['Briar-Bridge.adventure.json'])
  const empty = newCampaign()
  assert.equal(empty.phase, 'idle')
  assert.equal(activeScene(empty).art, 'dark')
  assert.equal(activeScene(empty).board.image, '')
  assert.equal(activeScene(empty).note, '')
  for (const list of [
    empty.notes,
    empty.actors,
    empty.encounters,
    empty.order,
    empty.entries,
    activeScene(empty).board.tokens,
  ])
    assert.deepEqual(list, [])
  const adventure = await readBackup(new Blob([await readFile(new URL(files[0], examples))]))
  assert.equal(adventure.scenes.length, 1)
  assert.equal(adventure.actors.filter(a => a.kind === 'Hero').length, 2)
  assert.equal(adventure.notes.length, 1)
  assert.equal(activeScene(adventure).board.tokens.length, 3)
  assert.equal(empty.actors.length, 0)
})
test('a fresh campaign is empty and separate from an imported layout', () => {
  const empty = newCampaign('Glass Harbor'),
    populated = testTable()
  assert.equal(empty.dock, false)
  assert.equal(populated.dock, false)
  assert.equal(activeSystem(empty).id, base.id)
  assert.equal(empty.actors.length, 0)
  assert.equal(empty.scenes.length, 1)
  assert.equal(populated.scenes.length, 5)
  assert.equal(populated.order.length, 5)
  assert.equal(populated.order[0], populated.active)
  assert.equal(activeScene(populated).art, gallery[0][1])
  assert.equal(new Set(populated.scenes.map(s => s.board.image)).size, 5)
  for (const s of populated.scenes) {
    assert.ok(s.note.length > 0)
    assert.ok(tracks.find(t => t.src === s.cue.track))
    assert.equal(s.board.tokens.length, new Set(s.board.tokens.map(t => t.id)).size)
    for (const t of s.board.tokens) {
      assert.ok(populated.order.includes(t.id))
      assert.ok(t.x >= 0 && t.x <= 1 && t.y >= 0 && t.y <= 1)
      const snapped = positionOnBoard(s.board, t)
      assert.ok(Math.hypot(t.x - snapped.x, t.y - snapped.y) < 1e-6)
    }
  }
  advance(empty, 1)
  assert.equal(empty.active, '')
  assert.notEqual(empty.id, populated.id)
})
test('turns wrap, move backwards, skip downed figures and keep a valid successor after removal', () => {
  const c = testTable()
  const [first, second, third, , last] = c.order
  advance(c, -1)
  assert.equal(c.active, last)
  assert.equal(c.round, 1)
  advance(c, 1)
  assert.equal(c.active, first)
  assert.equal(c.round, 2)
  advance(c, -1)
  assert.equal(c.active, last)
  assert.equal(c.round, 1)
  c.skipDown = true
  c.actors[0].hp = 0
  advance(c, 1)
  assert.equal(c.active, second)
  assert.equal(c.round, 2)
  c.actors[1].hp = 0
  advance(c, 1)
  assert.equal(c.active, third)
  removeInitiative(c, third)
  assert.equal(c.active, c.order[2])
  c.actors.forEach(a => (a.hp = 0))
  const frozen = structuredClone(c)
  advance(c, 1)
  assert.deepEqual(c, frozen)
  for (const k of c.order) removeInitiative(c, k)
  assert.equal(c.active, '')
})
test('default initiative sorts descending and Shadowdark groups the GM roll in clockwise order', () => {
  const c = testTable()
  rollInitiative(c)
  const scores = c.order.map(k => c.actors.find(a => a.id === k).initiative)
  assert.deepEqual(
    scores,
    [...scores].sort((a, b) => b - a),
  )
  const chief = makeActor('Captain', undefined, 20, 'Enemy')
  chief.bonus = 100
  c.actors.push(chief)
  c.order = c.actors.map(a => a.id)
  const [lyra, theron, goblin, brom, selene] = c.order
  c.system = shadow.id
  c.rules = [shadow]
  rollInitiative(c)
  assert.equal(c.actors[2].initiative, chief.initiative)
  assert.ok(chief.initiative > 100)
  assert.equal(c.active, goblin)
  assert.deepEqual(c.order, [goblin, chief.id, brom, selene, lyra, theron])
  assert.equal(c.round, 1)
})
test('5e and custom modules correctly calculate abilities, proficiency and roll styles', () => {
  const actor = makeActor('Ivy')
  actor.attributes.DEX = 17
  actor.attributes.WIS = 7
  actor.bonus = -1
  assert.equal(mod(actor, dnd, 'WIS'), -2)
  assert.equal(initBonus(actor, dnd), 2)
  assert.equal(initBonus(actor, base), -1)
  assert.deepEqual([1, 4, 5, 8, 9, 13, 17, 20].map(proficiency), [2, 2, 3, 3, 4, 5, 6, 6])
  assert.equal(formulaFor('d20', 'high', 3), '2d20kh1+3')
  assert.equal(formulaFor('1d20', 'low', -2), '2d20kl1-2')
  const custom = readRules({
    name: 'Wayfarer',
    attributes: ['Grace'],
    modifier: 'direct',
    dice: '2D6',
    initiative: 'Grace',
    conditions: ['Dazed'],
  })
  assert.equal(attribute(actor, custom, 'Grace'), 0)
  actor.attributes.Grace = -2
  assert.equal(initBonus(actor, custom), -3)
  assert.equal(formulaFor(custom.dice, 'high', -2), '2d6-2')
})
test('an hour-long light follows wall clock time and a paused torch stays paused', () => {
  const time = Date.now()
  const t = { duration: 3600, until: time + 3600000, remaining: 123 }
  assert.ok(torchLeft(t) >= 3599 && torchLeft(t) <= 3600)
  t.until = time - 5
  assert.equal(torchLeft(t), 0)
  t.until = 0
  assert.equal(torchLeft(t), 123)
})
test('death saves handle a natural 1, a natural 20 and healing at zero HP', () => {
  const a = makeActor('Orin')
  setHealth(a, -2)
  deathSave(a, 1)
  assert.equal(a.failures, 2)
  deathSave(a, 10)
  assert.equal(a.successes, 1)
  deathSave(a, 20)
  assert.deepEqual([a.hp, a.successes, a.failures], [1, 0, 0])
  setHealth(a, 0)
  deathSave(a, 7)
  setHealth(a, 1000)
  assert.equal(a.hp, a.max)
  assert.equal(a.failures, 0)
})
test('a player can spend only available resources and cannot repeat a lost Shadowdark spell', () => {
  const a = makeActor('Elra')
  a.slots[0] = 1
  a.luck = true
  const control = { character: a, rules: dnd }
  assert.equal(resourceRequest(control, { resource: 'slot', index: 1 }), undefined)
  assert.equal(resourceRequest(control, { resource: 'slot', index: 0 }).event.index, 0)
  assert.equal(resourceRequest(control, { resource: 'slot', index: 0 }), undefined)
  assert.equal(resourceRequest(control, { resource: 'death' }), undefined)
  assert.equal(resourceRequest(control, { resource: 'cast', index: 0 }), undefined)
  assert.ok(resourceRequest(control, { resource: 'luck' }))
  assert.equal(a.luck, false)
  assert.equal(resourceRequest(control, { resource: 'luck' }), undefined)
  a.casting = 'CHA'
  assert.equal(castingStat(a, 'shadow'), 'INT')
  assert.equal(castingStat(a, '5e'), 'CHA')
  assert.equal(spellFailed({ total: 12, critical: '' }, 2), false)
  assert.equal(spellFailed({ total: 16, critical: 'Natural 1' }, 2), true)
  a.spells = [{ name: 'Lantern', lost: false, tier: 3 }]
  const cast = { system: 'shadow', resource: 'cast', index: 0, spell: 'Lantern', roll: { total: 10 } }
  assert.equal(applyResource(a, '5e', cast), false)
  assert.ok(applyResource(a, 'shadow', cast))
  assert.equal(a.spells[0].lost, true)
  assert.equal(applyResource(a, 'shadow', cast), false)
})
test('square snapping and free movement stay on the image, even for large tokens', () => {
  const b = makeBoard()
  const pos = positionOnBoard(b, { x: 0, y: 0 })
  assert.deepEqual(pos, { x: 0.5 / 21, y: 0.5 / 14 })
  assert.deepEqual(positionOnBoard(b, { x: -0.2, y: 1.3 }, 2), { x: 1 / 21, y: 1 - 1 / 14 })
  assert.equal(fogCell(b, pos), '0,0')
  b.fog = ['0,0']
  assert.equal(fogged(b, pos), true)
  b.snap = false
  assert.deepEqual(positionOnBoard(b, { x: 0.3, y: 0.7 }), { x: 0.3, y: 0.7 })
  b.aspect = 6
  b.columns = 4
  assert.deepEqual(positionOnBoard(b, { x: 0.3, y: 0.7 }, 5), { x: 0.5, y: 0.5 })
})
test('grid calibration keeps old masks covered and compacts adjacent fog cells', () => {
  const b = makeBoard()
  b.fog = ['4,5', '4,6', '5,5', '3,5']
  const lines = fogRuns(b.fog, b.columns)
  assert.deepEqual(lines, [
    { x: 3, y: 5, length: 3 },
    { x: 4, y: 6, length: 1 },
  ])
  for (const next of [4, 15, 21, 22, 38, 80]) {
    const target = { ...b, columns: next, fog: remapFog(b, next) }
    for (const key of b.fog) {
      const [x, y] = key.split(',').map(Number)
      for (const dx of [0.001, 0.4, 0.999])
        for (const dy of [0.001, 0.4, 0.999]) {
          assert.ok(fogged(target, { x: (x + dx) / b.columns, y: ((y + dy) * b.aspect) / b.columns }))
        }
    }
    assert.deepEqual(remapFog({ ...b, fog: coveredGrid(b) }, next).sort(), coveredGrid(target).sort())
  }
  const tall = { aspect: 1 / 6, columns: 80 }
  assert.equal(fogRuns(coveredGrid(tall), 80).length, 480)
})
test('export and import preserve notes, cues, systems, maps and original actor IDs in a separate campaign', () => {
  const c = testTable()
  c.rules.push(dnd, shadow)
  c.system = shadow.id
  const original = JSON.stringify(c)
  const duplicate = parseCampaign(original)
  assert.notEqual(duplicate.id, c.id)
  assert.deepEqual({ ...duplicate, id: c.id }, c)
  duplicate.actors[0].hp = 0
  assert.equal(c.actors[0].hp, 20)
  const legacy = JSON.parse(original)
  delete legacy.dock
  delete legacy.autoCue
  delete legacy.display.minis
  delete legacy.display.tokenTimers
  legacy.display.torch = false
  const updated = parseCampaign(JSON.stringify(legacy))
  assert.equal(updated.display.minis, false)
  assert.equal(updated.display.tokenTimers, false)
  assert.equal(updated.dock, true)
  assert.equal(updated.autoCue, false)
})
test('invalid import data, remote URLs, broken references and unsafe rule definitions are rejected', () => {
  const c = testTable()
  for (const change of [
    o => (o.scenes[0].art = 'https://example.org/foreign.jpg'),
    o => (o.scenes[2].board.image = 'data:image/svg+xml,'),
    o => (o.display.image = 'https://example.org/other.png'),
    o => (o.mixer.track = 'https://example.org/track.mp3'),
    o => (o.rules = [{ name: 'Bad', id: '123', attributes: [], modifier: 'score', dice: '0d20' }]),
    o => o.scenes[1].board.tokens.push({ ...o.scenes[1].board.tokens[0] }),
    o => (o.scenes[0].board.columns = 50000),
    o => (o.scenes[0].board.fog = ['79,480']),
    o => (o.scenes[1].board.tokens[0].id = 'unknown'),
    o => (o.actors[1].hp = -4),
    o => (o.actors[1].spent[2] = 8),
    o => (o.display.zoom = 10000),
    o => (o.display.tokenTimers = 'false'),
    o => (o.scene = 'missing'),
    o => o.order.push(o.order[0]),
    o => (o.mixer.loops = { unknown: 0.5 }),
    o => (o.system = 'missing-module'),
    o => (o.version = 20),
    o => (o.macros = [{ name: 'example', formula: '3d6+' }]),
    o => (o.actors[1].id = o.actors[0].id),
  ]) {
    const copy = structuredClone(c)
    change(copy)
    assert.throws(() => parseCampaign(JSON.stringify(copy)), undefined, change.toString())
  }
  assert.throws(() => parseCampaign('{"__proto__":{"bad":true}}'))
  const accepted = readRules({
    name: 'Mariners',
    attributes: ['Grace'],
    dice: '2d6',
    modifier: 'direct',
    source: 'ignore',
    script: 'ignore',
    id: '5e',
  })
  assert.notEqual(accepted.id, '5e')
  assert.equal(accepted.script, undefined)
  for (const invalid of [
    { attributes: ['Grace', 'Grace'] },
    { attributes: ['__proto__'] },
    { initiative: 'Strength' },
    { dice: '2d6 + 200000' },
    { name: '  ' },
    { modifier: 'executable' },
  ])
    assert.throws(() => readRules({ ...accepted, ...invalid }))
})
test('all referenced art, covers and music ship locally and fit the lightweight download budget', async () => {
  const paths = new Set([
    ...portraits,
    ...gallery.map(entry => entry[1]),
    ...maps.map(entry => entry[1]),
    ...tracks.flatMap(t => [t.cover, t.src]),
  ])
  let size = 0
  for (const path of paths) {
    if (!path || path === 'paper') continue
    assert.match(path, /^(art|audio)\/[\w-]+\.(webp|mp3)$/)
    const data = await readFile(new URL('../public/' + path, import.meta.url))
    assert.ok(data.length > 1000)
    if (path.endsWith('.webp')) assert.equal(data.toString('ascii', 8, 12), 'WEBP')
    size += data.length
  }
  assert.ok(size < 10 * 1024 * 1024)
  assert.ok(tracks.reduce((n, t) => n + t.duration, 0) > 480)
})
test('prepared encounters survive backup and removed actors are pruned without rewinding game state', () => {
  const c = testTable()
  c.round = 3
  const first = c.active
  c.encounters = [encounterSnapshot(c, 'At the bridge')]
  const copy = parseCampaign(JSON.stringify(c))
  removeFromEncounters(copy, first)
  copy.order = []
  copy.active = ''
  copy.round = 1
  copy.actors[1].hp = 6
  copy.actors[1].hidden = true
  assert.ok(loadEncounter(copy, copy.encounters[0]))
  assert.equal(copy.order.length, 4)
  assert.equal(copy.active, copy.actors[1].id)
  assert.equal(copy.round, 3)
  assert.equal(copy.actors[1].hidden, true)
  assert.equal(copy.actors[1].hp, 6)
  copy.scene = copy.scenes[3].id
  const other = encounterSnapshot(copy, 'At the abbey', true)
  assert.equal(other.members.length, 4)
  assert.equal(other.round, 1)
  copy.encounters[0].members.push({ id: 'missing', score: 4 })
  assert.throws(() => parseCampaign(JSON.stringify(copy)))
})
test('streaming backups remain valid JSON, keep multi-byte filenames and reject incomplete records', async () => {
  const c = testTable()
  for (const n of [1, 2, 3]) {
    const id = String(n).repeat(28)
    c.files[id] = {
      id,
      audio: true,
      aspect: 1,
      duration: 12,
      name: 'Fjellnära · 森林\ntrack ' + n,
      src: 'data:audio/mpeg;base64,' + 'A'.repeat(65536 * n),
    }
  }
  const backup = campaignBackup(c)
  const json = await backup.text()
  assert.deepEqual(JSON.parse(json), c)
  for (const input of [backup, new Blob([JSON.stringify(c)])]) {
    const copy = await readBackup(input)
    assert.notEqual(copy.id, c.id)
    assert.deepEqual({ ...copy, id: c.id }, c)
  }
  await assert.rejects(readBackup(new Blob([json.slice(0, -8)])))
  await assert.rejects(readBackup(new Blob([json.replace('2'.repeat(28), '1'.repeat(28))])))
  await assert.rejects(readBackup(new Blob([json.replace('data:audio/mpeg', 'data:text/html')])))
})

test('a one-inch grid uses screen pixels, including portrait orientations, and the ruler corrects panel size', () => {
  const table = tableDefaults()
  const d = {
    width: 1920,
    height: 1080,
    viewportWidth: 1024,
    viewportHeight: 640,
    guidePx: 150,
    full: false,
  }
  assert.equal(physicalCell(table, d), 0)
  table.actualSize = true
  const cell = physicalCell(table, d)
  assert.ok(Math.abs(cell - 40.053) < 0.003)
  assert.equal(physicalCell(table, { ...d, width: d.height, height: d.width }), cell)
  assert.equal(physicalCell(table, { ...d, width: d.width * 2, height: d.height * 2 }), cell * 2)
  assert.equal(physicalCell(table, { ...d, viewportWidth: 719 }), cell)
  table.diagonal = calibratedDiagonal(d, 76.2)
  assert.ok(Math.abs(physicalCell(table, d) - 50) < 0.001)
  table.cellMM = 50.8
  assert.ok(Math.abs(physicalCell(table, d) - 100) < 0.001)
  assert.ok(Number.isNaN(calibratedDiagonal({ ...d, guidePx: 0 }, 50)))
})
test('table areas keep seat order and reserve only occupied edges', () => {
  const ids = Array.from({ length: 24 }, (_, i) => String(i))
  for (let n = 0; n <= 24; n++)
    for (const layout of ['One side', 'Around', 'Across']) {
      const zones = seats(ids.slice(0, n), layout)
      assert.deepEqual(
        zones.map(s => s.id),
        ids.slice(0, Math.min(n, 16)),
      )
      assert.equal(new Set(zones.map(s => s.x + ',' + s.y)).size, zones.length)
      for (const z of zones) {
        assert.ok(z.x >= 0 && z.x <= 1 && z.y >= 0 && z.y <= 1)
        assert.deepEqual(rotateZone(z, 360), z)
        const edge = edgeZone(z)
        assert.ok(edge.x === 0 || edge.y === 0 || edge.x === 1 || edge.y === 1)
      }
    }
  const t = { ...tableDefaults(), reserve: true, areas: true, zones: seats(ids.slice(0, 4), 'Around') }
  assert.deepEqual(occupiedEdges(t), { top: true, bottom: true, left: true, right: true })
  t.zones = seats(ids.slice(0, 2), 'One side')
  assert.deepEqual(occupiedEdges(t), { top: false, bottom: true, left: false, right: false })
})
test('a paused crawl survives encounter changes, deletion and a backup round trip', async () => {
  const c = testTable()
  c.rules = [shadow]
  switchRules(c, 'shadow')
  assert.equal(phase(c), 'crawl')
  assert.equal(c.order.length, 4)
  advance(c, 1)
  c.round = 42
  const snapshot = encounterSnapshot(c, 'Crawl')
  const dead = c.order.at(-1)
  startCombat(
    c,
    c.actors.map(a => a.id),
  )
  rollInitiative(c)
  assert.equal(c.crawl.round, 42)
  assert.equal(c.active, c.order[0])
  const member = c.actors.find(a => a.id === snapshot.active)
  member.hp = 1
  member.conditions.push('Prone')
  removeInitiative(c, dead)
  removeFromEncounters(c, dead)
  c.actors = c.actors.filter(a => a.id !== dead)
  for (const s of c.scenes) s.board.tokens = s.board.tokens.filter(t => t.id !== dead)
  const loaded = await readBackup(campaignBackup(c))
  endCombat(loaded)
  const hero = loaded.actors.find(a => a.id === member.id)
  assert.equal(hero.hp, 1)
  assert.deepEqual(hero.conditions, ['Prone'])
  assert.equal(phase(loaded), 'crawl')
  assert.equal(loaded.round, 42)
  assert.equal(loaded.active, snapshot.active)
  assert.deepEqual(
    loaded.order,
    snapshot.members.slice(0, -1).map(m => m.id),
  )
  switchRules(loaded, 'free')
  assert.equal(phase(loaded), 'idle')
  assert.equal(activeTurn(loaded), '')
  advance(loaded, 1)
  assert.equal(loaded.active, '')
})
test('file library folders reject cycles and deleting a folder keeps child assets', async () => {
  const c = testTable()
  const root = saveFolder(c, '', 'Winter Court', '')
  const child = saveFolder(c, '', 'Secrets', root)
  const grandchild = saveFolder(c, '', 'Magic', child)
  assert.throws(() => saveFolder(c, root, 'Winter Court', grandchild))
  assert.throws(() => saveFolder(c, '', 'winter court', ''))
  const key = await importAsset(c, new File(['Open the gate.'], 'Warrant.md'), child)
  label(c, key, { star: true, tags: ['clues'] })
  assert.equal(fileFolder(c, grandchild), 'Winter Court / Secrets / Magic')
  const copy = await readBackup(campaignBackup(c))
  removeFolder(copy, child)
  assert.equal(fileFolder(copy, grandchild), 'Winter Court / Magic')
  assert.deepEqual(labels(copy, key), { folder: root, star: true, tags: ['clues'] })
  assert.equal(copy.notes[0].title, 'Warrant')
  assert.equal(copy.notes[0].body, 'Open the gate.')
  c.folders[0].parent = grandchild
  assert.throws(() => parseCampaign(JSON.stringify(c)), /folder/)
})
test('sheet transfers have fresh IDs, keep private notes local and validate attached media', () => {
  const c = testTable()
  const a = c.actors[0]
  const k = 'c'.repeat(28)
  c.files[k] = {
    id: k,
    name: 'Spoiler artwork',
    audio: false,
    aspect: 1,
    duration: 0,
    src: 'data:image/png;base64,AAAA',
  }
  a.portrait = k
  a.notes = 'Private goals'
  a.hidden = true
  a.initiative = 28
  const shared = sheetBackup(c, a, true)
  assert.doesNotMatch(shared, /Private goals|Spoiler artwork/)
  const player = parseSheet(shared)
  assert.equal(player.sheet.notes, '')
  assert.equal(player.sheet.hidden, false)
  assert.equal(player.sheet.initiative, 0)
  assert.equal(player.portrait.src, c.files[k].src)
  const sheet = sheetBackup(c, a)
  const restored = parseSheet(sheet)
  assert.notEqual(restored.sheet.id, a.id)
  assert.notEqual(restored.portrait.id, k)
  assert.equal(restored.portrait.id, restored.sheet.portrait)
  assert.equal(restored.sheet.notes, 'Private goals')
  assert.equal(removeMedia(c, k), false)
  a.portrait = portraits[0]
  assert.equal(removeMedia(c, k), true)
  const data = JSON.parse(sheet)
  data.portrait.src = 'https://example.org/image.png'
  assert.throws(() => parseSheet(JSON.stringify(data)), /media/)
  assert.throws(() => parseSheet('{"__proto__": {}}'))
  assert.throws(() => parseSheet(JSON.stringify(c)))
})
test('older saves still load and unsafe calibration, folders and animation settings are refused', () => {
  const c = testTable()
  delete c.phase
  delete c.scenes[0].board.gridOpacity
  const old = parseCampaign(JSON.stringify(c))
  assert.equal(phase(old), 'combat')
  old.display.table = { ...tableDefaults(), areas: true, zones: seats(old.order.slice(0, 2), 'Across') }
  old.scenes[0].board.flicker = { enabled: true, intensity: 28, speed: 100 }
  const roundTrip = () => parseCampaign(JSON.stringify(old))
  assert.equal(roundTrip().display.table.zones.length, 2)
  old.display.table.diagonal = 0
  assert.throws(roundTrip, /display/)
  old.display.table.diagonal = 42
  old.scenes[0].board.flicker.speed = -2
  assert.throws(roundTrip, /map/)
  old.scenes[0].board.flicker.speed = 70
  old.scenes[0].board.gridOpacity = 105
  assert.throws(roundTrip, /map/)
  old.scenes[0].board.gridOpacity = 0
  old.scenes[0].tvCenter = { x: -1, y: 0 }
  assert.throws(roundTrip, /scene/)
  old.scenes[0].tvCenter = { x: 0.95, y: 0.25 }
  assert.deepEqual(roundTrip().scenes[0].tvCenter, old.scenes[0].tvCenter)
  old.catalog = { 'sheet:a': { folder: 'missing' } }
  assert.throws(roundTrip, /library/)
})

test('prop centers snap to cells including short edges, and respect both manual fog and sight', () => {
  const b = { ...makeBoard('', 1.5), columns: 21, snap: true }
  const p = assetPosition(b, { x: 0.35, y: 0.4 }, false)
  assert.deepEqual(p, { x: 7.5 / 21, y: 5.5 / 14 })
  assert.deepEqual(assetPosition(b, { x: 0.35, y: 0.4 }, true), { x: 0.35, y: 0.4 })
  b.columns = 20
  assert.equal(assetPosition(b, { x: 1, y: 1 }, false).y, (13 + 20 / 1.5) / (40 / 1.5))
  assert.equal(fogCell(b, { x: 1, y: 1 }), '19,13')
  b.fog = ['19,13', '7,5']
  b.assets = [
    { ...makeAsset('prop:0', 'Covered chest', 1), x: 1, y: 1 },
    { ...makeAsset('prop:1', 'In fog', 1), ...p },
    { ...makeAsset('prop:2', 'In darkness', 1), x: 0.18 },
    makeAsset('prop:3', 'GM screen', 2, 1, true),
    makeAsset('prop:4', 'Visible fire', 3),
  ]
  assert.deepEqual(
    permittedAssets(b, { canSee: a => a.x >= 0.2 }).map(a => a.name),
    ['Visible fire'],
  )
})
test('hidden map objects survive a backup, protect uploaded files and reject invalid object data', async () => {
  const c = testTable()
  const b = activeScene(c).board
  const k = 'a'.repeat(28)
  c.files[k] = {
    id: k,
    name: 'Treasure map',
    audio: false,
    aspect: 2,
    duration: 0,
    src: 'data:image/png;base64,AAAA',
  }
  b.assets = [
    makeAsset(k, 'Secret path', 3, 2, true),
    { ...makeAsset('prop:10', 'Trap', 1), locked: true, flip: true, angle: 180, opacity: 42 },
  ]
  b.tokens[0].hidden = true
  assert.equal(removeMedia(c, k), false)
  const copy = await readBackup(campaignBackup(c))
  assert.deepEqual(activeScene(copy).board.assets, b.assets)
  assert.equal(activeScene(copy).board.tokens[0].hidden, true)
  for (const patch of [
    { src: 'prop:12' },
    { src: 'https://example.org/path' },
    { hidden: 'false' },
    { locked: 0 },
    { angle: 360 },
    { width: 81 },
    { opacity: 0 },
    { id: b.assets[1].id },
  ]) {
    const changed = structuredClone(c)
    Object.assign(activeScene(changed).board.assets[0], patch)
    assert.throws(() => parseCampaign(JSON.stringify(changed)), /map/)
  }
  activeScene(copy).board.tokens[0].hidden = 'yes'
  assert.throws(() => parseCampaign(JSON.stringify(copy)), /map/)
  b.assets = Array.from({ length: assetLimit + 1 }, () => makeAsset('prop:2', 'Barrel', 1))
  assert.throws(() => parseCampaign(JSON.stringify(c)), /map/)
  assert.equal(removeMedia(c, k), true)
})

test('camera coordinates match projection scale, rotation, margins and an actual-size grid', () => {
  const monitor = { width: 1600, height: 1200, boardWidth: 1024, boardHeight: 512 }
  const b = { aspect: 2, columns: 32 }
  const d = { zoom: 200, offset: { x: 25, y: -25 } }
  assert.deepEqual(viewportOnMap(b, d, null), { x: 0.5, y: 0.5, w: 0, h: 0 })
  assert.deepEqual(viewportOnMap(b, d, monitor), { x: 0.375, y: 0.625, w: 0.5, h: 0.5 })
  d.rotate = true
  assert.deepEqual(viewportOnMap(b, d, monitor), { x: 0.625, y: 0.375, w: 0.5, h: 0.5 })
  d.table = { ...tableDefaults(), actualSize: true, diagonal: 62.5 }
  assert.deepEqual(viewportOnMap(b, d, monitor), { x: 0.75, y: 0.25, w: 1, h: 1 })
  const start = { x: 0.5, y: 0.5 }
  assert.deepEqual(dragCenter(start, 128, -64, 1024, 512), { x: 0.375, y: 0.625 })
  assert.deepEqual(dragCenter(start, 128, -64, 1024, 512, true), { x: 0.625, y: 0.375 })
  assert.deepEqual(dragCenter(start, -3000, 2100, 1024, 512), { x: 1, y: 0 })
})
test('the movement pause and display drag lock are independent campaign settings', () => {
  const c = testTable()
  const restore = () => parseCampaign(JSON.stringify(c))
  assert.ok(!restore().movementPaused && !restore().display.lockPan)
  c.movementPaused = true
  c.display.lockPan = false
  assert.equal(restore().movementPaused, true)
  assert.equal(restore().display.lockPan, false)
  c.movementPaused = 0
  assert.throws(restore)
  c.movementPaused = false
  c.display.lockPan = 'false'
  assert.throws(restore)
})

test('a reversed 3 by 3 trace aligns grid lines, props, token bases and partial edge cells without changing TV inches', () => {
  const a = { x: 20 / 1030, y: 17 / 705 },
    z = { x: 170 / 1030, y: 167 / 705 }
  const grid = traceGrid(1030 / 705, z, a)
  assert.deepEqual(grid, traceGrid(1030 / 705, a, z))
  assert.equal(traceGrid(2, a, a), null)
  assert.equal(traceGrid(2, a, { x: 0.9, y: 0.15 }), null)
  const b = { ...makeBoard(), ...grid }
  const near = (n, v) => assert.ok(Math.abs(n - v) < 1e-8, n + ' vs ' + v)
  near(b.columns, 20.6)
  near(b.gridOrigin.x, 0.4)
  near(b.gridOrigin.y, 0.34)
  const sample = { x: 49 / 1030, y: 39 / 705 }
  for (const p of [assetPosition(b, sample, false), positionOnBoard(b, sample)]) {
    near(p.x, 45 / 1030)
    near(p.y, 42 / 705)
  }
  const large = positionOnBoard(b, { x: 69 / 1030, y: 69 / 705 }, 2)
  near(large.x, 70 / 1030)
  near(large.y, 67 / 705)
  const corner = wallPoint(b, { x: 68 / 1030, y: 69 / 705 }, true)
  near(corner.x, 70 / 1030)
  near(corner.y, 67 / 705)
  assert.equal(fogCell(b, sample), '1,1')
  assert.equal(fogCell(b, { x: 0, y: 0 }), '0,0')
  assert.equal(fogCell(b, { x: 1, y: 1 }), '21,14')
  assert.equal(coveredGrid(b).length, 22 * 15)
  const run = fogRuns(['0,0', '1,0'], b)[0]
  near(run.x, -0.6)
  near(run.y, -0.66)
  assert.equal(run.length, 2)
  const display = { width: 1920, height: 1080, boardWidth: 1920, boardHeight: 1080 }
  const table = { ...tableDefaults(), actualSize: true }
  const view = viewportOnMap(b, { table, offset: { x: 0, y: 0 } }, display)
  near(display.width / view.w / b.columns, physicalCell(table, display))
})

test('tracing an outer line at the supported limits avoids a phantom sliver of fog', () => {
  for (const columns of [4, 80]) {
    const traced = traceGrid(1, { x: 1, y: 1 }, { x: 1 - 3 / columns, y: 1 - 3 / columns })
    assert.equal(traced.columns, columns)
    assert.deepEqual(gridBounds(traced), { x: 0, y: 0, cols: columns, rows: columns })
  }
  const grid = alignedGrid(1020, 1020 / 717, 50, { x: 20, y: 17 })
  assert.equal(gridBounds(grid).cols, 21)
  assert.equal(gridBounds(grid).rows, 15)
  assert.equal(fogCell(grid, { x: 1, y: 1 }), '20,14')
})

test('moving a grid never reveals a painted region, including corners and fractional rows', () => {
  const grids = [
    { aspect: 1.5, columns: 21 },
    { aspect: 1.5, columns: 80 },
    alignedGrid(1000, 1.5, 43, { x: 38, y: 14 }),
    alignedGrid(1000, 1.5, 96.7, { x: -10, y: 0 }),
  ]
  for (const before of grids)
    for (const after of grids) {
      const full = coveredGrid(before)
      const from = { ...before, fog: full.filter((_, i) => i % 3 === 0) }
      const b = { ...after, fog: remapFog(from, after) }
      const shifted = gridBounds(before)
      const mask = new Set(b.fog)
      for (const cell of from.fog) {
        const [i, j] = cell.split(',').map(Number)
        for (const dx of [0.00001, 0.5, 0.99999])
          for (const dy of [0.00001, 0.5, 0.99999]) {
            const p = {
              x: (shifted.x + i + dx) / before.columns,
              y: ((shifted.y + j + dy) * before.aspect) / before.columns,
            }
            if (p.x >= 0 && p.y >= 0 && p.x < 1 && p.y < 1) assert.ok(mask.has(fogCell(b, p)))
          }
      }
      assert.deepEqual(remapFog({ ...before, fog: full }, after).sort(), coveredGrid(after).sort())
    }
})

test('the party marker shares live sight and light without changing anyone’s position or private trail', () => {
  const c = testTable('Digital Table')
  const b = activeScene(c).board
  const [hero, ally, enemy] = b.tokens
  const p = { x: 17.5 / 21, y: 4.5 / 14 }
  b.walls = [{ kind: 'wall', a: { x: 12 / 21, y: 0 }, b: { x: 12 / 21, y: 1 } }]
  b.tracking = 'party'
  b.partyMarker = p
  b.vision = 'dark'
  hero.flame = {
    lit: true,
    range: 30,
    bright: 15,
    color: '#ccaa88',
    timer: { duration: 300, remaining: 300, until: Date.now() + 300000 },
  }
  hero.explored = 'private'
  ally.hidden = true
  ally.flame = { lit: true, range: 999, bright: 123, color: '#ffffff' }
  const tokens = structuredClone(b.tokens)
  const shared = partySight(b, c.actors)
  assert.equal(shared.observers.length, 1)
  assert.equal(shared.observers[0].explored, undefined)
  assert.equal(shared.lamps.length, 1)
  assert.equal(shared.lamps[0].x, p.x)
  assert.equal(shared.lamps[0].flame.timer.until, hero.flame.timer.until)
  assert.ok(shared.visible.has(enemy.id))
  assert.equal(shared.canSee(hero), false)
  assert.equal(visibility(b, c.actors).visible.has(enemy.id), false)
  assert.deepEqual(b.tokens, tokens)
  c.display.minis = true
  const pieces = placementPieces(c)
  assert.equal(pieces.length, 2)
  assert.equal(pieces[0].x, p.x)
  assert.equal(pieces[1].id, enemy.id)
  enemy.hidden = true
  const safe = placementGuides({ step: 'place', pieces }, partySight(b, c.actors).visible, true)
  assert.deepEqual(safe, [{ number: 1, size: 1, x: p.x, y: p.y }])
  b.fog = [fogCell(b, p)]
  assert.equal(partySight(b, c.actors).lamps.length, 0)
  assert.equal(placementPieces(c).length, 0)
})

test('alignment, table lock and the party marker survive backups while invalid settings are rejected', () => {
  const c = testTable('Grid')
  const b = activeScene(c).board
  Object.assign(b, alignedGrid(1057, 1.5, 50, { x: 18, y: 37 }))
  b.fog = coveredGrid(b)
  b.tracking = 'party'
  b.partyMarker = { x: 0.5, y: 0.4 }
  c.display.minis = true
  c.display.table = {
    ...tableDefaults(),
    cards: { ...cardDefaults, layout: 'exploration', resources: true, hp: false },
  }
  lockTable(c)
  const copy = parseCampaign(JSON.stringify(c))
  assert.deepEqual(copy.display.table, c.display.table)
  assert.deepEqual(copy.display.tableLock, c.display.tableLock)
  assert.deepEqual(activeScene(copy).board, b)
  for (const bad of [
    b => (b.gridOrigin.x = 1),
    b => delete b.gridOrigin,
    b => (b.gridOrigin.y = -0.2),
    b => (b.tracking = 'unknown'),
    b => (b.partyMarker.explored = 'abc'),
    b => (b.partyMarker.y = 1.01),
    b => b.fog.push('99,0'),
    (_, c) => (c.display.tableLock.edges.top = 'yes'),
    (_, c) => (c.display.tableLock.cardScale = 1000),
    (_, c) => (c.display.table.cards.layout = 'bad'),
    (_, c) => (c.display.table.cards.next = 1),
  ]) {
    const invalid = structuredClone(c)
    bad(activeScene(invalid).board, invalid)
    assert.throws(() => parseCampaign(JSON.stringify(invalid)))
  }
})

test('seat cards disclose only opted-in resources and find the next eligible public turn', () => {
  const c = testTable('Seats')
  const [first, second, third] = c.actors.filter(a => a.kind === 'Hero')
  const monster = c.actors.find(a => a.kind === 'Enemy')
  assert.equal(cardDefaults.resources, false)
  assert.equal(cardResource('5e', { ...first, slots: [4, 2, 1], spent: [2, 1, 0] }), '4/7 slots')
  assert.equal(cardResource('5e', { ...first, slots: [0], spent: [0] }), undefined)
  assert.equal(cardResource('shadow', { ...first, luck: true }), 'Luck ready')
  assert.equal(cardResource('custom', first), undefined)
  startCombat(c, [first.id, monster.id, second.id, third.id])
  c.display.initiative = true
  c.display.enemyOrder = false
  const order = publicOrder(c, c.actors)
  assert.equal(nextSeat(c, order), second.id)
  second.hp = 0
  c.skipDown = true
  assert.equal(nextSeat(c, order), third.id)
  c.active = third.id
  assert.equal(nextSeat(c, order), first.id)
  c.active = monster.id
  assert.equal(nextSeat(c, order), '')
  c.display.initiative = false
  assert.equal(nextSeat(c, publicOrder(c, c.actors)), '')
})

test('handouts tile on landscape and portrait screens without overlap and respect explicit rows and stacks', () => {
  for (const aspect of [16 / 9, 9 / 16, 1, 3, 0.25]) {
    for (let count = 1; count <= maxHandouts; count++) {
      for (const mode of ['auto', 'row', 'stack']) {
        const boxes = handoutBoxes(count, { mode }, aspect)
        assert.equal(boxes.length, count)
        assert.deepEqual(readLayout({ mode: 'custom', boxes }, count)?.boxes, boxes)
        for (const [i, b] of boxes.entries()) {
          assert.equal(b.z, i)
          if (mode === 'row') assert.equal(b.y, boxes[0].y)
          if (mode === 'stack') assert.equal(b.x, boxes[0].x)
          for (const a of boxes.slice(0, i)) assert.ok(a.x + a.w <= b.x || a.y + a.h <= b.y)
        }
        if (mode === 'auto' && count === 2) {
          assert.equal(boxes[0].y === boxes[1].y, aspect >= 1)
          assert.equal(boxes[0].x === boxes[1].x, aspect < 1)
        }
      }
    }
  }
})
test('manual handout edits stay on screen, bring the moved item forward and preserve other handouts', () => {
  let layout = adjustHandout(handoutBoxes(2, autoLayout, 16 / 9), 0, true, -1, -1)
  assert.equal(layout.boxes[0].w, minHandoutSide)
  assert.equal(layout.boxes[0].z, 1)
  assert.equal(layout.boxes[1].z, 0)
  layout = adjustHandout(layout.boxes, 0, false, 10, 10)
  assert.equal(layout.boxes[0].x, 1 - minHandoutSide)
  layout = adjustHandout(layout.boxes, 0, true, 10, 10)
  assert.deepEqual(readLayout(layout, 2), layout)
  assert.deepEqual(handoutBoxes(2, layout, 0.5), layout.boxes)
  const more = addToLayout(layout)
  assert.deepEqual(more.boxes.slice(0, 2), layout.boxes)
  assert.equal(more.boxes[2].z, 2)
  assert.deepEqual(removeFromLayout(more, 2), layout)
  const fewer = removeFromLayout(more, 1)
  assert.deepEqual(
    fewer.boxes.map(b => b.z),
    [0, 1],
  )
  assert.equal(removeFromLayout(removeFromLayout(fewer, 0), 0).mode, 'auto')
  assert.equal(readLayout(layout, 1), null)
  for (const bad of [{ w: NaN }, { h: Infinity }, { x: -1 }, { w: 0 }, { x: 1 }, { z: 0 }, { z: 0.5 }])
    assert.equal(
      readLayout({ mode: 'custom', boxes: [{ ...layout.boxes[0], ...bad }, layout.boxes[1]] }, 2),
      null,
    )
})
test('handout sets round-trip through backups, protect shared uploads and reject broken geometry or content', async () => {
  const c = testTable()
  const key = 'e'.repeat(28)
  c.files[key] = {
    id: key,
    name: 'Private name',
    audio: false,
    aspect: 1,
    duration: 0,
    src: 'data:image/png;base64,AAAA',
  }
  const items = [
    { image: '', caption: 'Note', body: 'Meet me here' },
    { image: key, caption: 'A map', body: '' },
  ]
  const layout = adjustHandout(handoutBoxes(2, autoLayout, 16 / 9), 1, true, -0.1, -0.2)
  storeHandouts(
    c.display,
    items.map(it => ({ ...it, key: 'secret' })),
    layout,
  )
  assert.deepEqual(displayedItems(c.display), items)
  assert.equal(removeMedia(c, key), false)
  c.display.handouts.others[0].gmOnly = 'Unshared notes'
  c.display.handouts.layout = structuredClone(layout)
  c.display.handouts.layout.boxes[0].title = 'Hidden title'
  const backup = await readBackup(campaignBackup(c))
  assert.deepEqual(backup.display.handouts, { others: [items[1]], layout })
  for (const change of [
    s => s.others.push(...Array(maxHandouts).fill(items[0])),
    s => (s.others[0].image = 'https://example.invalid/image.webp'),
    s => (s.others[0].body = 'X'.repeat(50001)),
    s => (s.others[0] = { image: '', body: '', caption: 'Title only' }),
    s => (s.layout.boxes[0].x = 1),
    s => s.layout.boxes.pop(),
    s => (s.layout.mode = 'unknown'),
  ]) {
    const copy = structuredClone(backup)
    change(copy.display.handouts)
    assert.throws(() => parseCampaign(JSON.stringify(copy)), /handout/)
  }
  storeHandouts(c.display, items.slice(0, 1))
  assert.equal(c.display.handouts, undefined)
  assert.deepEqual(displayedItems(c.display), items.slice(0, 1))
  assert.equal(removeMedia(c, key), true)
  storeHandouts(c.display, [])
  assert.deepEqual(displayedItems(c.display), [])
})
