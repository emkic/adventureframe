import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

export default function deskTests({
  offlineTable,
  make,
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
  snap,
  drag,
  showTab,
  panel,
  campaigns,
}) {
  const tabs = p => p.locator('.desk-tabs')
  const side = p => p.locator('.desk')
  const active = async p => tabs(p).locator('button[aria-pressed=true]').getAttribute('aria-label')
  const size = async p => Math.round((await side(p).boundingBox()).width)
  const names = p =>
    tabs(p)
      .locator('.desk-tab')
      .evaluateAll(all => all.map(b => b.getAttribute('aria-label')))
  const gmTabs = ['Turns', 'Scenes', 'Party', 'Journal', 'Travel', 'Dice', 'Audio']
  const playerTabs = ['Chat', 'Dice', 'Character', 'Journal', 'Table', 'Settings']

  test('desk • resizing, hiding and zooming the offline workspace never moves the locked TV', async t => {
    const { gm, ctx, unexpected } = await offlineTable(t)
    t.after(() => ctx.close())
    const marker = gm.locator('.order-row.active')
    await checkText(marker, 'Lyra')
    assert.deepEqual(await names(gm), gmTabs)
    assert.equal(await gm.locator('.thumb-track,.atmos-block').count(), 0)
    await snap(gm, 'desk-scene')
    await press(gm, 'Show scene strip')
    await see(gm, gm.locator('.thumb-track'))
    await press(gm, 'Hide scene strip')
    await press(gm, 'Battle map')
    await see(gm, gm.locator('.plane'))
    await gm.locator('.battle-art').evaluate(el => el.decode())
    await snap(gm, 'desk-board')
    const tv = await popup(gm)
    await action(gm, 'TV setup')
    await clicks(gm, 'Use physical miniatures')
    await clicks(gm, 'Auto-size grid for miniatures')
    await action(gm, 'Map position')
    await clicks(gm, 'Lock table')
    await eventually(async () => !(await tv.locator('[data-drag-screen=true]').count()), 'TV locked')
    await close(gm)
    await see(tv, tv.locator('.plane'))
    const box = () => tv.locator('.plane').boundingBox()
    const start = await box()
    const grip = gm.getByRole('separator', { name: 'Panel width' })
    const width = await size(gm)
    const before = await gm.locator('.plane').boundingBox()
    await drag(gm, grip, -75, 0)
    await eventually(
      async () => Math.abs((await size(gm)) - width - 75) < 2,
      'Grab the panel edge to resize',
    )
    await grip.press('ArrowRight')
    assert.equal(await size(gm), width + 59)
    assert.equal(await gm.locator('.map-identity span').innerText(), 'Emberfall Keep')
    await grip.press('Enter')
    assert.equal(await size(gm), width)
    await grip.press('ArrowLeft')
    await showTab(gm, 'Journal')
    const filter = named(gm, 'Search notes')
    await filter.fill('abbey')
    await mapCommand(gm, 'Walls')
    assert.equal(await dialog(gm).count(), 0)
    await see(gm, btn(gm, 'Door'))
    await see(gm, panel(gm).getByText('A letter from the abbey'))
    await snap(gm, 'desk-walls')
    await gm.keyboard.press('Escape')
    await gm.locator('.mode-palette').waitFor({ state: 'detached' })
    await press(gm, 'Collapse panel')
    assert.ok((await size(gm)) < 60)
    assert.equal(await panel(gm).count(), 0)
    await eventually(
      async () => (await gm.locator('.plane').boundingBox()).width > before.width,
      'Map expands to the open space',
    )
    await press(gm, 'Expand panel')
    assert.equal(await active(gm), 'Journal')
    assert.equal(await filter.inputValue(), 'abbey')
    assert.equal(await size(gm), width + 16)
    const slider = named(gm, 'Map zoom percentage')
    await slider.press('End')
    assert.equal(await slider.inputValue(), '600')
    await slider.press('Home')
    assert.equal(await slider.inputValue(), '40')
    await press(gm, 'Fit map')
    assert.equal(await slider.inputValue(), '100')
    await showTab(gm, 'Scenes')
    await gm.getByTitle('Switch to Whisperwood').click()
    await checkText(gm.locator('.notice'), 'Table locked')
    await checkText(gm.locator('.map-identity'), 'Emberfall Keep')
    assert.deepEqual(await box(), start)
    assert.equal(await tv.locator('.desk,.desk-header,.map-tools,.board-zoom,.finder').count(), 0)
    await gm.reload()
    await see(gm, grip)
    assert.equal(await size(gm), width + 16)
    await grip.dblclick()
    assert.equal(await size(gm), width)
    assert.deepEqual(unexpected, [])
  })

  test('desk • tool search finds doors, TV controls, handouts and travel by task or shortcut without leaking keystrokes', async t => {
    const gm = await make(1380, 842)
    t.after(() => gm.close())
    const query = named(gm, 'Search tools')
    const select = async (text, label, key = '/') => {
      await gm.keyboard.press(key)
      await see(gm, query)
      await eventually(() => query.evaluate(el => el === document.activeElement), 'Search takes focus')
      await query.fill(text)
      await checkText(gm.locator('.tool-results [aria-selected=true]'), label)
    }
    await select('ruler', 'Measure distance')
    for (const [phrase, target] of [
      ['lock table', 'TV setup'],
      ['view as player', 'Player display'],
      ['custom months', 'Calendar'],
      ['edit initiative', 'Initiative'],
      ['set danger level', 'Travel & time'],
      ['change wall type', 'Walls & doors'],
      ['announcements', 'Announcement'],
      ['audio', 'Music'],
    ]) {
      await query.fill(phrase)
      await checkText(gm.locator('.tool-results [aria-selected=true]'), target)
    }
    await query.press('Escape')
    await query.waitFor({ state: 'detached' })
    await select('locked door', 'Walls & doors')
    await checkText(gm.locator('.tool-results'), 'Open battle map')
    await query.press('Enter')
    await see(gm, btn(gm, 'Door'))
    for (let i = 0; i < 3; i++) {
      await press(gm, 'Table menu')
      if (i > 0) await gm.keyboard.press('ArrowDown')
      await gm.keyboard.press('Escape')
      await gm.locator('.table-links').waitFor({ state: 'detached' })
      await see(gm, btn(gm, 'Door'))
    }
    await gm.keyboard.press('Escape')
    await btn(gm, 'Door').waitFor({ state: 'detached' })
    await select('calibration', 'TV setup', 'Control+k')
    await query.press('Enter')
    await see(gm, named(gm, 'Auto-size grid for miniatures'))
    await close(gm)
    await select('multiple images', 'Handouts')
    await query.press('Enter')
    await see(gm, gm.locator('.handout-editor'))
    await close(gm)
    await select('hex', 'Hex travel')
    await query.press('ArrowDown')
    await checkText(gm.locator('.tool-results [aria-selected=true]'), 'Align hex grid')
    await snap(gm, 'desk-search')
    await query.fill('no matching zzzz')
    await see(gm, gm.getByText('No matching tool.', { exact: false }))
    await query.press('Enter')
    await see(gm, query)
    await query.press('Escape')
    await gm.keyboard.press('j')
    assert.equal(await active(gm), 'Journal')
    const field = named(gm, 'Search notes')
    await field.pressSequentially('b/mn d')
    assert.equal(await field.inputValue(), 'b/mn d')
    assert.equal(await dialog(gm).count(), 0)
    await see(gm, btn(gm, 'Black out player screen'))
    await field.press('Tab')
    await gm.keyboard.press('d')
    await clicks(gm, 'Private GM roll')
    await showTab(gm, 'Party')
    await showTab(gm, 'Dice')
    assert.equal(await named(gm, 'Private GM roll').getAttribute('aria-checked'), 'true')
    await gm.keyboard.press('s')
    await see(gm, panel(gm).locator('.sound-pads'))
    await press(panel(gm), 'Mixer')
    await gm.keyboard.press('s')
    await see(gm, panel(gm).locator('.sound-pads'))
    await press(gm, 'Pin to Turns')
    await showTab(gm, 'Turns')
    await see(gm, btn(gm, 'Play music'))
    await showTab(gm, 'Audio')
    await press(gm, 'Unpin')
    await showTab(gm, 'Turns')
    assert.equal(await gm.locator('.atmos-block').count(), 0)
  })
  test('desk • keyboard panels, printed grids, party pin and sight preview work offline under blackout', async t => {
    const { gm, ctx, unexpected } = await offlineTable(t)
    t.after(() => ctx.close())
    const turns = btn(tabs(gm), 'Turns'),
      scenes = btn(tabs(gm), 'Scenes')
    await see(gm, turns)
    await turns.press('ArrowRight')
    assert.ok(await scenes.evaluate(el => el === document.activeElement))
    await scenes.press('Space')
    await see(gm, named(gm, 'Find a scene'))
    assert.equal(await gm.locator('.movement-notice').count(), 0)
    await scenes.press('Escape')
    await panel(gm).waitFor({ state: 'detached' })
    assert.ok(await scenes.evaluate(el => el === document.activeElement))
    await scenes.press('Enter')
    await see(gm, named(gm, 'Find a scene'))
    await press(gm, 'Table menu')
    await gm.keyboard.press('ArrowRight')
    await gm.keyboard.press('Escape')
    await checkText(gm.locator('.scene-title h1'), 'Emberfall Keep')
    await press(gm, 'Black out player screen')
    const hidden = btn(gm, 'Reveal player screen')
    await see(gm, hidden)
    const query = named(gm, 'Search tools')
    const find = async (text, expected) => {
      await gm.keyboard.press('/')
      await see(gm, query)
      await query.evaluate(el =>
        Promise.all(
          el
            .closest('dialog')
            .getAnimations({ subtree: true })
            .map(effect => effect.finished),
        ),
      )
      const top = await query.boundingBox()
      await query.fill(text)
      await checkText(gm.locator('.tool-results [aria-selected=true]'), expected)
      assert.ok(Math.abs(top.y - (await query.boundingBox()).y) < 2)
      await query.press('Enter')
    }
    await find('align the printed grid', 'Align printed grid')
    await see(gm, btn(gm, 'Trace 3 × 3'))
    await action(gm, 'Cancel')
    await see(gm, btn(gm, 'Align printed grid'))
    await press(dialog(gm), 'Close')
    await find('hex alignment', 'Align hex grid')
    await see(gm, btn(gm, 'Use alignment'))
    await action(gm, 'Cancel')
    await action(gm, 'Start hex travel')
    await see(gm, btn(gm, 'Cycle hexes'))
    assert.equal(await btn(gm, 'Cycle hexes').getAttribute('aria-pressed'), 'true')
    await find('place my party', 'Place party')
    await see(gm, named(gm, 'Record route'))
    assert.equal(await named(gm, 'Record route').getAttribute('aria-checked'), 'false')
    await find('edit route', 'Place party pin')
    assert.equal(await named(gm, 'Record route').getAttribute('aria-checked'), 'false')
    await clicks(gm, 'Record route')
    const map = await gm.locator('.plane').boundingBox()
    for (const fraction of [0.37, 0.61])
      await gm.mouse.click(map.x + map.width * fraction, map.y + map.height * 0.42)
    await see(gm, btn(gm, 'Edit route'))
    await press(gm, 'Finish hex travel')
    await press(gm, 'Scene')
    await find('edit party route', 'Edit route')
    await action(gm, 'Move stop 2')
    await checkText(gm.locator('.party-prompt'), 'stop 2')
    const pin = gm.locator('.travel-pin')
    const origin = await pin.boundingBox()
    const target = await gm.locator('.plane').boundingBox()
    await gm.mouse.click(target.x + target.width * 0.76, target.y + target.height * 0.62)
    await eventually(async () => (await pin.boundingBox()).x > origin.x + 30, 'Stop moved')
    assert.equal(await gm.locator('.route-index').count(), 2)
    await clicks(gm, 'Record route')
    await find('edit route', 'Place party pin')
    assert.equal(await named(gm, 'Record route').getAttribute('aria-checked'), 'false')
    assert.equal(await gm.locator('.hex-route polyline,.route-index').count(), 0)
    await find('hex travel', 'Hex travel')
    await eventually(
      async () => (await btn(gm, 'Cycle hexes').getAttribute('aria-pressed')) === 'true',
      'Regular travel opens on cycle',
    )
    await press(gm, 'Finish hex travel')
    await find('check player sight', 'Preview player sight')
    await see(gm, btn(gm, 'Exit preview'))
    await press(gm, 'Exit preview')
    await see(gm, hidden)
    assert.deepEqual(unexpected, [])
  })

  test('desk • hosts and guests can change panels without losing a whisper, leaking a draft or changing the audience', async t => {
    const gm = await make(1540, 940)
    t.after(() => gm.context().close())
    const url = await asHost(gm)
    const ivy = await guest(url, 'Ivy', 1390, 864),
      reed = await guest(url, 'Reed', 390, 844)
    t.after(() => ivy.context().close())
    t.after(() => reed.context().close())
    await named(gm, 'Assign character to Ivy').selectOption({ label: 'Lyra Ashwood' })
    await close(gm)
    assert.deepEqual(await names(gm), [...gmTabs, 'Chat'])
    for (const player of [ivy, reed]) {
      assert.deepEqual(await names(player), playerTabs)
      assert.equal(await player.locator('.desk-header,.desk-grip~.turns-pane,.table-menu').count(), 0)
      assert.equal(await btn(player, 'Player display').count(), 0)
    }
    await showTab(reed, 'Chat')
    await showTab(gm, 'Chat')
    await named(gm, 'Chat audience').selectOption({ label: 'Whisper to Ivy' })
    const target = await named(gm, 'Chat audience').inputValue()
    assert.ok(target)
    await named(gm, 'Message').fill('The silver key fits the north gate.')
    await showTab(gm, 'Journal')
    await showTab(gm, 'Chat')
    assert.equal(await named(gm, 'Message').inputValue(), 'The silver key fits the north gate.')
    assert.equal(await named(gm, 'Chat audience').inputValue(), target)
    await press(gm, 'Online room')
    await action(gm, 'Chat')
    assert.equal(await named(gm, 'Chat audience').count(), 1)
    assert.equal(await named(gm, 'Chat audience').inputValue(), target)
    await close(gm)
    await press(gm, 'Send message')
    await checkText(ivy.locator('.message-list'), 'silver key')
    await named(ivy, 'Chat audience').selectOption('gm')
    await named(ivy, 'Message').fill('I stash the key in my boot.')
    await showTab(ivy, 'Character')
    await checkText(panel(ivy), 'Lyra Ashwood')
    await press(ivy, 'Collapse panel')
    await showTab(ivy, 'Chat')
    assert.equal(await named(ivy, 'Message').inputValue(), 'I stash the key in my boot.')
    assert.equal(await named(ivy, 'Chat audience').inputValue(), 'gm')
    await showTab(gm, 'Party')
    await press(ivy, 'Send message')
    await see(gm, tabs(gm).locator('.tab-unread'))
    await showTab(gm, 'Chat')
    await checkText(gm.locator('.message-list'), 'my boot')
    await tabs(gm).locator('.tab-unread').waitFor({ state: 'detached' })
    await named(gm, 'Chat audience').selectOption('')
    await named(gm, 'Message').fill('The road forks beneath the ruined arch.')
    await press(gm, 'Send message')
    await checkText(reed.locator('.message-list'), 'road forks')
    await named(reed, 'Message').fill('I take the eastern trail.')
    await press(reed, 'Send message')
    await checkText(ivy.locator('.message-list'), 'eastern trail')
    await named(ivy, 'Chat audience').selectOption('')
    await named(ivy, 'Message').fill('/r 1d20+2')
    await press(ivy, 'Send message')
    await checkText(reed.locator('.message-list'), '1d20+2')
    assert.doesNotMatch(await reed.locator('body').innerText(), /silver key|my boot/)
    await press(gm, 'Battle map')
    await see(ivy, ivy.locator('.battle-art'))
    await see(reed, reed.locator('.battle-art'))
    await ivy.locator('.roll-float').waitFor({ state: 'detached', timeout: 13000 })
    await snap(ivy, 'desk-player')
    await snap(reed, 'desk-mobile-chat')
    await snap(gm, 'desk-chat')
    const history = ivy.locator('.message-list')
    const overflow = () => history.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)
    await named(gm, 'Message').fill('Travellers follow the river past an ancient stone bridge. '.repeat(23))
    await press(gm, 'Send message')
    await checkText(history, 'ancient stone bridge')
    await eventually(async () => (await overflow()) < 2, 'Chat follows the latest message')
    await history.evaluate(
      el =>
        new Promise(resolve => {
          el.addEventListener('scroll', () => resolve(), { once: true })
          el.scrollTop = 0
        }),
    )
    assert.ok((await overflow()) > 50)
    await named(gm, 'Message').fill('A bell tolls twice.')
    await press(gm, 'Send message')
    await checkText(history, 'A bell tolls twice.')
    await see(ivy, btn(ivy, 'New messages'))
    assert.equal(await history.evaluate(el => el.scrollTop), 0)
    await press(ivy, 'New messages')
    await eventually(async () => (await overflow()) < 2, 'Reader can resume following new messages')
    await named(gm, 'Chat audience').selectOption({ label: 'Whisper to Ivy' })
    await named(gm, 'Message').fill('Never send this')
    await press(gm, 'Online room')
    await action(gm, 'End room')
    await action(gm, 'End room')
    await see(gm, gm.locator('.order-row.active'))
    assert.deepEqual(await names(gm), gmTabs)
    await asHost(gm)
    await action(gm, 'Chat')
    assert.equal(await named(gm, 'Message').inputValue(), '')
    assert.equal(await named(gm, 'Chat audience').inputValue(), '')
    await action(gm, 'End room')
    await action(gm, 'End room')
  })

  test('desk • compact players keep zoom, pause, torch, danger and date clear of each other', async t => {
    const gm = await make()
    t.after(() => gm.context().close())
    const c = JSON.parse(await readFile('examples/Rainmoot-Crossing.adventure.json', 'utf8'))
    c.name = 'Northern Expedition to the Forgotten Shores of the Silver Isles'
    c.scenes[0].name = 'The Flood Road through the Mountains of the Ancient One'
    c.torch.remaining = 1600
    c.display.torch = true
    c.scenes[0].danger = 'Deadly'
    c.movementPaused = true
    await campaigns(gm)
    await dialog(gm)
      .locator('input[type=file]')
      .setInputFiles({
        name: 'Expedition.adventure.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(c)),
      })
    await checkText(gm.locator('.campaign'), 'Northern Expedition')
    const p = await guest(await asHost(gm), 'Poppy', 320, 568)
    t.after(() => p.context().close())
    await close(gm)
    await showTab(gm, 'Travel')
    await action(gm, 'Camping')
    await clicks(gm, 'Show camp progress to players')
    await checkText(p.locator('.scene-almanac'), 'Making camp')
    await checkText(p.locator('.scene-almanac'), '28 Rainmoot')
    await checkText(p.locator('.scene-almanac'), 'Deadly')
    await see(p, p.locator('.movement-notice'))
    await see(p, p.locator('.torch'))
    await p.evaluate(() => document.fonts.ready)
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [568, 320],
      [760, 360],
      [851, 660],
      [1140, 780],
    ]) {
      await p.setViewportSize({ width, height })
      if (width > 850) await showTab(p, 'Chat')
      const overlaps = await p.evaluate(async () => {
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
        const nodes = [
          ...document.querySelectorAll(
            '.guest-header,.stage-title,.movement-notice,.map-tools,.board-zoom,.torch,.ribbon,.desk,.map-clocks',
          ),
        ]
        const found = []
        for (const [i, e] of nodes.entries()) {
          const a = e.getBoundingClientRect()
          if (!a.width) continue
          for (const other of nodes.slice(i + 1)) {
            const b = other.getBoundingClientRect()
            if (
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
            )
              found.push([e.className, other.className])
          }
        }
        return found
      })
      assert.deepEqual(overlaps, [], width + 'px player view')
      if (width === 390) await snap(p, 'desk-traveler')
    }
  })

  test('desk • list position, searches and active tools stay local to the current campaign', async t => {
    const gm = await make(1250, 550)
    t.after(() => gm.close())
    const field = label => named(gm, label)
    const scroller = gm.locator('.panel-scenes .panel-body')
    await showTab(gm, 'Scenes')
    await scroller.evaluate(el => {
      el.scrollTop = el.scrollHeight
    })
    await eventually(async () => (await scroller.evaluate(el => el.scrollTop)) > 0, 'Scene list scrolls')
    const top = await scroller.evaluate(el => el.scrollTop)
    await showTab(gm, 'Party')
    await action(gm, 'Enemies')
    await field('Search characters').fill('goblin')
    await showTab(gm, 'Scenes')
    await eventually(
      async () => (await scroller.evaluate(el => el.scrollTop)) === top,
      'Scene list remembers its position',
    )
    await field('Find a scene').fill('Whisper')
    await showTab(gm, 'Journal')
    await field('Search notes').fill('private-filter-698')
    await showTab(gm, 'Audio')
    await action(gm, 'Mixer')
    await showTab(gm, 'Dice')
    await clicks(gm, 'Private GM roll')
    await action(gm, 'Roll d6')
    await action(gm, 'History')
    await see(gm, btn(panel(gm), 'Clear history'))
    assert.equal(await field('Private GM roll').getAttribute('aria-checked'), 'true')
    await showTab(gm, 'Audio')
    assert.equal(await btn(panel(gm), 'Mixer').getAttribute('aria-pressed'), 'true')
    await showTab(gm, 'Party')
    assert.equal(await field('Search characters').inputValue(), 'goblin')
    assert.equal(await btn(panel(gm), 'Enemies').getAttribute('aria-pressed'), 'true')
    await showTab(gm, 'Scenes')
    assert.equal(await field('Find a scene').inputValue(), 'Whisper')
    await showTab(gm, 'Journal')
    assert.equal(await field('Search notes').inputValue(), 'private-filter-698')
    await campaigns(gm)
    await action(gm, 'Play The Dawn Thief')
    await see(gm, btn(gm, 'Liv Reed token'))
    await showTab(gm, 'Journal')
    assert.equal(await field('Search notes').inputValue(), '')
    await showTab(gm, 'Party')
    assert.equal(await field('Search characters').inputValue(), '')
    assert.equal(await btn(panel(gm), 'All').getAttribute('aria-pressed'), 'true')
    await showTab(gm, 'Scenes')
    assert.equal(await field('Find a scene').inputValue(), '')
    await showTab(gm, 'Dice')
    assert.equal(await field('Private GM roll').getAttribute('aria-checked'), 'false')
    await see(gm, named(gm, 'Roll formula'))
    assert.equal(await btn(panel(gm), 'Clear history').count(), 0)
  })

  test('desk • phone and laptop breakpoints keep tabs, audio, dice and inventory actions accessible', async t => {
    const gm = await make(320, 568)
    t.after(() => gm.close())
    await gm.evaluate(() => document.fonts.ready)
    const check = async label => {
      const issues = await gm.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.desk-header,.desk-tabs,.desk-tab,.panel-body,.panel-foot,.turns-pane,.side-head,.turn-controls,.desk-close,.table-title,.view-controls,.header-actions,.desk .tabs,.desk .check-line,.desk .line,.desk .sound-pads,.desk .music,.desk .dice-tray,.desk .dice-stepper,.desk .roster-row,.desk .gallery-card',
          ),
        ]
          .filter(el => {
            const box = el.getBoundingClientRect()
            return (
              el.clientWidth > 0 &&
              (box.left < -1 || box.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 2)
            )
          })
          .map(el => [el.className, el.scrollWidth, el.clientWidth]),
      )
      assert.deepEqual(issues, [], label + ' ' + JSON.stringify(issues))
    }
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [667, 375],
      [768, 1024],
      [851, 680],
      [1050, 740],
      [1366, 768],
    ]) {
      await gm.setViewportSize({ width, height })
      await gm.waitForTimeout(80)
      for (const name of gmTabs) {
        await showTab(gm, name)
        assert.equal(await dialog(gm).count(), 0)
        await check(name + ' ' + width)
        if (name === 'Travel') {
          await see(gm, btn(gm, 'Camping'))
          if (width === 390) await snap(gm, 'desk-phone')
        }
        if (name === 'Audio') {
          for (const sub of ['Soundboard', 'Mixer', 'Ambience']) {
            await action(gm, sub)
            await check(sub + ' ' + width)
          }
        }
      }
      if (width <= 850) {
        await press(gm, 'Close panel')
        await see(gm, gm.locator('h1'))
      }
    }
    await showTab(gm, 'Scenes')
    await named(gm, 'Find a scene').fill('whisper')
    assert.equal(await gm.locator('.scene-choose').count(), 1)
    await panel(gm).getByText('Whisperwood', { exact: true }).click()
    await checkText(gm.locator('h1'), 'Whisperwood')
    await named(gm, 'Find a scene').clear()
    await snap(gm, 'desk-scenes')
    await press(gm, 'Edit The Gilded Stag')
    await named(gm, 'Scene name').fill('The Stag at Dawn')
    await action(gm, 'Save scene')
    await checkText(panel(gm), 'The Stag at Dawn')
    await checkText(gm.locator('h1'), 'Whisperwood')
    await gm.setViewportSize({ width: 390, height: 844 })
    await gm.waitForTimeout(100)
    await showTab(gm, 'Travel')
    assert.ok(await gm.locator('main.stage').evaluate(el => el.inert))
    await press(gm, 'Battle map')
    assert.equal(await panel(gm).count(), 0)
    assert.ok(!(await gm.locator('main.stage').evaluate(el => el.inert)))
    await see(gm, gm.locator('.battle-art'))
    await press(gm, 'Table menu')
    await press(gm, 'Settings')
    await action(gm, 'OSR Ink')
    await close(gm)
    await showTab(gm, 'Party')
    await check('Ink theme')
    await press(gm, 'Close panel')
    await campaigns(gm)
    await see(gm, btn(gm, 'Export current'))
  })
}
