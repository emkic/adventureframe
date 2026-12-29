import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { movementBlocked, crosses, blocksSight } from '../server/geometry.mjs'

const { outputFiles } = await build({
  stdin: {
    contents:
      "export * from './src/model'; export * from './src/storage'; export * from './src/vision'; export * from './src/vault'",
    resolveDir: fileURLToPath(new URL('../', import.meta.url)),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
})
const {
  makeBoard,
  partySight,
  mapLightLimit,
  visibility,
  buildWalls,
  draftWalls,
  opening,
  openingSpan,
  tokenStart,
  clearsBarriers,
  wallPoint,
  hitWall,
  torchPreset,
  setBurning,
  expireTorches,
  torchlitVault,
  newCampaign,
  parseCampaign,
  readBackup,
  campaignBackup,
  visionKey,
  fogCell,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

const p = (x, y) => ({ x: x / 20, y: y / 10 })
const edge = (x1, y1, x2, y2, kind = 'wall') => ({ a: p(x1, y1), b: p(x2, y2), kind })
const token = (id, x, y, size = 1) => ({ id, ...p(x, y), size })
function sample() {
  const b = { ...makeBoard('', 2), columns: 20, vision: 'day', walls: [edge(10, 1, 10, 9)] }
  b.tokens = [token('a', 8.5, 5.5), token('b', 5.5, 4.5), token('c', 13.5, 5.5)]
  const actors = b.tokens.map(({ id }) => ({ id, kind: id === 'c' ? 'Enemy' : 'Hero', hidden: false }))
  return { b, actors }
}
test('continuous movement checks stop crossings in either direction, corner cuts and oversize tokens', () => {
  const { b } = sample()
  const wall = b.walls[0]
  for (const from of [p(7, 7), p(7, 4), p(2, 1)])
    for (const end of [p(14, 4), p(16, 6), p(17, 8)]) {
      assert.ok(crosses(from, end, wall.a, wall.b))
      assert.ok(crosses(end, from, wall.b, wall.a))
      assert.ok(movementBlocked(b, { ...from, size: 1 }, end))
      assert.ok(movementBlocked(b, { ...end, size: 1 }, from))
    }
  assert.ok(!movementBlocked(b, token('a', 9.5, 2), p(9.5, 8)))
  assert.ok(!movementBlocked(b, token('a', 9, 5, 2), p(9, 2)))
  assert.ok(movementBlocked(b, token('a', 7, 5), p(9.7, 6)))
  assert.ok(!movementBlocked(b, token('a', 9.8, 5), p(9, 6)))
  assert.ok(movementBlocked(b, token('a', 9.8, 5), p(10.5, 6)))
  assert.ok(movementBlocked(b, token('a', 2, 0.7), p(15, 0.7)))
  assert.ok(!movementBlocked(b, token('a', 2, 0.5), p(15, 0.5)))
  const door = opening(b, wall, p(10, 5.5), 'door')
  b.walls = buildWalls(b, [door])
  assert.equal(b.walls.length, 3)
  assert.ok(movementBlocked(b, b.tokens[0], b.tokens[2]))
  door.open = true
  assert.ok(!movementBlocked(b, b.tokens[0], b.tokens[2]))
  assert.ok(movementBlocked(b, { ...b.tokens[0], size: 2 }, b.tokens[2]))
  assert.ok(movementBlocked(b, token('a', 7, 5.5), p(13, 6.3)))
})
test('drawing a room, overlaying a portal and retracing an edge does not leave an invisible duplicate', () => {
  const { b } = sample()
  b.walls = []
  const room = draftWalls(b, wallPoint(b, p(2.1, 1.7), true), wallPoint(b, p(8.2, 8.1), true), 'room')
  assert.equal(room.length, 4)
  b.walls = buildWalls(b, room)
  const side = hitWall(b, p(8.1, 5.3))
  assert.deepEqual(side.a, p(8, 2))
  const window = opening(b, side, p(8.1, 5.3), 'window')
  assert.deepEqual(window.a, p(8, 5))
  assert.ok(!blocksSight(window))
  b.walls = buildWalls(b, [window])
  assert.equal(b.walls.length, 6)
  b.walls = buildWalls(b, [edge(8, 8, 8, 2, 'door')])
  assert.equal(b.walls.length, 4)
  b.walls.at(-1).open = true
  assert.ok(!movementBlocked(b, token('a', 6, 5.5), p(13, 5.5)))
  assert.ok(movementBlocked(b, token('a', 6, 5.5), p(9, 1)))
  assert.equal(draftWalls(b, p(3, 3), p(3, 3), 'wall').length, 0)
  assert.equal(draftWalls(b, p(3, 3), p(3, 5), 'room').length, 0)
  assert.deepEqual(wallPoint(b, p(3.1, 2.3), false), p(3.1, 2.3))
})
test('visibility requires both light and sight around corners, with distinct day, darkvision and individual views', () => {
  const { b, actors } = sample()
  const [a, ally, c] = b.tokens
  assert.deepEqual([...visibility(b, actors).visible], ['a', 'b'])
  b.walls[0].kind = 'window'
  assert.equal(visibility(b, actors).visible.size, 3)
  assert.ok(movementBlocked(b, a, c))
  b.vision = 'dark'
  assert.equal(visibility(b, actors).visible.size, 2)
  a.darkvision = 24.99
  assert.ok(!visibility(b, actors).visible.has('c'))
  a.darkvision = 25
  assert.ok(visibility(b, actors).visible.has('c'))
  assert.ok(!visibility(b, actors, 'b').visible.has('c'))
  a.darkvision = 0
  a.flame = { ...torchPreset('5e', 5), range: 25 }
  assert.ok(visibility(b, actors, 'b').visible.has('c'))
  assert.ok(!visibility(b, actors, '#').visible.size)
  b.walls[0].kind = 'wall'
  assert.ok(!visibility(b, actors).visible.has('c'))
  Object.assign(ally, p(11, 5.5))
  assert.ok(!visibility(b, actors).visible.has('c'), 'an observer on the far side cannot bend the light')
  c.flame = torchPreset('5e', 5)
  assert.ok(visibility(b, actors).visible.has('c'))
  assert.ok(!visibility(b, actors, 'a').visible.has('c'))
  ally.sight = false
  assert.ok(!visibility(b, actors).visible.has('c'))
  actors[2].hidden = true
  assert.equal(visibility(b, actors).lamps.length, 1)
  b.fog = [fogCell(b, a)]
  assert.equal(visibility(b, actors).lamps.length, 0)
  assert.equal(visibility(b, actors).visible.size, 0)
  b.vision = 'off'
  assert.deepEqual([...visibility(b, actors).visible], ['b'])
})
test('torch distances use square units in either axis, including non-square maps and different scales', () => {
  const { b, actors } = sample()
  b.walls = []
  b.vision = 'dark'
  b.scale = 2.5
  b.tokens[0].flame = { ...torchPreset('5e', b.scale), range: 10 }
  const sight = visibility(b, actors)
  assert.ok(sight.canSee(p(12.5, 5.5)))
  assert.ok(sight.canSee(p(8.5, 9.5)))
  assert.ok(!sight.canSee(p(12.6, 5.5)))
  assert.ok(!sight.canSee(p(8.5, 9.6)))
  assert.ok(!sight.canSee(p(11.5, 8.5)))
  const key = visionKey(b, sight)
  b.tokens[0].flame.color = '#abcd12'
  assert.notEqual(visionKey(b, sight), key)
})
test('torch clocks keep real time across scenes, extinguish and refill independently, and do not change untimed light', () => {
  const { b } = sample()
  const now = Date.now()
  const [first, second, third] = b.tokens
  const other = { ...b, tokens: [third] }
  b.tokens = [first, second]
  first.flame = torchPreset('shadow', 5)
  second.flame = torchPreset('5e', 5)
  third.flame = torchPreset('shadow', 5)
  assert.equal(first.flame.timer.duration, 3600)
  assert.equal(first.flame.range, 30)
  assert.equal(second.flame.bright, 20)
  assert.equal(second.flame.range, 40)
  for (const { flame } of [first, second, third]) setBurning(flame, true, now)
  setBurning(first.flame, false, now + 600000)
  assert.equal(first.flame.timer.remaining, 3000)
  setBurning(first.flame, true, now + 1000000)
  assert.deepEqual(expireTorches([b, other], now + 3600000), ['c'])
  assert.equal(first.flame.lit, true)
  assert.equal(second.flame.lit, true)
  assert.equal(third.flame.lit, false)
  assert.deepEqual(expireTorches([b, other], now + 9000000), ['a'])
  assert.deepEqual(expireTorches([b, other], now + 9500000), [])
  setBurning(first.flame, true, now + 9600000)
  assert.equal(first.flame.timer.remaining, 3600)
})
test('old campaigns load unchanged, the vault round-trips, and invalid wall geometry, light and timers are rejected', async () => {
  const c = newCampaign()
  const legacy = parseCampaign(JSON.stringify(c))
  assert.equal(legacy.scenes[0].board.vision, undefined)
  const s = torchlitVault(c)
  c.scenes.push(s)
  s.board.individual = true
  s.board.tokens[0].sight = true
  s.board.tokens[0].darkvision = 60
  const restored = await readBackup(campaignBackup(c))
  assert.deepEqual(restored.scenes.at(-1), s)
  for (const corrupt of [
    b => {
      b.vision = 'magic'
    },
    b => {
      b.walls[0].b.x = 3
    },
    b => {
      b.walls[1].kind = 'fake'
    },
    b => {
      b.walls[1].open = true
    },
    b => {
      b.walls[0].a = b.walls[0].b
    },
    b => {
      b.tokens[0].darkvision = -1
    },
    b => {
      b.tokens[0].flame.timer.until = -3
    },
    b => {
      b.tokens[0].flame.color = 'blue'
    },
    b => {
      b.tokens[0].flame.bright = 200
    },
  ]) {
    const bad = structuredClone(c)
    corrupt(bad.scenes.at(-1).board)
    assert.throws(() => parseCampaign(JSON.stringify(bad)), /lighting and walls/)
  }
})

test('a wall drawn directly over a light cannot expose either side, and the token can step free', () => {
  const { b, actors } = sample()
  b.tokens = [{ ...token('a', 10, 5), flame: torchPreset('shadow', 5, 'ft') }]
  const result = visibility(b, actors)
  assert.equal(result.lamps.length, 0)
  assert.equal(result.observers.length, 0)
  assert.ok(result.visible.has('a'))
  assert.ok(!movementBlocked(b, b.tokens[0], p(9.5, 5.5)))
  Object.assign(b.tokens[0], p(9.5, 5.5))
  assert.ok(visibility(b, actors).canSee(p(9, 6)))
  assert.ok(!visibility(b, actors).canSee(p(11, 6)))
})
test('standard torch radii use real map units even when cell size changes', () => {
  assert.equal(torchPreset('5e', 10, 'ft').range, 40)
  assert.equal(torchPreset('shadow', 1, 'm').range, 9)
  assert.equal(torchPreset('5e', 3, 'metres').bright, 6)
  assert.equal(torchPreset('shadow', 1, 'hex').range, 6)
})

test('wide dragged doors and windows follow diagonal walls with or without grid snapping', () => {
  for (const snap of [false, true])
    for (const reverse of [false, true]) {
      const { b, actors } = sample()
      const start = p(8.34, 4.23),
        end = p(11.4, 5.71)
      b.walls = [edge(4, 2, 16, 8)]
      b.tokens = [token('a', 10.5, 3.5), token('c', 9.5, 6.5)]
      const [a, c] = b.tokens
      const door = openingSpan(b, reverse ? end : start, reverse ? start : end, 'door', snap)
      assert.ok(door)
      b.walls = buildWalls(b, [door])
      assert.equal(b.walls.length, 3)
      assert.ok(movementBlocked(b, a, c))
      assert.ok(!visibility(b, actors).visible.has('c'))
      door.open = true
      assert.ok(!movementBlocked(b, a, c))
      assert.ok(visibility(b, actors).visible.has('c'))
      // Widen across two wall fragments and the previous opening.
      const window = openingSpan(b, p(6.4, 3.13), p(13.2, 6.63), 'window', snap)
      assert.ok(window)
      b.walls = buildWalls(b, [window])
      assert.equal(b.walls.length, 3)
      assert.ok(!b.walls.some(w => w.kind === 'door'))
      assert.ok(movementBlocked(b, a, c))
      assert.ok(visibility(b, actors).visible.has('c'))
      assert.equal(openingSpan(b, p(8, 4), p(12, 2), 'door', snap), undefined)
    }
})

test('automatic placements avoid closed barriers and existing pieces while an open doorway is clear', () => {
  const { b } = sample()
  b.tokens = []
  b.walls = [edge(10.5, 0, 10.5, 10, 'door')]
  const center = p(10.5, 5.5)
  assert.ok(!clearsBarriers(b, center))
  assert.ok(!clearsBarriers(b, p(10, 5), 2))
  assert.ok(clearsBarriers(b, p(10, 5)))
  for (let i = 0; i < 10; i++) {
    const spot = tokenStart(b)
    assert.ok(spot && clearsBarriers(b, spot))
    assert.ok(!b.tokens.some(t => t.x === spot.x && t.y === spot.y))
    b.tokens.push({ id: String(i), size: 1, ...spot })
  }
  b.walls[0].open = true
  assert.deepEqual(tokenStart(b), center)
  b.walls = Array.from({ length: 20 }, (_, i) => edge(i + 0.5, 0, i + 0.5, 10, 'window'))
  assert.equal(tokenStart(b), undefined)
})

test('every door in the example vault opens to a usable passage, while each barred opening only passes sight', () => {
  const campaign = newCampaign(),
    b = torchlitVault(campaign).board
  const doors = b.walls.filter(w => w.kind === 'door')
  assert.equal(doors.length, 5)
  for (const panel of b.walls.filter(w => w.kind !== 'wall')) {
    const dx = (panel.b.x - panel.a.x) * b.columns,
      dy = ((panel.b.y - panel.a.y) * b.columns) / b.aspect
    const len = Math.hypot(dx, dy)
    const approach = sign => ({
      x: (panel.a.x + panel.b.x) / 2 + (sign * 0.48 * dy) / len / b.columns,
      y: (panel.a.y + panel.b.y) / 2 - (((sign * 0.48 * dx) / len) * b.aspect) / b.columns,
      size: 1,
    })
    const left = approach(-1),
      right = approach(1)
    const canSee = () => !b.walls.some(w => blocksSight(w) && crosses(left, right, w.a, w.b))
    assert.ok(movementBlocked(b, left, right))
    assert.equal(canSee(), panel.kind === 'window')
    if (panel.kind === 'door') {
      panel.open = true
      assert.ok(!movementBlocked(b, left, right))
      assert.ok(!movementBlocked(b, right, left))
      assert.ok(canSee())
      panel.open = false
    }
  }
})

test('The Dawn Thief keeps surprises out of the first view and every story location is reachable', async () => {
  const data = await readFile(new URL('../examples/The-Dawn-Thief.adventure.json', import.meta.url))
  const c = await readBackup(new Blob([data]))
  assert.equal(c.scenes.length, 3)
  assert.equal(c.notes.length, 3)
  assert.equal(c.system, 'shadow')
  assert.equal(c.scenes[0].board.tokens[0].flame.timer.until, 0)
  // Waypoints use the original 1536 × 1024 illustrations, from north
  // stair and treasury through the bell chamber to the standing stones.
  const destinations = [
    [
      [772, 107],
      [210, 194],
      [1300, 240],
      [292, 716],
      [795, 875],
    ],
    [
      [762, 491],
      [757, 197],
      [277, 420],
      [1121, 375],
    ],
    [
      [800, 452],
      [796, 144],
      [378, 576],
      [1197, 282],
    ],
  ]
  for (const [i, { name, board: b }] of c.scenes.entries()) {
    assert.ok(b.tokens.every(t => clearsBarriers(b, t)))
    assert.deepEqual([...visibility(b, c.actors).visible], c.order)
    for (const wall of b.walls) if (wall.kind === 'door') wall.open = true
    // Flood fill in eight-pixel steps with the same disk sweep as
    // the UI. Each row ends at the right edge without wrapping.
    const columns = 192,
      rows = 128
    const idx = (x, y) => Math.floor(y / 8) * columns + Math.floor(x / 8)
    const point = k => ({
      x: ((k % columns) + 0.5) / columns,
      y: (Math.floor(k / columns) + 0.5) / rows,
      size: 1,
    })
    const origin = b.tokens[0]
    const start = idx(origin.x * 1536, origin.y * 1024)
    const seen = new Set([start])
    const queue = [start]
    for (let j = 0; j < queue.length; j++) {
      const k = queue[j],
        p = point(k)
      for (const next of [k - columns, k + columns, k - 1, k + 1]) {
        if (
          next < 0 ||
          next >= columns * rows ||
          seen.has(next) ||
          Math.abs((k % columns) - (next % columns)) > 1
        )
          continue
        const q = point(next)
        if (
          Math.min(q.x, 1 - q.x) * b.columns < 0.5 ||
          (Math.min(q.y, 1 - q.y) * b.columns) / b.aspect < 0.5
        )
          continue
        if (!movementBlocked(b, p, q)) {
          queue.push(next)
          seen.add(next)
        }
      }
    }
    for (const [x, y] of destinations[i]) assert.ok(seen.has(idx(x, y)), name + ' at ' + x + ',' + y)
  }
})

test('a token hidden for this scene is no longer an observer or a light source', () => {
  const { b, actors } = sample()
  const [hero, ally] = b.tokens
  b.vision = 'dark'
  hero.flame = torchPreset('5e', 5)
  assert.ok(visibility(b, actors).canSee(ally))
  hero.hidden = true
  const sight = visibility(b, actors)
  assert.equal(sight.lamps.length, 0)
  assert.deepEqual(
    sight.observers.map(t => t.id),
    [ally.id],
  )
  assert.ok(!sight.visible.has(hero.id))
  assert.ok(!sight.canSee(ally))
  assert.equal(visibility(b, actors, hero.id).observers.length, 0)
  assert.equal(actors[0].hidden, false)
  b.vision = 'off'
  assert.ok(!visibility(b, actors).visible.has(hero.id))
})

function lamp(x, y, options = {}) {
  return {
    ...p(x, y),
    id: 'brazier',
    flame: torchPreset('5e', 5),
    brightness: 100,
    direction: 0,
    arc: 360,
    ...options,
  }
}

test('locked and secret doors stay closed to movement, global sight and light until explicitly opened', () => {
  const { b, actors } = sample()
  const [a, ally, enemy] = b.tokens
  const door = opening(b, b.walls[0], p(10, 5.5), 'door')
  b.walls = buildWalls(b, [door])
  b.lights = [lamp(8, 5.5)]
  // A separate eye on the far side can see light from the other side
  // only if the beam has a clear path through the opening.
  Object.assign(ally, p(12.5, 5.5))
  for (const [secret, locked, open] of [
    [true, true, false],
    [true, false, false],
    [false, true, false],
    [false, false, false],
    [true, false, true],
    [false, true, true],
    [false, false, true],
  ]) {
    Object.assign(door, { secret, locked, open })
    const clear = open && !secret && !locked
    assert.equal(movementBlocked(b, a, enemy), !clear)
    assert.equal(blocksSight(door), !clear)
    b.vision = 'day'
    assert.equal(visibility(b, actors, 'a').visible.has('c'), clear)
    b.vision = 'dark'
    assert.equal(visibility(b, actors, 'b').visible.has('c'), clear)
  }
})

test('fixed lights require active, uncovered sources and uncovered eyes, even with global illumination', () => {
  const { b, actors } = sample()
  b.vision = 'dark'
  const l = lamp(14, 6)
  b.lights = [l]
  const see = () => visibility(b, actors)
  assert.equal(see().lamps.length, 1)
  assert.ok(!see().visible.has('c'))
  b.walls[0].kind = 'window'
  assert.ok(see().visible.has('c'))
  l.flame.lit = false
  assert.equal(see().lamps.length, 0)
  l.flame.lit = true
  l.brightness = 0
  assert.ok(!see().visible.has('c'))
  l.brightness = 65
  b.fog = [fogCell(b, l)]
  assert.equal(see().lamps.length, 0)
  b.fog = [fogCell(b, b.tokens[2])]
  assert.ok(!see().visible.has('c'))
  b.vision = 'day'
  assert.ok(!see().visible.has('c'))
  b.fog = b.tokens.slice(0, 2).map(t => fogCell(b, t))
  assert.equal(see().visible.size, 0)
  b.vision = 'dark'
  b.fog = []
  b.walls[0].kind = 'wall'
  Object.assign(l, p(10, 4))
  assert.ok(see().blockedLights.has('brazier'))
  assert.equal(see().lamps.length, 0)
  assert.ok(!see().canSee(p(9, 4)))
})

test('light cones use square units at every heading and invalidate cached masks after edits', () => {
  const { b, actors } = sample()
  b.walls = []
  b.vision = 'dark'
  const l = lamp(10, 5, { arc: 90 })
  l.flame.range = 20
  b.lights = [l]
  const see = () => visibility(b, actors)
  const key = () => visionKey(b, see())
  const keys = new Set([key()])
  assert.ok(see().canSee(l))
  assert.ok(see().canSee(p(14, 5)))
  assert.ok(!see().canSee(p(14.1, 5)))
  assert.ok(see().canSee(p(12, 7)))
  assert.ok(!see().canSee(p(12, 7.1)))
  assert.ok(!see().canSee(p(8, 5)))
  l.direction = 270
  keys.add(key())
  assert.ok(see().canSee(p(10, 1)))
  assert.ok(!see().canSee(p(10, 9)))
  l.direction = 350
  l.arc = 30
  keys.add(key())
  assert.ok(see().canSee(p(14, 5)))
  assert.ok(!see().canSee(p(13, 6)))
  l.arc = 360
  keys.add(key())
  assert.ok(see().canSee(p(6, 5)))
  l.brightness = 20
  keys.add(key())
  b.tokens[0].sightRange = 4
  keys.add(key())
  assert.equal(keys.size, 6)
})

test('each eye has independent sight and darkvision ranges and cannot share darkvision as a light source', () => {
  const { b, actors } = sample()
  const [a, ally] = b.tokens
  a.sightRange = 10
  a.darkvision = 60
  ally.sightRange = 20
  b.vision = 'dark'
  const here = p(6.5, 5.5)
  assert.ok(visibility(b, actors, 'a').canSee(here))
  assert.ok(!visibility(b, actors, 'b').canSee(here))
  assert.ok(!visibility(b, actors).canSee(p(6.4, 5.5)))
  assert.ok(!visibility(b, actors, 'a').canSee(p(10.1, 5.5)))
  assert.equal(visibility(b, actors).lamps.length, 0)
  b.vision = 'day'
  assert.ok(!visibility(b, actors, 'a').canSee(p(6.4, 5.5)))
  assert.ok(visibility(b, actors).canSee(p(6.4, 5.5)))
  assert.ok(!visibility(b, actors).canSee(p(1.4, 4.5)))
  ally.sightRange = 0
  assert.ok(visibility(b, actors).canSee(p(0.1, 4.5)))
  assert.ok(!visibility(b, actors).canSee(p(14, 4.5)))
  b.vision = 'dark'
  b.lights = [lamp(5, 5)]
  assert.ok(visibility(b, actors).canSee(p(1.4, 4.5)))
  assert.ok(!visibility(b, actors, 'a').canSee(p(1.4, 4.5)))
  ally.sight = false
  assert.ok(!visibility(b, actors).canSee(p(1.4, 4.5)))
})

test('party tracking moves carried torches only and merges capped night and day ranges separately', () => {
  const { b, actors } = sample()
  b.vision = 'dark'
  b.tracking = 'party'
  b.partyMarker = p(5, 5)
  const [a, ally] = b.tokens
  a.sightRange = 5
  a.darkvision = 40
  ally.sightRange = 15
  ally.darkvision = 0
  b.lights = [lamp(14, 6)]
  const see = () => partySight(b, actors)
  assert.ok(see().canSee(p(6, 5)))
  assert.ok(!see().canSee(p(6.2, 5)))
  b.vision = 'day'
  assert.ok(see().canSee(p(8, 5)))
  assert.ok(!see().canSee(p(8.1, 5)))
  ally.sightRange = 0
  assert.ok(see().canSee(p(9, 5)))
  assert.ok(!see().canSee(p(11, 5)))
  b.vision = 'dark'
  a.flame = torchPreset('5e', 5)
  const carried = see().lamps.find(l => l.id === 'a')
  const fixed = see().lamps.find(l => l.id === 'brazier')
  assert.equal(carried.x, b.partyMarker.x)
  assert.equal(fixed.x, p(14, 6).x)
  assert.equal(a.x, p(8.5, 5.5).x)
  assert.ok(see().canSee(p(9, 5)))
  assert.ok(!see().canSee(p(11, 5)))
})

test('backups preserve map lights, doors and range limits and reject malformed settings', async () => {
  const c = newCampaign(),
    b = c.scenes[0].board
  b.walls = [{ ...edge(2, 2, 3, 3, 'door'), locked: true, secret: true, open: false }]
  b.lights = [lamp(5, 5, { brightness: 89, direction: 17.5, arc: 120 })]
  b.tokens[0].sightRange = 15
  const restored = await readBackup(campaignBackup(c))
  assert.deepEqual(restored.scenes[0].board, b)
  for (const breakIt of [
    b => (b.walls[0].open = true),
    b => (b.walls[0].secret = 'true'),
    b => (b.walls[0].kind = 'window'),
    b => (b.tokens[0].sightRange = -2),
    b => (b.tokens[0].sightRange = 1e7),
    b => (b.lights[0].x = 2),
    b => (b.lights[0].brightness = 101),
    b => (b.lights[0].arc = 0),
    b => (b.lights[0].direction = -5),
    b => (b.lights[0].flame.bright = 999),
    b => (b.lights[0].flame.timer = {}),
    b => (b.lights[0].flame.color = 'red'),
    b => (b.lights[0].flame.lit = 1),
    b => b.lights.push(b.lights[0]),
    b => (b.lights = Array.from({ length: mapLightLimit + 1 }, (_, i) => lamp(1, 1, { id: 'l' + i }))),
  ]) {
    const bad = structuredClone(c)
    breakIt(bad.scenes[0].board)
    assert.throws(() => parseCampaign(JSON.stringify(bad)), /lighting and walls/)
  }
})

test('a secret door leaves no gaps or outline joints, including on diagonals and beside another secret door', () => {
  const { b, actors } = sample()
  for (const [from, to] of [
    [p(10, 1), p(10, 9)],
    [p(18, 9), p(1, 2)],
    [p(5, 1), p(5, 9)],
  ]) {
    const wall = { kind: 'wall', a: from, b: to }
    const at = t => ({ x: from.x + t * (to.x - from.x), y: from.y + t * (to.y - from.y) })
    b.walls = [wall]
    b.walls = buildWalls(b, [
      { kind: 'door', a: at(0.3), b: at(0.4), secret: true, locked: true },
      { kind: 'door', a: at(0.5), b: at(0.4), secret: true },
    ])
    const { outlines } = visibility(b, actors)
    assert.equal(b.walls.length, 4)
    assert.equal(outlines.length, 1)
    assert.equal(outlines[0].kind, 'wall')
    assert.deepEqual(new Set([outlines[0].a, outlines[0].b]), new Set([from, to]))
    b.walls.push({ kind: 'wall', a: at(0.3), b: p(1, 1) })
    assert.equal(visibility(b, actors).outlines.length, 2)
  }
})
