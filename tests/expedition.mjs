import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import assert from 'node:assert/strict'

export default function expeditionTests({
  offlineTable,
  make,
  showTab,
  campaigns,
  panel,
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
  asHost,
  guest,
  mapCommand,
  boardAction,
  pixels,
  snap,
  drag,
}) {
  test('expedition • edit initiative and retype a single barrier offline without losing a turn or adjacent walls', async t => {
    const { ctx, gm, unexpected } = await offlineTable(t)
    t.after(() => ctx.close())
    await checkText(gm.locator('.order-row.active'), 'Lyra')
    const adjust = async (name, value, key) => {
      await press(gm, 'Edit Initiative score · ' + name)
      const input = named(gm, 'Initiative score · ' + name)
      await input.fill(value)
      if (key === 'Enter') await snap(gm, 'expedition-initiative')
      await input.press(key)
    }
    await adjust('Selene Voss', '29', 'Escape')
    assert.equal(await btn(gm, 'Edit Initiative score · Selene Voss').innerText(), '8')
    await adjust('Selene Voss', '27', 'Enter')
    await press(gm, 'Sort tracker by score')
    await checkText(gm.locator('.order-row').first(), 'Selene')
    await checkText(gm.locator('.order-row.active'), 'Lyra')
    await press(gm, 'Battle map')
    await press(gm, 'Walls')
    await boardAction(gm, 5, 4, 12, 4)
    await boardAction(gm, 12, 4, 12, 10)
    const right = async (x, y) => {
      const box = await gm.locator('.plane').boundingBox()
      await gm.mouse.click(box.x + (x * box.width) / 21, box.y + (y * box.height) / 14, { button: 'right' })
      await see(gm, dialog(gm))
    }
    await right(8, 4)
    await action(gm, 'Window')
    await action(gm, 'Save window')
    await right(8, 4)
    assert.equal(await btn(dialog(gm), 'Window').getAttribute('aria-pressed'), 'true')
    await action(gm, 'Door')
    await clicks(gm, 'Locked door')
    await clicks(gm, 'Secret door')
    await snap(gm, 'expedition-barrier')
    await action(gm, 'Save door')
    await right(12, 7)
    assert.equal(await btn(dialog(gm), 'Wall').getAttribute('aria-pressed'), 'true')
    await action(gm, 'Cancel')
    await press(gm, 'Finish walls')
    await see(gm, btn(gm, 'Secret door 1'))
    await right(8, 4)
    await action(gm, 'Wall')
    await action(gm, 'Save wall')
    assert.equal(await gm.locator('.door-hit').count(), 0)
    await press(gm, 'Undo map change')
    await press(gm, 'Secret door 1')
    assert.equal(await named(gm, 'Locked door').getAttribute('aria-checked'), 'true')
    await action(gm, 'Cancel')
    await press(gm, 'Undo map change')
    await right(8, 4)
    assert.equal(await btn(dialog(gm), 'Window').getAttribute('aria-pressed'), 'true')
    await action(gm, 'Cancel')
    await gm.reload()
    await checkText(gm.locator('.order-row').first(), 'Selene')
    await right(8, 4)
    assert.equal(await btn(dialog(gm), 'Window').getAttribute('aria-pressed'), 'true')
    assert.deepEqual(unexpected, [])
  })

  test('expedition • lifting a finger after a wall hold does not click through to the new editor', async t => {
    const { ctx, gm, unexpected } = await offlineTable(t, {
      hasTouch: true,
      isMobile: true,
      viewport: { width: 1280, height: 800 },
    })
    t.after(() => ctx.close())
    const file = JSON.parse(await readFile('examples/Rainmoot-Crossing.adventure.json', 'utf8'))
    // The middle segment is under the Wall option when the editor opens.
    const walls = ['wall', 'window', 'door'].map((kind, i) => ({
      a: { x: (i + 1) / 5, y: 0.32 },
      b: { x: (i + 2) / 5, y: 0.32 },
      kind,
    }))
    file.scenes[0].board.walls = walls
    await campaigns(gm)
    await dialog(gm)
      .locator('input[type=file]')
      .setInputFiles({
        name: 'tablet.adventure.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(file)),
      })
    await checkText(gm.locator('.campaign'), file.name)
    await btn(gm, 'Walls').tap()
    const touch = await ctx.newCDPSession(gm)
    const box = await gm.locator('.plane').boundingBox()
    const point = { x: box.x + box.width / 2, y: box.y + box.height * 0.32 }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    const option = btn(dialog(gm), 'Window')
    await see(gm, option)
    assert.equal(await option.getAttribute('aria-pressed'), 'true')
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await gm.evaluate(
      () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    assert.equal(await option.getAttribute('aria-pressed'), 'true')
    await btn(dialog(gm), 'Wall').tap()
    await btn(dialog(gm), 'Save wall').tap()
    await btn(gm, 'Finish walls').tap()
    await campaigns(gm)
    const saved = gm.waitForEvent('download')
    await action(gm, 'Export current')
    const after = JSON.parse(await readFile(await (await saved).path(), 'utf8'))
    assert.deepEqual(after.scenes[0].board.walls, [walls[0], { ...walls[1], kind: 'wall' }, walls[2]])
    assert.deepEqual(unexpected, [])
  })

  test('expedition • announcements are private drafts, fit the TV and a phone and disappear under blackout', async t => {
    const gm = await make()
    t.after(() => gm.context().close())
    const player = await guest(await asHost(gm), 'Remote ranger', 390, 844)
    t.after(() => player.context().close())
    await close(gm)
    const tv = await popup(gm)
    await action(gm, 'Announce')
    const line = 'The gates of Emberfall close at midnight'
    await named(gm, 'Announcement text').fill(line)
    await named(gm, 'Position').selectOption('Top')
    await named(gm, 'Font').selectOption('Crimson')
    await named(gm, 'Text size').fill('10')
    await checkText(gm.locator('.announcement-sample'), line)
    await snap(gm, 'expedition-announce')
    for (const p of [tv, player]) assert.equal(await p.locator('.announcement').count(), 0)
    await action(gm, 'Show announcement')
    for (const p of [tv, player]) {
      await checkText(p.locator('.announcement.at-Top'), line)
      assert.match(
        await p.locator('.announcement > div').evaluate(el => getComputedStyle(el).fontFamily),
        /Crimson/,
      )
    }
    await snap(tv, 'expedition-message')
    await action(gm, 'Edit announcement')
    const long = 'North! '.repeat(44).trim()
    await named(gm, 'Announcement text').fill(long)
    await named(gm, 'Font').selectOption('Inter')
    await named(gm, 'Text size').fill('14')
    await action(gm, 'Update announcement')
    for (const p of [tv, player]) {
      await checkText(p.locator('.announcement'), long)
      const box = await p.locator('.announcement').boundingBox(),
        words = await p.locator('.announcement > div').boundingBox()
      assert.ok(
        words.width <= box.width + 1 && words.height <= box.height + 1,
        JSON.stringify({ box, words }),
      )
    }
    await action(gm, 'Black out')
    for (const p of [tv, player]) {
      await see(p, p.locator('.blackout'))
      assert.equal(await p.locator('.announcement').count(), 0)
    }
    await action(gm, 'Reveal screen')
    await checkText(tv.locator('.announcement'), long)
    await action(gm, 'End announcement')
    for (const p of [tv, player]) await p.locator('.announcement').waitFor({ state: 'detached' })
  })

  test('expedition • calendar and scene danger reach both screens without sharing other months or replacing private names', async t => {
    const gm = await make()
    t.after(() => gm.context().close())
    const player = await guest(await asHost(gm), 'Fenn')
    t.after(() => player.context().close())
    await close(gm)
    const tv = await popup(gm)
    await action(gm, 'Done')
    await press(gm, 'Scene settings')
    await named(gm, 'Danger level').selectOption('Risky')
    await clicks(gm, 'Hide location name')
    await action(gm, 'Save scene')
    await showTab(gm, 'Travel')
    await action(gm, 'Calendar')
    await action(gm, 'Import & export')
    await named(gm, 'Import calendar file').setInputFiles('examples/Wayfarer.calendar.json')
    await see(gm, btn(gm, 'Next day'))
    await action(gm, 'Next day')
    await snap(gm, 'expedition-date')
    await action(gm, 'Next day')
    assert.equal(await named(gm, 'Month').inputValue(), '4')
    assert.equal(await named(gm, 'Day').inputValue(), '1')
    await action(gm, 'Months')
    await named(gm, 'Month 4 name').fill('First Light')
    await named(gm, 'Month 4 days').fill('14')
    await snap(gm, 'expedition-months')
    await action(gm, 'Date')
    await action(gm, 'Day 13')
    await action(gm, 'Import & export')
    const download = gm.waitForEvent('download')
    await action(gm, 'Export calendar')
    assert.match((await download).suggestedFilename(), /calendar\.json/)
    for (const p of [tv, player]) {
      await checkText(p.locator('.scene-almanac'), 'Risky')
      assert.doesNotMatch(await p.locator('body').innerText(), /First Light|Emberfall Keep/)
    }
    await action(gm, 'Save calendar')
    await action(gm, 'Advance one day')
    await showTab(gm, 'Turns')
    for (const p of [tv, player]) {
      await checkText(p.locator('.scene-almanac'), '14 First Light, 147')
      assert.doesNotMatch(await p.locator('body').innerText(), /Rainmoot|Wayfarer|Emberfall Keep/)
    }
    await snap(tv, 'expedition-date-tv')
    await press(gm, 'Next scene')
    await checkText(tv.locator('.scene-almanac'), '14 First Light, 147')
    await eventually(
      async () => !(await tv.locator('.scene-almanac [data-danger]').count()),
      'Danger belongs to one scene',
    )
    await showTab(gm, 'Travel')
    await action(gm, 'Advance one day')
    await checkText(tv.locator('.scene-almanac'), '1 Long Sun, 147')
    await action(gm, 'Calendar')
    await clicks(gm, 'Show date to players')
    await action(gm, 'Save calendar')
    for (const p of [tv, player]) await p.locator('.scene-almanac').waitFor({ state: 'detached' })
    await showTab(gm, 'Turns')
    await gm.reload()
    await showTab(gm, 'Travel')
    await checkText(panel(gm), '1 Long Sun, 147')
  })

  test('expedition • plain scenes need no artwork and dark backdrops preserve the map, title and date on both screens', async t => {
    const gm = await make(1440, 900)
    t.after(() => gm.context().close())
    const player = await guest(await asHost(gm), 'Ash')
    t.after(() => player.context().close())
    await close(gm)
    const tv = await popup(gm)
    await action(gm, 'Done')
    await showTab(gm, 'Scenes')
    await action(gm, 'Add scene')
    assert.equal(await btn(dialog(gm), 'Blank').getAttribute('aria-pressed'), 'true')
    await named(gm, 'Scene name').fill('The quiet road')
    await action(gm, 'Create scene')
    const check = async color => {
      for (const p of [gm, tv, player]) {
        await eventually(
          () =>
            p
              .locator((p === gm ? '.stage' : '.projection') + ' .backdrop')
              .evaluateAll(
                (nodes, rgb) =>
                  nodes.some(n => getComputedStyle(n).backgroundColor === rgb && !n.querySelector('img')),
                color,
              ),
          'No artwork request for ' + color,
        )
        await checkText(p.locator('h1'), 'The quiet road')
      }
    }
    await check('rgb(100, 107, 118)')
    await gm.getByTitle('Edit current scene').click()
    await action(gm, 'Map')
    await action(gm, 'Stone Circle')
    await action(gm, 'Scene')
    await action(gm, 'Dark')
    await named(gm, 'Danger level').selectOption('Risky')
    await snap(gm, 'expedition-dark')
    await action(gm, 'Save scene')
    await check('rgb(0, 0, 0)')
    await showTab(gm, 'Travel')
    await action(gm, 'Calendar')
    await action(gm, 'Save calendar')
    await showTab(gm, 'Turns')
    for (const p of [tv, player]) {
      await checkText(p.locator('.scene-almanac'), '1 January, 1')
      await checkText(p.locator('.scene-almanac'), 'Risky')
    }
    await campaigns(gm)
    const file = gm.waitForEvent('download')
    await action(gm, 'Export current')
    const bytes = await readFile(await (await file).path())
    const saved = JSON.parse(bytes)
    const place = saved.scenes.find(s => s.id === saved.scene)
    assert.equal(place.art, 'dark')
    assert.equal(place.board.image, 'art/woods.webp')
    await close(gm)
    await gm.getByTitle('Edit current scene').click()
    await action(gm, 'Blank')
    await action(gm, 'Save scene')
    await check('rgb(100, 107, 118)')
    await gm.getByTitle('Edit current scene').click()
    await action(gm, 'Whisperwood')
    await action(gm, 'Save scene')
    for (const p of [tv, player]) await see(p, p.locator('.projection .artwork'))
  })

  test('expedition • hex travel sends flattened cover and only a visible party marker to the TV and online room', async t => {
    const gm = await make(1550, 960)
    t.after(() => gm.context().close())
    const player = await guest(await asHost(gm), 'Vale')
    t.after(() => player.context().close())
    await close(gm)
    const tv = await popup(gm)
    await action(gm, 'Done')
    await showTab(gm, 'Travel')
    await snap(gm, 'expedition-travel')
    await action(gm, 'Hex travel')
    await snap(gm, 'expedition-hex-setup')
    assert.equal(await named(gm, 'Starting cover').inputValue(), 'hidden')
    await named(gm, 'Starting cover').selectOption('clear')
    await clicks(gm, 'Record party route')
    await action(gm, 'Start hex travel')
    await press(gm, 'Party pin')
    const row = 1 / Math.sqrt(3) + Math.sqrt(3) * 4
    await boardAction(gm, 5.5, row)
    await boardAction(gm, 8.5, row)
    await checkText(gm.locator('.hex-hint'), '3 hexes · 18 mi')
    for (const p of [tv, player]) {
      await see(p, p.locator('.travel-pin'))
      const pin = await p.locator('.travel-pin').boundingBox()
      assert.ok(Math.abs(pin.width - pin.height) < 1 && pin.width <= 54)
      assert.equal(await p.locator('.hex-route').count(), 0)
      await see(p, btn(p, 'Goblin Scout token'))
    }
    await press(gm, 'Hide hexes')
    // The scout starts exactly on a shared edge. A click on its center
    // should target the same tile used by the sight engine.
    await boardAction(gm, 14.5, 6.5)
    for (const p of [tv, player]) {
      await eventually(
        async () => !(await btn(p, 'Goblin Scout token').count()),
        'Hidden hex protects its token',
      )
      await eventually(
        async () => Math.max(...(await pixels(p, 14, row - Math.sqrt(3) / 2)).slice(0, 3)) < 24,
        'Hidden art actually black',
      )
    }
    await press(gm, 'Opaque hexes')
    await boardAction(gm, 11.5, row, 15.5, row)
    for (const p of [tv, player]) {
      await eventually(async () => {
        const [r, g, b] = await pixels(p, 13.5, row)
        return Math.abs(r - 51) < 7 && Math.abs(g - 67) < 7 && Math.abs(b - 82) < 7
      }, 'Opaque hex exports a flat tile')
    }
    await press(gm, 'Dim hexes')
    await boardAction(gm, 5.5, row, 6.5, row)
    await snap(gm, 'expedition-hex')
    await snap(tv, 'expedition-hex-tv')
    await press(gm, 'Hide hexes')
    await boardAction(gm, 8.5, row)
    await tv.locator('.travel-pin').waitFor({ state: 'detached' })
    await press(gm, 'Undo map change')
    await see(tv, tv.locator('.travel-pin'))
    await press(gm, 'Reveal hexes')
    // The scout starts exactly on a shared edge. A click on its center
    // should target the same tile used by the sight engine.
    await boardAction(gm, 14.5, 6.5)
    await see(tv, btn(tv, 'Goblin Scout token'))
    await press(gm, 'Finish hex travel')
    await press(gm, 'Measure distance')
    const z = await gm.locator('.plane').boundingBox()
    await gm.mouse.move(z.x + (z.width * 5.5) / 21, z.y + (z.height * row) / 14)
    await gm.mouse.down()
    await gm.mouse.move(z.x + (z.width * 8.5) / 21, z.y + (z.height * row) / 14, { steps: 8 })
    await checkText(gm.locator('.measure-label'), '3 hexes · 18 mi')
    await gm.mouse.up()
    await showTab(gm, 'Travel')
    await action(gm, 'Hex travel')
    await press(gm, 'Hex settings')
    await action(gm, 'Use squares')
    await see(gm, gm.locator('.grid-overlay'))
    await see(gm, gm.locator('.hex-cover'))
    assert.equal(await gm.locator('.travel-pin').count(), 0)
    await gm.reload()
    await see(gm, gm.locator('.hex-cover'))
    await showTab(gm, 'Travel')
    await action(gm, 'Hex travel')
    await named(gm, 'Hex orientation').selectOption('flat')
    await action(gm, 'Start hex travel')
    await see(gm, gm.locator('.hex-grid'))
    await checkText(gm.locator('.hex-hint'), 'Click to cycle')
    await see(gm, gm.locator('.travel-pin'))
    const reopened = await popup(gm)
    for (const p of [reopened, player]) {
      await see(p, p.locator('.battle-art'))
      await eventually(
        async () => Math.max(...(await pixels(p, 8.5, row)).slice(0, 3)) < 25,
        'Realigned cover is dark',
      )
      assert.equal(await p.locator('.travel-pin').count(), 0)
    }
  })

  test('campsite • a private preview, real fire, roleplaying, event cue and dawn on the offline TV', async t => {
    const { ctx, gm, unexpected } = await offlineTable(t)
    t.after(() => ctx.close())
    await campaigns(gm)
    await dialog(gm).locator('input[type=file]').setInputFiles('examples/Rainmoot-Crossing.adventure.json')
    await checkText(gm.locator('.campaign'), 'Rainmoot Crossing')
    await showTab(gm, 'Scenes')
    await gm.getByTitle('Switch to The Willow Ring').click()
    const tv = await popup(gm)
    await tv.setViewportSize({ width: 1600, height: 900 })
    await action(gm, 'Done')
    await showTab(gm, 'Travel')
    await action(gm, 'Camping')
    const stage = tv.locator('.camp-stage')
    const flame = stage.locator('canvas')
    await action(gm, 'Preview')
    await checkText(gm.locator('.camp-preview'), 'Firewood')
    assert.equal(await stage.count(), 0)
    await action(gm, 'Close preview')
    await clicks(gm, 'Roleplaying scenes')
    await action(gm, 'Show campsite')
    await checkText(stage, 'Making camp')
    await checkText(stage.locator('.camp-slot').first(), 'Sedge Vale')
    assert.equal(await flame.count(), 0)
    await tv.waitForTimeout(2300)
    await snap(tv, 'expedition-campsite-cold')
    for (const name of ['Ansel Moss', 'Kit Alder', 'Sedge Vale', 'Torren Pike']) {
      await action(gm, 'Task · ' + name)
      await named(gm, 'd20').fill('18')
      await action(gm, 'Record check')
      if (name === 'Ansel Moss') {
        await see(tv, flame)
        const pixels = () => flame.evaluate(el => el.toDataURL())
        const first = await pixels()
        await eventually(async () => (await pixels()) !== first, 'The flame animates')
        await tv.emulateMedia({ reducedMotion: 'reduce' })
        await see(tv, stage.locator('canvas[data-motion="still"]'))
        const steady = await pixels()
        await tv.waitForTimeout(140)
        assert.ok((await pixels()) === steady)
        await tv.emulateMedia({ reducedMotion: 'no-preference' })
        await see(tv, stage.locator('canvas[data-motion="animated"]'))
        await clicks(gm, 'PC nearby')
        await flame.waitFor({ state: 'detached' })
        await clicks(gm, 'PC nearby')
        await see(tv, flame)
      }
    }
    await action(gm, 'Begin watches')
    await checkText(stage, 'Roleplaying scene')
    await snap(gm, 'expedition-campsite-console')
    await snap(tv, 'expedition-campsite-story')
    const line = await stage.locator('.camp-cue p').innerText()
    await action(gm, 'Another prompt')
    await eventually(
      async () => (await stage.locator('.camp-cue p').innerText()) !== line,
      'Question changed',
    )
    await action(gm, 'End scene')
    for (const name of ['Jungle', 'Road', 'Dungeon', 'Forest']) {
      await named(gm, 'Environment').selectOption(name)
      await checkText(stage.locator('header'), name)
      await stage.locator('img').evaluate(im => im.decode())
      await snap(tv, 'expedition-campsite-' + name.toLowerCase())
    }
    await named(gm, 'GM watch notes').fill('Hidden entrance behind the alder')
    await action(gm, 'Check for events')
    await checkText(stage, 'Rolling events and encounters..')
    await snap(tv, 'expedition-campsite-events')
    await action(gm, 'Roll encounter d6')
    await checkText(dialog(gm), 'Rolled')
    await checkText(stage, 'Rolling events and encounters..')
    await action(gm, 'Show encounter')
    await checkText(stage.locator('.camp-cue p'), 'Encounter!')
    await snap(tv, 'expedition-campsite-encounter')
    await snap(gm, 'expedition-campsite-alert')
    const message = named(gm, 'Encounter message')
    await message.fill('A horn sounds in the woods!')
    await checkText(stage.locator('.camp-cue p'), 'Encounter!')
    await action(gm, 'Update message')
    await checkText(stage, 'A horn sounds in the woods!')
    assert.doesNotMatch(await stage.innerText(), /behind the alder|Rolled|Rolling events/)
    await action(gm, 'End encounter')
    await checkText(stage, 'Campfire lit')
    await clicks(gm, 'Sleep interrupted')
    await action(gm, 'Check for events')
    await action(gm, 'Finish rolling')
    await action(gm, 'Next watch')
    await checkText(stage, 'Second watch')
    await checkText(stage, 'Roleplaying scene')
    await tv.setViewportSize({ width: 390, height: 844 })
    await snap(tv, 'expedition-campsite-phone')
    await tv.setViewportSize({ width: 1600, height: 900 })
    await action(gm, 'Review rest')
    await checkText(stage, 'Breaking camp')
    assert.equal(await flame.count(), 0)
    await clicks(gm, 'Full rest · Kit Alder')
    await clicks(gm, 'Ration · Kit Alder')
    await action(gm, 'Finish rest')
    await checkText(stage, 'Morning summary')
    await checkText(stage, '1 watch interrupted')
    await checkText(stage, 'Full rest')
    await checkText(stage, '+2 temp HP')
    assert.doesNotMatch(await stage.innerText(), /behind the alder|Rolled|DC 12/)
    await snap(tv, 'expedition-campsite-morning')
    await action(gm, 'Done')
    await stage.waitFor({ state: 'detached' })
    await see(tv, tv.locator('.projection'))
    assert.deepEqual(unexpected, [])
  })
  test('campsite • generic actions need explicit publishing, TV and online obey blackout', async t => {
    const gm = await make(1440, 900)
    t.after(() => gm.context().close())
    const player = await guest(await asHost(gm), 'Birch')
    t.after(() => player.context().close())
    await close(gm)
    const tv = await popup(gm)
    await action(gm, 'Done')
    await showTab(gm, 'Travel')
    await action(gm, 'Camping')
    await action(gm, 'Jungle')
    await clicks(gm, 'Show campsite on start')
    await snap(gm, 'expedition-campsite-setup')
    await action(gm, 'Start camp')
    await named(gm, 'Task · Lyra Ashwood').fill('Secret clue')
    await action(gm, 'Watch 1 · Lyra Ashwood')
    for (const p of [tv, player]) {
      await checkText(p.locator('.camp-slot').first(), 'Lyra Ashwood')
      assert.doesNotMatch(await p.locator('.camp-stage').innerText(), /Secret clue/)
    }
    await named(gm, 'Task · Lyra Ashwood').fill('Mend the sail')
    await action(gm, 'Publish actions')
    await clicks(gm, 'Campfire')
    for (const p of [tv, player]) {
      await checkText(p.locator('.camp-stage'), 'Mend the sail')
      await checkText(p.locator('.camp-stage'), 'Fire out')
    }
    await gm.keyboard.press('b')
    for (const p of [tv, player]) await see(p, p.locator('.blackout'))
    await gm.keyboard.press('b')
    await action(gm, 'Begin watches')
    await action(gm, 'Check for events')
    await checkText(player.locator('.camp-stage'), 'Rolling events and encounters..')
    await named(gm, 'Encounter message').fill('Footsteps on the trail!')
    await action(gm, 'Show encounter')
    for (const p of [tv, player]) await checkText(p.locator('.camp-cue'), 'Footsteps on the trail!')
    await action(gm, 'Hide campsite')
    for (const p of [tv, player]) {
      await see(p, p.locator('.projection'))
      assert.equal(await p.locator('.announcement').count(), 0)
    }
    await named(gm, 'Encounter message').fill('  ')
    await action(gm, 'Show encounter')
    for (const p of [tv, player]) await checkText(p.locator('.announcement'), 'Encounter!')
    await action(gm, 'Next watch')
    for (const p of [tv, player]) await p.locator('.announcement').waitFor({ state: 'detached' })
  })
  test('expedition • camping resolves physical Shadowdark checks, shares only the watch and survives a night offline', async t => {
    const { ctx, gm, unexpected } = await offlineTable(t)
    t.after(() => ctx.close())
    await campaigns(gm)
    await action(gm, 'Play The Dawn Thief')
    await see(gm, gm.locator('.phase-crawl'))
    const tv = await popup(gm)
    await action(gm, 'Done')
    await showTab(gm, 'Travel')
    await action(gm, 'Calendar')
    await action(gm, 'Save calendar')
    await action(gm, 'Camping')
    const field = (label, value) => named(gm, label).fill(String(value))
    const choose = (label, value) => named(gm, label).selectOption(value)
    const pick = async (name, task) => {
      await action(gm, 'Task · ' + name)
      await choose('Camp task', task)
    }
    await field('Torches', 3)
    await field('Rations', 2)
    await clicks(gm, 'Show camp progress to players')
    await snap(gm, 'expedition-camp-setup')
    await action(gm, 'Start camp')
    await checkText(tv.locator('.scene-almanac'), 'Making camp')
    await pick('Liv Reed', 'Bed Down')
    await checkText(dialog(gm), 'Disadvantage')
    await action(gm, 'Enter physical dice')
    await field('d20 · 1', 18)
    await field('d20 · 2', 1)
    await action(gm, 'Record check')
    await checkText(gm.locator('.camp-result'), 'Failed')
    await action(gm, 'Undo latest check')
    await action(gm, 'Light fire · 3 torches')
    await action(gm, 'Supplies & map light')
    await choose('Campfire on map', { label: 'At Liv Reed' })
    await action(gm, 'Done editing')
    await clicks(gm, 'PC nearby')
    await checkText(dialog(gm), 'Disadvantage')
    await clicks(gm, 'PC nearby')
    assert.equal(await named(gm, 'DC').inputValue(), '12')
    await see(gm, btn(gm, 'Use digital dice'))
    await field('d20', 18)
    await action(gm, 'Record check')
    await checkText(gm.locator('.camp-result'), 'Protected rest')
    await pick('Tor Falcon', 'Hunt')
    await clicks(gm, 'Pushed during travel today')
    assert.equal(await btn(gm, 'Roll check').count(), 0)
    assert.equal(await btn(gm, 'Begin watches').isDisabled(), true)
    await clicks(gm, 'Pushed during travel today')
    await see(gm, btn(gm, 'Use digital dice'))
    await field('d20', 17)
    assert.equal(await btn(gm, 'Record check').isDisabled(), true)
    await field('d4 · 1', 3)
    await action(gm, 'Record check')
    await checkText(gm.locator('.camp-balance'), '5 rations')
    await pick('Bram Stone', 'Keep Watch')
    await choose('Watch', '1')
    await snap(gm, 'expedition-camp-tasks')
    await see(gm, btn(gm, 'Use digital dice'))
    await field('d20', 15)
    await action(gm, 'Record check')
    await pick('Runa Gale', 'Cook')
    await choose('Ability', 'INT')
    await see(gm, btn(gm, 'Use digital dice'))
    await field('d20', 13)
    await action(gm, 'Record check')
    await action(gm, 'Begin watches')
    await checkText(tv.locator('.scene-almanac'), 'First watch')
    await field('GM watch notes', 'Hidden map and sleeping wyrm')
    await clicks(gm, 'Sleep interrupted')
    await action(gm, 'Roll encounter d6')
    await action(gm, 'Next watch')
    await checkText(dialog(gm), 'Cannot be surprised')
    await checkText(tv.locator('.scene-almanac'), 'Second watch')
    assert.doesNotMatch(
      await tv.locator('body').innerText(),
      /sleeping wyrm|Cannot be surprised|rations|Protected rest/,
    )
    await snap(gm, 'expedition-camp-watch')
    await snap(tv, 'expedition-camp-tv')
    await action(gm, 'Review rest')
    await checkText(dialog(gm), 'No rest check needed')
    await clicks(gm, 'Ration · Liv Reed')
    await clicks(gm, 'Full rest · Liv Reed')
    await snap(gm, 'expedition-camp-dawn')
    await action(gm, 'Previous watch')
    await action(gm, 'Review rest')
    assert.equal(await named(gm, 'Ration · Liv Reed').getAttribute('aria-checked'), 'true')
    await action(gm, 'Finish rest')
    await checkText(gm.locator('.camp-balance'), '4 rations')
    await checkText(tv.locator('.scene-almanac'), '2 January, 1')
    await action(gm, 'Done')
    await showTab(gm, 'Turns')
    const row = gm.locator('.order-row').filter({ hasText: 'Liv Reed' })
    await checkText(row, '+2')
    await gm.waitForTimeout(350)
    await gm.reload()
    await checkText(row, '+2')
    await press(gm, 'Manage Liv Reed')
    await action(gm, 'Damage')
    await checkText(dialog(gm), '+1 temporary')
    await close(gm)
    await showTab(gm, 'Travel')
    await action(gm, 'Camping')
    await checkText(dialog(gm), 'Hidden map and sleeping wyrm')
    await action(gm, 'New camp')
    assert.equal(await named(gm, 'Rations').inputValue(), '4')
    assert.equal(await named(gm, 'Torches').inputValue(), '0')
    await action(gm, 'Back to report')
    await action(gm, 'Done')
    await action(gm, 'Advance one day')
    await showTab(gm, 'Turns')
    assert.doesNotMatch(await row.innerText(), /\+[12]/)
    assert.deepEqual(unexpected, [])
  })

  test('expedition • camping supports custom watch schedules, saved actions and a narrow GM screen', async t => {
    const { ctx, gm, unexpected } = await offlineTable(t)
    t.after(() => ctx.close())
    await showTab(gm, 'Travel')
    await action(gm, 'Camping')
    await gm.setViewportSize({ width: 375, height: 667 })
    const fits = async () =>
      assert.ok(
        await dialog(gm).evaluate(d =>
          [d, ...d.querySelectorAll('.modal-body,.modal-foot')].every(
            el => el.scrollWidth <= el.clientWidth + 1,
          ),
        ),
      )
    await named(gm, 'Watches').fill('3')
    await named(gm, 'Hours per watch').fill('2')
    await fits()
    await action(gm, 'Start camp')
    await named(gm, 'Task · Lyra Ashwood').fill('Dry the ropes')
    await action(gm, 'Begin watches')
    await clicks(gm, 'Lyra Ashwood')
    await action(gm, 'Next watch')
    await checkText(dialog(gm), '2–4 h')
    await named(gm, 'GM watch notes').fill('Hail')
    await fits()
    await snap(gm, 'expedition-camp-narrow')
    await close(gm)
    await gm.setViewportSize({ width: 1152, height: 680 })
    await gm.waitForTimeout(400)
    await gm.reload()
    await showTab(gm, 'Travel')
    await action(gm, 'Camping')
    assert.equal(await named(gm, 'GM watch notes').inputValue(), 'Hail')
    await action(gm, 'Previous watch')
    assert.equal(
      await gm.getByRole('switch', { name: 'Lyra Ashwood' }).getAttribute('aria-checked'),
      'true',
    )
    await action(gm, 'Next watch')
    await action(gm, 'Next watch')
    await action(gm, 'Review rest')
    await action(gm, 'Finish rest')
    await checkText(dialog(gm), 'Dry the ropes')
    assert.deepEqual(unexpected, [])
  })

  test('expedition • a campfire lights the locked tabletop and online map, keeps notes private and gives a player temporary HP', async t => {
    const gm = await make(1450, 900)
    t.after(() => gm.context().close())
    await campaigns(gm)
    await action(gm, 'Play The Dawn Thief')
    await see(gm, gm.locator('.phase-crawl'))
    await mapCommand(gm, 'Lighting')
    await clicks(gm, 'Remember explored ground')
    await close(gm)
    for (const name of ['Liv Reed', 'Runa Gale']) {
      await btn(gm, name + ' token').click({ button: 'right' })
      await action(gm, 'Extinguish')
      await action(gm, 'Close token actions')
    }
    const player = await guest(await asHost(gm), 'Lantern')
    t.after(() => player.context().close())
    await named(gm, 'Assign character to Lantern').selectOption({ label: 'Liv Reed' })
    await close(gm)
    const tv = await popup(gm)
    await action(gm, 'TV setup')
    await clicks(gm, 'Use physical miniatures')
    await clicks(gm, 'Lock table')
    await close(gm)
    const frame = () => tv.locator('.plane').boundingBox()
    await see(tv, tv.locator('.battle-art'))
    const original = await frame()
    const light = async p => Math.max(...(await pixels(p, (13.5 * 21) / 30, (9.5 * 14) / 20)).slice(0, 3))
    for (const p of [tv, player]) await eventually(async () => (await light(p)) < 25, 'No lamp at first')
    await tv.evaluate(() => {
      window.campViews = []
      addEventListener('message', e => {
        if (e.data?.type === 'frame') window.campViews.push(e.data.frame)
      })
    })
    const received = []
    player.on('response', async r => {
      if (!r.headers()['content-type']?.includes('application/json')) return
      try {
        const update = await r.json()
        if (update.frame) received.push(update.frame)
      } catch {}
    })
    await showTab(gm, 'Travel')
    await action(gm, 'Camping')
    await named(gm, 'Rations').fill('1')
    await action(gm, 'Start camp')
    await named(gm, 'Camp task').selectOption('Firewood')
    await action(gm, 'Enter physical dice')
    await named(gm, 'd20').fill('19')
    await action(gm, 'Record check')
    await action(gm, 'Supplies & map light')
    await named(gm, 'Campfire on map').selectOption({ label: 'At Liv Reed' })
    await action(gm, 'Done editing')
    for (const p of [tv, player])
      await eventually(async () => (await light(p)) > 35, 'Near light on the map')
    await action(gm, 'Task · Tor Falcon')
    await named(gm, 'Camp task').selectOption('Cook')
    await see(gm, btn(gm, 'Use digital dice'))
    await named(gm, 'd20').fill('20')
    await action(gm, 'Record check')
    await action(gm, 'Begin watches')
    await named(gm, 'GM watch notes').fill('Hidden ambush at the cedar')
    for (const p of [tv, player]) assert.equal(await p.locator('.scene-almanac').count(), 0)
    await clicks(gm, 'Show camp progress to players')
    for (const p of [tv, player]) await checkText(p.locator('.scene-almanac'), 'First watch')
    await clicks(gm, 'PC nearby')
    for (const p of [tv, player])
      await eventually(async () => (await light(p)) < 25, 'No light without a PC')
    await clicks(gm, 'PC nearby')
    await action(gm, 'Next watch')
    for (const p of [tv, player])
      await eventually(async () => (await light(p)) > 35, 'Campfire visible during second half')
    await action(gm, 'Review rest')
    for (const p of [tv, player])
      await eventually(async () => (await light(p)) < 25, 'Light expires at dawn')
    await clicks(gm, 'Ration · Liv Reed')
    await action(gm, 'Finish rest')
    await action(gm, 'Done')
    await showTab(gm, 'Turns')
    await press(player, 'Character')
    await checkText(player.locator('.guest-panel'), '8/8 HP · +2 temp')
    await press(player, 'Damage')
    await checkText(player.locator('.guest-panel'), '8/8 HP · +1 temp')
    await named(player, 'HP change').fill('3')
    await press(player, 'Damage')
    await checkText(player.locator('.guest-panel'), '6/8 HP')
    const row = gm.locator('.order-row').filter({ hasText: 'Liv Reed' })
    await checkText(row, '6/8')
    assert.deepEqual(await frame(), original)
    for (const views of [received, await tv.evaluate(() => window.campViews)]) {
      assert.ok(views.some(v => v.camp?.includes('watch')))
      for (const v of views) {
        assert.doesNotMatch(
          JSON.stringify(v),
          /ambush at the cedar|Firewood|@camp|forecastsUsed|interrupted/,
        )
        assert.equal(v.board?.lights, undefined)
      }
    }
  })

  test('expedition • compact dialogs keep actions on screen for phones and 720p GM laptops', async t => {
    const { ctx, gm, unexpected } = await offlineTable(t)
    t.after(() => ctx.close())
    const viewports = [
      [320, 568],
      [667, 375],
      [768, 1024],
      [1280, 720],
    ]
    const bounds = async (key, heights = false) => {
      for (const [width, height] of viewports) {
        await gm.setViewportSize({ width, height })
        await gm.evaluate(async () => {
          await document.fonts.ready
          await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
        })
        const surface = key === 'travel' ? panel(gm) : dialog(gm)
        const ui = await surface.evaluate(d => {
          const container = d.querySelector('.modal-body,.panel-body'),
            footer = d.querySelector('.modal-foot') || d
          const elements = [
            d,
            ...d.querySelectorAll('.modal-head,.modal-body,.modal-foot,.panel-title,.panel-body'),
          ]
          return {
            overflow: elements.map(el => el.scrollWidth - el.clientWidth),
            body: container.clientHeight,
            scroll: container.scrollHeight - container.clientHeight,
            top: d.getBoundingClientRect().top,
            bottom: footer.getBoundingClientRect().bottom,
          }
        })
        const label = key + ' ' + width + ' ' + JSON.stringify(ui)
        assert.ok(
          ui.overflow.every(n => n < 2),
          label,
        )
        assert.ok(ui.top >= -1 && ui.bottom <= height + 1 && ui.body >= 108, label)
        if ((heights && width === 1280) || (key === 'travel' && width === 320))
          assert.ok(ui.scroll < 3, label)
        if (width === 320 || width === 1280) await snap(gm, 'compact-' + key + '-' + width)
      }
    }
    await campaigns(gm)
    await action(gm, 'Play The Dawn Thief')
    await see(gm, gm.locator('.phase-crawl'))
    await press(gm, 'Edit Crawling seat · Runa Gale')
    await named(gm, 'Crawling seat · Runa Gale').fill('1')
    await named(gm, 'Crawling seat · Runa Gale').press('Enter')
    await checkText(gm.locator('.order-row').first(), 'Runa Gale')
    await checkText(gm.locator('.order-row.active'), 'Liv Reed')
    await gm.setViewportSize({ width: 320, height: 568 })
    await showTab(gm, 'Travel')
    await bounds('travel')
    await action(gm, 'Calendar')
    await action(gm, 'Months')
    await bounds('months')
    await action(gm, 'Cancel')
    await action(gm, 'Hex travel')
    await bounds('hexes')
    await action(gm, 'Cancel')
    await action(gm, 'Camping')
    await named(gm, 'Torches').fill('3')
    await bounds('setup', true)
    await action(gm, 'Start camp')
    await action(gm, 'Light fire · 3 torches')
    await named(gm, 'Camp task').selectOption('Keep Watch')
    await action(gm, 'Enter physical dice')
    await bounds('tasks', true)
    await named(gm, 'd20').fill('16')
    await action(gm, 'Record check')
    await action(gm, 'Begin watches')
    await bounds('watch', true)
    await action(gm, 'Next watch')
    await action(gm, 'Review rest')
    await bounds('rest')
    await close(gm)
    await press(gm, 'Player display')
    await action(gm, 'Announce')
    await named(gm, 'Announcement text').fill('The watch ends now')
    await bounds('announcement')
    assert.deepEqual(unexpected, [])
  })

  test('expedition • a private backup restores the route, camp and calendar without rebroadcasting the last announcement', async t => {
    const { gm, ctx, unexpected } = await offlineTable(t)
    t.after(() => ctx.close())
    await showTab(gm, 'Travel')
    await named(gm, 'Danger level').selectOption('Unsafe')
    await action(gm, 'Calendar')
    await action(gm, 'Import & export')
    await named(gm, 'Import calendar file').setInputFiles({
      name: 'trail.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('month,days\nRed Oak,9\nNorthwind,3'),
    })
    await checkText(dialog(gm), '1 Red Oak, 1')
    await action(gm, 'Save calendar')
    await action(gm, 'Hex travel')
    await named(gm, 'Hex orientation').selectOption('flat')
    await clicks(gm, 'Record party route')
    await action(gm, 'Start hex travel')
    await press(gm, 'Reveal hexes')
    await boardAction(gm, 11.5, 6.5, 16.5, 6.5)
    await press(gm, 'Party pin')
    await boardAction(gm, 12.5, 6.5)
    await boardAction(gm, 15.5, 6.5)
    await see(gm, gm.locator('.hex-route polyline'))
    await press(gm, 'Finish hex travel')
    await showTab(gm, 'Travel')
    await action(gm, 'Camping')
    await action(gm, 'Start camp')
    await named(gm, 'Task · Lyra Ashwood').fill('Hide the map')
    await action(gm, 'Begin watches')
    await named(gm, 'GM watch notes').fill('Rain in the high pass')
    await close(gm)
    const tv = await popup(gm)
    await checkText(tv.locator('.scene-almanac'), '1 Red Oak, 1')
    await checkText(tv.locator('.scene-almanac'), 'Unsafe')
    await action(gm, 'Share handout')
    await action(gm, 'Whisperwood')
    await action(gm, 'Journal')
    await dialog(gm).locator('.touch-item').filter({ hasText: 'A letter from the abbey' }).click()
    await action(gm, 'Show to players')
    await checkText(tv.locator('.handout').last(), 'Bring the ring')
    await action(gm, 'Announce')
    await named(gm, 'Announcement text').fill('Watch the ridge')
    await named(gm, 'Font').selectOption('Inter')
    await action(gm, 'Show announcement')
    await checkText(tv.locator('.announcement'), 'Watch the ridge')
    assert.equal(await tv.locator('.handout-slot').count(), 2)
    assert.equal(await tv.locator('.scene-almanac').count(), 0)
    await action(gm, 'End handouts')
    await checkText(tv.locator('.scene-almanac'), 'Unsafe')
    await checkText(tv.locator('.announcement'), 'Watch the ridge')
    await close(gm)
    await campaigns(gm)
    const file = gm.waitForEvent('download')
    await action(gm, 'Export current')
    const bytes = await readFile(await (await file).path())
    const saved = JSON.parse(bytes)
    assert.deepEqual(saved.scenes[0].board.hex.route.length, 2)
    assert.equal(saved.display.announcement.text, 'Watch the ridge')
    assert.equal(saved.camp.watches[0].notes, 'Rain in the high pass')
    await dialog(gm)
      .locator('input[type=file]')
      .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: bytes })
    await checkText(gm.locator('.campaign'), '(copy)')
    await see(gm, gm.locator('.hex-route polyline'))
    await showTab(gm, 'Travel')
    await checkText(panel(gm), '1 Red Oak, 1')
    assert.equal(await named(gm, 'Danger level').inputValue(), 'Unsafe')
    await action(gm, 'Camping')
    assert.equal(await named(gm, 'GM watch notes').inputValue(), 'Rain in the high pass')
    await close(gm)
    await press(gm, 'Player display')
    await see(gm, btn(dialog(gm), 'Announce'))
    assert.equal(await dialog(gm).locator('.announcement').count(), 0)
    await action(gm, 'Announce')
    assert.equal(await named(gm, 'Announcement text').inputValue(), 'Watch the ridge')
    assert.equal(await named(gm, 'Font').inputValue(), 'Inter')
    assert.deepEqual(unexpected, [])
  })

  test('expedition • practice campaign takes a physical table from the covered bridge to the abbey at dawn', async t => {
    const { ctx, gm, unexpected } = await offlineTable(t)
    t.after(() => ctx.close())
    await campaigns(gm)
    await dialog(gm).locator('input[type=file]').setInputFiles('examples/Rainmoot-Crossing.adventure.json')
    await checkText(gm.locator('.campaign'), 'Rainmoot Crossing')
    await see(gm, gm.locator('.hex-route polyline'))
    const tv = await popup(gm)
    await see(tv, tv.locator('.travel-pin'))
    const banner = tv.locator('.scene-almanac')
    await checkText(banner, '28 Rainmoot, 147')
    await checkText(banner, 'Unsafe')
    assert.equal(await tv.locator('.hex-route, .announcement').count(), 0)
    await snap(tv, 'expedition-rainmoot-road')
    await action(gm, 'Announce')
    const line = 'Three bells. The river is rising.'
    assert.equal(await named(gm, 'Announcement text').inputValue(), line)
    await action(gm, 'Show announcement')
    await checkText(tv.locator('.announcement'), line)
    await action(gm, 'End announcement')
    await action(gm, 'Done')
    await showTab(gm, 'Travel')
    await action(gm, 'Hex travel')
    await checkText(gm.locator('.hex-hint'), '5 hexes · 50 yd')
    await press(gm, 'Reveal hexes')
    // The shared board helpers take points on a 21 by 14 reference map.
    const x = (15.5 * 21) / 18,
      y = ((1 / Math.sqrt(3) + 3 * Math.sqrt(3)) * 21) / 18
    const covered = async () => {
      const [r, g, b] = await pixels(tv, x, y)
      return Math.abs(r - 51) < 7 && Math.abs(g - 67) < 7 && Math.abs(b - 82) < 7
    }
    await eventually(covered, 'East bank starts opaque')
    await boardAction(gm, x, y)
    await eventually(async () => !(await covered()), 'The east bank is visible after revealing a hex')
    await press(gm, 'Party pin')
    await boardAction(gm, x, y)
    await checkText(gm.locator('.hex-hint'), '13 hexes · 130 yd')
    await press(gm, 'Finish hex travel')
    await showTab(gm, 'Scenes')
    await gm.getByTitle('Switch to The Willow Ring').click()
    await checkText(banner, 'Risky')
    await snap(tv, 'expedition-rainmoot-ring')
    await showTab(gm, 'Travel')
    await action(gm, 'Camping')
    await clicks(gm, 'Show camp progress to players')
    const members = ['Ansel Moss', 'Kit Alder', 'Sedge Vale', 'Torren Pike']
    for (const name of members) {
      await action(gm, 'Task · ' + name)
      await named(gm, 'd20').fill('18')
      await action(gm, 'Record check')
    }
    await action(gm, 'Begin watches')
    await checkText(banner, 'First watch')
    await snap(tv, 'expedition-rainmoot-fire')
    await action(gm, 'Next watch')
    await checkText(banner, 'Second watch')
    await action(gm, 'Review rest')
    for (const name of members) await clicks(gm, 'Ration · ' + name)
    await action(gm, 'Finish rest')
    await checkText(banner, '1 Apple Bloom, 147')
    await action(gm, 'Done')
    await showTab(gm, 'Turns')
    await showTab(gm, 'Scenes')
    await gm.getByTitle('Switch to The Bell Abbey').click()
    await checkText(banner, 'Deadly')
    await see(gm, btn(gm, 'Secret door 1'))
    assert.equal(await tv.locator('.door-hit, .travel-pin').count(), 0)
    assert.doesNotMatch(await tv.locator('body').innerText(), /brass key|hidden gate|iron bell clapper/i)
    await snap(gm, 'expedition-rainmoot-abbey')
    await snap(tv, 'expedition-rainmoot-gate')
    await press(gm, 'Secret door 1')
    await clicks(gm, 'Secret door')
    await clicks(gm, 'Locked door')
    await clicks(gm, 'Open door')
    await action(gm, 'Save door')
    await snap(tv, 'expedition-rainmoot-open')
    assert.deepEqual(unexpected, [])
  })
}
