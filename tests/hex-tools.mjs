import { test } from 'node:test'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { hexAt, hexCenter, readHex } from '../server/hex.mjs'

// An independently drawn, cropped hex print with no whole number of columns.
// Its printed grid uses fixed pixel centers, never the app's geometry helpers.
async function printedMap(gm) {
  const image = await gm.evaluate(() => {
    const page = document.createElement('canvas'),
      c = page.getContext('2d')
    const W = (page.width = 1224),
      H = (page.height = 788)
    const span = 76,
      rise = (Math.sqrt(3) * span) / 2
    const dot = (x, y, r, ink) => {
      c.fillStyle = ink
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      c.fill()
    }
    const line = (points, ink, width) => {
      c.lineWidth = width
      c.strokeStyle = ink
      c.beginPath()
      for (const p of points) c.lineTo(...p)
      c.stroke()
    }
    c.lineCap = 'round'
    c.lineJoin = 'round'
    let seed = 55211
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    c.fillStyle = '#e8d5ae'
    c.fillRect(0, 0, W, H)
    for (let i = 0; i < 5000; i++)
      dot(W * rnd(), H * rnd(), 2 + rnd() * 26, rnd() < 0.5 ? '#96592308' : '#fffff50b')
    for (const [x, y, n] of [
      [68, 160, 140],
      [420, 612, 185],
      [945, 115, 190],
      [1207, 628, 210],
      [173, 732, 209],
    ]) {
      const trees = []
      for (let i = 0; i < 125; i++) {
        const a = rnd() * Math.PI * 2,
          d = Math.sqrt(rnd()) * n,
          px = x + Math.sin(a) * d,
          py = y + Math.cos(a) * d * 0.66
        trees.push([px, py])
        dot(px, py, 32, '#47654927')
      }
      for (const [px, py] of trees.sort((p, q) => p[1] - q[1])) {
        const s = 8 + 11 * rnd()
        c.fillStyle = rnd() < 0.5 ? '#69865c' : '#537051'
        c.beginPath()
        c.moveTo(px, py - s)
        c.lineTo(px - 0.35 * s, py)
        c.lineTo(px + 0.36 * s, py)
        c.closePath()
        c.fill()
        line(
          [
            [px - 0.35 * s, py],
            [px, py - s],
            [px + 0.36 * s, py],
          ],
          '#3a573f',
          1.2,
        )
        line(
          [
            [px, py + 3],
            [px, py - 5],
          ],
          '#4b4d36',
          1.4,
        )
      }
    }
    const river = new Path2D('M650 -20 C740 160 497 130 610 340 S850 482 756 622 S654 758 672 810')
    for (const [ink, size] of [
      ['#424936', 33],
      ['#c1d6bc', 30],
      ['#609492', 22],
      ['#8ab5a8', 13],
    ]) {
      c.strokeStyle = ink
      c.lineWidth = size
      c.stroke(river)
    }
    for (const [x, y] of [
      [260, 306],
      [310, 284],
      [353, 323],
      [892, 498],
      [962, 484],
      [1013, 536],
      [940, 546],
    ]) {
      c.beginPath()
      c.moveTo(x - 46, y)
      c.lineTo(x, y - 65)
      c.lineTo(x + 55, y)
      c.fillStyle = '#dbc29a'
      c.fill()
      line(
        [
          [x - 46, y],
          [x - 24, y - 27],
          [x - 20, y - 24],
          [x, y - 65],
          [x + 55, y],
        ],
        '#785b3f',
        3.2,
      )
      for (let i = 0; i < 9; i++)
        line(
          [
            [x + 5 * i, y - 57 + i * 6],
            [x + 6 * i - 11, y - 32 + i * 4],
          ],
          '#99764d',
          1.5,
        )
    }
    c.setLineDash([8, 7])
    line(
      [
        [0, 474],
        [140, 440],
        [242, 459],
        [376, 399],
        [624, 399],
        [786, 362],
        [885, 395],
        [1224, 303],
      ],
      '#9f4d33',
      3.4,
    )
    c.setLineDash([])
    for (const [x, y, name] of [
      [242, 459, 'Dunwell'],
      [786, 362, 'Long Ford'],
      [1085, 612, 'The Watch'],
    ]) {
      dot(x, y, 10, '#633f2e')
      dot(x, y, 7, '#d49661')
      dot(x, y, 4, '#8b3820')
      c.fillStyle = '#513523'
      c.textAlign = 'center'
      c.font = 'bold 21px Georgia,serif'
      c.fillText(name, x, y + 33)
    }
    for (let j = -1; j < 14; j++)
      for (let i = -9; i < 19; i++) {
        const x = 74 + (i + j / 2) * span,
          y = 49 + j * rise
        const corners = Array.from({ length: 7 }, (_, k) => {
          const theta = ((k + 0.5) * Math.PI) / 3
          return [x + (Math.cos(theta) * span) / Math.sqrt(3), y + (Math.sin(theta) * span) / Math.sqrt(3)]
        })
        line(corners, '#45372588', 1.3)
        dot(x, y, 2, '#503c3099')
      }
    c.strokeStyle = '#4c3b26'
    c.lineWidth = 9
    c.strokeRect(0, 0, W, H)
    c.lineWidth = 2
    c.strokeRect(10, 10, W - 20, H - 20)
    c.fillStyle = '#3d382c'
    c.fillRect(22, 22, 268, 49)
    c.font = 'bold 23px Georgia,serif'
    c.fillStyle = '#ffefc9'
    c.fillText('GREYWATER VALE', 156, 55)
    return page.toDataURL('image/png').split(',')[1]
  })
  const buffer = Buffer.from(image, 'base64')
  await gm
    .locator('dialog[open] input[type=file]')
    .setInputFiles({ name: 'Greywater Vale.png', mimeType: 'image/png', buffer })
  await gm.getByText('Greywater Vale', { exact: true }).first().waitFor()
  if (process.env.SCREENSHOTS) await writeFile(process.env.SCREENSHOTS + '/Greywater-Vale.png', buffer)
}

export default function hexTests({
  offlineTable,
  press,
  btn,
  see,
  action,
  dialog,
  named,
  checkText,
  clicks,
  eventually,
  popup,
  close,
  mapCommand,
  boardAction,
  pixels,
  snap,
  drag,
}) {
  async function exportGame(gm) {
    await gm.getByTitle('Switch campaign').click()
    const file = gm.waitForEvent('download')
    await action(gm, 'Export current')
    const bytes = await readFile(await (await file).path())
    await close(gm)
    return JSON.parse(bytes)
  }
  const hexState = async gm => {
    const c = await exportGame(gm)
    return c.scenes.find(s => s.id === c.scene).board.hex
  }
  const row = 1 / Math.sqrt(3) + Math.sqrt(3) * 4
  const begin = async gm => {
    await press(gm, 'Travel')
    await action(gm, 'Hex travel')
    await action(gm, 'Start hex travel')
    await see(gm, btn(gm, 'Cycle hexes'))
    assert.equal(await btn(gm, 'Cycle hexes').getAttribute('aria-pressed'), 'true')
  }
  test('overland • dark start, default click cycle, covered pins and reopening preserve the party’s view', async t => {
    const { gm, ctx, unexpected } = await offlineTable(t)
    t.after(() => ctx.close())
    const tv = await popup(gm)
    await action(gm, 'Done')
    await begin(gm)
    await see(tv, tv.locator('.battle-art'))
    const sample = async () => (await pixels(tv, 8.5, row)).slice(0, 3)
    const dark = async () => Math.max(...(await sample())) < 24
    await eventually(dark, 'Hidden by default')
    await snap(gm, 'expedition-hex-dark')
    await tv.evaluate(() => {
      window.hexFrames = []
      addEventListener('message', e => {
        if (e.data?.type === 'frame' && e.data.frame.board?.hex)
          window.hexFrames.push(e.data.frame.board.hex)
      })
    })
    await press(gm, 'Move travel party')
    assert.equal(await named(gm, 'Record route').getAttribute('aria-checked'), 'false')
    await boardAction(gm, 5.5, row)
    await boardAction(gm, 8.5, row)
    await see(gm, gm.locator('.travel-pin.covered'))
    assert.equal(await gm.locator('.hex-route polyline').count(), 0)
    assert.equal(await tv.locator('.travel-pin').count(), 0)
    await snap(gm, 'expedition-pin')
    await press(gm, 'Cycle hexes')
    await boardAction(gm, 8.5, row)
    await see(tv, tv.locator('.travel-pin'))
    const dim = await sample()
    assert.ok(Math.max(...dim) > 24)
    await boardAction(gm, 8.5, row)
    await tv.locator('.travel-pin').waitFor({ state: 'detached' })
    const opaque = async () => {
      const [r, g, b] = await sample()
      return Math.abs(r - 51) < 8 && Math.abs(g - 67) < 8 && Math.abs(b - 82) < 8
    }
    await eventually(opaque, 'Second click makes an opaque tile')
    await boardAction(gm, 8.5, row)
    await see(tv, tv.locator('.travel-pin'))
    const clear = await sample()
    assert.ok(clear[0] > dim[0] * 1.7, 'Third click shows the terrain fully')
    assert.ok(Math.max(...(await pixels(tv, 7.5, row)).slice(0, 3)) < 24, 'Adjacent tile is still dark')
    await boardAction(gm, 8.5, row)
    await eventually(async () => Math.abs((await sample())[0] - dim[0]) < 6, 'Fourth click returns to dim')
    await boardAction(gm, 8.5, row, 11.5, row)
    await eventually(opaque, 'Drag cycles a previously dim tile once')
    const state = await hexState(gm)
    assert.equal(state.pin, '4,8')
    assert.deepEqual(state.route, [])
    assert.equal(state.cells['4,8'], 'opaque')
    for (const k of ['5,8', '6,8', '7,8']) assert.equal(state.cells[k], 'dim')
    const frames = await tv.evaluate(() => window.hexFrames)
    assert.ok(frames.length > 4)
    assert.ok(frames.every(h => !('pin' in h) && !('record' in h) && h.route.length <= 1))
    assert.ok(frames.some(h => h.route.length === 1))
    assert.ok(frames.some(h => h.route.length === 0))
    await press(gm, 'Undo map change')
    await see(tv, tv.locator('.travel-pin'))
    await press(gm, 'Move travel party')
    await press(gm, 'Remove party pin')
    await tv.locator('.travel-pin').waitFor({ state: 'detached' })
    await press(gm, 'Finish hex travel')
    await press(gm, 'Travel')
    await action(gm, 'Hex travel')
    assert.equal(await btn(gm, 'Cycle hexes').getAttribute('aria-pressed'), 'true')
    assert.equal((await hexState(gm)).cells['4,8'], 'dim')
    assert.deepEqual(unexpected, [])
  })

  test('overland • opt-in route supports tapping to move, inserting, dragging, deleting, pausing and clearing without losing the pin', async t => {
    const { gm, ctx } = await offlineTable(t)
    t.after(() => ctx.close())
    await begin(gm)
    await press(gm, 'Reveal hexes')
    await boardAction(gm, 4.5, row, 15.5, row)
    await press(gm, 'Move travel party')
    await boardAction(gm, 5.5, row)
    await clicks(gm, 'Record route')
    await boardAction(gm, 8.5, row)
    await boardAction(gm, 13.5, row)
    const path = gm.locator('.hex-route polyline')
    await checkText(gm.locator('.hex-hint'), '8 hexes · 48 mi')
    await path.waitFor({ state: 'attached' })
    await gm.mouse.move(30, 35)
    await snap(gm, 'expedition-journey')
    await press(gm, 'Edit route')
    await snap(gm, 'expedition-stops')
    await action(gm, 'Move stop 2')
    await checkText(gm.locator('.party-prompt'), 'stop 2')
    await boardAction(gm, 9.5, row)
    await press(gm, 'Edit route')
    await action(gm, 'Insert after stop 2')
    await boardAction(gm, 10.5, row)
    assert.equal(await gm.locator('.route-index').count(), 4)
    await boardAction(gm, 9.5, row, 7.5, row)
    assert.deepEqual((await hexState(gm)).route, ['1,8', '3,8', '6,8', '9,8'])
    await press(gm, 'Edit route')
    await action(gm, 'Remove stop 2')
    await action(gm, 'Done')
    await press(gm, 'Backtrack one hex stop')
    await checkText(gm.locator('.hex-hint'), '5 hexes · 30 mi')
    await press(gm, 'Edit route')
    await action(gm, 'Move stop 1')
    await gm.keyboard.press('Escape')
    await see(gm, btn(gm, 'Edit route'))
    await clicks(gm, 'Record route')
    await path.waitFor({ state: 'detached' })
    await boardAction(gm, 14.5, row)
    const state = await hexState(gm)
    assert.equal(state.record, false)
    assert.equal(state.pin, '10,8')
    assert.deepEqual(state.route, ['1,8', '6,8'])
    await gm.reload()
    await see(gm, gm.locator('.travel-pin'))
    assert.equal(await path.count(), 0)
    await press(gm, 'Travel')
    await action(gm, 'Hex travel')
    await press(gm, 'Move travel party')
    await clicks(gm, 'Record route')
    await path.waitFor({ state: 'attached' })
    await checkText(gm.locator('.hex-hint'), '9 hexes · 54 mi')
    await gm.keyboard.press('Space')
    assert.ok(await named(gm, 'Record route').isDisabled())
    await boardAction(gm, 7.5, row)
    await gm.keyboard.press('Space')
    await press(gm, 'Edit route')
    await action(gm, 'Clear route')
    await path.waitFor({ state: 'detached' })
    await see(gm, gm.locator('.travel-pin'))
    const last = await hexState(gm)
    assert.deepEqual(last.route, [])
    assert.equal(last.pin, '10,8')
    await press(gm, 'Undo map change')
    await path.waitFor({ state: 'attached' })
  })

  test('overland • live square cover converts safely to hexes, grid visibility works and undo restores fog', async t => {
    const { gm, ctx, unexpected } = await offlineTable(t)
    t.after(() => ctx.close())
    await press(gm, 'Battle map')
    const tv = await popup(gm)
    await action(gm, 'Done')
    await mapCommand(gm, 'Map settings')
    await action(gm, 'Stone Circle')
    await action(gm, 'Align hex grid')
    await see(gm, gm.locator('.hex-fit-art'))
    await action(gm, 'Use alignment')
    const swap = 'Replace full square fog with dark hexes'
    assert.equal(await named(gm, swap).getAttribute('aria-checked'), 'true')
    await clicks(gm, 'Show hex grid')
    await action(gm, 'Start hex travel')
    const sample = async x => Math.max(...(await pixels(tv, x, row)).slice(0, 3))
    await see(tv, tv.locator('.battle-art'))
    await eventually(async () => (await sample(8.5)) < 24, 'Map fully covered at first')
    await see(gm, btn(gm, 'Cycle hexes'))
    assert.equal(await gm.locator('.hex-grid').count(), 0)
    await press(gm, 'Reveal hexes')
    await boardAction(gm, 8.5, row)
    await eventually(async () => (await sample(8.5)) > 32, 'No second fog layer blocks the reveal')
    assert.ok((await sample(9.5)) < 24)
    await press(gm, 'Hex settings')
    await clicks(gm, 'Show hex grid')
    await action(gm, 'Apply hex settings')
    await see(gm, gm.locator('.hex-grid'))
    await press(gm, 'Scene settings')
    await action(gm, 'Map')
    await see(gm, gm.locator('.grid-sample .hex-grid'))
    assert.equal(await dialog(gm).locator('.grid-sample i').count(), 0)
    await close(gm)
    const data = async () => {
      const c = await exportGame(gm)
      return c.scenes.find(s => s.id === c.scene).board
    }
    const revealed = await data()
    assert.equal(revealed.fog.length, 0)
    assert.equal(revealed.hex.base, 'hidden')
    for (let i = 0; i < 3; i++) await press(gm, 'Undo map change')
    const reverted = await data()
    assert.equal(reverted.hex, undefined)
    assert.equal(reverted.fog.length, 21 * 14)
    await press(gm, 'Travel')
    await action(gm, 'Hex travel')
    await clicks(gm, swap)
    await action(gm, 'Start hex travel')
    assert.equal((await data()).fog.length, 21 * 14)
    await press(gm, 'Hex settings')
    assert.equal(await named(gm, swap).getAttribute('aria-checked'), 'false')
    await clicks(gm, swap)
    await action(gm, 'Apply hex settings')
    assert.equal((await data()).fog.length, 0)
    await press(gm, 'Player display')
    await action(gm, 'TV setup')
    await clicks(gm, 'Use physical miniatures')
    await clicks(gm, 'Lock table')
    await close(gm)
    assert.ok(await btn(gm, 'Align hex grid').isDisabled())
    await press(gm, 'Hex settings')
    assert.ok(await btn(gm, 'Align to map').isDisabled())
    await close(gm)
    assert.deepEqual(unexpected, [])
  })
  test('overland • compact screens, vertical neighbors, pan between centers, rotation and drag corrections', async t => {
    const { gm, ctx, unexpected } = await offlineTable(t)
    t.after(() => ctx.close())
    await press(gm, 'Travel')
    await action(gm, 'Hex travel')
    await action(gm, 'Align to map')
    const panel = gm.locator('.hex-fit-window'),
      art = gm.locator('.hex-fit-art')
    await see(gm, art)
    await gm.getByText('Fine adjustments', { exact: true }).click()
    for (const [width, height] of [
      [320, 568],
      [667, 375],
      [820, 660],
      [1280, 720],
    ]) {
      await gm.setViewportSize({ width, height })
      await gm.waitForTimeout(170)
      const dims = await dialog(gm).evaluate(d =>
        [
          d,
          ...d.querySelectorAll(
            '.modal-body,.modal-foot,.hex-fit-panel,.hex-fit-tools,.hex-overlay-controls',
          ),
        ].map(el => [el.className, el.scrollWidth, el.clientWidth]),
      )
      const foot = await dialog(gm).locator('.modal-foot').boundingBox()
      assert.ok(
        dims.every(([, a, b]) => a <= b + 1),
        width + ' ' + JSON.stringify(dims),
      )
      assert.ok(foot.y + foot.height <= height)
      assert.ok((await panel.boundingBox()).height >= 94)
    }
    await action(gm, 'Zoom into map')
    const at = async (x, y) => {
      const frame = await art.boundingBox()
      return [frame.x + frame.width * x, frame.y + frame.height * y]
    }
    await gm.mouse.click(...(await at(0.48, 0.4)))
    await action(gm, 'Pan')
    await drag(gm, panel, -30, -20)
    assert.ok(await btn(dialog(gm), 'Use alignment').isDisabled())
    await action(gm, 'Pick centers')
    await gm.mouse.click(...(await at(0.48, 0.5)))
    await checkText(dialog(gm), 'Flat top')
    assert.ok(await btn(dialog(gm), 'Use alignment').isEnabled())
    const val = async n => Number(await named(gm, n).inputValue())
    assert.ok(Math.abs(await val('Angle (°)')) < 0.01)
    await clicks(gm, 'Match printed tilt')
    await gm.mouse.move(...(await at(0.48, 0.5)))
    await gm.mouse.down()
    await gm.mouse.move(...(await at(0.49, 0.5)), { steps: 4 })
    await gm.mouse.up()
    assert.ok((await val('Angle (°)')) < -7)
    await named(gm, 'Height (%)').fill('108')
    const start = await val('Center X (px)')
    await drag(gm, panel, 50, -12)
    assert.ok((await val('Center X (px)')) > start + 20)
    await action(gm, 'Use alignment')
    await action(gm, 'Start hex travel')
    const h = await hexState(gm)
    assert.equal(h.orientation, 'flat')
    assert.ok(h.angle < -7 && h.angle > -10)
    assert.equal(h.stretch, 1.08)
    await press(gm, 'Move travel party')
    await boardAction(gm, 8.5, 7)
    const saved = await hexState(gm)
    const b = { hex: saved, aspect: 1.5 }
    const p = hexCenter(b, readHex(saved.pin))
    assert.ok(Math.abs(p.x - 8.5 / 21) < 0.05 && Math.abs(p.y - 0.5) < 0.06)
    await gm.reload()
    await see(gm, gm.locator('.travel-pin'))
    assert.deepEqual(await hexState(gm), saved)
    // The player plate must use exactly the same rotated and stretched cells.
    const tv = await popup(gm)
    await action(gm, 'Done')
    await press(gm, 'Travel')
    await action(gm, 'Hex travel')
    await press(gm, 'Reveal hexes')
    await boardAction(gm, p.x * 21, p.y * 14)
    await see(tv, tv.locator('.travel-pin'))
    const neighbor = hexCenter(b, { ...readHex(saved.pin), q: readHex(saved.pin).q + 1 })
    const shade = async pos => Math.max(...(await pixels(tv, pos.x * 21, pos.y * 14)).slice(0, 3))
    await eventually(async () => (await shade(p)) > 24, 'The reloaded pin sits on revealed terrain')
    assert.ok((await shade(neighbor)) < 24)
    assert.deepEqual(unexpected, [])
  })

  test('overland • partial square fog survives, with accessible party and route controls in narrow views', async t => {
    const { gm, ctx, unexpected } = await offlineTable(t)
    t.after(() => ctx.close())
    await press(gm, 'Battle map')
    await mapCommand(gm, 'Fog of war')
    await press(gm, 'Cover all')
    await press(gm, 'Reveal')
    await boardAction(gm, 7.5, 5.5)
    await press(gm, 'Travel')
    await action(gm, 'Hex travel')
    await checkText(dialog(gm), 'Square fog still hides parts')
    assert.equal(await named(gm, 'Replace full square fog with dark hexes').count(), 0)
    await clicks(gm, 'Record party route')
    await action(gm, 'Start hex travel')
    await press(gm, 'Move travel party')
    await boardAction(gm, 6.5, row)
    await boardAction(gm, 8.5, row)
    const c = await exportGame(gm)
    const current = c.scenes.find(s => s.id === c.scene).board
    assert.ok(current.fog.length > 0 && current.fog.length < 21 * 14)
    assert.deepEqual(current.hex.route, ['2,8', '4,8'])
    for (const [width, height] of [
      [1024, 768],
      [390, 844],
      [320, 568],
      [667, 375],
    ]) {
      await gm.setViewportSize({ width, height })
      await gm.waitForTimeout(170)
      await snap(gm, 'party-layout-' + width)
      const boxes = await gm.locator('.party-tools, .party-tools button, .hex-palette').evaluateAll(els =>
        els.map(el => {
          const { left, right, top, bottom } = el.getBoundingClientRect()
          return [
            el.getAttribute('aria-label') || el.className,
            left,
            right,
            top,
            bottom,
            el.scrollWidth - el.clientWidth,
          ]
        }),
      )
      assert.ok(
        boxes.length >= 5 &&
          boxes.every(
            ([, l, r, t, b, w]) => l >= -1 && r <= width + 1 && t >= -1 && b <= height + 1 && w <= 2,
          ),
        width + ' ' + JSON.stringify(boxes),
      )
      const hint = boxes.find(([name]) => name.includes('party-tools'))
      const rail = boxes.find(([name]) => name === 'Hex travel tools')
      assert.ok(
        hint[3] >= rail[4] || hint[1] >= rail[2],
        'Route should not overlap palette at ' + width + ' ' + JSON.stringify({ hint, rail }),
      )
      await press(gm, 'Edit route')
      const fits = await dialog(gm).evaluate(d =>
        [d, ...d.querySelectorAll('.modal-body,.modal-foot,.route-stop')].every(
          el => el.scrollWidth <= el.clientWidth + 1,
        ),
      )
      assert.ok(fits, 'Stops at ' + width)
      await action(gm, 'Done')
    }
    assert.deepEqual(unexpected, [])
  })
  test('overland • practice print from a dark scene, carry a painted road through realignment and undo', async t => {
    const { gm, ctx, unexpected } = await offlineTable(t, { viewport: { width: 1520, height: 930 } })
    t.after(() => ctx.close())
    const tv = await popup(gm)
    await action(gm, 'Done')
    await press(gm, 'Scenes')
    await action(gm, 'Add scene')
    await named(gm, 'Scene name').fill('The Long Road')
    await action(gm, 'Dark')
    await action(gm, 'Map')
    await printedMap(gm)
    await action(gm, 'Create scene')
    await press(gm, 'Travel')
    await action(gm, 'Hex travel')
    await action(gm, 'Align to map')
    const art = gm.locator('.hex-fit-art')
    await see(gm, art)
    const view = await art.boundingBox()
    const y = i => 49 + i * 38 * Math.sqrt(3)
    await named(gm, 'Steps between centers').fill('5')
    for (const x of [302, 682])
      await gm.mouse.click(view.x + (x * view.width) / 1224, view.y + (y(4) * view.height) / 788)
    await action(gm, 'Use alignment')
    await clicks(gm, 'Show hex grid')
    await action(gm, 'Start hex travel')
    await see(gm, btn(gm, 'Cycle hexes'))
    const cell = (i, j) => [((74 + (i + (j % 2) / 2) * 76) * 21) / 1224, (y(j) * 14) / 788]
    const touch = (i, j) => boardAction(gm, ...cell(i, j))
    const line = (i, j, end) => boardAction(gm, ...cell(i, j), ...cell(end, j))
    const pixel = async (i, j) => (await pixels(tv, ...cell(i, j)))[0]
    await see(tv, tv.locator('.battle-art'))
    await eventually(async () => (await pixel(8, 4)) < 25, 'Initially dark for the players')
    await press(gm, 'Dim hexes')
    await line(2, 4, 10)
    await line(1, 7, 7)
    await press(gm, 'Opaque hexes')
    await line(8, 7, 10)
    await press(gm, 'Reveal hexes')
    await line(1, 6, 9)
    await line(3, 5, 9)
    await press(gm, 'Move travel party')
    await touch(4, 6)
    await see(tv, tv.locator('.travel-pin'))
    await gm.mouse.move(50, 32)
    await snap(gm, 'expedition-print-pin')
    await clicks(gm, 'Record route')
    await touch(6, 5)
    await touch(8, 6)
    await touch(9, 5)
    await gm.mouse.move(50, 32)
    await snap(gm, 'expedition-print-road')
    await eventually(async () => (await pixel(5, 6)) > 90, 'Road is visible')
    assert.ok((await pixel(5, 3)) < 25)
    await snap(tv, 'expedition-print-tv')
    const travelPin = page => page.locator('.travel-pin').boundingBox()
    const [pin, live, map] = await Promise.all([
      travelPin(gm),
      travelPin(tv),
      gm.locator('.plane').boundingBox(),
    ])
    // Try moving the last stop without disclosing it to the players.
    await gm.mouse.move(pin.x + pin.width / 2, pin.y + pin.height / 2)
    await gm.mouse.down()
    const [cx, cy] = cell(5, 5)
    await gm.mouse.move(map.x + (cx * map.width) / 21, map.y + (cy * map.height) / 14, { steps: 6 })
    await checkText(gm.locator('.party-prompt'), 'Release to place')
    assert.ok((await travelPin(gm)).x < pin.x - 100)
    assert.deepEqual(await travelPin(tv), live)
    await gm.keyboard.press('Escape')
    await gm.mouse.up()
    await see(gm, btn(gm, 'Edit route'))
    assert.deepEqual(await travelPin(gm), pin)
    assert.deepEqual(await travelPin(tv), live)
    await press(gm, 'Edit route')
    await snap(gm, 'expedition-print-stops')
    await action(gm, 'Done')
    const prev = await hexState(gm)
    assert.equal(prev.route.length, 4)
    assert.ok(Math.abs(prev.columns - 1224 / 76) < 0.1)
    await press(gm, 'Align hex grid')
    await action(gm, 'Shift hex grid left')
    await action(gm, 'Use alignment')
    assert.equal(await named(gm, 'Map cover').inputValue(), 'hidden')
    await named(gm, 'Map cover').selectOption('keep')
    await action(gm, 'Apply hex settings')
    const after = await hexState(gm)
    assert.notEqual(prev.dx, after.dx)
    assert.deepEqual(prev.route, after.route)
    assert.deepEqual(prev.cells, after.cells)
    await eventually(async () => (await pixel(5, 6)) > 90, 'Carry keeps the road visible')
    await press(gm, 'Undo map change')
    assert.deepEqual(await hexState(gm), prev)
    await press(gm, 'Align hex grid')
    await action(gm, 'Shift hex grid left')
    await action(gm, 'Use alignment')
    await action(gm, 'Apply hex settings')
    await eventually(async () => (await pixel(5, 6)) < 25, 'Safer default covers old road')
    await tv.locator('.travel-pin').waitFor({ state: 'detached' })
    await press(gm, 'Undo map change')
    await see(tv, tv.locator('.travel-pin'))
    await eventually(async () => (await pixel(5, 6)) > 90, 'Undo restores the previous cover')
    assert.deepEqual(unexpected, [])
  })

  test('overland • match an uploaded hex print by centers, inspect the far edge and keep the private draft off the TV', async t => {
    const { gm, ctx, unexpected } = await offlineTable(t, { viewport: { width: 1510, height: 970 } })
    t.after(() => ctx.close())
    await press(gm, 'Battle map')
    await mapCommand(gm, 'Map settings')
    await printedMap(gm)
    await close(gm)
    const tv = await popup(gm)
    await action(gm, 'Done')
    const before = await tv.locator('.plane').boundingBox()
    const original = await tv.locator('.battle-art').getAttribute('src')
    await press(gm, 'Travel')
    await action(gm, 'Hex travel')
    await action(gm, 'Align to map')
    const panel = gm.locator('.hex-fit-window'),
      art = gm.locator('.hex-fit-art')
    await see(gm, art)
    await gm.locator('.hex-fit-art img').evaluate(img => img.decode())
    const at = async (x, y) => {
      const box = await art.boundingBox()
      return [box.x + (box.width * x) / 1224, box.y + (box.height * y) / 788]
    }
    const v = 49 + (4 * 76 * Math.sqrt(3)) / 2
    const click = async (x, y) => gm.mouse.click(...(await at(x, y)))
    const val = async n => Number(await named(gm, n).inputValue())
    await click(302, v)
    assert.ok(await btn(dialog(gm), 'Use alignment').isDisabled())
    await click(378, v)
    await checkText(dialog(gm), 'Point up')
    await snap(gm, 'expedition-align-neighbor')
    await action(gm, 'Pick centers')
    await named(gm, 'Steps between centers').fill('8')
    await gm.mouse.move(...(await at(302, v)))
    await gm.mouse.down()
    await gm.mouse.move(...(await at(910, v)), { steps: 8 })
    await gm.mouse.up()
    await gm.locator('.hex-fit-window line').waitFor({ state: 'attached' })
    await snap(gm, 'expedition-align')
    await gm.getByText('Fine adjustments', { exact: true }).click()
    assert.ok(Math.abs((await val('Spacing (px)')) - 76) < 0.3)
    await named(gm, 'Spacing (px)').fill('76')
    await named(gm, 'Center X (px)').fill('301')
    await named(gm, 'Center Y (px)').fill(String(v + 1))
    await action(gm, 'Shift hex grid right')
    await action(gm, 'Shift hex grid up')
    assert.equal(await val('Center X (px)'), 302)
    assert.ok(Math.abs((await val('Center Y (px)')) - v) < 0.001)
    await panel.click()
    await gm.keyboard.press('Shift+ArrowRight')
    assert.equal(await val('Center X (px)'), 302.1)
    await gm.keyboard.press('Shift+ArrowLeft')
    await action(gm, 'Zoom into map')
    await action(gm, 'Pan')
    const left = await art.boundingBox()
    await drag(gm, panel, -180, -30)
    assert.ok((await art.boundingBox()).x < left.x - 176)
    await action(gm, 'Gold preview lines')
    await snap(gm, 'expedition-align-zoom')
    await action(gm, 'Fit map')
    assert.deepEqual(await tv.locator('.plane').boundingBox(), before)
    assert.equal(await tv.locator('.battle-art').getAttribute('src'), original)
    await action(gm, 'Use alignment')
    assert.ok(Math.abs((await val('Hex spacing across')) - 1224 / 76) < 0.001)
    await action(gm, 'Start hex travel')
    await see(gm, gm.locator('.hex-grid'))
    await eventually(
      async () => Math.max(...(await pixels(tv, 10, 7)).slice(0, 3)) < 24,
      'New map starts dark',
    )
    // Click a distant center, not one of the two used to align the print.
    const x = 1062,
      y = 49 + (8 * 76 * Math.sqrt(3)) / 2
    const touch = async () => boardAction(gm, (x * 21) / 1224, (y * 14) / 788)
    await touch()
    await touch()
    await touch()
    await eventually(
      async () => (await pixels(tv, ((x + 14) * 21) / 1224, (y * 14) / 788))[0] > 90,
      'The printed center is exposed',
    )
    assert.ok((await pixels(tv, ((x - 47) * 21) / 1224, (y * 14) / 788))[0] < 28, 'Neighbor stays hidden')
    await press(gm, 'Move travel party')
    await touch()
    await see(tv, tv.locator('.travel-pin'))
    const bounds = await tv.locator('.plane').boundingBox(),
      pin = await tv.locator('.travel-pin').boundingBox()
    assert.ok(Math.abs((pin.x + pin.width / 2 - bounds.x) / bounds.width - x / 1224) < 0.001)
    assert.ok(Math.abs((pin.y + pin.height / 2 - bounds.y) / bounds.height - y / 788) < 0.001)
    await press(gm, 'Align hex grid')
    await action(gm, 'Shift hex grid right')
    await action(gm, 'Cancel')
    await action(gm, 'Cancel')
    const h = await hexState(gm)
    assert.ok(Math.abs(h.columns - 1224 / 76) < 1e-6)
    const marker = hexCenter({ hex: h, aspect: 1224 / 788 }, readHex(h.pin))
    assert.ok(Math.abs(marker.x * 1224 - x) < 0.005 && Math.abs(marker.y * 788 - y) < 0.005)
    assert.deepEqual(hexAt({ hex: h, aspect: 1224 / 788 }, { x: x / 1224, y: y / 788 }), readHex(h.pin))
    await gm.reload()
    await see(gm, gm.locator('.travel-pin'))
    assert.deepEqual(await hexState(gm), h)
    assert.deepEqual(unexpected, [])
  })
}
