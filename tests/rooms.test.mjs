import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRelay, RoomError } from '../server/rooms.mjs'

async function table(t) {
  const relay = createRelay()
  t.after(() => relay.stop())
  const host = await relay.handle('create', { name: 'Mira' })
  const join = name => relay.handle('join', { room: host.room, name })
  const [one, two] = await Promise.all([join('Ivy'), join('Flint')])
  const act = (member, action) => relay.handle('action', { ...member, action })
  const sync = (member, since = 0, additional = {}) =>
    relay.handle('sync', { ...member, since, ...additional })
  const publish = (frame, controls = {}, media = {}) =>
    relay.handle('publish', { ...host, frame, name: 'Mira', controls, media })
  return { relay, host, one, two, join, act, sync, publish }
}
const denied = status => e => e instanceof RoomError && e.status === status
const figure = (id, kind = 'Hero') => ({
  character: { id, kind, name: 'Esme', hp: 5, inventory: 'Map to the hidden road', slots: [1], spent: [0] },
  rules: { id: '5e' },
})
const stage = {
  title: 'Vale',
  kind: 'board',
  order: ['t1', 't2'],
  active: 't1',
  boardId: 'scene',
  board: {
    tokens: [
      { id: 't1', x: 0.5, y: 0.5 },
      { id: 't2', x: 0.45, y: 0.45 },
    ],
  },
  rollsEnabled: true,
  ids: [],
  people: [],
}

test('public member lists omit credentials, names are unique, joins can be locked, and evicted seats lose access', async t => {
  const { relay, host, one, two, join, act, sync } = await table(t)
  const data = await sync(one)
  assert.equal(data.guests.length, 2)
  assert.ok(!JSON.stringify(data).includes(two.key))
  assert.ok(!JSON.stringify(data).includes(host.key))
  await assert.rejects(join(' iVy '), denied(409))
  await assert.rejects(join('mira'), denied(409))
  await assert.rejects(join('   '), denied(400))
  await assert.rejects(act(two, { type: 'lock', locked: true }), denied(403))
  await act(host, { type: 'lock', locked: true })
  await assert.rejects(join('Len'), denied(423))
  const rev = (await sync(two)).rev
  const waiting = sync(two, rev)
  await act(host, { type: 'kick', id: two.id })
  await assert.rejects(waiting, denied(403))
  await assert.rejects(sync(two), denied(403))
  await act(host, { type: 'lock', locked: false })
  const newGuest = await join('Flint')
  assert.notEqual(newGuest.key, two.key)
  await relay.handle('leave', host)
  await assert.rejects(sync(one), denied(404))
})
test('24 guest seats per room, and leaving frees a seat', async t => {
  const { relay, one, join } = await table(t)
  for (let i = 2; i < 24; i++) await join('Adventurer ' + i)
  await assert.rejects(join('Extra'), denied(409))
  await relay.handle('leave', one)
  assert.ok((await join('Extra')).key)
})
test('assigned sheets and character actions are limited to their owner', async t => {
  const { relay, host, one, two, act, sync, publish } = await table(t)
  await publish(stage, { [one.id]: figure('t1'), [two.id]: figure('t2', 'Enemy') })
  const visible = await sync(two)
  assert.equal(visible.control, null)
  assert.ok(!JSON.stringify(visible).includes('hidden road'))
  assert.equal((await sync(one)).control.character.id, 't1')
  await assert.rejects(relay.handle('publish', { ...two, frame: stage }), denied(403))
  await assert.rejects(act(two, { type: 'effect', sound: 'Arrow' }), denied(403))
  await assert.rejects(act(two, { type: 'gmLog', entry: { id: 'private', text: 'sample' } }), denied(403))
  for (const type of ['move', 'hp', 'endTurn', 'resource']) {
    await assert.rejects(
      act(two, { type, id: 't1', delta: 1, p: { x: 0.3, y: 0.4 }, resource: 'slot', index: 0 }),
      denied(403),
    )
  }
  await assert.rejects(act(one, { type: 'move', id: 't1', p: { x: -1, y: 0.5 } }), denied(400))
  await assert.rejects(act(one, { type: 'hp', id: 't1', delta: 0 }), denied(400))
  await act(one, { type: 'move', id: 't1', p: { x: 0.1, y: 0.1 } })
  await act(one, { type: 'endTurn', id: 't1' })
  await act(one, { type: 'hp', id: 't1', delta: -3 })
  await act(one, { type: 'resource', id: 't1', resource: 'slot', index: 0 })
  await assert.rejects(act(one, { type: 'resource', id: 't1', resource: 'slot', index: 0 }), denied(400))
  const actions = (await sync(host)).events
  assert.deepEqual(
    actions.map(e => e.type),
    ['move', 'endTurn', 'hp', 'resource', 'log'],
  )
  assert.equal(actions[0].map, 'scene')
  assert.equal(actions[2].by, one.id)
  assert.deepEqual(
    (await sync(two)).events.map(e => e.type),
    ['log'],
  )
  await publish({ ...stage, active: 't2', kind: 'blank', board: undefined }, { [one.id]: figure('t1') })
  await assert.rejects(act(one, { type: 'endTurn', id: 't1' }), denied(403))
  await assert.rejects(act(one, { type: 'move', id: 't1', p: { x: 0.3, y: 0.6 } }), denied(400))
  await publish(stage, {})
  assert.equal((await sync(one)).control, null)
  await assert.rejects(act(one, { type: 'hp', id: 't1', delta: 1 }), denied(403))
})
test('room chat filters direct messages and replay does not reapply HP', async t => {
  const { host, one, two, act, sync, publish } = await table(t)
  await publish(stage, { [one.id]: figure('t1') })
  await act(one, { type: 'hp', id: 't1', delta: -2 })
  await act(host, { type: 'chat', text: 'Hidden passage', to: one.id })
  await act(two, { type: 'chat', text: 'Can I hear a wolf?', to: 'gm' })
  await act(two, { type: 'roll', formula: '2d20kl1-3', to: 'gm' })
  await act(host, { type: 'chat', text: 'Hello everyone' })
  const a = await sync(one),
    b = await sync(two),
    gm = await sync(host)
  assert.equal(a.events.length, 2)
  assert.equal(b.events.length, 3)
  assert.equal(a.events[0].entry.secret, true)
  assert.equal(b.events[1].entry.roll.formula, '2d20kl1-3')
  assert.doesNotMatch(JSON.stringify(a), /wolf|2d20kl1/)
  assert.doesNotMatch(JSON.stringify(b), /Hidden passage/)
  assert.equal(gm.events.length, 5)
  const reloaded = await sync(host, gm.rev, { resume: true })
  assert.equal(reloaded.events.length, 4)
  assert.ok(reloaded.events.every(e => e.type === 'log'))
  await assert.rejects(act(one, { type: 'chat', text: 'Only to GM', to: two.id }), denied(400))
  await assert.rejects(
    act(host, { type: 'gmLog', entry: { id: 'no', text: 'secret', secret: true } }),
    denied(400),
  )
  await assert.rejects(act(two, { type: 'roll', formula: '12345d20' }), denied(400))
})
test('long polls wake on new frames, and the relay transfers only selected media missing on the guest', async t => {
  const { one, sync, publish } = await table(t)
  const id = 'a'.repeat(28),
    other = 'b'.repeat(28)
  const src = 'data:image/webp;base64,AAECAwQ='
  const request = sync(one, (await sync(one)).rev)
  await publish({ ...stage, ids: [id] }, {}, { [id]: src, [other]: src })
  const first = await request
  assert.deepEqual(first.media, { [id]: src })
  assert.deepEqual((await sync(one, 0, { known: [id] })).media, {})
  await publish({ ...stage, ids: [id] })
  assert.equal((await sync(one)).media[id], src)
  await publish({ ...stage, kind: 'blank', board: undefined })
  assert.deepEqual((await sync(one)).media, {})
  await assert.rejects(publish({ ...stage, ids: [id] }), denied(409))
  await assert.rejects(
    publish({ ...stage, ids: [other] }, {}, { [other]: 'https://example.org/scene.jpg' }),
    denied(400),
  )
})
test('two rooms on the same server have independent memberships and feeds', async t => {
  const { relay, host, one, act, sync } = await table(t)
  const other = await relay.handle('create', { name: 'A different GM' })
  const guest = await relay.handle('join', { name: 'Ivy', room: other.room })
  await act(one, { type: 'chat', text: 'Room one only' })
  await act(guest, { type: 'chat', text: 'Room two only' })
  assert.equal((await sync(host)).events[0].entry.text, 'Room one only')
  assert.equal((await sync(other)).events[0].entry.text, 'Room two only')
  assert.equal((await sync(guest)).guests.length, 1)
  await relay.handle('leave', other)
  assert.equal((await sync(one)).events.length, 1)
})
test('muted seats skip audio bytes, enabling listening fetches the active track without replay', async t => {
  const { one, publish, sync, act } = await table(t)
  const clip = 'c'.repeat(28),
    img = 'd'.repeat(28)
  const music = 'data:audio/mpeg;base64,AAECAw==',
    portrait = 'data:image/webp;base64,AAECAw=='
  await publish(
    { ...stage, ids: [clip, img], audio: { track: clip } },
    {},
    { [clip]: music, [img]: portrait },
  )
  await act(one, { type: 'chat', text: 'Ready' })
  const muted = await sync(one)
  assert.deepEqual(muted.media, { [img]: portrait })
  const audible = await sync(one, muted.rev, { known: [img], listen: true, requestView: true })
  assert.deepEqual(audible.media, { [clip]: music })
  assert.equal(audible.events.length, 0)
})

test('private barrier data and alternate frames are never in a seat response, including after reassignment', async t => {
  const { relay, host, one, two, act, sync } = await table(t)
  const media = ['e'.repeat(28), 'a'.repeat(28), 'b'.repeat(28)]
  const view = i => ({
    ...stage,
    ids: [media[i]],
    board: {
      image: media[i],
      aspect: 2,
      columns: 10,
      snap: true,
      fog: [],
      tokens: i ? [{ id: 't' + i, x: 0.35, y: 0.5, size: 1 }] : [],
    },
  })
  const packet = {
    ...host,
    frame: view(0),
    controls: { [one.id]: figure('t1'), [two.id]: figure('t2') },
    views: { [one.id]: view(1), [two.id]: view(2) },
    media: Object.fromEntries(
      media.map((k, i) => [k, 'data:image/webp;base64,' + ['YWJj', 'ZGVm', 'Z2hp'][i]]),
    ),
    barriers: [{ a: { x: 0.5, y: 0 }, b: { x: 0.5, y: 1 } }],
  }
  await relay.handle('publish', packet)
  for (const [seat, i] of [
    [one, 1],
    [two, 2],
  ]) {
    const data = await sync(seat)
    assert.deepEqual(Object.keys(data.media), [media[i]])
    assert.equal(data.frame.board.image, media[i])
    assert.ok(!JSON.stringify(data).includes(media[3 - i]) && !data.barriers && !data.views)
    await assert.rejects(act(seat, { type: 'move', id: 't' + i, p: { x: 0.75, y: 0.5 } }), /barrier blocks/)
    await act(seat, { type: 'move', id: 't' + i, p: { x: 0.45, y: 0.5 } })
  }
  assert.equal((await sync(host)).events.filter(e => e.type === 'move').length, 2)
  await relay.handle('publish', { ...packet, controls: { [two.id]: figure('t2') } })
  const former = await sync(one)
  assert.equal(former.control, null)
  assert.deepEqual(Object.keys(former.media), [media[0]])
  await assert.rejects(act(one, { type: 'move', id: 't1', p: { x: 0.25, y: 0.5 } }), denied(403))
})

test('movement pause blocks online moves and stale requests, including after a fast resume', async t => {
  const { one, host, sync, act, publish } = await table(t)
  const controls = { [one.id]: figure('t1') }
  const send = (moveStamp, map = 'scene') =>
    act(one, { type: 'move', id: 't1', p: { x: 0.22, y: 0.4 }, map, moveStamp })
  await publish({ ...stage, moveStamp: 'opening' }, controls)
  await send('opening')
  await publish({ ...stage, moveStamp: 'paused', movementPaused: true }, controls)
  assert.equal((await sync(one)).frame.movementPaused, true)
  await assert.rejects(send('paused'), denied(403))
  await assert.rejects(send('opening'), denied(403))
  await act(one, { type: 'hp', id: 't1', delta: -1 })
  await publish({ ...stage, moveStamp: 'resumed', movementPaused: false }, controls)
  await assert.rejects(send('paused'), denied(403))
  await assert.rejects(send('opening'), denied(403))
  await assert.rejects(send(undefined), denied(403))
  await assert.rejects(send('resumed', 'different'), denied(403))
  await send('resumed')
  assert.deepEqual(
    (await sync(host)).events.map(v => [v.type, v.moveStamp]),
    [
      ['move', 'opening'],
      ['hp', undefined],
      ['move', 'resumed'],
    ],
  )
})

test('hosted moves use the same clipped margin cells as painted fog on an aligned map', async t => {
  const { one, act, publish } = await table(t)
  const board = {
    ...stage.board,
    columns: 10.4,
    aspect: 2,
    snap: true,
    gridOrigin: { x: 0.35, y: 0.25 },
    fog: ['3,2'],
  }
  await publish({ ...stage, board }, { [one.id]: figure('t1') })
  const move = (x, y) => act(one, { type: 'move', id: 't1', p: { x: x / 10.4, y: y / 5.2 } })
  await assert.rejects(move(2.8, 1.7), /covered/)
  await move(3.8, 1.7)
})

test('the relay rejects moves to a concealed or opaque hex and accepts the exposed neighbor', async t => {
  const { one, act, publish } = await table(t)
  const board = {
    ...stage.board,
    columns: 10,
    aspect: 1,
    snap: true,
    hex: {
      active: true,
      columns: 10,
      dx: 0,
      dy: 0,
      orientation: 'pointy',
      cells: { '1,0': 'hidden', '2,0': 'opaque' },
      base: 'clear',
    },
  }
  await publish({ ...stage, board }, { [one.id]: figure('t1') })
  const move = x => act(one, { type: 'move', id: 't1', p: { x, y: 0.06 } })
  await assert.rejects(move(0.15), /covered/)
  await assert.rejects(move(0.25), /covered/)
  await move(0.35)
})
