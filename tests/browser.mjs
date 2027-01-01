import { importLayout, visionTable } from './fixtures.mjs'
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { createServer } from 'node:http'
import { readFile, access, mkdir } from 'node:fs/promises'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { makeServer } from '../server/index.mjs'
import { test, before, after } from 'node:test'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { executablePath } from './engine.mjs'
import { setTimeout as pause } from 'node:timers/promises'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const screenshots = process.env.SCREENSHOTS
let browser, root, server
const failures = []
const btn = (p, name) => p.getByRole('button', { name, exact: true })
const press = (p, name) => btn(p, name).first().click()
const toolCategories = {
  'Token tools': [
    'Track miniatures',
    'Manage tokens',
    'GM free move',
    'Pause token movement',
    'Resume token movement',
  ],
  'View tools': ['Pan player view', 'Lighting', 'Preview player sight', 'Fog of war'],
  'Drawing tools': ['Draw', 'Erase a drawing', 'Ping the map'],
  'Map tools': ['Map assets', 'Toggle grid', 'Map settings', 'Hex travel'],
}
async function mapCommand(page, name, inspect = false) {
  const tools = page.getByRole('toolbar', { name: 'Map tools' })
  await see(page, tools)
  if (await btn(tools, name).count()) {
    if (!inspect) await press(tools, name)
    return
  }
  const category = Object.keys(toolCategories).find(key => toolCategories[key].includes(name))
  await press(tools, (await page.locator('.grouped-tools').count()) ? category : 'More map tools')
  const drawer = page.locator('.map-drawer')
  if (inspect) {
    await see(page, btn(drawer, name))
    await page.keyboard.press('Escape')
  } else await press(drawer, name)
}
const cardDetails = gm => dialog(gm).getByText('Choose what appears on cards', { exact: true }).click()
const dialog = p => p.locator('dialog[open]')
const panel = p => p.locator('.desk-content')
const activeSurface = p => p.locator('dialog[open], body:not(:has(dialog[open])) .desk-content')
const action = (p, name) => press(activeSurface(p), name)
async function showTab(p, name) {
  const tab = btn(p.locator('.desk-tabs'), name)
  if ((await tab.getAttribute('aria-pressed')) !== 'true') await tab.click()
  await see(p, panel(p))
}
async function menuItem(p, name) {
  await press(p, 'Table menu')
  await press(p.locator('.table-links'), name)
}
async function campaigns(p) {
  if (await p.getByTitle('Switch campaign').isVisible()) await p.getByTitle('Switch campaign').click()
  else await menuItem(p, 'Campaigns')
}
async function pinAudio(p) {
  await showTab(p, 'Audio')
  await press(panel(p), 'Pin to Turns')
  await showTab(p, 'Turns')
}
async function returnToTable(p) {
  if (p.viewportSize().width <= 850) await press(p, 'Close panel')
  else await showTab(p, 'Turns')
}
const close = async p => ((await dialog(p).count()) ? press(dialog(p), 'Close') : returnToTable(p))
const named = (p, k) => p.getByLabel(k, { exact: true })
async function see(p, locator) {
  await locator.first().waitFor({ state: 'visible' })
}
async function checkText(loc, part) {
  await loc.filter({ hasText: part }).first().waitFor({ state: 'visible' })
}
// The guide embeds these comparisons. Capture them as JPEGs as well
// so the readable, full-screen examples keep the offline guide small.
const guideShots = new Set([
  'first-table',
  'first-import',
  'first-bridge',
  'first-tv',
  'first-menu',
  'first-blank',
  'first-mobile',
  'grouped-tools',
  'build-walls',
  'secret-door',
  'map-lights',
  'lights-tv',
  'light-editor',
  'token-vision',
  'handout-layout',
  'handout-tv',
  'ui-overview',
  'ui-setup',
  'ui-focus',
  'ui-cards',
  'game-props',
  'game-props-tv',
  'token-wheel',
  'token-conditions',
  'player-camera',
  'player-camera-tv',
  'trace-in-progress',
  'seating-plan',
  'replace-minis',
  'digital-crawl',
])
async function snap(p, name) {
  if (!screenshots) return
  await p.waitForTimeout(280)
  await p.screenshot({ path: resolve(screenshots, name + '.png') })
  if (
    name.startsWith('demo-') ||
    guideShots.has(name) ||
    name.startsWith('expedition-') ||
    name.startsWith('desk-')
  )
    await p.screenshot({ path: resolve(screenshots, name + '.jpg'), type: 'jpeg', quality: 86 })
}
async function listen(p) {
  p.setDefaultTimeout(6500)
  p.on('pageerror', e => {
    console.error('page error', e.message, e.stack)
    failures.push(e.message)
  })
  p.on('console', msg => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) {
      console.error(msg.text().slice(0, 220))
      failures.push(msg.text().slice(0, 220))
    }
  })
  // Keep the real audio pipeline. Record media elements and Web Audio nodes to check playback.
  await p.addInitScript(() => {
    window.testClips = []
    window.synths = 0
    window.Audio = class extends Audio {
      constructor(...args) {
        super(...args)
        window.testClips.push(this)
      }
    }
    const osc = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function () {
      window.synths++
      return osc.call(this)
    }
  })
}
async function make(width = 1390, height = 865, url = root) {
  const p = await browser.newPage({ viewport: { width, height } })
  await listen(p)
  await p.goto(url)
  if (url === root) await importLayout(p)
  return p
}
async function popup(p) {
  await press(p, 'Player display')
  const opened = p.waitForEvent('popup')
  await action(p, 'Open display')
  const display = await opened
  await listen(display)
  await see(display, display.locator('.projection')).catch(async e => {
    console.log(
      display.url(),
      (await display.locator('body').innerText()).slice(0, 500),
      await p.locator('.modal-body').innerText(),
    )
    throw e
  })
  return display
}
async function asHost(p) {
  await press(p, 'Online room')
  await action(p, 'Host online room')
  const link = named(p, 'Player invitation link')
  await see(p, link)
  const url = await link.inputValue()
  assert.match(url, /#join=[a-zA-Z0-9_-]{16}$/)
  return url
}
async function guest(url, name = 'Ivy', width = 1250, height = 785) {
  const p = await make(width, height, url)
  await named(p, 'Your name').fill(name)
  await press(p, 'Join table')
  await see(p, p.locator('.guest-stage'))
  return p
}
async function drag(p, el, dx = 105, dy = 95) {
  const box = await el.boundingBox()
  assert.ok(box)
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + dx, y + dy, { steps: 8 })
  await p.mouse.up()
  return box
}
async function eventually(fn, label) {
  for (let i = 0; i < 65; i++) {
    if (await fn()) return
    await pause(90)
  }
  assert.fail(label)
}
before(async () => {
  server = makeServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  root = 'http://127.0.0.1:' + server.address().port + '/'
  browser = await chromium.launch({ executablePath })
  if (screenshots) await mkdir(screenshots, { recursive: true })
})
after(async () => {
  await browser?.close()
  server?.stopRelay()
  server?.close()
  server?.closeAllConnections()
  assert.deepEqual(failures, [], 'Uncaught browser errors')
})
test('display overview previews only public data and honors blackout, fog and miniature settings without a TV', async () => {
  const gm = await make(1366, 768)
  await press(gm, 'Scene notes')
  await named(gm, 'Private scene notes').fill('GM-ONLY-TRAP')
  await close(gm)
  await press(gm, 'Manage Goblin Scout')
  await action(gm, 'Hide character')
  await close(gm)
  await press(gm, 'Player display')
  const preview = gm.locator('.screen-preview')
  await see(gm, preview.locator('.projection-art'))
  assert.equal(gm.context().pages().length, 1)
  assert.equal(await preview.locator('[inert]').count(), 1)
  await action(gm, 'Show battle map')
  await see(gm, preview.locator('.map-token'))
  assert.equal(await preview.locator('.map-token').count(), 4)
  assert.equal(await gm.locator('.stage .map-token').count(), 5)
  assert.doesNotMatch(await preview.innerHTML(), /GM-ONLY-TRAP|Goblin Scout/)
  await snap(gm, 'ui-overview')
  await gm.keyboard.press('b')
  await checkText(preview, 'Screen blacked out')
  assert.equal(await preview.locator('.projection').count(), 0)
  await action(gm, 'Reveal screen')
  await see(gm, preview.locator('.map-token'))
  await action(gm, 'Visibility')
  assert.equal(await preview.count(), 0)
  await clicks(gm, 'Show initiative')
  await action(gm, 'TV setup')
  await clicks(gm, 'Use physical miniatures')
  await action(gm, 'Overview')
  await see(gm, preview.locator('.plane'))
  assert.equal(await preview.locator('.map-token, .ribbon').count(), 0)
  assert.equal(await gm.locator('.stage .map-token').count(), 5)
  await action(gm, 'TV setup')
  await clicks(gm, 'Use physical miniatures')
  await close(gm)
  await mapCommand(gm, 'Fog of war')
  await press(gm, 'Cover all')
  await press(gm, 'Player display')
  await see(gm, preview.locator('.plane'))
  assert.equal(await preview.locator('.map-token').count(), 0)
  assert.equal(gm.context().pages().length, 1)
  await gm.close()
})

test('a seating preview is private until Seat party and TV setup removes the ruler when switching steps', async () => {
  const gm = await make(1366, 768)
  await press(gm, 'Battle map')
  const tv = await popup(gm)
  await see(tv, tv.locator('.ribbon'))
  await action(gm, 'Seat cards')
  await see(gm, dialog(gm).locator('.seat-card:disabled'))
  await named(gm, 'Seating layout').selectOption({ label: 'One side' })
  await checkText(dialog(gm), 'Layout preview')
  await snap(gm, 'ui-cards')
  assert.equal(await tv.locator('.table-seat').count(), 0)
  assert.ok(await tv.locator('.ribbon').isVisible())
  await action(gm, 'Seat party')
  await see(tv, tv.locator('.table-seat'))
  assert.equal(await tv.locator('.ribbon').count(), 0)
  await clicks(gm, 'Show seat cards')
  await tv.locator('.table-seat').first().waitFor({ state: 'detached' })
  await clicks(gm, 'Show seat cards')
  await see(tv, tv.locator('.table-seat'))
  await action(gm, 'TV setup')
  await clicks(gm, 'Auto-size grid for miniatures')
  await snap(gm, 'ui-setup')
  await clicks(gm, 'Show reference squares')
  await see(tv, tv.locator('.ruler-guide'))
  await action(gm, 'Map position')
  await tv.locator('.ruler-guide').waitFor({ state: 'detached' })
  await action(gm, 'Grid size')
  assert.equal(await named(gm, 'Show reference squares').getAttribute('aria-checked'), 'false')
  await action(gm, 'Done')
  assert.equal(await dialog(gm).count(), 0)
  assert.equal(tv.isClosed(), false)
  await press(gm, 'Player display')
  await action(gm, 'Close display')
  await eventually(() => tv.isClosed(), 'Closed the TV window')
  await see(gm, btn(gm, 'Open display'))
  await gm.close()
})

test('focus keeps turns and the TV accessible and More dismisses without applying the active map tool', async () => {
  const gm = await make(1366, 768)
  await press(gm, 'Battle map')
  const tools = gm.getByRole('toolbar', { name: 'Map tools' })
  assert.equal(await tools.locator('.tool-key').count(), 8)
  assert.equal(await btn(tools, 'Walls').count(), 1)
  await gm.keyboard.press('f')
  const current = gm.locator('.focus-turn')
  await checkText(current, 'Lyra Ashwood')
  await snap(gm, 'ui-focus')
  await press(current, 'Next turn')
  await checkText(current, 'Theron Vale')
  await press(gm, 'Player display')
  await see(gm, dialog(gm))
  await close(gm)
  await press(gm, 'Exit focus mode')
  await menuItem(gm, 'Settings')
  await clicks(gm, 'Group map tools')
  await close(gm)
  assert.equal(await tools.locator('.tool-key').count(), 7)
  assert.equal(await btn(gm, 'Walls').count(), 0)
  await gm.keyboard.press('f')
  await press(gm, 'More map tools')
  const drawer = gm.locator('.map-drawer')
  await see(gm, drawer)
  await eventually(() => drawer.locator('.tool-command:focus').count(), 'Focus enters commands')
  await gm.keyboard.press('ArrowDown')
  assert.equal(await drawer.locator('button:focus').getAttribute('aria-label'), 'Erase a drawing')
  await gm.keyboard.press('Escape')
  assert.equal(await drawer.count(), 0)
  assert.equal(await tools.locator('button:focus').getAttribute('aria-label'), 'More map tools')
  assert.ok(await current.isVisible())
  await mapCommand(gm, 'Draw')
  await see(gm, btn(tools, 'Draw'))
  await press(gm, 'More map tools')
  const box = await gm.locator('.plane').boundingBox()
  const x = box.x + box.width * 0.72,
    y = box.y + box.height * 0.4
  await gm.mouse.move(x, y)
  await gm.mouse.down()
  await gm.mouse.move(x + 82, y + 45, { steps: 6 })
  await gm.mouse.up()
  assert.equal(await drawer.count(), 0)
  assert.ok(await btn(gm, 'Undo map change').isDisabled())
  await press(gm, 'Move tokens and pan')
  await press(gm, 'Exit focus mode')
  await see(gm, btn(gm, 'Manage Theron Vale'))
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [1024, 680],
  ]) {
    await gm.setViewportSize({ width, height })
    await press(gm, 'More map tools')
    const rect = await drawer.boundingBox()
    assert.ok(
      rect && rect.x >= 0 && rect.x + rect.width <= width && rect.y >= 0 && rect.y + rect.height <= height,
    )
    await press(drawer, 'Map settings')
    await see(gm, dialog(gm))
    await close(gm)
    assert.equal(await drawer.count(), 0)
  }
  await gm.close()
})

test('online room, GM approval, permissions, dice, chat, movement, audio and reconnect', async () => {
  const gm = await make()
  const guestViews = []
  await gm.getByTitle('Weather').click()
  await action(gm, 'Snow')
  await close(gm)
  await press(gm, 'Manage Goblin Scout')
  await action(gm, 'Hide character')
  await close(gm)
  await press(gm, 'Scene notes')
  await named(gm, 'Private scene notes').fill('SECRET-GM-FOG')
  await close(gm)
  await press(gm, 'Lyra Ashwood character sheet')
  await action(gm, 'Gear & notes')
  await named(gm, 'Private GM notes').fill('SECRET-MOTIVE')
  await named(gm, 'Inventory').fill('SHEET-ONLY')
  await close(gm)
  const url = await asHost(gm)
  const p = await guest(url)
  p.on('response', async res => {
    if (res.url().endsWith('/api/sync') && res.status() === 200) {
      try {
        guestViews.push(await res.text())
      } catch {}
    }
  })
  await snap(gm, 'host')
  await snap(p, 'guest')
  assert.equal(await p.locator('.member').count(), 4)
  assert.equal(await p.locator('text=Goblin Scout').count(), 0)
  await see(p, p.locator('.sky-Snow'))
  await named(p, 'Message').fill('I light a torch.')
  await press(p, 'Send message')
  await action(gm, 'Chat')
  await checkText(gm.locator('.message-list'), 'I light a torch.')
  await named(gm, 'Message').fill('A shadow stirs')
  await action(gm, 'Send message')
  await checkText(p.locator('.message-list'), 'A shadow stirs')
  await press(p, 'Dice')
  await named(p, 'Roll formula').fill('2d20kh1+7')
  await press(p, 'Roll')
  await checkText(gm.locator('.message-list'), '2d20kh1+7')
  await press(p, 'Character')
  await checkText(p.locator('.guest-panel'), 'watching')
  await action(gm, 'Players')
  await named(gm, 'Assign character to Ivy').selectOption({ label: 'Lyra Ashwood' })
  await checkText(p.locator('.guest-panel'), 'SHEET-ONLY')
  await snap(p, 'assigned')
  await press(p, 'Damage')
  await checkText(gm.locator('.order-row.active'), '19/24')
  await press(p, 'End my turn')
  await checkText(gm.locator('.order-row.active'), 'Theron Vale')
  await checkText(p.locator('.member.current'), 'Theron Vale')
  await close(gm)
  await press(gm, 'Battle map')
  const token = p.locator('.map-token.owned')
  await see(p, token)
  await snap(p, 'remote-map')
  const pos = await gm.locator('.map-token').first().boundingBox()
  await drag(p, token, 88, 82)
  await eventually(
    async () => Math.abs((await gm.locator('.map-token').first().boundingBox()).x - pos.x) > 30,
    'Player movement reaches the GM',
  )
  await mapCommand(gm, 'Fog of war')
  await press(gm, 'Cover all')
  await eventually(
    async () => (await p.locator('.map-token').count()) === 0,
    'All tokens disappear under fog',
  )
  await press(gm, 'Reveal all')
  await see(p, token)
  await press(gm, 'Scene')
  await press(gm, 'Show scene strip')
  await press(gm, 'Whisperwood')
  await checkText(p.locator('.stage-title'), 'Whisperwood')
  await press(p, 'Listen')
  await pinAudio(gm)
  await press(gm, 'Play music')
  await p.waitForFunction(() => window.testClips.some(a => !a.paused && a.currentTime > 0.1))
  await press(gm, 'Expand audio controls')
  await press(gm, 'Fire')
  await p.waitForFunction(() => window.synths > 0)
  await press(gm, 'Soundboard')
  const n = await p.evaluate(() => window.synths)
  await action(gm, 'Spell cast')
  await p.waitForFunction(n => window.synths > n, n)
  await close(gm)
  await press(gm, 'Pause music')
  await p.waitForFunction(() => window.testClips[0].paused)
  await showTab(gm, 'Dice')
  await panel(gm).getByRole('switch', { name: 'Private GM roll' }).click()
  await named(gm, 'Roll formula').fill('1d87+78')
  await action(gm, 'Roll')
  await close(gm)
  await press(gm, 'Black out player screen')
  await see(p, p.locator('.blackout'))
  await press(gm, 'Reveal player screen')
  await checkText(p.locator('.stage-title'), 'Whisperwood')
  await p.reload()
  await see(p, p.locator('.guest-stage'))
  await press(p, 'Character')
  await checkText(p.locator('.guest-panel'), 'SHEET-ONLY')
  const visitor = await guest(url, 'Reed', 388, 826)
  await snap(visitor, 'mobile-guest')
  await press(visitor, 'Character')
  await checkText(visitor.locator('.guest-panel'), 'watching')
  await press(gm, 'Online room')
  await action(gm, 'Players')
  await named(gm, 'Lock new joins').click()
  await eventually(
    async () => (await named(gm, 'Lock new joins').getAttribute('aria-checked')) === 'true',
    'Room can lock',
  )
  await action(gm, 'Disconnect Reed')
  await action(gm, 'Remove')
  await checkText(visitor.locator('.lobby'), 'disconnected')
  await action(gm, 'End room')
  await action(gm, 'End room')
  await checkText(p.locator('.lobby'), 'closed')
  assert.ok(guestViews.length > 5)
  for (const view of guestViews) {
    assert.doesNotMatch(
      view,
      /SECRET-GM-FOG|SECRET-MOTIVE|Goblin Scout|1d87\+78|The missing courier|A letter from the abbey|Stolen signet ring/,
    )
  }
  await Promise.all([gm.close(), p.close(), visitor.close()])
})

test('second screen hides secrets, supports art and notes, shows active initiative, map, grid and blackout', async () => {
  const gm = await make(1440, 900)
  await gm.evaluate(() => document.fonts.ready)
  await gm.waitForTimeout(640)
  await snap(gm, 'table')
  const display = await popup(gm)
  const content = await display.locator('body').innerText()
  assert.match(content, /Goblin Scout/)
  assert.doesNotMatch(content, /7\/12|SCENE 01|The missing courier/)
  await action(gm, 'Visibility')
  await named(dialog(gm), 'Show enemy HP').click()
  await checkText(display.locator('.member'), '7/12')
  await named(dialog(gm), 'Include enemies in turn order').click()
  await eventually(
    async () => (await display.locator('.member').count()) === 4,
    'Enemies removed from initiative',
  )
  await action(gm, 'Overview')
  await action(gm, 'Share handout')
  await action(gm, 'Whisperwood')
  await named(gm, 'Caption (optional)').fill('Over the ridge')
  await action(gm, 'Show to players')
  await checkText(display.locator('.handout'), 'Over the ridge')
  await action(gm, 'End handout')
  await action(gm, 'Share handout')
  await action(gm, 'Journal')
  await dialog(gm).locator('.touch-item').filter({ hasText: 'A letter from the abbey' }).click()
  await action(gm, 'Show to players')
  await checkText(display.locator('.handout'), 'Bring the ring')
  await snap(display, 'handout')
  await action(gm, 'End handout')
  await action(gm, 'Black out')
  await see(display, display.locator('.blackout'))
  await action(gm, 'Reveal screen')
  await close(gm)
  await press(gm, 'Next turn')
  await checkText(display.locator('.member.current'), 'Theron Vale')
  await press(gm, 'Manage Lyra Ashwood')
  await action(gm, 'Hide character')
  await close(gm)
  await press(gm, 'Battle map')
  await see(display, display.locator('.map-token'))
  assert.equal(await display.locator('.map-token').count(), 4)
  await press(gm, 'Player display')
  await action(gm, 'TV setup')
  const old = await display.locator('.plane').boundingBox()
  await action(gm, 'Increase scale by 1%')
  await eventually(
    async () => (await display.locator('.plane').boundingBox()).width > old.width,
    'Projection zoom moved',
  )
  await named(dialog(gm), 'Show reference squares').click()
  const guide = display.locator('.ruler-guide')
  await see(display, guide)
  const ruler = await guide.boundingBox(),
    projected = await display.locator('.plane').boundingBox()
  assert.ok(Math.abs(ruler.width - ruler.height * 3) < 0.12)
  assert.ok(Math.abs(ruler.width - (projected.width / 21) * 3) < 0.12)
  await named(dialog(gm), 'Use physical miniatures').click()
  await eventually(
    async () => (await display.locator('.map-token').count()) === 0,
    'Token overlay removed on a physical table',
  )
  assert.equal(await gm.locator('.map-token').count(), 5)
  await named(dialog(gm), 'Use physical miniatures').click()
  await eventually(
    async () => (await display.locator('.map-token').count()) === 4,
    'Digital tokens returned',
  )
  await action(gm, 'Map position')
  await named(dialog(gm), 'Rotate map 180°').click()
  await display.waitForFunction(
    () => document.querySelector('.board-box').style.transform === 'rotate(180deg)',
  )
  await named(dialog(gm), 'Center on active token').click()
  await eventually(async () => {
    const pos = await display.locator('.map-token.turn').boundingBox()
    const box = await display.locator('.board-box').boundingBox()
    return (
      Math.abs(pos.x + pos.width / 2 - (box.x + box.width / 2)) < 0.5 &&
      Math.abs(pos.y + pos.height / 2 - (box.y + box.height / 2)) < 0.5
    )
  }, 'Selected token is centered when rotated')
  await named(dialog(gm), 'Center on active token').click()
  await named(dialog(gm), 'Rotate map 180°').click()
  await close(gm)
  await guide.waitFor({ state: 'detached' })
  await mapCommand(gm, 'Fog of war')
  await press(gm, 'Cover all')
  await eventually(async () => (await display.locator('.map-token').count()) === 0, 'Hidden under fog')
  await press(gm, 'Undo map change')
  await eventually(async () => (await display.locator('.map-token').count()) === 4, 'Public fog restored')
  await mapCommand(gm, 'Draw')
  await drag(gm, gm.locator('.plane'))
  await see(display, display.locator('polyline'))
  await press(gm, 'Undo map change')
  await eventually(async () => (await display.locator('polyline').count()) === 0, 'Strokes removed')
  await press(gm, 'Redo map change')
  await see(display, display.locator('polyline'))
  await press(gm, 'Measure distance')
  await drag(gm, gm.locator('.plane'))
  await checkText(gm.locator('.measure-label'), 'ft')
  await press(gm, 'Move tokens and pan')
  await mapCommand(gm, 'Toggle grid')
  await eventually(async () => (await display.locator('.board-ink > rect').count()) === 0, 'Grid toggled')
  await gm.keyboard.press('m')
  await see(display, display.locator('.artwork'))
  await showTab(gm, 'Dice')
  await action(gm, 'Roll d20')
  await see(display, display.locator('.roll-float'))
  await panel(gm).getByRole('switch', { name: 'Private GM roll' }).click()
  await action(gm, 'Roll d8')
  await eventually(async () => (await display.locator('.roll-float').count()) === 0, 'GM roll hidden')
  await close(gm)
  await press(gm, 'Player display')
  await action(gm, 'Close display')
  await eventually(async () => display.isClosed(), 'Display window closed')
  await gm.close()
})
test('music, all twelve effects, all layers and score replay offline', async () => {
  const p = await make()
  await pinAudio(p)
  await press(p, 'Play music')
  await p.waitForFunction(() => window.testClips.some(a => !a.paused && a.currentTime > 0.15))
  await press(p, 'Pause music')
  await p.waitForFunction(() => window.testClips[0].paused)
  await press(p, 'Next track')
  await p.waitForFunction(
    () => window.testClips[0].src.endsWith('1.mp3') && window.testClips[0].currentTime > 0,
  )
  await press(p, 'Previous track')
  await press(p, 'Expand audio controls')
  await named(p, 'Track position').press('End')
  await press(p, 'Mute audio')
  assert.equal(await p.evaluate(() => window.testClips[0].volume), 0)
  await press(p, 'Unmute')
  assert.ok((await p.evaluate(() => window.testClips[0].volume)) > 0)
  await showTab(p, 'Audio')
  await action(p, 'Ambience')
  for (const k of ['Rain', 'Fire', 'Wind', 'Forest', 'Thunder', 'River', 'Night', 'Cavern']) {
    await action(p, 'Toggle ' + k)
    assert.equal(await btn(panel(p), 'Toggle ' + k).getAttribute('aria-pressed'), 'true')
  }
  await action(p, 'Stop layers')
  await action(p, 'Soundboard')
  for (const button of await panel(p).locator('.pad').all()) {
    await button.click()
    assert.ok((await button.getAttribute('class')).includes('chosen'))
  }
  await action(p, 'Stop all')
  await close(p)
  assert.ok(await p.evaluate(() => window.synths > 50))
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await p.context().setOffline(true)
  await p.reload()
  await see(p, p.locator('.stage .artwork'))
  await p.waitForFunction(() => Array.from(document.images).every(i => i.complete && i.naturalWidth))
  await press(p, 'Play music')
  await p.waitForFunction(() => window.testClips.some(a => !a.paused && a.currentTime > 0.12))
  await press(p, 'Battle map')
  await p.waitForFunction(() => document.querySelector('.battle-art')?.naturalWidth > 0)
  const display = await popup(p)
  await see(display, display.locator('.battle-art'))
  await display.close()
  await p.close()
})
test('a portable build includes its own fonts, images, score, display and offline guidance', async t => {
  const filename = 'release/Adventure Frame.html'
  try {
    await access(filename)
  } catch {
    t.skip('Run npm run portable to verify the standalone build.')
    return
  }
  const html = await readFile(filename)
  const ctx = await browser.newContext({ serviceWorkers: 'block' })
  const p = await ctx.newPage()
  await listen(p)
  const unexpected = []
  await ctx.route('**/*', route => {
    const req = route.request()
    if (req.isNavigationRequest())
      return route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' })
    unexpected.push(req.url())
    return route.abort()
  })
  await p.goto('http://127.0.0.1:37832/Adventure%20Frame.html')
  await importLayout(p)
  await see(p, p.locator('h1'))
  await p.waitForFunction(() => Array.from(document.images).every(i => i.complete && i.naturalWidth))
  await p.evaluate(() => document.fonts.ready)
  await showTab(p, 'Audio')
  await press(p, 'Play music')
  await p.waitForFunction(() => window.testClips.some(a => !a.paused && a.currentTime > 0.15))
  const d = await popup(p)
  await d.waitForFunction(() => document.querySelector('.artwork')?.naturalWidth > 0)
  await close(p)
  await press(p, 'Show scene strip')
  await press(p, 'Whisperwood')
  await checkText(d.locator('h1'), 'Whisperwood')
  await press(p, 'Online room')
  await checkText(dialog(p), 'portable offline edition')
  await close(p)
  await menuItem(p, 'Help')
  await checkText(dialog(p), 'Set up a session')
  const notices = p.waitForEvent('download')
  await p.getByText('Download license notices').click()
  const text = await readFile(await (await notices).path(), 'utf8')
  assert.match(text, /Creative Commons Attribution/)
  assert.match(text, /lucide-preact/)
  await close(p)
  await vault(p)
  await see(d, d.locator('.torch-mark'))
  assert.equal(await d.locator('.torch-mark').count(), 2)
  assert.equal(await d.locator('.map-token').count(), 4)
  assert.ok((await d.locator('.battle-art').getAttribute('src')).startsWith('data:image/'))
  await press(p, 'Open door 1')
  await see(p, btn(p, 'Close door 1'))
  assert.deepEqual(unexpected, [])
  await ctx.close()
})
test('campaign, scenes, attachments, journal, weather, themes, backup import and storage after reload', async () => {
  const p = await make()
  await menuItem(p, 'Settings')
  for (const theme of ['Dark Fantasy', 'Royal Court', 'Arcane', 'High Fantasy', 'Enchanted Forest']) {
    await action(p, theme)
    assert.equal(await p.locator('html').getAttribute('data-theme'), theme)
  }
  await close(p)
  await showTab(p, 'Scenes')
  await action(p, 'Add scene')
  await dialog(p).locator('input[type=file]').setInputFiles('public/art/face-2.webp')
  await eventually(
    async () => (await named(dialog(p), 'Scene name').inputValue()) === 'face-2',
    'Upload fills a new scene name',
  )
  await named(p, 'Scene name').fill('The Dwarf King')
  await action(p, 'Create scene')
  await checkText(p.locator('h1'), 'The Dwarf King')
  await p.getByTitle('Weather').click()
  await action(p, 'Night')
  await action(p, 'Rain')
  await close(p)
  await see(p, p.locator('.stage .time-Night.sky-Rain canvas'))
  await press(p, 'Scene notes')
  await named(p, 'Private scene notes').fill('The crown belongs to his sister.')
  await close(p)
  await showTab(p, 'Journal')
  await action(p, 'New note')
  await named(p, 'Title').fill('The toll')
  await named(p, 'Note').fill('Leave two silver at the gate.')
  await dialog(p).locator('input[type=file]').setInputFiles('public/art/face-1.webp')
  await see(p, p.locator('.preview-picture img'))
  await action(p, 'Save note')
  await checkText(panel(p), 'The toll')
  await close(p)
  await press(p, 'Battle map')
  await mapCommand(p, 'Map settings')
  await dialog(p).locator('input[type=file]').setInputFiles('public/art/land-2.webp')
  await eventually(
    async () => await p.locator('.battle-art').evaluate(el => el.src.startsWith('data:image')),
    'Imported map appears',
  )
  await named(p, 'Columns').fill('18')
  await named(p, 'Units per cell').fill('2')
  await named(p, 'Unit').fill('m')
  await close(p)
  await mapCommand(p, 'Manage tokens')
  await action(p, 'Place')
  await close(p)
  assert.equal(await p.locator('.map-token').count(), 1)
  await showTab(p, 'Audio')
  await panel(p).locator('input[type=file]').setInputFiles('public/audio/3.mp3')
  await checkText(panel(p).locator('.touch-item'), 'My library')
  await panel(p).locator('.touch-item').filter({ hasText: 'My library' }).click()
  await p.waitForFunction(() =>
    window.testClips.some(a => a.src.startsWith('data:audio') && !a.paused && a.currentTime > 0),
  )
  await close(p)
  await showTab(p, 'Audio')
  await press(p, 'Pause music')
  await p.waitForTimeout(380)
  await p.reload()
  await see(p, p.locator('.battle-art'))
  assert.equal(await p.locator('.map-token').count(), 1)
  assert.equal(await p.locator('html').getAttribute('data-theme'), 'Enchanted Forest')
  await press(p, 'Scene')
  await checkText(p.locator('h1'), 'The Dwarf King')
  assert.equal(await p.locator('.stage .artwork').evaluate(e => e.naturalWidth), 288)
  await press(p, 'Scene notes')
  assert.equal(await named(p, 'Private scene notes').inputValue(), 'The crown belongs to his sister.')
  await close(p)
  await campaigns(p)
  const dl = p.waitForEvent('download')
  await action(p, 'Export current')
  const download = await dl
  const dump = await readFile(await download.path())
  const doc = JSON.parse(dump.toString())
  assert.equal(doc.notes.length, 3)
  assert.equal(Object.keys(doc.files).length, 4)
  assert.equal(doc.scenes.at(-1).board.columns, 18)
  assert.equal(doc.scenes.at(-1).board.unit, 'm')
  await named(p, 'Campaign name').fill('Empty game')
  await action(p, 'Create campaign')
  await checkText(p.locator('.campaign'), 'Empty game')
  assert.equal(await p.locator('.order-row').count(), 0)
  await campaigns(p)
  await dialog(p)
    .locator('input[type=file]')
    .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: dump })
  await checkText(p.locator('.campaign'), '(copy)')
  await checkText(p.locator('h1'), 'The Dwarf King')
  await showTab(p, 'Journal')
  await named(p, 'Search notes').fill('silver')
  assert.match(await panel(p).innerText(), /The toll/)
  await close(p)
  await campaigns(p)
  await action(p, 'Delete Empty game')
  await action(p, 'Delete campaign')
  await eventually(
    async () => !(await dialog(p).innerText()).includes('Empty game'),
    'Deletion commits to IndexedDB',
  )
  await dialog(p)
    .locator('input[type=file]')
    .setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"name":"oops"}'),
    })
  await checkText(p.locator('.modal-notice'), 'Invalid campaign')
  await close(p)
  await checkText(p.locator('h1'), 'The Dwarf King')
  await p.close()
})

test('roster, initiative, change HP, skip downed, manual order, duplicate and delete', async () => {
  const p = await make()
  for (let i = 0; i < 5; i++) await press(p, 'Next turn')
  await checkText(p.locator('.round'), 'Round 2')
  await press(p, 'Previous turn')
  await checkText(p.locator('.round'), 'Round 1')
  await checkText(p.locator('.order-row.active'), 'Selene')
  await press(p, 'Manage Lyra Ashwood')
  await named(dialog(p), 'HP change').fill('99')
  await action(p, 'Damage')
  await action(p, 'Wounded')
  await close(p)
  await press(p, 'Initiative options')
  await named(dialog(p), 'Skip characters at 0 HP').click()
  await named(dialog(p), 'Brom Ironhide initiative').fill('25')
  await action(p, 'Sort by score')
  assert.match(await p.locator('.order-row').first().innerText(), /Brom Ironhide/)
  await action(p, 'Move Brom Ironhide later')
  await close(p)
  await press(p, 'Next turn')
  await checkText(p.locator('.order-row.active'), 'Brom')
  await press(p, 'Add combatant')
  await action(p, 'Create new combatant')
  await named(dialog(p), 'Name').fill('Marsh Hag')
  await named(dialog(p), 'Max HP').fill('42')
  await named(dialog(p), 'Place a token on this map').click()
  await action(p, 'Create character')
  await checkText(p.locator('.order-row'), 'Marsh Hag')
  await press(p, 'Manage Marsh Hag')
  await action(p, 'Duplicate')
  await checkText(p.locator('.order-row'), 'Marsh Hag #2')
  await press(p, 'Marsh Hag #2 character sheet')
  await action(p, 'Profile')
  await action(p, 'Delete character')
  await action(p, 'Delete')
  assert.equal(await p.locator('.order-row').count(), 6)
  await press(p, 'Battle map')
  assert.equal(await p.locator('.map-token').count(), 6)
  await press(p, 'Roll initiative')
  await action(p, 'Roll & start')
  await checkText(p.locator('.round'), 'Round 1')
  const scores = (await p.locator('.initiative-number').allTextContents()).map(Number)
  assert.deepEqual(
    scores,
    scores.slice().sort((a, b) => b - a),
  )
  await press(p, 'Initiative options')
  await action(p, 'Clear order')
  await action(p, 'Clear')
  assert.equal(await p.locator('.order-row').count(), 0)
  await press(p, 'Add combatant')
  await dialog(p).locator('.touch-item').first().click()
  assert.equal(await p.locator('.order-row').count(), 1)
  await p.close()
})

test('D&D 5e, Shadowdark, custom 2d6 system, private dice and torch state', async () => {
  const p = await make()
  await menuItem(p, 'Systems')
  await action(p, 'Install & activate')
  await close(p)
  await press(p, 'Lyra Ashwood character sheet')
  await action(p, 'Abilities')
  await action(p, 'Advantage')
  await dialog(p).getByTitle('Roll DEX check').click()
  await checkText(p.locator('.recent-result'), 'DEX check')
  await close(p)
  await showTab(p, 'Dice')
  await checkText(panel(p), '2d20kh1+3')
  await action(p, 'Shortcuts')
  await named(p, 'Name').fill('Hammer')
  await named(p, 'Dice formula').fill('3d6+4')
  await action(p, 'Save')
  await panel(p).locator('.touch-item').filter({ hasText: 'Hammer' }).click()
  await checkText(p.locator('.recent-result'), 'Hammer')
  await close(p)
  await press(p, 'Selene Voss character sheet')
  await action(p, 'Magic')
  await action(p, 'Use level 1 slot')
  await checkText(dialog(p), '3/4')
  await action(p, 'Restore on rest')
  await checkText(dialog(p), '4/4')
  await close(p)
  await menuItem(p, 'Systems')
  await action(p, 'Install & activate')
  await checkText(p.locator('.system-box.chosen'), 'Shadowdark')
  await action(p, 'Torch timer')
  await named(p, 'Minutes per torch').fill('2')
  await action(p, 'Light torch')
  await checkText(p.locator('.torch-display'), 'Burning')
  await close(p)
  await p.waitForTimeout(1150)
  await p.reload()
  await see(p, p.locator('.torch'))
  assert.match(await p.locator('.torch').innerText(), /1:5/)
  await p.locator('.torch').click()
  await action(p, 'Pause')
  await see(p, btn(dialog(p), 'Resume'))
  await close(p)
  await press(p, 'Selene Voss character sheet')
  await action(p, 'Magic')
  await action(p, 'Cast')
  await checkText(p.locator('.recent-result'), 'DC 11')
  await action(p, 'Overview')
  await named(p, 'Luck token').click()
  await close(p)
  await menuItem(p, 'Systems')
  const d = p.waitForEvent('download')
  await action(p, 'Example JSON')
  const system = await d
  await dialog(p)
    .locator('input[type=file]')
    .setInputFiles(await system.path())
  await checkText(p.locator('.system-box.chosen'), 'Wayfarer 2d6')
  await close(p)
  await press(p, 'Lyra Ashwood character sheet')
  await action(p, 'Abilities')
  await named(p, 'Might').fill('3')
  await dialog(p).getByTitle('Roll Might check').click()
  await close(p)
  await showTab(p, 'Dice')
  await checkText(panel(p), '2d6+3')
  await close(p)
  await menuItem(p, 'Systems')
  await action(p, 'Activate')
  await close(p)
  await press(p, 'Lyra Ashwood character sheet')
  await checkText(dialog(p), 'System-neutral character')
  await p.close()
})
test('location sound cues recall a chosen track and layers alongside paired maps', async () => {
  const p = await make()
  const openCue = async () => {
    await showTab(p, 'Audio')
    await panel(p).getByText('Scene sound cues', { exact: true }).click()
    await see(p, named(dialog(p), 'Follow scene changes'))
  }
  await openCue()
  assert.equal(await named(dialog(p), 'Follow scene changes').getAttribute('aria-checked'), 'false')
  await named(dialog(p), 'Follow scene changes').click()
  await action(p, 'Play scene cue')
  await p.waitForFunction(
    () => window.testClips[0].src.endsWith('0.mp3') && window.testClips[0].currentTime > 0.1,
  )
  await close(p)
  await press(p, 'Show scene strip')
  await press(p, 'The Gilded Stag')
  await p.waitForFunction(
    () => window.testClips[0].src.endsWith('1.mp3') && window.testClips[0].currentTime > 0.1,
  )
  await press(p, 'Battle map')
  assert.match(await p.locator('.battle-art').getAttribute('src'), /inn\.webp/)
  await p.keyboard.press('m')
  await showTab(p, 'Audio')
  await action(p, 'Ambience')
  assert.equal(await btn(panel(p), 'Toggle Fire').getAttribute('aria-pressed'), 'true')
  await action(p, 'Toggle Rain')
  await panel(p).getByText('Scene sound cues', { exact: true }).click()
  await action(p, 'Replace cue with current mix')
  await close(p)
  await press(p, 'Whisperwood')
  await p.waitForFunction(() => window.testClips[0].src.endsWith('0.mp3'))
  await press(p, 'The Gilded Stag')
  await p.waitForFunction(() => window.testClips[0].src.endsWith('1.mp3'))
  await openCue()
  await checkText(dialog(p).locator('.card'), 'Fire · Rain')
  await action(p, 'Remove saved cue')
  await see(p, btn(dialog(p), 'Save current mix to scene'))
  await p.close()
})
test('whispers stay between two seats, GM refresh keeps blackout and assignment, next room has clean chat', async () => {
  const gm = await make()
  const url = await asHost(gm)
  const ivy = await guest(url),
    guest2 = await guest(url, 'Reed')
  const views = []
  guest2.on('response', async res => {
    if (res.url().endsWith('/api/sync') && res.status() === 200) {
      try {
        views.push(await res.text())
      } catch {}
    }
  })
  await named(gm, 'Assign character to Ivy').selectOption({ label: 'Theron Vale' })
  await action(gm, 'Chat')
  await named(gm, 'Chat audience').selectOption({ label: 'Whisper to Ivy' })
  await named(gm, 'Message').fill('The secret word is Nightjar.')
  await action(gm, 'Send message')
  await checkText(ivy.locator('.message-list'), 'Nightjar')
  await named(ivy, 'Chat audience').selectOption('gm')
  await named(ivy, 'Message').fill('/r 1d53+12')
  await press(ivy, 'Send message')
  await checkText(gm.locator('.message-list'), '1d53+12')
  await named(ivy, 'Chat audience').selectOption('')
  await named(ivy, 'Message').fill('A round for the company')
  await press(ivy, 'Send message')
  await checkText(guest2.locator('.message-list'), 'A round for the company')
  await close(gm)
  await press(gm, 'Black out player screen')
  await see(ivy, ivy.locator('.blackout'))
  await gm.waitForTimeout(300)
  await gm.reload()
  await see(gm, btn(gm, 'Reveal player screen'))
  await showTab(gm, 'Chat')
  await checkText(gm.locator('.message-list'), 'Nightjar')
  await press(gm, 'Online room')
  await action(gm, 'Players')
  await eventually(
    async () => !!(await named(gm, 'Assign character to Ivy').inputValue()),
    'Restored private assignment',
  )
  await guest2.reload()
  await checkText(guest2.locator('.message-list'), 'A round for the company')
  await see(guest2, guest2.locator('.blackout'))
  await close(gm)
  await press(gm, 'Reveal player screen')
  await checkText(guest2.locator('.stage-title'), 'Emberfall Keep')
  await press(ivy, 'Character')
  await checkText(ivy.locator('.guest-panel'), 'Theron Vale')
  await press(ivy, 'Damage')
  await showTab(gm, 'Turns')
  await checkText(gm.locator('.order-row'), '26/32')
  assert.ok(views.length > 2)
  for (const view of views) assert.doesNotMatch(view, /Nightjar|1d53\+12/)
  await press(gm, 'Online room')
  await action(gm, 'End room')
  await action(gm, 'End room')
  await checkText(guest2.locator('.lobby'), 'closed')
  const second = await asHost(gm)
  assert.notEqual(url, second)
  await action(gm, 'Chat')
  await checkText(gm.locator('.message-list'), 'Start the conversation')
  await action(gm, 'End room')
  await action(gm, 'End room')
  await Promise.all([gm.close(), ivy.close(), guest2.close()])
})
test('online fog masks imported artwork and drawings at the source, including during grid changes', async () => {
  const gm = await make()
  const url = await asHost(gm)
  const p = await guest(url)
  const replies = []
  p.on('response', async res => {
    if (res.url().endsWith('/api/sync') && res.status() === 200) {
      try {
        replies.push(await res.json())
      } catch {}
    }
  })
  await close(gm)
  await press(gm, 'Battle map')
  await see(p, p.locator('.battle-art'))
  await mapCommand(gm, 'Map settings')
  await dialog(gm).locator('input[type=file]').setInputFiles('public/art/land-2.webp')
  await gm.waitForFunction(() => document.querySelector('.battle-art')?.src.startsWith('data:image/'))
  const original = await gm.locator('.battle-art').getAttribute('src')
  assert.ok(original.length > 8000)
  await eventually(
    async () => (await p.locator('.battle-art').count()) === 0,
    'No background is sent behind a complete mask',
  )
  await close(gm)
  await mapCommand(gm, 'Draw')
  const plane = gm.locator('.plane')
  await drag(gm, plane)
  await mapCommand(gm, 'Fog of war')
  await press(gm, 'Reveal')
  const box = await plane.boundingBox()
  await gm.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.46)
  await see(p, p.locator('.battle-art'))
  await p.waitForFunction(() => document.querySelector('.battle-art')?.naturalWidth > 100)
  const pixels = await p.locator('.battle-art').evaluate(el => {
    const c = document.createElement('canvas')
    c.width = el.naturalWidth
    c.height = el.naturalHeight
    const ctx = c.getContext('2d')
    ctx.drawImage(el, 0, 0)
    const brightness = (x, y) =>
      Math.max(...ctx.getImageData(c.width * x, c.height * y, 1, 1).data.slice(0, 3))
    return [brightness(0.12, 0.15), brightness(0.5, 0.46)]
  })
  assert.ok(
    pixels[0] < 24 && pixels[1] > 25,
    'The actual delivered image has a dark mask and a visible open square',
  )
  assert.notEqual(await p.locator('.battle-art').getAttribute('src'), original)
  assert.equal(await p.locator('polyline').count(), 0)
  await mapCommand(gm, 'Map settings')
  await named(gm, 'Columns').fill('15')
  await close(gm)
  await eventually(
    async () => replies.some(r => r.frame?.board?.columns === 15 && r.frame.board.fog.length > 0),
    'Fog stayed on while resizing',
  )
  assert.ok(replies.some(r => r.frame?.board?.fog.length))
  for (const r of replies) {
    assert.ok(!Object.values(r.media || {}).includes(original))
    if (r.frame?.board?.fog.length) assert.deepEqual(r.frame.board.paths, [])
  }
  await press(gm, 'Reveal all')
  await eventually(
    async () =>
      (await p
        .locator('.battle-art')
        .getAttribute('src', { timeout: 500 })
        .catch(() => '')) === original,
    'Revealing the full map releases the original asset',
  )
  await see(p, p.locator('polyline'))
  await Promise.all([gm.close(), p.close()])
})
test('assigned characters use rule-specific resources without global sheet access', async () => {
  const gm = await make()
  await menuItem(gm, 'Systems')
  await action(gm, 'Install & activate')
  await close(gm)
  await press(gm, 'Selene Voss character sheet')
  await named(gm, 'Inspiration').click()
  await close(gm)
  const url = await asHost(gm)
  const p = await guest(url)
  await named(gm, 'Assign character to Ivy').selectOption({ label: 'Selene Voss' })
  await close(gm)
  await press(p, 'Character')
  await press(p, 'Spend level 1 slot')
  await checkText(p.locator('.guest-panel'), '3/4')
  await press(p, 'Spend inspiration')
  await btn(p, 'Spend inspiration').waitFor({ state: 'detached' })
  await press(gm, 'Selene Voss character sheet')
  assert.equal(await named(gm, 'Inspiration').getAttribute('aria-checked'), 'false')
  await action(gm, 'Magic')
  await checkText(dialog(gm), '3/4')
  await action(gm, 'Overview')
  await named(gm, 'Current HP').fill('0')
  await press(p, 'Roll death save')
  await checkText(gm.locator('.recent-result'), 'Death save')
  await eventually(async () => {
    const stats = await Promise.all(
      ['Successes', 'Failures', 'Current HP'].map(k => named(gm, k).inputValue()),
    )
    return stats.map(Number).some(n => n > 0)
  }, 'Death save applied')
  await named(gm, 'Current HP').fill('15')
  await eventually(
    async () =>
      (await named(gm, 'Successes').inputValue()) === '0' &&
      (await named(gm, 'Failures').inputValue()) === '0',
    'Healing clears saves',
  )
  await close(gm)
  await menuItem(gm, 'Systems')
  await action(gm, 'Install & activate')
  await close(gm)
  await press(gm, 'Selene Voss character sheet')
  await named(gm, 'Luck token').click()
  await action(gm, 'Magic')
  await press(p, 'Spend luck')
  await checkText(p.locator('.guest-panel'), 'No luck token')
  await press(p, 'Advantage')
  await p.locator('.guest-panel .touch-item').filter({ hasText: 'Light' }).first().click()
  await checkText(dialog(gm).locator('.recent-result'), 'Light · DC 11')
  await press(p, 'Chat')
  await checkText(p.locator('.message-list'), '2d20kh1+3')
  await Promise.all([gm.close(), p.close()])
})
test('restricted storage still permits a temporary game, exports, switching and imports', async () => {
  const p = await browser.newPage()
  await listen(p)
  await p.addInitScript(() => {
    for (const key of ['indexedDB', 'localStorage', 'sessionStorage'])
      Object.defineProperty(window, key, {
        configurable: true,
        get() {
          throw new DOMException('Unavailable', 'SecurityError')
        },
      })
  })
  await p.goto(root)
  await importLayout(p)
  await see(p, p.locator('h1'))
  await see(p, p.locator('.storage-warning'))
  await campaigns(p)
  await checkText(dialog(p), 'unsaved changes')
  await named(p, 'Campaign name').fill('Lanterns in the snow')
  await action(p, 'Create campaign')
  await checkText(p.locator('.campaign'), 'Lanterns in the snow')
  await press(p, 'Scene notes')
  await named(p, 'Private scene notes').fill('The last door opens at dawn.')
  await close(p)
  await campaigns(p)
  const dl = p.waitForEvent('download')
  await action(p, 'Export current')
  const dump = await readFile(await (await dl).path())
  assert.equal(JSON.parse(dump).scenes[0].note, 'The last door opens at dawn.')
  await dialog(p).locator('.touch-item').filter({ hasText: 'Table fixture' }).click()
  await checkText(p.locator('.campaign'), 'Table fixture')
  await campaigns(p)
  await dialog(p)
    .locator('input[type=file]')
    .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: dump })
  await checkText(p.locator('.campaign'), '(copy)')
  await see(p, p.locator('.storage-warning'))
  await press(p, 'Scene notes')
  assert.equal(await named(p, 'Private scene notes').inputValue(), 'The last door opens at dawn.')
  await p.close()
})
test('compact devices keep table and map controls in bounds in portrait and landscape', async () => {
  const p = await make(320, 568)
  await p.evaluate(() => document.fonts.ready)
  async function noOverflow(selector) {
    const over = await p
      .locator(selector)
      .evaluateAll(els =>
        els.filter(el => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2).map(el => el.className),
      )
    assert.deepEqual(over, [])
  }
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [650, 398],
    [768, 1024],
    [850, 680],
    [851, 680],
    [931, 690],
    [1024, 720],
    [1280, 720],
    [1440, 900],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(70)
    await noOverflow(
      '.topbar,.stage-actions,.desk-tabs,.desk-content,.music,.side-head,.scene-meta,.turn-actions,.quick-loops',
    )
    if (width <= 850) await btn(p, 'Turns').click({ trial: true })
    await btn(p, 'Next scene').click({ trial: true })
    await press(p, 'Battle map')
    await see(p, p.locator('.battle-art'))
    await p.waitForFunction(() => document.querySelector('.plane').clientHeight > 100)
    await noOverflow('.map-tools,.tools-wrap')
    await mapCommand(p, 'Fog of war')
    await btn(p, 'Reveal all').click({ trial: true })
    await noOverflow('.tool-extra')
    await mapCommand(p, 'Walls')
    await btn(p, 'Door').click({ trial: true })
    await btn(p, 'Snap walls to grid').click({ trial: true })
    await noOverflow('.tool-extra,.mode-palette,.board-options,.map-tools')
    await press(p, 'View tools')
    await btn(p, 'Lighting').click({ trial: true })
    await p.keyboard.press('Escape')
    if (width === 320 || width === 568 || width === 390) {
      await snap(p, 'wall-tools-' + width)
      await mapCommand(p, 'Lighting')
      await noOverflow('.modal-body,.modal-foot,.light-modes,.light-list,.light-row')
      await action(p, 'Light and vision for Lyra Ashwood')
      await action(p, 'Shadowdark torch')
      await noOverflow('.modal-body,.modal-foot,.preset-line,.tints,.timer-options')
      await snap(p, 'light-controls-' + width)
      await action(p, width === 320 ? 'Light torch' : 'Save changes')
      await action(p, 'Player preview')
      await noOverflow('.player-preview')
      await press(p, 'Exit preview')
    }
    await press(p, 'Scene')
  }
  await p.setViewportSize({ width: 320, height: 568 })
  await press(p, 'Turns')
  await press(p, 'Next turn')
  await checkText(p.locator('.order-row.active'), 'Theron Vale')
  await press(p, 'Lyra Ashwood character sheet')
  await noOverflow('.modal-body,.tabs,.modal-foot,.sheet-head')
  await close(p)
  await press(p, 'Close panel')
  await showTab(p, 'Audio')
  await action(p, 'Soundboard')
  await noOverflow('.panel-body,.tabs,.panel-foot,.sound-pads')
  await close(p)
  await p.close()
})
test('a custom soundboard clip overlays the score, stops for both listeners and survives a save', async () => {
  // Make a local eight-second audio fixture without a browser microphone or device.
  const rate = 16000,
    length = 8 * rate
  const wav = Buffer.alloc(44 + length * 2)
  wav.write('RIFF')
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(rate, 24)
  wav.writeUInt32LE(rate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(length * 2, 40)
  for (let i = 0; i < length; i++)
    wav.writeInt16LE(Math.round(8192 * Math.sin((2 * Math.PI * 277 * i) / rate)), 44 + i * 2)
  const gm = await make()
  const url = await asHost(gm)
  const p = await guest(url)
  await press(p, 'Listen')
  await close(gm)
  await pinAudio(gm)
  await press(gm, 'Play music')
  await press(gm, 'Soundboard')
  await named(gm, 'Add sound file').setInputFiles({
    name: 'Portcullis.wav',
    mimeType: 'audio/wav',
    buffer: wav,
  })
  await see(gm, btn(gm, 'Play effect Portcullis'))
  await p.waitForFunction(() => window.testClips.some(a => !a.paused && a.currentTime > 0.1))
  assert.equal(await p.evaluate(() => window.testClips.length), 1)
  await action(gm, 'Play effect Portcullis')
  for (const page of [p, gm]) {
    await page.waitForFunction(
      () => window.testClips.filter(a => !a.paused && a.currentTime > 0.1).length === 2,
    )
    assert.equal(
      await page.evaluate(
        () => window.testClips.filter(a => !a.paused && a.src.startsWith('data:audio')).length,
      ),
      1,
    )
  }
  await action(gm, 'Stop effects')
  for (const page of [p, gm])
    await page.waitForFunction(
      () => window.testClips.filter(a => !a.paused).length === 1 && !window.testClips[0].paused,
    )
  await close(gm)
  await gm.waitForTimeout(270)
  await gm.reload()
  await press(gm, 'Soundboard')
  await see(gm, btn(gm, 'Play effect Portcullis'))
  await action(gm, 'Remove effect Portcullis')
  await action(gm, 'Remove')
  await btn(gm, 'Play effect Portcullis').waitFor({ state: 'detached' })
  await Promise.all([gm.close(), p.close()])
})
test('saved encounters restore scores, active turn and round while preserving current HP and visibility', async () => {
  const p = await make()
  await press(p, 'Next turn')
  await press(p, 'Initiative options')
  await named(p, 'Round').fill('4')
  await dialog(p).getByText('Saved encounters', { exact: true }).click()
  await action(p, 'Save encounter')
  await see(p, btn(p, 'Load encounter'))
  await close(p)
  await press(p, 'Manage Lyra Ashwood')
  await action(p, 'Damage')
  await action(p, 'Hide character')
  await close(p)
  await press(p, 'Initiative options')
  await action(p, 'Clear order')
  await action(p, 'Clear')
  assert.equal(await p.locator('.order-row').count(), 0)
  await p.waitForTimeout(300)
  await p.reload()
  await press(p, 'Initiative options')
  await dialog(p).getByText('Saved encounters', { exact: true }).click()
  await action(p, 'Load encounter')
  await checkText(p.locator('.order-row.active'), 'Theron Vale')
  await checkText(p.locator('.round'), '4')
  await checkText(p.locator('.order-row').first(), '19/24')
  await press(p, 'Manage Lyra Ashwood')
  await see(p, btn(dialog(p), 'Reveal character'))
  await close(p)
  await press(p, 'Show scene strip')
  await press(p, 'Whisperwood')
  await press(p, 'Initiative options')
  await dialog(p).getByText('Saved encounters', { exact: true }).click()
  await action(p, 'Map tokens')
  await action(p, 'Save encounter')
  await action(p, 'Load encounter')
  assert.equal(await p.locator('.order-row').count(), 4)
  await checkText(p.locator('.round'), '1')
  await p.close()
})
test('listening fetches imported music on demand and never restarts chat history', async () => {
  const gm = await make()
  await showTab(gm, 'Audio')
  await panel(gm).locator('input[type=file]').setInputFiles('public/audio/4.mp3')
  await panel(gm).locator('.touch-item').filter({ hasText: 'My library' }).click()
  await close(gm)
  await gm.waitForFunction(() => window.testClips[0].currentTime > 0.15)
  const url = await asHost(gm)
  const p = await guest(url)
  await named(p, 'Message').fill('I can see the lantern.')
  await press(p, 'Send message')
  await checkText(p.locator('.message-list'), 'I can see the lantern.')
  assert.ok(await p.evaluate(() => window.testClips[0].paused))
  const audioTransfer = p.waitForResponse(async res => {
    if (!res.url().endsWith('/api/sync') || !res.ok()) return false
    try {
      return Object.values((await res.json()).media || {}).some(x => x.startsWith('data:audio/'))
    } catch {
      return false
    }
  })
  await press(p, 'Listen')
  await audioTransfer
  await p.waitForFunction(
    () =>
      window.testClips[0].src.startsWith('data:audio/') &&
      window.testClips[0].currentTime > 0.1 &&
      !window.testClips[0].paused,
  )
  await press(p, 'Listening')
  await p.waitForFunction(() => window.testClips[0].paused)
  assert.equal(await p.locator('.message-list .log-line').count(), 1)
  await Promise.all([gm.close(), p.close()])
})

async function vault(p) {
  await press(p, 'Battle map')
  await mapCommand(p, 'Lighting')
  await dialog(p)
    .getByRole('button', { name: /Add vault map/ })
    .click()
  await action(p, 'Add scene')
  await see(p, p.locator('.light-layer'))
  await p.waitForFunction(() => document.querySelector('.battle-art')?.naturalWidth === 1536)
}
test('torchlit vault projects party light and lets the GM preview an individual token', async () => {
  const gm = await make(1536, 960)
  await vault(gm)
  await gm.waitForTimeout(2700)
  await snap(gm, 'lighting')
  assert.equal(await gm.locator('.torch-mark').count(), 2)
  assert.equal(await gm.locator('.door-hit').count(), 5)
  await mapCommand(gm, 'Walls')
  await snap(gm, 'vault-walls')
  await press(gm, 'Move tokens and pan')
  await mapCommand(gm, 'Preview player sight')
  await snap(gm, 'vault-preview')
  assert.equal(await gm.locator('.map-token').count(), 4)
  await named(gm, 'Preview sight').selectOption({ label: 'Selene Voss' })
  await eventually(
    async () => (await gm.locator('.map-token').count()) === 1,
    'The closed door separates the scout from the group',
  )
  await press(gm, 'Exit preview')
  const display = await popup(gm)
  await close(gm)
  await see(display, display.locator('.battle-art'))
  await snap(display, 'vault-display')
  assert.equal(await display.locator('.map-token').count(), 4)
  assert.equal(await display.locator('.door-hit,.light-layer').count(), 0)
  await press(gm, 'Open door 1')
  await see(gm, btn(gm, 'Close door 1'))
  await mapCommand(gm, 'Lighting')
  await snap(gm, 'lighting-settings')
  await action(gm, 'Edit light for Lyra Ashwood')
  await snap(gm, 'token-light')
  await action(gm, 'Cancel')
  await action(gm, 'Pause timer for Lyra Ashwood')
  await see(gm, btn(gm, 'Resume timer for Lyra Ashwood'))
  await action(gm, 'Extinguish Lyra Ashwood’s torch')
  await eventually(
    async () => (await display.locator('.torch-mark').count()) === 1,
    'Projector updates when the light goes out',
  )
  await action(gm, 'Relight Lyra Ashwood’s torch')
  await close(gm)
  await gm.waitForTimeout(550)
  await gm.reload()
  await see(gm, btn(gm, 'Close door 1'))
  assert.equal(await gm.locator('.torch-mark').count(), 2)
  await gm.context().close()
})

const handoutRects = page =>
  page
    .locator('.handout-slot')
    .evaluateAll(nodes =>
      nodes.map(({ style: s }) => [s.left, s.top, s.width, s.height, s.zIndex].map(parseFloat)),
    )
test('multiple handouts combine art and journal entries in a private draft and return to the locked map', async () => {
  const gm = await make(1440, 900)
  await press(gm, 'Battle map')
  const tv = await popup(gm)
  await tv.setViewportSize({ width: 1440, height: 810 })
  await action(gm, 'TV setup')
  await clicks(gm, 'Use physical miniatures')
  await clicks(gm, 'Lock table')
  await eventually(async () => !(await tv.locator('.map-token').count()), 'Physical map ready')
  const before = await tv.locator('.plane').boundingBox()
  assert.ok(before)
  await action(gm, 'Overview')
  await action(gm, 'Share handout')
  assert.ok(await btn(dialog(gm), 'Show to players').isDisabled())
  await action(gm, 'Whisperwood')
  await named(gm, 'Caption (optional)').fill('The old road')
  await action(gm, 'Journal')
  await dialog(gm).locator('.touch-item').filter({ hasText: 'A letter from the abbey' }).click()
  await checkText(dialog(gm).locator('.handout'), 'Bring the ring')
  assert.equal(await tv.locator('.handout').count(), 0)
  assert.deepEqual(await tv.locator('.plane').boundingBox(), before)
  await action(gm, 'Move handout earlier')
  await checkText(dialog(gm).locator('.handout').first(), 'Bring the ring')
  await action(gm, 'Move handout later')
  await named(gm, 'Handout layout').selectOption('stack')
  const stacked = await handoutRects(dialog(gm))
  assert.ok(stacked[0][1] < stacked[1][1] && stacked[0][0] === stacked[1][0])
  await named(gm, 'Handout layout').selectOption('auto')
  await gm.mouse.move(1, 1)
  await snap(gm, 'handout-layout')
  await action(gm, 'Show to players')
  await checkText(tv.locator('.handout').last(), 'Bring the ring')
  await checkText(tv.locator('.handout').first(), 'The old road')
  const pair = await handoutRects(tv)
  assert.equal(pair.length, 2)
  assert.ok(pair[0][0] + pair[0][2] < pair[1][0] && pair[0][1] === pair[1][1])
  assert.equal(await tv.locator('.handout-move,.handout-bar,.plane').count(), 0)
  await snap(tv, 'handout-tv')
  await action(gm, 'Edit handouts')
  await action(gm, 'Remove handout')
  await named(gm, 'Shared title').fill('Draft only')
  await action(gm, 'Cancel')
  assert.deepEqual(await handoutRects(tv), pair)
  assert.doesNotMatch(await tv.locator('body').innerText(), /Draft only|The missing courier/)
  await action(gm, 'Edit handouts')
  await drag(gm, btn(dialog(gm), 'Resize handout 1'), -66, -100)
  await drag(gm, btn(dialog(gm), 'Move handout 1'), 45, 48)
  assert.equal(await named(gm, 'Handout layout').inputValue(), 'custom')
  const manual = await handoutRects(dialog(gm))
  assert.ok(manual[0][0] > 5 && manual[0][1] > 10 && manual[0][2] < 43 && manual[0][3] < 80)
  assert.equal(manual[0][4], 1)
  await action(gm, 'Auto arrange')
  await btn(dialog(gm), 'Move handout 1').press('Shift+ArrowLeft')
  await btn(dialog(gm), 'Move handout 1').press('ArrowRight')
  const nudged = await handoutRects(dialog(gm))
  assert.ok(Math.abs(nudged[0][0] - pair[0][0] - 1) < 0.05)
  await dialog(gm).getByText('Position and size', { exact: true }).click()
  for (const [key, n] of [
    ['Width', 31],
    ['Height', 53],
    ['Top', 25],
    ['Left', 9],
  ])
    await named(gm, key + ' %').fill(String(n))
  assert.deepEqual(await handoutRects(tv), pair)
  await action(gm, 'Update display')
  await eventually(async () => (await handoutRects(tv))[0][0] === 9, 'Manual positions applied')
  assert.deepEqual((await handoutRects(tv))[0], [9, 25, 31, 53, 1])
  await action(gm, 'End handouts')
  await see(tv, tv.locator('.plane'))
  assert.deepEqual(await tv.locator('.plane').boundingBox(), before)
  await action(gm, 'TV setup')
  assert.equal(await named(dialog(gm), 'Lock table').getAttribute('aria-checked'), 'true')
  await gm.context().close()
})

test('handout TV controls require an active session, preserve key repeats and stop during blackout', async () => {
  const gm = await make()
  const tv = await popup(gm)
  await tv.evaluate(() => {
    window.framesSeen = []
    addEventListener('message', e => {
      if (e.data?.type === 'frame') window.framesSeen.push(e.data)
    })
  })
  await action(gm, 'Share handout')
  await action(gm, 'Whisperwood')
  await action(gm, 'Moonrise Abbey')
  await action(gm, 'Show to players')
  await see(tv, tv.locator('.handout'))
  const auto = await handoutRects(tv)
  await action(gm, 'Arrange on TV')
  const move = btn(tv, 'Move handout 1')
  await move.focus()
  for (let i = 0; i < 15; i++) await tv.keyboard.press('Shift+ArrowLeft')
  await eventually(
    async () => Math.abs((await handoutRects(dialog(gm)))[0]?.[2] - auto[0][2] + 15) < 0.05,
    'Every adjustment reaches the GM',
  )
  await drag(tv, btn(tv, 'Resize handout 1'), -40, -120)
  await drag(tv, move, 60, 68)
  const moved = await handoutRects(tv)
  await press(tv, 'Done')
  await see(gm, btn(dialog(gm), 'Arrange on TV'))
  await eventually(async () => !(await move.count()), 'No editing controls on the player view')
  assert.deepEqual(await handoutRects(tv), moved)
  await action(gm, 'Edit handouts')
  await see(gm, btn(dialog(gm), 'Move handout 1'))
  assert.deepEqual(await handoutRects(dialog(gm)), moved)
  await action(gm, 'Cancel')
  await action(gm, 'Arrange on TV')
  await see(tv, move)
  await tv.evaluate(() => {
    const first = window.framesSeen.find(data => data.handoutSession)
    const last = window.framesSeen.at(-1)
    for (const [session, layout] of [
      [first.handoutSession, { mode: 'auto' }],
      [last.handoutSession, { mode: 'custom', boxes: [] }],
    ])
      window.opener.postMessage(
        { type: 'handout-layout', channel: last.channel, session, layout },
        location.origin,
      )
  })
  await action(gm, 'Black out')
  await see(tv, tv.locator('.blackout'))
  assert.equal(await tv.locator('.handout,.handout-bar').count(), 0)
  const hidden = await tv.evaluate(() => window.framesSeen.at(-1))
  assert.equal(hidden.handoutSession, '')
  assert.equal(hidden.frame.handouts, undefined)
  assert.equal(hidden.frame.image, '')
  await action(gm, 'Reveal screen')
  await see(tv, tv.locator('.handout'))
  assert.deepEqual(await handoutRects(tv), moved)
  assert.equal(await move.count(), 0)
  await action(gm, 'Arrange on TV')
  await press(tv, 'Auto arrange')
  await eventually(async () => (await handoutRects(tv))[0][2] === auto[0][2], 'Reset from the TV')
  await action(gm, 'Done')
  await eventually(async () => !(await move.count()), 'Closing Overview ends the session')
  await press(gm, 'End handouts')
  await see(tv, tv.locator('.projection'))
  await gm.context().close()
})

test('offline handout uploads stay private behind blackout, adapt to different screens and reuse local artwork', async t => {
  const { ctx, gm, unexpected } = await offlineTable(t)
  const tv = await popup(gm)
  await tv.evaluate(() => {
    window.packets = []
    addEventListener('message', e => {
      if (e.data?.type === 'frame')
        window.packets.push({
          kind: e.data.frame.kind,
          files: Object.keys(e.data.media),
          ids: e.data.frame.ids,
        })
    })
  })
  await action(gm, 'Black out')
  await see(tv, tv.locator('.blackout'))
  await action(gm, 'Share handout')
  await named(gm, 'Upload art file').setInputFiles(['public/art/face-0.webp', 'public/art/face-2.webp'])
  await eventually(async () => (await handoutRects(dialog(gm))).length === 2, 'Both files selected')
  await named(gm, 'Caption (optional)').fill('A traveller')
  await named(gm, 'Handout layout').selectOption('row')
  await action(gm, 'Keep hidden')
  await action(gm, 'Edit handouts')
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [768, 1024],
    [1366, 768],
  ]) {
    await gm.setViewportSize({ width, height })
    await see(gm, btn(dialog(gm), 'Keep hidden'))
    assert.ok(
      await dialog(gm).evaluate(d =>
        Array.from(
          d.querySelectorAll(
            '.modal-inner,.modal-body,.modal-foot,.handout-workspace,.handout-library,.handout-heading',
          ),
        ).every(el => el.scrollWidth <= el.clientWidth + 1),
      ),
      'Controls fit ' + width,
    )
  }
  await action(gm, 'Cancel')
  assert.deepEqual(
    await tv.evaluate(() =>
      window.packets.every(p => p.kind === 'blank' && !p.files.length && !p.ids.length),
    ),
    true,
  )
  await tv.setViewportSize({ width: 600, height: 900 })
  await action(gm, 'Reveal screen')
  await checkText(tv.locator('.handout'), 'A traveller')
  await tv.waitForFunction(
    () =>
      Array.from(document.querySelectorAll('.handout img')).filter(
        i => i.src.startsWith('data:image/') && i.naturalWidth,
      ).length === 2,
  )
  const row = await handoutRects(tv)
  assert.ok(row[0][0] < row[1][0] && row[0][1] === row[1][1])
  await action(gm, 'Edit handouts')
  await named(gm, 'Handout layout').selectOption('auto')
  await action(gm, 'Update display')
  await eventually(async () => (await handoutRects(tv))[1][1] > 40, 'Portrait layouts stack by default')
  await action(gm, 'Arrange on TV')
  await drag(tv, btn(tv, 'Resize handout 1'), -75, -92)
  await press(tv, 'Done')
  await see(gm, btn(dialog(gm), 'Arrange on TV'))
  const sent = await tv.evaluate(() =>
    window.packets.filter(p => p.kind === 'handout').flatMap(p => p.files),
  )
  assert.equal(sent.length, 2)
  assert.equal(new Set(sent).size, 2)
  await action(gm, 'Edit handouts')
  await action(gm, 'Auto arrange')
  for (const name of [
    'Whisperwood',
    'Emberfall Keep',
    'Moonrise Abbey',
    'The Iron Gate',
    'The Gilded Stag',
    'Taproom',
    'Stone Circle',
  ])
    await action(gm, name)
  await checkText(dialog(gm).locator('[role=alert]'), 'up to 8')
  assert.equal((await handoutRects(dialog(gm))).length, 8)
  await action(gm, 'Remove handout')
  assert.equal((await handoutRects(dialog(gm))).length, 7)
  assert.equal(await dialog(gm).locator('[role=alert]').count(), 0)
  await action(gm, 'Cancel')
  assert.equal((await handoutRects(tv)).length, 2)
  assert.deepEqual(unexpected, [])
  await ctx.close()
})

test('online handout viewers receive published content and layout only, with passive controls', async () => {
  const gm = await make()
  const player = await guest(await asHost(gm))
  const frames = []
  player.on('response', async res => {
    if (res.url().endsWith('/api/sync') && res.status() === 200) {
      try {
        const data = await res.json()
        if (data.frame) frames.push(data.frame)
      } catch {}
    }
  })
  await close(gm)
  const tv = await popup(gm)
  await action(gm, 'Share handout')
  await named(gm, 'Upload art file').setInputFiles({
    name: 'Surprise-identity.webp',
    mimeType: 'image/webp',
    buffer: await readFile('public/art/face-3.webp'),
  })
  await see(gm, named(gm, 'Caption (optional)'))
  await named(gm, 'Caption (optional)').fill('The keeper')
  await action(gm, 'Journal')
  await dialog(gm).locator('.touch-item').filter({ hasText: 'A letter from the abbey' }).click()
  await named(gm, 'Shared title').fill('A coded letter')
  assert.equal(await player.locator('.handout').count(), 0)
  await action(gm, 'Show to players')
  await checkText(player.locator('.handout'), 'Bring the ring')
  await checkText(player.locator('.handout'), 'The keeper')
  await action(gm, 'Arrange on TV')
  await drag(tv, btn(tv, 'Resize handout 1'), -117, -84)
  await eventually(async () => (await handoutRects(player))[0]?.[2] < 43, 'Online size follows the TV')
  assert.deepEqual(await handoutRects(player), await handoutRects(tv))
  assert.equal(await player.locator('.handout-bar,.handout-move,.handout-resize').count(), 0)
  assert.ok(frames.some(f => f.kind === 'handout' && f.handouts?.layout.mode === 'custom'))
  assert.doesNotMatch(
    JSON.stringify(frames),
    /handoutSession|Surprise-identity|A letter from the abbey|The missing courier/,
  )
  await action(gm, 'Black out')
  await see(player, player.locator('.blackout'))
  assert.equal(await player.locator('.handout').count(), 0)
  await player.context().close()
  await gm.context().close()
})

async function boardAction(p, x, y, x2, y2) {
  const box = await p.locator('.plane').boundingBox()
  const at = (x, y) => [box.x + (box.width * x) / 21, box.y + (box.height * y) / 14]
  await p.mouse.move(...at(x, y))
  await p.mouse.down()
  if (x2 != null) await p.mouse.move(...at(x2, y2), { steps: 10 })
  await p.mouse.up()
}
async function pixels(p, x, y, element = '.battle-art') {
  return p.locator(element).evaluate(
    (im, [u, v]) => {
      const c = document.createElement('canvas')
      c.width = c.height = 1
      const ctx = c.getContext('2d')
      ctx.drawImage(
        im,
        Math.floor((im.naturalWidth || im.width) * u),
        Math.floor((im.naturalHeight || im.height) * v),
        1,
        1,
        0,
        0,
        1,
        1,
      )
      return [...ctx.getImageData(0, 0, 1, 1).data]
    },
    [x / 21, y / 14],
  )
}
async function clicks(p, which) {
  await p.getByRole('switch', { name: which, exact: true }).click()
}
async function locationInCells(p, token) {
  const [box, at] = await Promise.all([
    p.locator('.plane').boundingBox(),
    btn(p, token + ' token').boundingBox(),
  ])
  return Math.round((10 * 21 * (at.x + at.width / 2 - box.x)) / box.width) / 10
}
test('editable walls block long and keyboard moves, windows pass sight, doors open and undo restores the barrier', async () => {
  const p = await make(1400, 880)
  await press(p, 'Battle map')
  await mapCommand(p, 'Walls')
  await boardAction(p, 12, 1, 12, 11)
  await see(p, p.locator('.light-layer'))
  await mapCommand(p, 'Preview player sight')
  assert.equal(await p.locator('.map-token').count(), 4)
  assert.equal((await pixels(p, 14, 6, '.light-layer'))[3], 255)
  assert.equal((await pixels(p, 10, 7, '.light-layer'))[3], 0)
  await press(p, 'Exit preview')
  await press(p, 'Move tokens and pan')
  await boardAction(p, 10.5, 6.5, 15.5, 6.5)
  await checkText(p.locator('.notice'), 'barrier blocks')
  assert.equal(await locationInCells(p, 'Theron Vale'), 10.5)
  const theron = btn(p, 'Theron Vale token')
  await theron.press('ArrowRight')
  await theron.press('ArrowRight')
  assert.equal(await locationInCells(p, 'Theron Vale'), 11.5)
  await mapCommand(p, 'Walls')
  await press(p, 'Window')
  await boardAction(p, 12, 6.5)
  await mapCommand(p, 'Preview player sight')
  assert.equal(await p.locator('.map-token').count(), 5)
  await press(p, 'Exit preview')
  await theron.press('ArrowRight')
  assert.equal(await locationInCells(p, 'Theron Vale'), 11.5)
  await press(p, 'Door')
  await boardAction(p, 12, 6.5)
  await press(p, 'Move tokens and pan')
  await press(p, 'Open door 1')
  await theron.press('ArrowRight')
  assert.equal(await locationInCells(p, 'Theron Vale'), 12.5)
  await press(p, 'Undo map change')
  await press(p, 'Undo map change')
  await see(p, btn(p, 'Open door 1'))
  await theron.press('ArrowRight')
  assert.equal(await locationInCells(p, 'Theron Vale'), 11.5)
  await press(p, 'Redo map change')
  await see(p, btn(p, 'Close door 1'))
  await mapCommand(p, 'Walls')
  await press(p, 'Room')
  await boardAction(p, 8, 3)
  await boardAction(p, 11, 9)
  await mapCommand(p, 'Lighting')
  await checkText(dialog(p), '7 barriers on this map')
  await close(p)
  await press(p, 'Remove')
  await boardAction(p, 8, 4)
  await mapCommand(p, 'Lighting')
  await checkText(dialog(p), '6 barriers on this map')
  await p.context().close()
})
test('shared and individual online sight deliver separate artwork, suppress hidden tokens and enforce player collisions', async () => {
  const gm = await make(1420, 920)
  await press(gm, 'Battle map')
  await mapCommand(gm, 'Walls')
  await boardAction(gm, 10, 1, 10, 11)
  await mapCommand(gm, 'Lighting')
  await clicks(gm, 'Individual sight online')
  await close(gm)
  const url = await asHost(gm)
  const ivy = await guest(url)
  const reed = await guest(url, 'Reed')
  await see(ivy, ivy.locator('.battle-art'))
  assert.equal(await ivy.locator('.map-token').count(), 0)
  const replies = []
  ivy.on('response', async res => {
    if (res.url().endsWith('/api/sync') && res.ok()) {
      try {
        const state = await res.json()
        if (state.frame) replies.push(state)
      } catch {}
    }
  })
  await named(gm, 'Assign character to Ivy').selectOption({ label: 'Lyra Ashwood' })
  await named(gm, 'Assign character to Reed').selectOption({ label: 'Theron Vale' })
  await see(ivy, ivy.locator('.map-token.owned'))
  await see(reed, reed.locator('.map-token.owned'))
  await snap(ivy, 'sight-left')
  await snap(reed, 'sight-right')
  assert.equal(await btn(ivy, 'Theron Vale token').count(), 0)
  assert.equal(await btn(reed, 'Lyra Ashwood token').count(), 0)
  assert.equal(await btn(reed, 'Goblin Scout token').count(), 1)
  assert.equal(await btn(ivy, 'Goblin Scout token').count(), 0)
  const dark = rgba => rgba[0] + rgba[1] + rgba[2] < 50
  assert.ok(dark(await pixels(ivy, 13.2, 5.4)))
  assert.ok(!dark(await pixels(reed, 13.2, 5.4)))
  assert.ok(replies.length)
  for (const msg of replies) {
    assert.ok(!msg.barriers && !msg.frame.board.walls && !msg.views)
    assert.ok(!JSON.stringify(msg.frame).includes('Goblin Scout'))
    assert.ok(!JSON.stringify(msg.frame).includes('bridge.webp'))
    assert.ok(Object.keys(msg.media).every(id => msg.frame.ids.includes(id)))
  }
  await close(gm)
  await boardAction(ivy, 9.5, 5.5, 12.5, 5.5)
  await see(ivy, ivy.getByText('A barrier blocks this move.'))
  assert.equal(await locationInCells(gm, 'Lyra Ashwood'), 9.5)
  await press(gm, 'Door')
  await boardAction(gm, 10, 5.5)
  await press(gm, 'Move tokens and pan')
  await press(gm, 'Open door 1')
  await eventually(async () => !dark(await pixels(ivy, 12.5, 5.5)), 'Light passes through the opened door')
  await boardAction(ivy, 9.5, 5.5, 12.5, 5.5)
  await eventually(
    async () => (await locationInCells(gm, 'Lyra Ashwood')) === 12.5,
    'Assigned player moved through the opening',
  )
  await eventually(
    async () => (await locationInCells(reed, 'Lyra Ashwood').catch(() => 0)) === 12.5,
    'Visibility follows movement',
  )
  await mapCommand(gm, 'Lighting')
  await clicks(gm, 'Individual sight online')
  await eventually(
    async () =>
      (await ivy.locator('.map-token').count()) === 5 && (await reed.locator('.map-token').count()) === 5,
    'Party vision is shared again',
  )
  await Promise.all([gm, ivy, reed].map(p => p.context().close()))
})
test('per-token torch timers pause, resume and expire independently while painted fog overrides light', async () => {
  const gm = await make()
  await gm.evaluate(() => {
    const now = Date.now
    window.elapsed = 0
    Date.now = () => now() + window.elapsed
  })
  const jump = async seconds => {
    await gm.evaluate(sec => {
      window.elapsed += sec * 1000
    }, seconds)
    await gm.waitForTimeout(1150)
  }
  await press(gm, 'Battle map')
  await press(gm, 'Lyra Ashwood token')
  await action(gm, 'Light & vision')
  await action(gm, 'Shadowdark torch')
  assert.equal(await named(gm, 'Minutes').inputValue(), '60')
  assert.equal(await named(gm, 'Total range (ft)').inputValue(), '30')
  await named(gm, 'Minutes').fill('1')
  await action(gm, 'Light torch')
  await close(gm)
  await mapCommand(gm, 'Lighting')
  await action(gm, 'Add torch to Selene Voss')
  await action(gm, '5e torch')
  assert.equal(await named(gm, 'Bright light (ft)').inputValue(), '20')
  assert.equal(await named(gm, 'Total range (ft)').inputValue(), '40')
  assert.equal(await named(gm, 'Minutes').count(), 0)
  await named(gm, 'Total range (ft)').fill('8')
  await action(gm, 'Frost light')
  await action(gm, 'Light torch')
  await action(gm, 'Pause timer for Lyra Ashwood')
  await close(gm)
  const display = await popup(gm)
  await close(gm)
  await see(display, display.locator('.token-burn'))
  const remaining = await gm.locator('.token-burn').textContent()
  await jump(90)
  assert.equal(await gm.locator('.token-burn').textContent(), remaining)
  assert.equal(await display.locator('.torch-mark').count(), 2)
  await see(display, btn(display, 'Goblin Scout token'))
  await mapCommand(gm, 'Fog of war')
  await boardAction(gm, 14.5, 6.5)
  await eventually(
    async () => (await btn(display, 'Goblin Scout token').count()) === 0,
    'Painted fog overrides a burning torch',
  )
  await press(gm, 'Reveal all')
  await see(display, btn(display, 'Goblin Scout token'))
  await mapCommand(gm, 'Lighting')
  await action(gm, 'Resume timer for Lyra Ashwood')
  await close(gm)
  await jump(61)
  await eventually(
    async () => (await display.locator('.torch-mark').count()) === 1,
    'Only Lyra’s timer expired',
  )
  assert.equal(await btn(display, 'Goblin Scout token').count(), 0)
  assert.equal(await gm.locator('.token-burn').count(), 0)
  const sample = await pixels(display, 13.2, 6.5)
  assert.ok(sample[0] + sample[1] + sample[2] < 50)
  await mapCommand(gm, 'Lighting')
  await action(gm, 'Relight Lyra Ashwood’s torch')
  await see(display, btn(display, 'Goblin Scout token'))
  await clicks(gm, 'Show torch countdowns')
  await eventually(
    async () => (await display.locator('.token-burn').count()) === 0,
    'GM controls timer visibility',
  )
  assert.equal(await gm.locator('.token-burn').count(), 1)
  await gm.context().close()
})

test('explored ground survives a reload, respects manual fog, and stays out of other eyes and new maps', async () => {
  const gm = await make(1450, 940)
  await press(gm, 'Battle map')
  await mapCommand(gm, 'Lighting')
  await action(gm, 'Add torch to Lyra Ashwood')
  await named(gm, 'Total range (ft)').fill('8')
  await action(gm, 'Light torch')
  await clicks(gm, 'Remember explored ground')
  await close(gm)
  const display = await popup(gm)
  await close(gm)
  await see(display, display.locator('.battle-art'))
  const brightness = rgba => rgba[0] + rgba[1] + rgba[2]
  const at = async (p, x, element = '.battle-art') => brightness(await pixels(p, x, 5.45, element))
  const visible = await at(display, 9.4)
  assert.ok(visible > 130)
  await boardAction(gm, 9.5, 5.5, 4.5, 5.5)
  await eventually(async () => (await at(display, 4.4)) > 130, 'New position receives light')
  const old = await at(display, 9.4)
  assert.ok(old > 60 && old < visible * 0.65, 'Visited terrain is dim')
  assert.ok((await at(display, 7.15)) < 50, 'Intermediate drag positions leave no exploration')
  await snap(display, 'exploration')
  await mapCommand(gm, 'Fog of war')
  await boardAction(gm, 9.5, 5.5)
  await eventually(
    async () => (await at(display, 9.4)) < 50,
    'Manual fog covers previously explored ground',
  )
  await press(gm, 'Reveal all')
  await gm.waitForTimeout(550)
  await gm.reload()
  await see(gm, gm.locator('.battle-art'))
  await mapCommand(gm, 'Preview player sight')
  const remembered = () => at(gm, 9.4, '.light-layer')
  await eventually(async () => (await remembered()) > 60, 'Memory survives reload')
  await named(gm, 'Preview sight').selectOption({ label: 'Lyra Ashwood' })
  assert.ok((await remembered()) > 60)
  await press(gm, 'Exit preview')
  await mapCommand(gm, 'Walls')
  await boardAction(gm, 6, 1, 6, 10)
  await mapCommand(gm, 'Lighting')
  await action(gm, 'Reset exploration')
  await action(gm, 'Reset exploration')
  await action(gm, 'Player preview')
  assert.ok((await remembered()) < 50)
  await press(gm, 'Exit preview')
  await press(gm, 'Move tokens and pan')
  await boardAction(gm, 4.5, 5.5, 2.5, 5.5)
  await mapCommand(gm, 'Preview player sight')
  await named(gm, 'Preview sight').selectOption({ label: 'Theron Vale' })
  assert.ok((await at(gm, 4.4, '.light-layer')) < 50, 'Theron cannot see through the new wall')
  await named(gm, 'Preview sight').selectOption({ label: 'Lyra Ashwood' })
  assert.ok((await at(gm, 4.4, '.light-layer')) > 60, 'Lyra remembers her own side')
  await press(gm, 'Exit preview')
  await mapCommand(gm, 'Map settings')
  await action(gm, 'Stone Circle')
  await close(gm)
  await mapCommand(gm, 'Fog of war')
  await press(gm, 'Reveal all')
  await mapCommand(gm, 'Preview player sight')
  assert.ok((await at(gm, 4.4, '.light-layer')) < 50, 'A replacement background clears all prior ground')
  await gm.context().close()
})

test('blank map creation gives the GM precise placement inside walled rooms and reopens the map from Scenes', async () => {
  const gm = await make()
  await showTab(gm, 'Scenes')
  await action(gm, 'New map')
  await named(gm, 'Map name').fill('The Counting House')
  await named(gm, 'Columns').fill('21')
  await named(gm, 'Rows').fill('14')
  await action(gm, 'Parchment')
  await action(gm, 'Create map')
  await see(gm, gm.locator('.plane.paper'))
  await press(gm, 'Room')
  await boardAction(gm, 7, 2, 12, 9)
  await mapCommand(gm, 'Manage tokens')
  await action(gm, 'Choose starting square for Lyra Ashwood')
  await boardAction(gm, 8.5, 5.5)
  assert.equal(await locationInCells(gm, 'Lyra Ashwood'), 8.5)
  await boardAction(gm, 8.5, 5.5, 13.5, 5.5)
  assert.equal(await locationInCells(gm, 'Lyra Ashwood'), 8.5)
  await press(gm, 'Lyra Ashwood token')
  await action(gm, 'Reposition')
  await boardAction(gm, 14.5, 5.5)
  assert.equal(await locationInCells(gm, 'Lyra Ashwood'), 14.5)
  await press(gm, 'Undo map change')
  assert.equal(await locationInCells(gm, 'Lyra Ashwood'), 8.5)
  await mapCommand(gm, 'Walls')
  await press(gm, 'Door')
  await boardAction(gm, 12, 5.5)
  await press(gm, 'Window')
  await boardAction(gm, 7, 4.5)
  await snap(gm, 'blank-walls')
  await showTab(gm, 'Scenes')
  await gm.getByTitle('Switch to Emberfall Keep').click()
  await see(gm, gm.locator('h1'))
  await showTab(gm, 'Scenes')
  await snap(gm, 'map-library')
  await gm.getByTitle('Switch to The Counting House').click()
  await see(gm, btn(gm, 'Open door 1'))
  assert.equal(await gm.locator('.plane.paper').count(), 1)
  await gm.context().close()
})

test('corner editing follows connected edges and passing a torch keeps its custom light and time left', async () => {
  const gm = await make(1440, 940)
  await press(gm, 'Battle map')
  await mapCommand(gm, 'Walls')
  await press(gm, 'Room')
  await boardAction(gm, 7, 3, 12, 10)
  await press(gm, 'Adjust')
  await boardAction(gm, 12, 3, 15, 2)
  await mapCommand(gm, 'Lighting')
  await checkText(dialog(gm), '4 barriers on this map')
  await action(gm, 'Add torch to Lyra Ashwood')
  await action(gm, 'Shadowdark torch')
  await named(gm, 'Minutes').fill('13')
  await action(gm, 'Arcane light')
  await named(gm, 'Total range (ft)').fill('50')
  assert.equal(await named(gm, 'Bright light (ft)').inputValue(), '30')
  await action(gm, 'Light torch')
  await action(gm, 'Add torch to Theron Vale')
  await action(gm, 'Shadowdark torch')
  await action(gm, 'Light torch')
  await action(gm, 'Pause all torches')
  const left = await btn(gm, 'Lyra Ashwood token').locator('.token-burn').textContent()
  await action(gm, 'Edit light for Lyra Ashwood')
  await named(gm, 'Pass torch to').selectOption({ label: 'Brom Ironhide' })
  await action(gm, 'Pass torch')
  await see(gm, btn(gm, 'Resume timer for Brom Ironhide'))
  await see(gm, btn(gm, 'Add torch to Lyra Ashwood'))
  assert.equal(await btn(gm, 'Brom Ironhide token').locator('.token-burn').textContent(), left)
  await action(gm, 'Edit light for Brom Ironhide')
  assert.equal(await named(gm, 'Total range (ft)').inputValue(), '50')
  assert.equal(await btn(gm, 'Arcane light').getAttribute('aria-pressed'), 'true')
  await action(gm, 'Cancel')
  await action(gm, 'Resume all torches')
  await see(gm, btn(gm, 'Pause timer for Brom Ironhide'))
  await close(gm)
  await campaigns(gm)
  const download = gm.waitForEvent('download')
  await action(gm, 'Export current')
  const doc = JSON.parse((await readFile(await (await download).path())).toString())
  const b = doc.scenes[0].board
  assert.equal(
    b.walls
      .flatMap(w => [w.a, w.b])
      .filter(p => Math.abs(p.x - 15 / 21) < 0.0001 && Math.abs(p.y - 2 / 14) < 0.0001).length,
    2,
  )
  assert.equal(b.tokens.filter(t => t.flame?.timer?.until).length, 2)
  await gm.context().close()
})

test('a private uploaded map stays masked behind walls and a timed light goes out online with a different player clock', async () => {
  const gm = await make(1440, 940)
  await gm.evaluate(() => {
    const now = Date.now
    window.offset = 3600000
    Date.now = () => now() + window.offset
  })
  await press(gm, 'Battle map')
  await mapCommand(gm, 'Map settings')
  await dialog(gm).locator('input[type=file]').setInputFiles('public/art/land-2.webp')
  await gm.waitForFunction(() => document.querySelector('.battle-art')?.src.startsWith('data:image/'))
  const original = await gm.locator('.battle-art').getAttribute('src')
  await close(gm)
  await mapCommand(gm, 'Draw')
  await boardAction(gm, 12.5, 5.5, 16.5, 5.5)
  await mapCommand(gm, 'Walls')
  await boardAction(gm, 12, 2, 12, 11)
  await mapCommand(gm, 'Lighting')
  await action(gm, 'Add torch to Lyra Ashwood')
  await action(gm, 'Shadowdark torch')
  await named(gm, 'Minutes').fill('2')
  await action(gm, 'Light torch')
  await close(gm)
  const link = await asHost(gm)
  const p = await guest(link, 'Nyla')
  await see(p, p.locator('.token-burn'))
  await close(gm)
  const minutes = Number((await p.locator('.token-burn').textContent()).split(':')[0])
  assert.ok(minutes <= 2 && minutes >= 1, 'The one-hour GM clock offset is removed from the player timer')
  assert.equal(await p.locator('polyline').count(), 0)
  assert.notEqual(await p.locator('.battle-art').getAttribute('src'), original)
  assert.equal(await btn(p, 'Goblin Scout token').count(), 0)
  const testSpot = async () => Math.max(...(await pixels(p, 13.5, 5.5)).slice(0, 3))
  assert.ok((await testSpot()) < 25)
  const frames = []
  p.on('response', async r => {
    if (!r.url().endsWith('/api/sync') || !r.ok()) return
    try {
      const data = await r.json()
      if (data.frame) frames.push(data)
    } catch {}
  })
  await press(gm, 'Door')
  await boardAction(gm, 12, 5.5)
  await press(gm, 'Move tokens and pan')
  await press(gm, 'Open door 1')
  await eventually(async () => (await testSpot()) > 125, 'Gold ink can only be seen through the open door')
  await see(p, btn(p, 'Goblin Scout token'))
  await gm.evaluate(() => {
    window.offset += 121000
  })
  await eventually(
    async () => (await p.locator('.torch-mark').count()) === 0,
    'Timed light expires for the remote seat',
  )
  await eventually(async () => (await testSpot()) < 25, 'Darkness returns after the light expires')
  assert.equal(await btn(p, 'Goblin Scout token').count(), 0)
  assert.ok(frames.length >= 2)
  for (const data of frames) {
    assert.ok(!Object.values(data.media).includes(original))
    assert.deepEqual(data.frame.board.paths, [])
    assert.ok(!data.frame.board.walls && !data.barriers)
  }
  await Promise.all([p.context().close(), gm.context().close()])
})

test('touch input draws rooms and opens portals after a service-worker offline reload', async () => {
  const ctx = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })
  const p = await ctx.newPage()
  await listen(p)
  await p.goto(root)
  await importLayout(p)
  const tap = name => btn(p, name).first().tap()
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await ctx.setOffline(true)
  await p.reload()
  await see(p, p.locator('h1'))
  await tap('Battle map')
  await tap('Walls')
  await tap('Room')
  const point = async (x, y) => {
    const box = await p.locator('.plane').boundingBox()
    await p.touchscreen.tap(box.x + (box.width * x) / 21, box.y + (box.height * y) / 14)
  }
  await point(6, 3)
  await point(12, 10)
  await tap('Door')
  await point(12, 6.5)
  await tap('Move tokens and pan')
  await tap('Open door 1')
  await see(p, btn(p, 'Close door 1'))
  await tap('View tools')
  await tap('Lighting')
  await tap('Add torch to Lyra Ashwood')
  await tap('Shadowdark torch')
  await tap('Light torch')
  await tap('Player preview')
  await see(p, p.locator('.torch-mark'))
  await see(p, p.locator('.small-clock'))
  await snap(p, 'touch-offline')
  await tap('Exit preview')
  await p.waitForTimeout(600)
  await p.reload()
  await see(p, btn(p, 'Close door 1'))
  await see(p, p.locator('.small-clock'))
  await snap(p, 'touch-offline-after')
  for (let i = 0; i < 8; i++) await tap('Zoom in')
  await see(p, p.locator('.token-burn'))
  assert.equal(await p.locator('.small-clock').count(), 0)
  await tap('Fit map')
  await see(p, p.locator('.small-clock'))
  await ctx.close()
})

test('dragging a wide door on a sloping wall cuts an opening along the actual wall', async () => {
  const p = await make(1400, 880)
  await press(p, 'Battle map')
  await mapCommand(p, 'Walls')
  await boardAction(p, 4, 2, 16, 8)
  await press(p, 'Door')
  await boardAction(p, 8.34, 4.23, 11.4, 5.71)
  await mapCommand(p, 'Lighting')
  await checkText(dialog(p), '3 barriers on this map')
  await close(p)
  await press(p, 'Move tokens and pan')
  await boardAction(p, 10.5, 6.5, 9.5, 3.5)
  await checkText(p.locator('.notice'), 'barrier blocks')
  assert.equal(await locationInCells(p, 'Theron Vale'), 10.5)
  await press(p, 'Open door 1')
  await boardAction(p, 10.5, 6.5, 9.5, 3.5)
  assert.equal(await locationInCells(p, 'Theron Vale'), 9.5)
  await mapCommand(p, 'Walls')
  await press(p, 'Snap walls to grid')
  await press(p, 'Window')
  await boardAction(p, 6.4, 3.13, 13.2, 6.63)
  await press(p, 'Move tokens and pan')
  assert.equal(await p.locator('.door-hit').count(), 0)
  await boardAction(p, 9.5, 3.5, 10.5, 6.5)
  assert.equal(await locationInCells(p, 'Theron Vale'), 9.5)
  await p.context().close()
})

test('automatic and new character placement avoid a wall through the center of the board', async () => {
  const gm = await make()
  await showTab(gm, 'Scenes')
  await action(gm, 'New map')
  await named(gm, 'Columns').fill('21')
  await named(gm, 'Rows').fill('14')
  await action(gm, 'Create map')
  await press(gm, 'Snap walls to grid')
  await boardAction(gm, 10.5, 3, 10.5, 11)
  await mapCommand(gm, 'Manage tokens')
  await action(gm, 'Place')
  assert.notEqual(await locationInCells(gm, 'Lyra Ashwood'), 10.5)
  await action(gm, 'New character')
  await named(gm, 'Name').fill('Oryn')
  await action(gm, 'Create character')
  assert.notEqual(await locationInCells(gm, 'Oryn'), 10.5)
  assert.equal(await gm.locator('.map-token').count(), 2)
  await close(gm)
  await mapCommand(gm, 'Lighting')
  assert.equal(
    await dialog(gm)
      .getByText(/Move tokens off wall/)
      .count(),
    0,
  )
  await action(gm, 'Player preview')
  assert.equal(await gm.locator('.map-token').count(), 2)
  await gm.context().close()
})

test('Lighting workshop imports as a separate offline adventure and presents handouts, torches and three playable scenes', async t => {
  const filename = 'release/Adventure Frame.html'
  try {
    await access(filename)
  } catch {
    t.skip('Run npm run portable to verify the standalone build.')
    return
  }
  const html = await readFile(filename)
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } })
  const gm = await ctx.newPage()
  await listen(gm)
  const unexpected = []
  await ctx.route('**/*', route => {
    if (route.request().isNavigationRequest())
      return route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' })
    unexpected.push(route.request().url())
    return route.abort()
  })
  await gm.goto('http://127.0.0.1:37832/Adventure-Frame.html')
  await importLayout(gm)
  await campaigns(gm)
  await importLayout(gm, visionTable)
  await checkText(gm.locator('.campaign'), 'Lighting workshop')
  await see(gm, btn(gm, 'Open door 5'))
  await showTab(gm, 'Journal')
  await panel(gm).getByText('Embers Beneath the Sea', { exact: true }).click()
  const intro = await named(gm, 'Private scene notes').inputValue()
  assert.match(intro, /PRIVATE CHECK/)
  assert.match(intro, /Liv Reed/)
  await action(gm, 'Done')
  await close(gm)
  const display = await popup(gm)
  await close(gm)
  await see(display, display.locator('.map-token'))
  assert.equal(await display.locator('.map-token').count(), 4)
  assert.equal(await display.locator('.torch-mark').count(), 2)
  assert.ok(!(await display.locator('body').innerText()).includes('Krik'))
  assert.equal(await display.locator('.torch').count(), 0)
  assert.equal(await display.locator('.token-burn').count(), 1)
  await gm.getByTitle('Party torch timer').click()
  await action(gm, 'Light torch')
  await see(display, display.locator('.torch'))
  await clicks(gm, 'Show timer to players')
  await eventually(
    async () => (await display.locator('.torch').count()) === 0,
    'The GM can hide only the party torch',
  )
  assert.equal(await display.locator('.token-burn').count(), 1)
  await action(gm, 'Reset')
  await close(gm)
  await showTab(gm, 'Journal')
  await panel(gm).getByText('The Lighthouse Letter', { exact: true }).click()
  await action(gm, 'Show to players')
  await checkText(display.locator('body'), 'Dear Liv')
  assert.ok(!(await display.locator('body').innerText()).includes('PRIVATE CHECK'))
  await press(gm, 'End handout')
  await mapCommand(gm, 'Lighting')
  await action(gm, 'Resume timer for Liv Reed')
  await see(gm, btn(gm, 'Pause timer for Liv Reed'))
  await action(gm, 'Pause timer for Liv Reed')
  await close(gm)
  await press(gm, 'Open door 1')
  await press(gm, 'Open door 5')
  await see(gm, btn(gm, 'Close door 5'))
  for (const [name, label] of [
    ['The Salt Chapel', 'chapel'],
    ['The Nine Stones', 'forest'],
  ]) {
    await showTab(gm, 'Scenes')
    await gm.getByTitle('Switch to ' + name).click()
    await checkText(display.locator('body'), name)
    await display.waitForFunction(() => document.querySelector('.battle-art')?.naturalWidth > 0)
    assert.equal(await display.locator('.map-token').count(), 4)
    await snap(display, 'dawn-' + label)
  }
  await campaigns(gm)
  await checkText(dialog(gm), 'Table fixture')
  await checkText(dialog(gm), 'Lighting workshop')
  assert.deepEqual(unexpected, [])
  await ctx.close()
})

test('TV grid keeps physical scale across windows, resolutions, scenes and ruler calibration', async () => {
  const gm = await make(1440, 900)
  await press(gm, 'Battle map')
  const tv = await popup(gm)
  const screen = async (w, h) =>
    tv.evaluate(
      ([width, height]) => {
        Object.defineProperties(window.screen, {
          width: { value: width, configurable: true },
          height: { value: height, configurable: true },
        })
        window.dispatchEvent(new Event('resize'))
      },
      [w, h],
    )
  const width = async () => (await tv.locator('.plane').boundingBox()).width
  const near = async target => Math.abs((await width()) - target) < 0.08
  await screen(1920, 1080)
  await action(gm, 'TV setup')
  await clicks(gm, 'Auto-size grid for miniatures')
  const ppi = Math.hypot(1920, 1080) / 55
  await eventually(() => near(21 * ppi), '55 inch screen')
  await tv.setViewportSize({ width: 1050, height: 640 })
  await eventually(() => near(21 * ppi), 'Window change preserves scale')
  await screen(3840, 2160)
  await eventually(() => near(21 * ppi * 2), '4K adapts')
  await action(gm, '43″')
  const next = (2 * ppi * 55) / 43
  await eventually(() => near(21 * next), 'Screen preset changes one inch cell')
  await clicks(gm, 'Show reference squares')
  await eventually(
    async () => Math.abs((await tv.locator('.ruler-guide').boundingBox())?.width - 3 * next) < 0.08,
    'Three real squares',
  )
  await see(gm, named(gm, 'Measured width (mm)'))
  await named(gm, 'Measured width (mm)').fill('80')
  await action(gm, 'Calibrate')
  await eventually(
    async () => Math.abs((await width()) - (21 * next * 76.2) / 80) < 0.15,
    'Corrected physical width',
  )
  await snap(gm, 'calibration')
  await action(gm, '55″')
  await close(gm)
  await eventually(
    async () => !(await tv.locator('.ruler-guide').count()),
    'Guide hidden after calibration',
  )
  await showTab(gm, 'Scenes')
  await gm.getByTitle('Switch to Whisperwood').click()
  await press(gm, 'Battle map')
  await see(tv, tv.locator('.plane'))
  await eventually(() => near(18 * ppi * 2), 'Different grid preserves physical cells')
  await press(gm, 'Player display')
  await action(gm, 'TV setup')
  await named(gm, 'Base size (mm)').fill('32')
  await eventually(() => near((18 * ppi * 2 * 32) / 25.4), '32 mm custom grid')
  await action(gm, '1 inch')
  await eventually(() => near(18 * ppi * 2), 'One-inch preset restored')
  await gm.context().close()
})
test('horizontal TV areas can be dragged, rotated and hidden while following public stats and initiative', async () => {
  const gm = await make(1450, 935)
  await press(gm, 'Battle map')
  const tv = await popup(gm)
  await tv.setViewportSize({ width: 1600, height: 900 })
  await action(gm, 'Seat cards')
  await action(gm, 'Seat party')
  await see(tv, tv.locator('.table-seat'))
  assert.equal(await tv.locator('.table-seat').count(), 4)
  assert.equal(await tv.locator('.ribbon').count(), 0)
  const card = name => tv.locator('.table-seat').filter({ hasText: name })
  await checkText(card('Lyra'), '20/24 HP')
  await checkText(card('Lyra'), 'Your turn')
  assert.equal(await card('Goblin Scout').count(), 0)
  const was = await card('Lyra').boundingBox()
  await drag(gm, btn(gm, 'Place Lyra Ashwood area'), 60, -43)
  await eventually(
    async () => Math.abs((await card('Lyra').boundingBox()).x - was.x) > 10,
    'The GM moved a seat',
  )
  await action(gm, 'Rotate card')
  await eventually(async () => {
    const r = await card('Lyra').boundingBox()
    return r.width < r.height
  }, 'Rotated the card to face a new edge')
  await action(gm, 'Seat party')
  await action(gm, 'TV setup')
  await clicks(gm, 'Use physical miniatures')
  await action(gm, 'Seat cards')
  await eventually(async () => !(await tv.locator('.map-token').count()), 'Only physical miniatures')
  await clicks(gm, 'Reserve space for cards')
  await eventually(async () => {
    const map = await tv.locator('.board-viewport').boundingBox()
    const seat = await card('Lyra').boundingBox()
    return map.y > 0 && map.y + map.height < seat.y
  }, 'Reserved seating clears the whole map')
  await snap(gm, 'areas')
  await close(gm)
  await press(gm, 'Next turn')
  await press(gm, 'Manage Theron Vale')
  await action(gm, 'Wounded')
  await named(gm, 'HP change').fill('5')
  await action(gm, 'Damage')
  await checkText(card('Theron'), '22/32 HP')
  await checkText(card('Theron'), 'Wounded')
  await checkText(card('Theron'), 'Your turn')
  await tv.waitForTimeout(2400)
  await snap(tv, 'tv-table')
  await action(gm, 'Hide character')
  await eventually(async () => !(await card('Theron').count()), 'Hidden hero also hidden from seats')
  await close(gm)
  await press(gm, 'Black out player screen')
  await see(tv, tv.locator('.blackout'))
  assert.equal(await tv.locator('.table-seat').count(), 0)
  await press(gm, 'Reveal player screen')
  await see(tv, tv.locator('.table-seat'))
  await press(gm, 'Player display')
  await action(gm, 'Visibility')
  await clicks(gm, 'Show initiative')
  await eventually(
    async () => !(await tv.locator('.table-seat.acting').count()),
    'Visibility protects active turn',
  )
  await eventually(
    async () => !/Init|Your turn/.test(await card('Lyra').innerText()),
    'No score or turn marker after visibility update',
  )
  await gm.context().close()
})
test('scene editor stages private settings, grid opacity and atmospheric cues without changing the live view until save', async () => {
  const gm = await make()
  await press(gm, 'Battle map')
  const tv = await popup(gm)
  await close(gm)
  const opacity = async p => Number(await p.locator('.grid-overlay').getAttribute('opacity'))
  assert.equal(await opacity(tv), 0.4)
  await press(gm, 'Scene settings')
  await clicks(gm, 'Hide location name')
  await action(gm, 'Map')
  await named(gm, 'Grid opacity value').fill('78')
  assert.equal(await opacity(tv), 0.4)
  await action(gm, 'Cancel')
  assert.equal(await opacity(gm), 0.4)
  await press(gm, 'Scene settings')
  await clicks(gm, 'Hide location name')
  await clicks(gm, 'Open on the battle map')
  await named(gm, 'Time of day').selectOption('Night')
  await named(gm, 'Weather').selectOption('Snow')
  await action(gm, 'Map')
  await named(gm, 'Grid opacity value').fill('76')
  await snap(gm, 'scene-settings')
  await action(gm, 'Notes')
  await named(gm, 'Private scene notes').fill('Secret door to the north')
  await action(gm, 'Sound')
  await named(gm, 'Scene music').selectOption({ label: 'The Iron March' })
  await action(gm, 'Save scene')
  await eventually(async () => (await opacity(tv)) === 0.76, 'Grid changed on spectator screen')
  assert.doesNotMatch(await tv.locator('body').innerText(), /Emberfall Keep|Secret door/)
  await mapCommand(gm, 'Map settings')
  await named(gm, 'Grid opacity value').fill('0')
  await close(gm)
  assert.equal(await opacity(gm), 0)
  await press(gm, 'Undo map change')
  assert.equal(await opacity(gm), 0.76)
  await showTab(gm, 'Scenes')
  await gm.getByTitle('Switch to Whisperwood').click()
  await press(gm, 'Battle map')
  assert.equal(await opacity(gm), 0.4)
  await showTab(gm, 'Scenes')
  await gm.getByTitle('Switch to Emberfall Keep').click()
  assert.equal(await opacity(gm), 0.76)
  await press(gm, 'Scene settings')
  await action(gm, 'Sound')
  assert.equal(await named(gm, 'Scene music').inputValue(), 'audio/3.mp3')
  await gm.context().close()
})

test('end combat stops the shared turn and hiding the pane leaves the player ribbon untouched', async () => {
  const gm = await make()
  const tv = await popup(gm)
  await close(gm)
  await press(gm, 'Initiative options')
  await action(gm, 'Hide combat pane')
  await close(gm)
  assert.equal(await gm.locator('.order-row').count(), 0)
  await see(tv, tv.locator('.member.current'))
  await press(gm, 'Show combat pane')
  await press(gm, 'End combat')
  await eventually(async () => !(await tv.locator('.member').count()), 'Turn order cleared')
  await gm.keyboard.press('n')
  assert.equal(await gm.locator('.order-row.active').count(), 0)
  await press(gm, 'Start combat')
  await action(gm, 'Roll & start')
  await see(tv, tv.locator('.member.current'))
  assert.equal(await gm.locator('.order-row').count(), 5)
  await gm.context().close()
})
test('English starter opens directly, Shadowdark resumes the saved crawl after combat, reload and a changed roster', async () => {
  const gm = await make(1440, 940)
  await campaigns(gm)
  await importLayout(gm, visionTable)
  await see(gm, gm.locator('.phase-crawl'))
  await checkText(gm.locator('.order-row.active'), 'Liv Reed')
  for (let i = 0; i < 5; i++) await press(gm, 'Next turn')
  await checkText(gm.locator('.round'), 'Cycle 2')
  await checkText(gm.locator('.order-row.active'), 'Tor Falcon')
  await snap(gm, 'crawl')
  await press(gm, 'Start combat')
  await checkText(dialog(gm), 'Crawl cycle 2 will pause at Tor Falcon')
  await action(gm, 'Roll & start')
  await checkText(gm.locator('.round'), 'Round 1')
  await see(gm, gm.locator('.phase-combat'))
  await press(gm, 'Manage Tor Falcon')
  await named(gm, 'HP change').fill('3')
  await action(gm, 'Damage')
  await action(gm, 'Prone')
  await action(gm, 'Remove from order')
  await gm.waitForTimeout(360)
  await gm.reload()
  await press(gm, 'End combat')
  await checkText(gm.locator('.round'), 'Cycle 2')
  await checkText(gm.locator('.order-row.active'), 'Tor Falcon')
  await checkText(gm.locator('.order-row.active'), '12/15')
  assert.equal(await gm.locator('.order-row').count(), 4)
  await see(gm, gm.getByTitle('Prone'))
  await press(gm, 'Initiative options')
  await action(gm, 'Saved encounters')
  await action(gm, 'Load encounter')
  await see(gm, gm.locator('.phase-combat'))
  await press(gm, 'End combat')
  await checkText(gm.locator('.order-row.active'), 'Tor Falcon')
  await checkText(gm.locator('.round'), 'Cycle 2')
  await gm.context().close()
})
test('GM free move bypasses wall and snap for the host only, with keyboard support and a scene reset', async () => {
  const gm = await make()
  await press(gm, 'Battle map')
  await mapCommand(gm, 'Walls')
  await boardAction(gm, 10, 1, 10, 11)
  await press(gm, 'Move tokens and pan')
  await mapCommand(gm, 'GM free move')
  await see(gm, gm.locator('.free-badge'))
  const url = await asHost(gm)
  const p = await guest(url)
  await named(gm, 'Assign character to Ivy').selectOption({ label: 'Lyra Ashwood' })
  await see(p, p.locator('.map-token.owned'))
  await close(gm)
  assert.equal(await btn(p, 'GM free move').count(), 0)
  await boardAction(p, 9.5, 5.5, 12.5, 5.5)
  await see(p, p.getByText('A barrier blocks this move.'))
  assert.equal(await locationInCells(gm, 'Lyra Ashwood'), 9.5)
  await boardAction(gm, 9.5, 5.5, 12.2, 5.5)
  assert.equal(await locationInCells(gm, 'Lyra Ashwood'), 12.2)
  await btn(gm, 'Lyra Ashwood token').press('ArrowLeft')
  await btn(gm, 'Lyra Ashwood token').press('ArrowLeft')
  await btn(gm, 'Lyra Ashwood token').press('ArrowLeft')
  assert.equal(await locationInCells(gm, 'Lyra Ashwood'), 9.2)
  await showTab(gm, 'Scenes')
  await gm.getByTitle('Switch to Whisperwood').click()
  await press(gm, 'Battle map')
  await press(gm, 'Token tools')
  assert.equal(await btn(gm, 'GM free move').getAttribute('aria-pressed'), 'false')
  await gm.keyboard.press('Escape')
  await Promise.all([gm.context().close(), p.context().close()])
})

test('in-flight campaign saves preserve media added, renamed and restored during an earlier write', async t => {
  // Exercise the real IndexedDB boundary without depending on UI debounce timing.
  const page = await browser.newPage()
  t.after(() => page.context().close())
  const { outputFiles } = await build({
    stdin: {
      contents:
        "export { startStorage, writeGame, loadGame } from './src/storage';export {newCampaign} from './src/model'",
      resolveDir: process.cwd(),
    },
    format: 'iife',
    globalName: 'storageTest',
    bundle: true,
    write: false,
  })
  await page.route(root + 'storage-test.js', r =>
    r.fulfill({ body: outputFiles[0].text, contentType: 'text/javascript' }),
  )
  await page.goto(root + 'notices.txt')
  await page.addScriptTag({ url: root + 'storage-test.js' })
  const result = await page.evaluate(async () => {
    const { startStorage, writeGame, loadGame } = window.storageTest
    const game = (await startStorage()) ?? window.storageTest.newCampaign()
    const media = (id, name) => ({ id, name, src: id, audio: false, aspect: 1, duration: 0 })
    const files = game.files
    files.banner = media('banner', 'Old banner')
    const first = writeGame(game)
    // Changes made before the transaction completes are still unsaved.
    files.banner.name = 'Raven crest'
    files.map = media('map', 'Crossing')
    await first
    await writeGame(game)
    const names = async () => {
      const saved = await loadGame(game.id)
      return Object.fromEntries(Object.values(saved.files).map(f => [f.id, f.name]))
    }
    const afterEdits = await names()
    await writeGame(game)

    // Two overlapping writes return to the last committed values. The
    // second still has to undo the queued rename and deletion.
    files.banner.name = 'Temporary'
    delete files.map
    const middle = writeGame(game)
    files.banner.name = 'Raven crest'
    files.map = media('map', 'Crossing')
    await Promise.all([middle, writeGame(game)])
    return [afterEdits, await names()]
  })
  const expected = { banner: 'Raven crest', map: 'Crossing' }
  assert.deepEqual(result, [expected, expected])
})
test('file library imports bulk assets, moves folders, finds tags, pins favorites and transfers character sheets', async () => {
  const gm = await make(1480, 945)
  await menuItem(gm, 'Files')
  await action(gm, 'New folder')
  await named(gm, 'Folder name').fill('Winter Court')
  await action(gm, 'Create folder')
  const upload = named(gm, 'Import files file')
  await upload.setInputFiles([
    {
      name: 'Secret banner.webp',
      mimeType: 'image/webp',
      buffer: await readFile('public/art/face-4.webp'),
    },
    { name: 'Warrant.md', mimeType: 'text/markdown', buffer: Buffer.from('The royal seal is broken.') },
    {
      name: 'Player aid.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%Document fixture\n%%EOF'),
    },
  ])
  await see(gm, btn(gm, 'Select Player aid'))
  await checkText(dialog(gm), 'Private PDF')
  await action(gm, 'Select Secret banner')
  await named(gm, 'File name').fill('Raven crest')
  await named(gm, 'Tags').fill('crest, salt road')
  await action(gm, 'Star file')
  await action(gm, 'Save details')
  await action(gm, 'Starred')
  await see(gm, btn(gm, 'Select Raven crest'))
  assert.equal(await gm.locator('.file-item').count(), 1)
  await action(gm, 'All files')
  await named(gm, 'Search files').fill('salt road')
  await see(gm, btn(gm, 'Select Raven crest'))
  assert.equal(await gm.locator('.file-item').count(), 1)
  await action(gm, 'Open folder Winter Court')
  await action(gm, 'New folder')
  await named(gm, 'Folder name').fill('Dispatches')
  await action(gm, 'Create folder')
  await action(gm, 'Up a level')
  await action(gm, 'Select multiple')
  await action(gm, 'Select Warrant')
  await action(gm, 'Select Raven crest')
  await named(gm, 'Move selected to').selectOption({ label: 'Winter Court / Dispatches' })
  await action(gm, 'Move')
  await eventually(async () => (await gm.locator('.file-item').count()) === 2, 'Moved two files')
  await action(gm, 'Select Warrant')
  await action(gm, 'Edit handout')
  await action(gm, 'Choose from library')
  await named(gm, 'Artwork folder').selectOption({ label: 'Winter Court / Dispatches' })
  await action(gm, 'Raven crest')
  await action(gm, 'Save note')
  await action(gm, 'Select Raven crest')
  assert.equal(await btn(gm, 'Delete file').isDisabled(), true)
  await action(gm, 'All files')
  await action(gm, 'Select Lyra Ashwood')
  await snap(gm, 'file-library')
  const download = gm.waitForEvent('download')
  await action(gm, 'Export sheet')
  const sheet = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  assert.equal(sheet.sheet.name, 'Lyra Ashwood')
  assert.equal(sheet.sheet.hp, 20)
  const redacted = gm.waitForEvent('download')
  await action(gm, 'Export player copy')
  const player = JSON.parse(await readFile(await (await redacted).path(), 'utf8'))
  assert.equal(player.sheet.notes, '')
  assert.equal(player.sheet.initiative, 0)
  assert.equal(player.sheet.name, sheet.sheet.name)
  sheet.sheet.name = 'Lyra the Second'
  await upload.setInputFiles({
    name: 'Lyra.sheet.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(sheet)),
  })
  await see(gm, btn(gm, 'Select Lyra the Second'))
  await action(gm, 'Open sheet')
  await checkText(dialog(gm), 'Lyra the Second')
  await close(gm)
  await gm.waitForTimeout(370)
  await gm.reload()
  await menuItem(gm, 'Files')
  await action(gm, 'Open folder Winter Court')
  await action(gm, 'Open folder Dispatches')
  await action(gm, 'Select Raven crest')
  assert.equal(await named(gm, 'Tags').inputValue(), 'crest, salt road')
  await action(gm, 'Edit folder')
  await action(gm, 'Delete folder')
  await action(gm, 'Delete folder')
  await see(gm, btn(gm, 'Select Raven crest'))
  assert.equal(await gm.locator('.file-item').count(), 3)
  await gm.context().close()
})
test('animated torch texture is clipped, steady at rest in battery mode, speed adjustable, with no re-encoding per frame', async () => {
  const gm = await make(1440, 950)
  await vault(gm)
  const tv = await popup(gm)
  await close(gm)
  await see(tv, tv.locator('.shared-light'))
  const attrs = async p =>
    p
      .locator('.flicker-layer')
      .first()
      .evaluate(el => ({
        speed: getComputedStyle(el).animationDuration,
        intensity: getComputedStyle(el).getPropertyValue('--glow-opacity').trim(),
        frames: el.getAnimations().length,
      }))
  assert.equal((await attrs(tv)).frames, 1)
  const original = await tv.locator('.shared-light').getAttribute('src')
  const dim = await pixels(tv, 1.4, 1.8, '.shared-light')
  assert.equal(dim[3], 0)
  const lit = await pixels(tv, 9.5, 6.8, '.shared-light')
  assert.ok(lit[3] > 0)
  await mapCommand(gm, 'Lighting')
  await named(gm, 'Flicker intensity value').fill('72')
  await named(gm, 'Animation speed value').fill('200')
  await eventually(async () => (await attrs(tv)).speed === '1.85s', 'Animation speed changed')
  assert.equal((await attrs(tv)).intensity, '0.72')
  assert.equal(await tv.locator('.shared-light').getAttribute('src'), original)
  await clicks(gm, 'Animate torchlight')
  await eventually(async () => !(await tv.locator('.shared-light').count()), 'Animation turned off')
  assert.equal(
    await tv
      .locator('.torch-mark')
      .first()
      .evaluate(el => el.getAnimations().length),
    0,
  )
  assert.ok(await tv.locator('.token-burn').count())
  await clicks(gm, 'Animate torchlight')
  await close(gm)
  await menuItem(gm, 'Settings')
  await action(gm, 'OSR Ink')
  await close(gm)
  await snap(gm, 'osr-ink')
  await menuItem(gm, 'Settings')
  await dialog(gm).getByText('Performance', { exact: true }).click()
  await action(gm, 'Battery')
  await close(gm)
  await eventually(
    async () => !(await tv.locator('.shared-light').count()),
    'Battery mode keeps lights still',
  )
  assert.ok(
    await gm
      .locator('canvas.light-layer')
      .first()
      .evaluate(c => Math.max(c.width, c.height) <= 1024),
  )
  assert.equal(await gm.locator('.flicker-layer').count(), 0)
  await gm.waitForTimeout(420)
  await gm.reload()
  await see(gm, gm.locator('.torch-mark'))
  assert.equal(await gm.locator('html').getAttribute('data-quality'), 'Battery')
  assert.equal(await gm.locator('html').getAttribute('data-theme'), 'OSR Ink')
  assert.equal(await gm.locator('.flicker-layer').count(), 0)
  await gm.context().close()
})

test('GM navigator moves a physical map by one square and preserves placement when initiative or player visibility changes', async () => {
  const gm = await make(1460, 930)
  await press(gm, 'Battle map')
  const tv = await popup(gm)
  await tv.setViewportSize({ width: 1200, height: 760 })
  await action(gm, 'Seat cards')
  await action(gm, 'Seat party')
  await action(gm, 'TV setup')
  await clicks(gm, 'Use physical miniatures')
  await action(gm, 'Seat cards')
  await clicks(gm, 'Reserve space for cards')
  await clicks(gm, 'Show TV turn strip')
  await see(tv, tv.locator('.ribbon'))
  await action(gm, 'TV setup')
  await clicks(gm, 'Auto-size grid for miniatures')
  await action(gm, '32″')
  const box = () => tv.locator('.plane').boundingBox()
  const px = await tv.evaluate(() => Math.hypot(screen.width, screen.height) / 32)
  await eventually(async () => Math.abs((await box()).width - 21 * px) < 0.1, 'Physical map ready')
  const start = await box()
  await action(gm, 'Map position')
  const nav = btn(gm, 'Choose TV map center')
  await nav.scrollIntoViewIfNeeded()
  await nav.press('ArrowRight')
  await eventually(async () => Math.abs((await box()).x - start.x + px) < 0.1, 'One cell right')
  await drag(gm, nav, -57, -24)
  await eventually(async () => (await box()).x > start.x + px, 'Move to another room with the overview')
  await snap(gm, 'tv-navigation')
  const framed = await box()
  await close(gm)
  await press(gm, 'Manage Theron Vale')
  await action(gm, 'Hide character')
  await eventually(async () => (await tv.locator('.table-seat').count()) === 3, 'Physical area hidden')
  assert.deepEqual(await box(), framed)
  await close(gm)
  await press(gm, 'End combat')
  await eventually(async () => !(await tv.locator('.ribbon').count()), 'Ended combat')
  assert.deepEqual(await box(), framed)
  await press(gm, 'Player display')
  await action(gm, 'TV setup')
  await action(gm, 'Map position')
  await action(gm, 'Reset position')
  await eventually(async () => Math.abs((await box()).x - start.x) < 0.1, 'Reset centering')
  await gm.context().close()
})

test('scene, file, projector, seating and performance controls fit narrow phones, landscape and tablets', async () => {
  const gm = await make(320, 568)
  const issues = []
  await gm.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [768, 860],
  ]) {
    await gm.setViewportSize({ width, height })
    const check = async name => {
      await gm.waitForTimeout(60)
      const result = await dialog(gm)
        .locator(
          '.modal-body,.display-page,.display-pages,.modal-head,.modal-foot,.tabs,.perf-controls,.seat-preview,.file-browser-top,.range-edit',
        )
        .evaluateAll(els =>
          els
            .filter(e => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 2)
            .map(e => [e.className, e.scrollWidth, e.clientWidth]),
        )
      if (result.length) issues.push([width, name, result])
      if (width === 320 || result.length) await snap(gm, 'compact-' + name + '-' + width)
    }
    await showTab(gm, 'Scenes')
    await action(gm, 'Scene settings')
    await check('scene')
    for (const tab of ['Map', 'Lighting', 'Sound', 'Notes']) {
      await action(gm, tab)
      if (tab === 'Lighting') await clicks(gm, 'Animate torchlight')
      await check(tab)
    }
    await action(gm, 'Cancel')
    await close(gm)
    await menuItem(gm, 'Files')
    await check('files')
    await action(gm, 'Select Lyra Ashwood')
    await check('sheet')
    await action(gm, 'Close details')
    await close(gm)
    await press(gm, 'Player display')
    await action(gm, 'Seat cards')
    await action(gm, 'Seat party')
    await check('seats')
    await action(gm, 'TV setup')
    if (width === 320) await clicks(gm, 'Auto-size grid for miniatures')
    await check('projector')
    await action(gm, 'Map position')
    await btn(gm, 'Choose TV map center').click({ trial: true })
    await close(gm)
    await menuItem(gm, 'Settings')
    await action(gm, 'OSR Ink')
    await dialog(gm).getByText('Performance', { exact: true }).click()
    await check('performance')
    await action(gm, 'Done')
    await press(gm.getByRole('dialog', { name: 'Settings', exact: true }), 'Close')
  }
  assert.deepEqual(issues, [])
  await gm.context().close()
})
test('guest journals and performance preferences stay local while the GM controls visibility and combat', async () => {
  const gm = await make()
  await press(gm, 'Battle map')
  const screen = await popup(gm)
  await action(gm, 'Seat cards')
  await action(gm, 'Seat party')
  await see(screen, screen.locator('.seat-overlay'))
  await close(gm)
  const url = await asHost(gm)
  const visitor = await guest(url, 'Bee', 390, 844)
  const second = await guest(url, 'Beck', 1250, 800)
  const sent = []
  visitor.on('request', req => {
    if (req.method() === 'POST') sent.push(req.postData() || '')
  })
  await named(gm, 'Assign character to Bee').selectOption({ label: 'Lyra Ashwood' })
  await see(visitor, visitor.locator('.map-token.owned'))
  await close(gm)
  for (const p of [visitor, second]) {
    assert.equal(await p.locator('.table-seat').count(), 0)
    await see(p, p.locator('.ribbon'))
    await press(p, 'Journal')
    assert.equal(await named(p, 'My private journal').inputValue(), '')
  }
  const secret = 'Secret clue in the vault’s west wing'
  await named(visitor, 'My private journal').fill(secret)
  const downloaded = visitor.waitForEvent('download')
  await press(visitor, 'Download journal')
  const copy = await downloaded
  assert.equal(await readFile(await copy.path(), 'utf8'), secret)
  await press(visitor, 'Settings')
  await press(visitor, 'Battery')
  await clicks(visitor, 'Turn ribbon')
  assert.equal(await visitor.locator('.ribbon').count(), 0)
  await see(second, second.locator('.ribbon'))
  assert.equal(await second.locator('html').getAttribute('data-quality'), 'Balanced')
  assert.equal(await gm.locator('html').getAttribute('data-quality'), 'Balanced')
  await snap(visitor, 'player-settings')
  await press(visitor, 'Journal')
  assert.equal(await named(visitor, 'My private journal').inputValue(), secret)
  await press(gm, 'End combat')
  await eventually(async () => !(await second.locator('.ribbon').count()), 'No turns after combat')
  assert.equal(await named(second, 'My private journal').inputValue(), '')
  assert.ok(!sent.some(body => body.includes(secret)))
  assert.ok(!(await gm.locator('body').innerText()).includes(secret))
  await visitor.reload()
  await see(visitor, visitor.locator('.guest-stage'))
  await press(visitor, 'Journal')
  assert.equal(await named(visitor, 'My private journal').inputValue(), secret)
  assert.equal(await visitor.locator('html').getAttribute('data-quality'), 'Battery')
  await Promise.all([visitor, second, gm].map(p => p.context().close()))
})
test('grid opacity is baked into torchlit online views and never clears darkness', async () => {
  const gm = await make()
  await vault(gm)
  const p = await guest(await asHost(gm))
  await close(gm)
  const art = p.locator('.battle-art')
  await see(p, art)
  await art.evaluate(el => el.decode())
  await mapCommand(gm, 'Map settings')
  if ((await named(gm, 'Show grid').getAttribute('aria-checked')) === 'false') await clicks(gm, 'Show grid')
  await named(gm, 'Grid opacity value').fill('0')
  await close(gm)
  await gm.waitForTimeout(560)
  const src = await art.getAttribute('src')
  await mapCommand(gm, 'Map settings')
  await named(gm, 'Grid opacity value').fill('100')
  await close(gm)
  await eventually(
    async () => src !== (await art.getAttribute('src')),
    'Player receives the new grid opacity',
  )
  await art.evaluate(el => el.decode())
  const dark = await pixels(p, 1.4, 1.8)
  assert.ok(Math.max(...dark.slice(0, 3)) < 36, 'Hidden terrain remains dark')
  assert.equal(await p.locator('.grid-overlay').count(), 0)
  await Promise.all([p.context().close(), gm.context().close()])
})

test('Lighting workshop hybrid handoff with one projector, four assigned guests and one GM', async () => {
  const gm = await make(1440, 900)
  await campaigns(gm)
  await importLayout(gm, visionTable)
  await checkText(gm.locator('.campaign'), 'Lighting workshop')
  await mapCommand(gm, 'Lighting')
  await gm.getByRole('switch', { name: 'Individual sight online' }).click()
  await gm.getByRole('switch', { name: 'Remember explored ground' }).click()
  await close(gm)
  const screen = await popup(gm)
  await close(gm)
  const url = await asHost(gm)
  const names = ['Ivy', 'Reed', 'Abel', 'Mary']
  const figures = ['Liv Reed', 'Tor Falcon', 'Bram Stone', 'Runa Gale']
  const players = await Promise.all(names.map((n, i) => guest(url, n, 1152, 720)))
  for (let i = 0; i < 4; i++)
    await named(gm, 'Assign character to ' + names[i]).selectOption({ label: figures[i] })
  await Promise.all(players.map(p => see(p, p.locator('.map-token.owned'))))
  await close(gm)
  const count = async p => p.locator('.map-token').count()
  const counts = async () => Promise.all([gm, screen, ...players].map(count))
  await eventually(async () => (await counts()).join(',') === '5,4,3,3,3,1', 'All four token views updated')

  const who = [gm, screen, players[0], players[3]]
  const namesForShot = ['gm', 'tv', 'liv', 'runa']
  for (const p of who.slice(2)) {
    await press(p, 'Collapse panel')
    await press(p, 'Zoom in')
    await press(p, 'Zoom in')
    await drag(p, p.locator('.board-box'), 0, -45)
  }
  async function capture(key) {
    await gm.locator('.notice').waitFor({ state: 'hidden' })
    await Promise.all(
      who.map(p => p.waitForFunction(() => document.querySelector('.battle-art')?.naturalWidth > 0)),
    )
    const expected = {
      closed: [5, 4, 3, 3, 3, 1],
      open: [5, 4, 4, 4, 4, 4],
      'open-dark': [5, 4, 3, 3, 2, 2],
      'closed-dark': [5, 4, 1, 1, 1, 1],
    }
    await eventually(
      async () => (await counts()).join(',') === expected[key].join(','),
      'Visible tokens in ' + key,
    )
    await Promise.all(who.map(p => p.locator('.battle-art').evaluate(im => im.decode())))
    await Promise.all(who.map((p, i) => snap(p, 'demo-' + namesForShot[i] + '-' + key)))
  }
  await capture('closed')
  await press(gm, 'Open door 1')
  await eventually(async () => (await count(players[3])) === 4, 'Door opened')
  await capture('open')
  await mapCommand(gm, 'Lighting')
  await action(gm, 'Extinguish Liv Reed’s torch')
  await close(gm)
  await eventually(
    async () =>
      (await screen.locator('.torch-mark').count()) === 1 &&
      (await players[0].locator('.torch-mark').count()) === 1 &&
      (await players[3].locator('.torch-mark').count()) === 1,
    'One light left',
  )
  await capture('open-dark')
  await press(gm, 'Close door 1')
  await eventually(
    async () => (await count(players[0])) === 1 && (await count(players[3])) === 1,
    'Isolated by darkness',
  )
  await capture('closed-dark')
  await Promise.all([...players, gm].map(p => p.context().close()))
})

test('map hints follow keyboard focus and a failed upload leaves the other selected files available', async () => {
  const gm = await make(1366, 768)
  await press(gm, 'Battle map')
  const hand = btn(gm, 'Move tokens and pan')
  await hand.hover()
  await checkText(gm.locator('.tool-tip'), 'Drag a piece')
  await hand.press('ArrowDown')
  await checkText(gm.locator('.tool-tip'), 'Measure distance')
  await snap(gm, 'map-hints')
  await gm.keyboard.press('Enter')
  assert.equal(await btn(gm, 'Measure distance').getAttribute('aria-pressed'), 'true')
  assert.equal(await gm.locator('.tool-tip').count(), 0)
  await menuItem(gm, 'Files')
  await named(gm, 'Import files file').setInputFiles([
    { name: 'One.txt', mimeType: 'text/plain', buffer: Buffer.from('First note') },
    { name: 'Wrong format.pdf', mimeType: 'application/pdf', buffer: Buffer.from('A disguised file') },
    { name: 'Three.md', mimeType: 'text/markdown', buffer: Buffer.from('Final note') },
  ])
  await see(gm, btn(gm, 'Select Three'))
  await see(gm, btn(gm, 'Select One'))
  await checkText(gm.locator('.modal-notice'), 'Wrong format.pdf')
  assert.equal(await btn(gm, 'Select Wrong format').count(), 0)
  await gm.context().close()
})

test('map props can be placed, hidden, resized, locked, duplicated, layered and restored without changing the background', async () => {
  const gm = await make(1480, 960)
  await press(gm, 'Battle map')
  const tv = await popup(gm)
  await close(gm)
  const picture = async p => p.locator('.battle-art').getAttribute('src')
  const start = await picture(tv)
  await mapCommand(gm, 'Map assets')
  assert.equal(await gm.locator('.prop-tile').count(), 12)
  await clicks(gm, 'Place hidden')
  await snap(gm, 'map-assets')
  await action(gm, 'Place Treasure chest')
  await boardAction(gm, 4.5, 6.5)
  const chest = btn(gm, 'Treasure chest asset')
  await see(gm, chest)
  assert.equal(await chest.locator('.concealed-mark').count(), 1)
  await mapCommand(gm, 'Preview player sight')
  assert.equal(await chest.count(), 0)
  assert.equal(await picture(tv), start)
  await press(gm, 'Exit preview')
  await chest.click()
  await action(gm, 'Reveal asset')
  await eventually(async () => (await picture(tv)) !== start, 'The TV now shows the revealed chest')
  await named(gm, 'Asset name').fill('Vault chest')
  await named(gm, 'Width in cells').fill('2.5')
  await action(gm, 'Rotate 90°')
  await action(gm, 'Flip horizontally')
  await snap(gm, 'asset-editor')
  await action(gm, 'Save asset')
  const item = btn(gm, 'Vault chest asset')
  const size = await item.boundingBox()
  const target = ((await gm.locator('.plane').boundingBox()).width * 2.5) / 21
  assert.ok(
    Math.abs(size.width - target) < 0.1,
    JSON.stringify([size, target, await item.getAttribute('style')]),
  )
  await boardAction(gm, 4.5, 6.5, 6.5, 6.5)
  assert.ok((await item.boundingBox()).x > size.x + 20)
  await item.click()
  assert.equal(await named(gm, 'Rotation (°)').inputValue(), '90')
  await action(gm, 'Duplicate')
  await boardAction(gm, 17.5, 3.5)
  assert.equal(await item.count(), 2)
  await item.first().click()
  await action(gm, 'Bring to front')
  await clicks(gm, 'Lock position')
  await action(gm, 'Save asset')
  assert.equal(await item.last().evaluate(el => getComputedStyle(el).pointerEvents), 'none')
  await mapCommand(gm, 'Map assets')
  await action(gm, 'On map')
  await action(gm, 'Unlock Vault chest')
  await action(gm, 'Hide Vault chest asset')
  await snap(gm, 'placed-assets')
  await close(gm)
  assert.equal(await gm.locator('.map-prop.gm-only').count(), 1)
  await press(gm, 'Undo map change')
  assert.equal(await gm.locator('.map-prop.gm-only').count(), 0)
  await press(gm, 'Redo map change')
  assert.equal(await gm.locator('.map-prop.gm-only').count(), 1)
  await mapCommand(gm, 'Map assets')
  await clicks(gm, 'Place hidden')
  await clicks(gm, 'Keep placing')
  await action(gm, 'Place Ale barrel')
  await boardAction(gm, 4.5, 5.5)
  await boardAction(gm, 5.5, 5.5)
  await gm.keyboard.press('Escape')
  assert.equal(await gm.locator('.map-prop').count(), 4)
  await mapCommand(gm, 'Map assets')
  await action(gm, 'Place Map table')
  await boardAction(gm, 12.5, 4.5)
  await mapCommand(gm, 'Map assets')
  await action(gm, 'Place Campfire')
  await boardAction(gm, 7.5, 10.5)
  await mapCommand(gm, 'Map assets')
  await action(gm, 'Place Oak tree')
  await boardAction(gm, 16.5, 10.5)
  await press(gm, 'Goblin Scout token')
  await action(gm, 'Hide token')
  await close(gm)
  await see(gm, gm.locator('.order-row .concealed-info'))
  await eventually(
    async () => !(await btn(tv, 'Goblin Scout token').count()),
    'The goblin stays out of the player view',
  )
  await gm.mouse.move(1, 1)
  await snap(gm, 'game-props')
  await snap(tv, 'game-props-tv')
  await press(gm, 'Player display')
  await action(gm, 'TV setup')
  await clicks(gm, 'Use physical miniatures')
  await eventually(async () => !(await tv.locator('.map-token').count()), 'Physical pieces only')
  assert.notEqual(await picture(tv), start)
  await close(gm)
  await gm.waitForTimeout(420)
  await gm.reload()
  await see(gm, item.first())
  assert.equal(await gm.locator('.map-prop').count(), 7)
  assert.equal(await gm.locator('.map-prop.gm-only').count(), 1)
  await item.first().click()
  await action(gm, 'Remove asset')
  assert.equal(await item.count(), 1)
  await press(gm, 'Undo map change')
  assert.equal(await item.count(), 2)
  await gm.context().close()
})
test('hidden tokens have no online control, initiative, seat, light or personal sight and their visibility is local to a map', async () => {
  const gm = await make()
  await vault(gm)
  const tv = await popup(gm)
  await action(gm, 'Seat cards')
  await action(gm, 'Seat party')
  await close(gm)
  const p = await guest(await asHost(gm), 'Nova')
  await named(gm, 'Assign character to Nova').selectOption({ label: 'Lyra Ashwood' })
  await see(p, p.locator('.map-token.owned'))
  await close(gm)
  await press(p, 'Character')
  await see(p, p.locator('.seat-sheet'))
  await press(gm, 'Lyra Ashwood token')
  await action(gm, 'Hide token')
  await close(gm)
  await see(gm, gm.locator('.map-token[data-concealed=true]'))
  await eventually(
    async () =>
      !(await btn(p, 'Lyra Ashwood token').count()) &&
      !(await tv.locator('.table-seat').filter({ hasText: 'Lyra' }).count()),
    'Hidden on both player surfaces',
  )
  assert.doesNotMatch(await p.locator('body').innerText(), /Lyra Ashwood/)
  assert.equal(await p.locator('.seat-sheet').count(), 0)
  assert.equal(await p.locator('.torch-mark').count(), 1)
  const dark = await pixels(p, 9.5, 6.8)
  assert.ok(Math.max(...dark.slice(0, 3)) < 30, 'Concealed torch gives no light')
  await mapCommand(gm, 'Preview player sight')
  assert.equal(await btn(gm, 'Lyra Ashwood token').count(), 0)
  assert.doesNotMatch(await named(gm, 'Preview sight').innerText(), /Lyra/)
  await press(gm, 'Exit preview')
  await mapCommand(gm, 'Manage tokens')
  await action(gm, 'Reveal token for Lyra Ashwood')
  await see(p, p.locator('.map-token.owned'))
  await see(p, p.locator('.seat-sheet'))
  await clicks(gm, 'Place new tokens hidden')
  await action(gm, 'Remove Theron Vale from map')
  await action(gm, 'Place')
  await see(gm, btn(gm, 'Reveal token for Theron Vale'))
  await action(gm, 'Hide token for Lyra Ashwood')
  await close(gm)
  await showTab(gm, 'Scenes')
  await gm.getByTitle('Switch to Emberfall Keep').click()
  await press(gm, 'Battle map')
  await see(p, p.locator('.map-token.owned'))
  assert.equal(await gm.locator('.map-token[data-concealed=true]').count(), 0)
  await showTab(gm, 'Scenes')
  await gm.getByTitle('Switch to Vault').click()
  await eventually(
    async () => (await gm.locator('.map-token[data-concealed=true]').count()) === 2,
    'Both pieces remain hidden in the vault',
  )
  await Promise.all([p.context().close(), gm.context().close()])
})

test('private uploads reach only the permitted screen as clipped map pixels and never as an editable object or original file', async () => {
  const gm = await make(1420, 920)
  await press(gm, 'Battle map')
  await mapCommand(gm, 'Walls')
  await boardAction(gm, 10, 1, 10, 11)
  await mapCommand(gm, 'Lighting')
  await clicks(gm, 'Individual sight online')
  await close(gm)
  await mapCommand(gm, 'Map assets')
  await clicks(gm, 'Place hidden')
  const png = await gm.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#fa01fd'
    ctx.fillRect(0, 0, 128, 128)
    return c.toDataURL().split(',')[1]
  })
  await named(gm, 'Upload image file').setInputFiles({
    name: 'Secret vault.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  })
  await see(gm, gm.locator('.asset-place'))
  await boardAction(gm, 13.5, 5.5)
  const asset = gm.locator('.map-prop.gm-only')
  await see(gm, asset)
  const original = await asset.locator('img').getAttribute('src')
  const id = await asset.getAttribute('data-asset')
  assert.ok(original.startsWith('data:image/') && id)
  const tv = await popup(gm)
  await close(gm)
  const url = await asHost(gm)
  const ivy = await guest(url)
  const reed = await guest(url, 'Reed')
  const messages = []
  for (const player of [ivy, reed])
    player.on('response', async r => {
      if (r.url().endsWith('/api/sync') && r.ok()) {
        try {
          const msg = await r.json()
          if (msg.frame) messages.push(msg)
        } catch {}
      }
    })
  await named(gm, 'Assign character to Ivy').selectOption({ label: 'Lyra Ashwood' })
  await named(gm, 'Assign character to Reed').selectOption({ label: 'Theron Vale' })
  for (const p of [ivy, reed]) await see(p, p.locator('.map-token.owned'))
  await close(gm)
  const colored = async p => {
    const [r, g, b] = await pixels(p, 13.5, 5.5)
    return r > 150 && g < 70 && b > 150
  }
  const dark = async p => (await pixels(p, 13.5, 5.5)).slice(0, 3).every(v => v < 28)
  for (const p of [ivy, reed, tv]) assert.ok(!(await colored(p)))
  assert.ok(await dark(ivy))
  assert.ok(!(await dark(reed)))
  const set = async label => {
    await mapCommand(gm, 'Map assets')
    await action(gm, 'On map')
    await action(gm, label + ' Secret vault asset')
    await close(gm)
  }
  await set('Reveal')
  await eventually(
    async () => (await colored(reed)) && (await colored(tv)),
    'Visible only to the party screen and the observer on the right',
  )
  assert.ok(await dark(ivy))
  await mapCommand(gm, 'Fog of war')
  await press(gm, 'Cover')
  await boardAction(gm, 13.5, 5.5)
  await eventually(async () => (await dark(reed)) && (await dark(tv)), 'Fog covers the asset immediately')
  await press(gm, 'Reveal')
  await boardAction(gm, 13.5, 5.5)
  await eventually(
    async () => (await colored(reed)) && (await colored(tv)),
    'Removing fog restores the art',
  )
  await set('Hide')
  await eventually(
    async () => !(await colored(reed)) && !(await colored(tv)),
    'Hide removes the asset from both screens',
  )
  assert.ok(await dark(ivy))
  assert.ok(messages.length >= 5)
  for (const m of messages) {
    assert.ok(!m.frame.board?.assets)
    const raw = JSON.stringify(m)
    assert.equal(raw.includes('Secret vault'), false)
    assert.equal(raw.includes(id), false)
    assert.equal(raw.includes(original), false)
  }
  await menuItem(gm, 'Files')
  await action(gm, 'Select Secret vault')
  assert.ok(await btn(gm, 'Delete file').isDisabled())
  await action(gm, 'Place on map')
  await checkText(gm.locator('.asset-place'), 'GM only')
  await boardAction(gm, 4.5, 4.5)
  assert.equal(await asset.count(), 2)
  for (const p of [ivy, reed, gm]) await p.context().close()
})

test('map asset selection, placement, hidden tokens and the asset editor fit compact screens', async () => {
  const gm = await make(320, 568)
  await gm.evaluate(() => document.fonts.ready)
  await press(gm, 'Battle map')
  const issues = []
  let width, height
  async function check(name) {
    await gm.waitForTimeout(65)
    const result = await gm
      .locator(
        '.modal-body,.modal-head,.modal-foot,.tabs,.asset-options,.prop-tile,.asset-controls,.asset-filters,.asset-place,.asset-edit,.placed-row,.token-settings-row',
      )
      .evaluateAll(els =>
        els
          .filter(e => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 2)
          .map(e => [e.className, e.clientWidth, e.scrollWidth]),
      )
    if (result.length) issues.push([width, name, result])
    if (width === 320 || result.length) await snap(gm, 'compact-' + name + '-' + width)
  }
  for ([width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [768, 860],
  ]) {
    await gm.setViewportSize({ width, height })
    await gm.waitForTimeout(90)
    await mapCommand(gm, 'Map assets')
    await check('props')
    await action(gm, 'Artwork')
    await check('art')
    await action(gm, 'Props')
    await action(gm, 'Place Bear trap')
    await check('placing')
    await btn(gm, 'Finish placing assets').click({ trial: true })
    if (width === 320) {
      await boardAction(gm, 6.5, 6.5)
      await see(gm, btn(gm, 'Bear trap asset'))
    } else await press(gm, 'Finish placing assets')
    await mapCommand(gm, 'Map assets')
    await action(gm, 'On map')
    await check('on-map')
    await action(gm, 'Edit Bear trap asset')
    await check('edit-asset')
    await action(gm, 'Cancel')
    await close(gm)
    await mapCommand(gm, 'Manage tokens')
    await check('pieces')
    await close(gm)
  }
  assert.deepEqual(issues, [])
  await gm.context().close()
})

async function tokenWheel(p, name = 'Lyra Ashwood') {
  const el = btn(p, name + ' token')
  await el.click({ button: 'right' })
  const ring = p.getByRole('dialog', { name: name + ' token actions' })
  await see(p, ring)
  return ring
}

test('the GM radial token HUD changes HP, conditions, visibility and a torch without moving the token', async () => {
  const gm = await make(1480, 945)
  await press(gm, 'Battle map')
  const tv = await popup(gm)
  await close(gm)
  const token = btn(gm, 'Lyra Ashwood token')
  const pos = await token.boundingBox()
  const ring = await tokenWheel(gm)
  await snap(gm, 'token-wheel')
  await action(gm, 'Close token actions')
  await mapCommand(gm, 'Draw')
  await tokenWheel(gm)
  const hp = ring.locator('output')
  await checkText(hp, '20 / 24 HP')
  await action(gm, 'Damage')
  await checkText(hp, '19 / 24 HP')
  await named(gm, 'HP change').fill('7')
  await action(gm, 'Heal')
  await checkText(hp, '24 / 24 HP')
  assert.ok(await btn(ring, 'Heal').isDisabled())
  await named(gm, 'HP change').fill('3')
  await action(gm, 'Damage')
  await checkText(hp, '21 / 24 HP')
  await checkText(tv.locator('.member.current'), '21/24')
  await action(gm, 'Conditions')
  await action(gm, 'Prone')
  await action(gm, 'Stunned')
  await named(gm, 'Custom condition').fill('Fey mark')
  await action(gm, 'Add')
  await snap(gm, 'token-conditions')
  await action(gm, 'Prone')
  await action(gm, 'Back to token actions')
  await checkText(ring, '2 active')
  await action(gm, 'Light torch')
  await see(tv, tv.locator('.torch-mark'))
  await snap(gm, 'token-wheel-lit')
  const middle = await ring.locator('.hud-hub').boundingBox()
  const wheel = await ring.boundingBox()
  assert.ok(
    Math.abs(middle.x + middle.width / 2 - wheel.x - wheel.width / 2) < 1,
    'Rotated sectors cannot scroll the wheel off center',
  )
  await action(gm, 'Hide token')
  await eventually(
    async () => !(await btn(tv, 'Lyra Ashwood token').count()),
    'Hiding removes the piece and its light from the TV',
  )
  assert.equal(await tv.locator('.torch-mark').count(), 0)
  assert.equal(await tv.locator('.token-hud').count(), 0)
  await action(gm, 'Reveal token')
  await see(tv, btn(tv, 'Lyra Ashwood token'))
  assert.match(await btn(tv, 'Lyra Ashwood token').getAttribute('title'), /Stunned, Fey mark/)
  await action(gm, 'Extinguish')
  await eventually(async () => !(await tv.locator('.torch-mark').count()), 'Torch extinguished')
  await action(gm, 'Conditions')
  await action(gm, 'Clear all')
  await gm.keyboard.press('Escape')
  await see(gm, btn(ring, 'Light torch'))
  await gm.keyboard.press('Escape')
  assert.equal(await dialog(gm).count(), 0)
  assert.equal(await token.locator('i').count(), 0)
  await press(gm, 'Drawing tools')
  assert.equal(await btn(gm, 'Draw').getAttribute('aria-pressed'), 'true')
  await gm.keyboard.press('Escape')
  assert.deepEqual(await token.boundingBox(), pos)
  assert.equal(await gm.locator('.board-ink polyline').count(), 0)
  await token.press('Shift+F10')
  await see(gm, ring)
  await action(gm, 'Details')
  await see(gm, gm.getByRole('dialog', { name: 'Combatant' }))
  await close(gm)
  await press(gm, 'Move tokens and pan')
  await tokenWheel(gm)
  await gm.mouse.click(100, 150)
  assert.equal(await dialog(gm).count(), 0)
  await gm.context().close()
})
test('the token wheel stays usable against screen edges, respects Shadowdark torch time and fits narrow screens', async () => {
  const gm = await make(1220, 835)
  await campaigns(gm)
  await importLayout(gm, visionTable)
  await see(gm, btn(gm, 'Liv Reed token'))
  const ring = await tokenWheel(gm, 'Liv Reed')
  await snap(gm, 'torch-wheel')
  await action(gm, 'Extinguish')
  await action(gm, 'Light torch')
  await checkText(ring.locator('.fire'), '59:')
  await action(gm, 'Close token actions')
  await gm.setViewportSize({ width: 320, height: 568 })
  await gm.waitForTimeout(160)
  await tokenWheel(gm, 'Liv Reed')
  await snap(gm, 'compact-wheel')
  const keepVisible = async () => {
    const b = await ring.boundingBox()
    const size = gm.viewportSize()
    assert.ok(
      b.x >= 0 && b.y >= 0 && b.x + b.width <= size.width + 0.25 && b.y + b.height <= size.height + 0.25,
    )
  }
  await keepVisible()
  await action(gm, 'Conditions')
  await snap(gm, 'compact-wheel-conditions')
  await keepVisible()
  await action(gm, 'Back to token actions')
  await gm.setViewportSize({ width: 568, height: 320 })
  await gm.waitForTimeout(200)
  await keepVisible()
  await snap(gm, 'landscape-wheel')
  await action(gm, 'Close token actions')
  await gm.context().close()
})

test('Space pauses all token movement mid-drag on the table, in the room and across reconnects', async () => {
  const gm = await make(1480, 945)
  await press(gm, 'Battle map')
  const tv = await popup(gm)
  await close(gm)
  const url = await asHost(gm)
  const p = await guest(url)
  await named(gm, 'Assign character to Ivy').selectOption({ label: 'Lyra Ashwood' })
  await see(p, p.locator('.map-token.owned'))
  await action(gm, 'Chat')
  await named(gm, 'Message').pressSequentially('I open the door')
  assert.equal(await named(gm, 'Message').inputValue(), 'I open the door')
  await close(gm)
  const hero = 'Lyra Ashwood',
    token = btn(gm, hero + ' token'),
    own = btn(p, hero + ' token')
  assert.equal(await locationInCells(gm, hero), 9.5)
  assert.equal(await gm.locator('.movement-notice').count(), 0)
  await own.click({ button: 'right' })
  assert.equal(await dialog(p).count(), 0, 'Players cannot open a GM token wheel')
  await gm.keyboard.press('n')
  await checkText(gm.locator('.order-row.active'), 'Theron Vale')
  await gm.keyboard.press('Shift+n')
  await checkText(gm.locator('.order-row.active'), hero)
  const pull = async (page, t) => {
    const box = await t.boundingBox()
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 102, y, { steps: 6 })
    await eventually(async () => (await locationInCells(page, hero)) < 8.5, 'A move is in progress')
  }
  await pull(p, own)
  await pull(gm, token)
  await gm.keyboard.down('Space')
  await gm.keyboard.down('Space')
  await gm.keyboard.up('Space')
  for (const page of [gm, p, tv]) {
    await checkText(page.locator('.movement-notice'), 'Movement paused')
    await eventually(async () => (await locationInCells(page, hero)) === 9.5, 'Canceled drag')
  }
  await p.mouse.up()
  await gm.mouse.up()
  await checkText(gm.locator('.order-row.active'), hero)
  await snap(gm, 'movement-paused')
  await snap(p, 'movement-paused-player')
  await snap(tv, 'movement-paused-tv')
  await boardAction(p, 9.5, 5.5, 7.5, 5.5)
  await boardAction(gm, 9.5, 5.5, 7.5, 5.5)
  await own.press('ArrowRight')
  await token.press('ArrowLeft')
  await p.keyboard.press('Space')
  await tokenWheel(gm)
  await action(gm, 'Damage')
  await action(gm, 'Close token actions')
  await checkText(p.locator('.member.current'), '19/24')
  for (const page of [gm, p, tv]) {
    assert.equal(await locationInCells(page, hero), 9.5, 'Drags and keys are frozen')
    await checkText(page.locator('.movement-notice'), 'Movement paused')
  }
  await p.reload()
  await see(p, p.locator('.map-token.owned'))
  await checkText(p.locator('.movement-notice'), 'Movement paused')
  await press(gm, 'Resume movement')
  await eventually(async () => !(await p.locator('.movement-notice').count()), 'Resume reaches the room')
  await own.press('ArrowLeft')
  await eventually(async () => (await locationInCells(gm, hero)) === 8.5, 'Player can move after resume')
  await mapCommand(gm, 'Pause token movement')
  await gm.keyboard.press('Control+z')
  assert.equal(await locationInCells(gm, hero), 8.5, 'Undo cannot move the token during pause')
  await gm.keyboard.press('Space')
  await mapCommand(gm, 'Pause token movement', true)
  await token.press('ArrowRight')
  assert.equal(await locationInCells(gm, hero), 9.5)
  await mapCommand(gm, 'Pause token movement')
  await p.context().close()
  await gm.reload()
  await see(gm, btn(gm, 'Resume movement'))
  await mapCommand(gm, 'Resume token movement')
  await mapCommand(gm, 'Pause token movement', true)
  await gm.context().close()
})

async function mapCenter(p) {
  return p.locator('.board-box').evaluate(el => {
    const box = el.getBoundingClientRect()
    const map = el.querySelector('.plane').getBoundingClientRect()
    const x = (box.left + box.width / 2 - map.left) / map.width,
      y = (box.top + box.height / 2 - map.top) / map.height
    return getComputedStyle(el).transform === 'none' ? { x, y } : { x: 1 - x, y: 1 - y }
  })
}
async function centered(p, x, y, label = 'Map centered') {
  let actual
  const close = async () => {
    actual = await mapCenter(p)
    return Math.abs(actual.x - x) < 0.003 && Math.abs(actual.y - y) < 0.003
  }
  try {
    await eventually(close, label)
  } catch {
    assert.fail(label + ' expected ' + [x, y] + ' got ' + JSON.stringify(actual))
  }
}
async function shiftMap(p, ...args) {
  await p.keyboard.down('Shift')
  try {
    await boardAction(p, ...args)
  } finally {
    await p.keyboard.up('Shift')
  }
}

test('Shift-click and pan player view direct two independent online cameras and the TV without moving the GM', async () => {
  const gm = await make(1480, 945)
  await press(gm, 'Battle map')
  const tv = await popup(gm)
  await tv.setViewportSize({ width: 1100, height: 800 })
  await action(gm, 'TV setup')
  await named(gm, 'Projection scale').fill('185')
  await close(gm)
  const url = await asHost(gm)
  const p = await guest(url),
    observer = await guest(url, 'Mira', 950, 725)
  await named(gm, 'Assign character to Ivy').selectOption({ label: 'Lyra Ashwood' })
  await see(p, p.locator('.map-token.owned'))
  await see(observer, observer.locator('.plane'))
  await close(gm)
  await mapCommand(gm, 'Draw')
  await press(p, 'Zoom in')
  await press(p, 'Zoom in')
  const width = (await p.locator('.plane').boundingBox()).width
  const initial = await gm.locator('.plane').boundingBox()
  await shiftMap(gm, 7.5, 7.5)
  for (const page of [p, observer, tv]) {
    await centered(page, 7.5 / 21, 7.5 / 14, 'Shift-click sent to all screens')
    assert.equal(await page.locator('.ping').count(), 0, 'Camera commands do not send pings')
  }
  assert.equal((await p.locator('.plane').boundingBox()).width, width, 'Guest keeps zoom')
  assert.equal(await gm.locator('.board-ink polyline').count(), 0, 'Aiming did not draw')
  await press(gm, 'Drawing tools')
  assert.equal(await btn(gm, 'Draw').getAttribute('aria-pressed'), 'true')
  await gm.keyboard.press('Escape')
  await drag(p, p.locator('.board-box'), -65, 40)
  const local = await mapCenter(p)
  assert.ok(local.x > 7.5 / 21 + 0.04)
  await gm.keyboard.press('Space')
  await see(p, p.locator('.movement-notice'))
  await centered(p, local.x, local.y, 'Updates preserve personal pan')
  await centered(observer, 7.5 / 21, 7.5 / 14, 'Personal pan is local')
  await shiftMap(gm, 7.5, 7.5)
  await centered(p, 7.5 / 21, 7.5 / 14, 'Pointing at the same square again still works')
  await press(p, 'Fit map')
  await centered(p, 0.5, 0.5, 'Fit is local')
  await gm.keyboard.down('Shift')
  const x = initial.x + initial.width / 2,
    y = initial.y + initial.height / 2
  await gm.mouse.move(x, y)
  await gm.mouse.down()
  await gm.mouse.move(x - (initial.width * 3) / 21, y + (initial.height * 2) / 14, { steps: 12 })
  await centered(tv, 10.5 / 21, 5.5 / 14, 'Live preview on display')
  await centered(p, 0.5, 0.5, 'Final point is sent once after the drag')
  await gm.mouse.up()
  await gm.keyboard.up('Shift')
  for (const page of [p, observer, tv]) await centered(page, 10.5 / 21, 5.5 / 14, 'Released camera drag')
  await mapCommand(gm, 'Pan player view')
  await boardAction(gm, 12.5, 7.5)
  await see(gm, gm.locator('.camera-target span'))
  for (const page of [p, observer, tv]) await centered(page, 12.5 / 21, 7.5 / 14, 'Toolbar camera tool')
  await snap(gm, 'player-camera')
  await snap(tv, 'player-camera-tv')
  await press(gm, 'Recenter')
  for (const page of [p, observer, tv]) await centered(page, 0.5, 0.5)
  await boardAction(gm, 9.5, 5.5, 10.5, 6.5)
  await centered(p, 9.5 / 21, 6 / 14, 'Camera tool drags starting on token')
  assert.equal(await locationInCells(gm, 'Lyra Ashwood'), 9.5)
  await press(gm, 'Finish panning')
  assert.equal(await btn(gm, 'Move tokens and pan').getAttribute('aria-pressed'), 'true')
  assert.deepEqual(await gm.locator('.plane').boundingBox(), initial)
  await drag(tv, tv.locator('.board-box'), 70, -45)
  const tvCenter = await mapCenter(tv)
  assert.ok(tvCenter.x < 9.5 / 21 - 0.02)
  await centered(p, 9.5 / 21, 6 / 14, 'Dragging the TV does not disturb the room')
  await p.context().close()
  await observer.context().close()
  await gm.context().close()
})

test('direct display dragging respects rotation, physical calibration, the lock and active-token follow', async () => {
  const gm = await make(1410, 900)
  await press(gm, 'Battle map')
  const tv = await popup(gm)
  await tv.setViewportSize({ width: 1100, height: 750 })
  await action(gm, 'TV setup')
  await clicks(gm, 'Auto-size grid for miniatures')
  await action(gm, '32″')
  await action(gm, 'Map position')
  await clicks(gm, 'Rotate map 180°')
  await clicks(gm, 'Center on active token')
  await centered(tv, 9.5 / 21, 5.5 / 14, 'Following Lyra')
  const viewport = tv.locator('.board-box')
  const area = () => tv.locator('.plane').boundingBox()
  const before = await area()
  await drag(tv, viewport, 64, 46)
  const after = await area()
  assert.ok(Math.abs(after.x - before.x - 64) < 1 && Math.abs(after.y - before.y - 46) < 1)
  assert.equal(after.width, before.width)
  await eventually(
    async () => (await named(gm, 'Center on active token').getAttribute('aria-checked')) === 'false',
    'Moving the display stops auto-follow',
  )
  await close(gm)
  await press(gm, 'Next turn')
  await checkText(tv.locator('.member.current'), 'Theron Vale')
  assert.deepEqual(await area(), after)
  await press(gm, 'Player display')
  await action(gm, 'TV setup')
  await action(gm, 'Map position')
  await dialog(gm).getByText('Fine adjustments', { exact: true }).click()
  await clicks(gm, 'Block dragging on TV')
  await eventually(async () => !(await tv.locator('[data-drag-screen=true]').count()), 'TV lock')
  await drag(tv, viewport, -57, 67)
  assert.deepEqual(await area(), after)
  await close(gm)
  await shiftMap(gm, 8.5, 8.5)
  await centered(tv, 8.5 / 21, 8.5 / 14, 'The GM still directs a locked screen')
  assert.equal((await area()).width, before.width)
  await mapCommand(gm, 'Pan player view')
  const box = await gm.locator('.plane').boundingBox()
  await gm.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await gm.mouse.down()
  await gm.mouse.move(box.x + box.width * 0.63, box.y + box.height * 0.63, { steps: 9 })
  await centered(tv, 8.5 / 21 - 0.13, 8.5 / 14 - 0.13, 'Live preview')
  await gm.keyboard.press('Escape')
  await gm.mouse.up()
  await centered(tv, 8.5 / 21, 8.5 / 14, 'Escape cancels an in-progress pan')
  assert.equal((await area()).width, before.width)
  await gm.context().close()
})

test('long press opens token actions on touch and the mobile pause and pan controls stay reachable', async () => {
  const ctx = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 568 },
  })
  const p = await ctx.newPage()
  await listen(p)
  await p.goto(root)
  await importLayout(p)
  const tap = name => btn(p, name).first().tap()
  await tap('Battle map')
  const touch = await ctx.newCDPSession(p)
  const token = btn(p, 'Lyra Ashwood token')
  const box = await token.boundingBox()
  const pos = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pos] })
  await see(p, p.locator('.token-hud'))
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await tap('Damage')
  await checkText(dialog(p), '19 / 24 HP')
  await tap('Close token actions')
  assert.deepEqual(await token.boundingBox(), box)
  await tap('Token tools')
  await tap('Pause token movement')
  await tap('View tools')
  await tap('Pan player view')
  await see(p, btn(p, 'Recenter'))
  await snap(p, 'compact-camera')
  await p.touchscreen.tap(pos.x, pos.y)
  await see(p, p.locator('.camera-target svg'))
  await tap('Recenter')
  await tap('Finish panning')
  await tap('Resume movement')
  await mapCommand(p, 'Pause token movement', true)
  await p.setViewportSize({ width: 568, height: 320 })
  await tap('Token tools')
  await tap('Pause token movement')
  await tap('View tools')
  await tap('Pan player view')
  await snap(p, 'compact-camera-landscape')
  await tap('Finish panning')
  await tap('Resume movement')
  await ctx.close()
})

test('torch clocks, camera cues and pause stay usable in the Shadowdark and OSR layouts', async () => {
  const gm = await make(1420, 890)
  await campaigns(gm)
  await importLayout(gm, visionTable)
  await see(gm, btn(gm, 'Liv Reed token'))
  await menuItem(gm, 'Settings')
  await action(gm, 'OSR Ink')
  await close(gm)
  await gm.keyboard.press('Space')
  const wheel = await tokenWheel(gm, 'Liv Reed')
  await snap(gm, 'osr-wheel')
  await action(gm, 'Extinguish')
  await action(gm, 'Light torch')
  await checkText(wheel.locator('.fire'), '59:')
  await action(gm, 'Close token actions')
  await mapCommand(gm, 'Pan player view')
  const assess = async (p, kind, selector) => {
    const overlaps = await p.evaluate(selector => {
      const nodes = [...document.querySelectorAll(selector)].filter(e => e.offsetWidth && e.offsetHeight)
      const notice = document.querySelector('.movement-notice').getBoundingClientRect()
      return nodes
        .filter(e => {
          const r = e.getBoundingClientRect()
          return (
            Math.min(notice.right, r.right) - Math.max(notice.left, r.left) > 1 &&
            Math.min(notice.bottom, r.bottom) - Math.max(notice.top, r.top) > 1
          )
        })
        .map(e => e.className)
    }, selector)
    return overlaps.map(label => [kind, p.viewportSize(), label])
  }
  const violations = []
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [768, 860],
    [850, 630],
    [915, 570],
    [1024, 628],
    [1280, 720],
  ]) {
    await gm.setViewportSize({ width, height })
    await gm.waitForTimeout(100)
    violations.push(
      ...(await assess(
        gm,
        'GM',
        '.stage-actions .torch,.stage-buttons,.views,.mobile-panel-link,.board-zoom,.map-tools',
      )),
    )
    if (width === 320 || height === 320) await snap(gm, 'paused-osr-' + width)
  }
  await press(gm, 'Finish panning')
  const tv = await popup(gm)
  await close(gm)
  const player = await guest(await asHost(gm), 'Ivy')
  await close(gm)
  await press(player, 'Collapse panel')
  await see(player, player.locator('.movement-notice'))
  for (const page of [tv, player]) {
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [568, 320],
      [768, 860],
      [1024, 628],
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(85)
      violations.push(
        ...(await assess(
          page,
          page === tv ? 'TV' : 'Player',
          '.stage-title,.board-zoom,.map-tools,.projection .torch,.fullscreen-btn',
        )),
      )
      if (width === 320) await snap(page, 'paused-osr-' + (page === tv ? 'tv' : 'player'))
    }
  }
  await player.context().close()
  await gm.context().close()
  assert.deepEqual(violations, [])
})
test('a GM camera jump cancels an in-flight player drag, keeps blackout intact and leaves the whole map reachable', async () => {
  const gm = await make()
  await press(gm, 'Battle map')
  const p = await guest(await asHost(gm))
  await named(gm, 'Assign character to Ivy').selectOption({ label: 'Lyra Ashwood' })
  await close(gm)
  const own = p.locator('.map-token.owned')
  await see(p, own)
  const box = await own.boundingBox()
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + 104, y + 32, { steps: 4 })
  await eventually(
    async () => (await locationInCells(p, 'Lyra Ashwood')) > 10,
    'Dragged before camera jump',
  )
  await shiftMap(gm, 16.5, 8.5)
  await centered(p, 16.5 / 21, 8.5 / 14)
  await p.mouse.up()
  await gm.keyboard.press('b')
  await see(p, p.locator('.blackout'))
  await shiftMap(gm, 2.5, 4.5)
  await see(gm, gm.locator('.camera-target svg'))
  assert.equal(await p.locator('.plane').count(), 0)
  await gm.keyboard.press('b')
  await see(p, p.locator('.plane'))
  await centered(p, 2.5 / 21, 4.5 / 14, 'The chosen viewpoint appears on reveal')
  assert.equal(await locationInCells(p, 'Lyra Ashwood'), 9.5, 'Camera move canceled the unfinished drag')
  assert.equal(await locationInCells(gm, 'Lyra Ashwood'), 9.5)
  await press(p, 'Zoom in')
  await press(p, 'Zoom in')
  const map = await p.locator('.plane').boundingBox()
  await drag(p, p.locator('.board-box'), -map.width * 0.9, 0)
  assert.ok((await mapCenter(p)).x > 0.99, 'Can reach the opposite edge with a personal pan')
  await press(p, 'Fit map')
  await centered(p, 0.5, 0.5)
  await shiftMap(p, 8, 9)
  await checkText(gm.locator('.ping span'), 'Ivy')
  await centered(p, 0.5, 0.5, 'A player Shift-click remains a ping')
  await mapCommand(gm, 'Ping the map')
  await boardAction(gm, 12, 8)
  await checkText(p.locator('.ping span'), 'Game Master')
  await p.context().close()
  await gm.context().close()
})

test('hard table lock pins the TV through Shift, resize, rotation, ribbon changes, blackout and a guided move', async () => {
  const gm = await make(1450, 905)
  await press(gm, 'Battle map')
  await press(gm, 'Manage Goblin Scout')
  await action(gm, 'Hide character')
  await close(gm)
  const tv = await popup(gm)
  await tv.evaluate(() => {
    window.tableFrames = []
    addEventListener('message', e => {
      if (e.data?.type === 'frame') window.tableFrames.push(e.data.frame)
    })
  })
  await action(gm, 'Seat cards')
  await action(gm, 'Seat party')
  await clicks(gm, 'Reserve space for cards')
  await clicks(gm, 'Show TV turn strip')
  await action(gm, 'TV setup')
  await clicks(gm, 'Use physical miniatures')
  await clicks(gm, 'Auto-size grid for miniatures')
  await action(gm, '32″')
  await action(gm, 'Map position')
  await clicks(gm, 'Rotate map 180°')
  await dialog(gm).getByText('Fine adjustments', { exact: true }).click()
  await named(gm, 'Horizontal %').fill('3')
  await see(tv, tv.locator('.ribbon'))
  const box = () => tv.locator('.plane').boundingBox()
  await eventually(
    async () => (await tv.evaluate(() => window.tableFrames.at(-1)?.offset?.x)) === 3,
    'Offset applied',
  )
  const before = await box()
  await clicks(gm, 'Lock table')
  await eventually(async () => !(await tv.locator('[data-drag-screen=true]').count()), 'Hard lock on')
  for (const el of [
    btn(gm, 'Reset position'),
    btn(gm, 'Choose TV map center'),
    named(gm, 'Rotate map 180°'),
    named(gm, 'Screen diagonal (in)'),
    named(gm, 'Horizontal %'),
  ])
    assert.equal(await el.count(), 0, 'Geometry controls are unavailable while locked')
  assert.deepEqual(await box(), before)
  await snap(gm, 'projector-locked')
  await close(gm)
  await shiftMap(gm, 4, 3)
  await shiftMap(gm, 6, 4, 9, 8)
  await drag(tv, tv.locator('.board-box'), 72, 31)
  assert.deepEqual(await box(), before)
  await gm.keyboard.press('ArrowRight')
  await checkText(gm.locator('.notice'), 'Table locked')
  const gmBefore = await gm.locator('.plane').boundingBox()
  await boardAction(gm, 3, 4, 5, 5)
  assert.notDeepEqual(await gm.locator('.plane').boundingBox(), gmBefore)
  await press(gm, 'End combat')
  await eventually(async () => !(await tv.locator('.ribbon').count()), 'Combat ended')
  await tv.setViewportSize({ width: 1211, height: 820 })
  await gm.keyboard.press('b')
  await see(tv, tv.locator('.blackout'))
  await gm.keyboard.press('b')
  await eventually(async () => (await box())?.width === before.width, 'Revealed locked map')
  assert.deepEqual(await box(), before)
  await press(gm, 'Player display')
  const originalTV = await tv.locator('.projection').boundingBox()
  await eventually(async () => {
    const playerMap = gm.locator('.screen-preview .projection')
    if (!(await playerMap.count())) return false
    const dims = await playerMap.evaluate(el => [el.clientWidth, el.clientHeight])
    return dims[0] === originalTV.width && dims[1] === originalTV.height
  }, 'Overview preserves the locked TV geometry in a resized window')
  await action(gm, 'Seat cards')
  await clicks(gm, 'Reserve space for cards')
  await action(gm, 'TV setup')
  assert.deepEqual(await box(), before)
  await action(gm, 'Reposition miniatures')
  await see(tv, tv.locator('.placement-guides span'))
  const recorded = await tv.evaluate(() => window.tableFrames.at(-1).reposition.guides)
  assert.deepEqual(await tv.evaluate(() => window.tableFrames.at(-1).people), [])
  assert.equal(recorded.length, 4)
  assert.ok(recorded.every((p, i) => p.number === i + 1 && !('id' in p) && !('name' in p)))
  assert.doesNotMatch(await gm.locator('.piece-list').innerText(), /Goblin Scout/)
  await action(gm, 'Pieces lifted')
  await checkText(tv.locator('.lift-notice'), 'Moving the map')
  await btn(gm, 'Choose TV map center').press('ArrowRight')
  await eventually(
    async () => Math.abs((await box()).x - before.x - before.width / 21) < 0.12,
    'One calibrated square, rotated',
  )
  await snap(gm, 'lift-and-move')
  await btn(gm, 'Choose TV map center').click({ position: { x: 4, y: 4 } })
  await checkText(gm.locator('.piece-list'), 'Off screen')
  await gm.locator('.piece-list button').filter({ hasText: 'Lyra Ashwood' }).click()
  await eventually(
    async () => (await gm.locator('.piece-list small').count()) === 0,
    'Centering on a recorded piece brings the party back into view',
  )
  await action(gm, 'Original position')
  await see(tv, tv.locator('.placement-guides'))
  assert.deepEqual(await box(), before)
  await action(gm, 'Lift again')
  await action(gm, 'Pieces lifted')
  await btn(gm, 'Choose TV map center').press('ArrowRight')
  await action(gm, 'Place pieces')
  await see(tv, tv.locator('.placement-guides span'))
  const after = await box()
  await gm.keyboard.press('Escape')
  await checkText(gm.locator('.notice'), 'Finish to keep this position')
  assert.deepEqual(await box(), after, 'Escape cannot move a map during placement')
  assert.equal(after.width, before.width)
  assert.notEqual(after.x, before.x)
  assert.deepEqual(await tv.evaluate(() => window.tableFrames.at(-1).reposition.guides), recorded)
  await gm.keyboard.press('b')
  await see(tv, tv.locator('.blackout'))
  assert.equal(await tv.locator('.placement-guides').count(), 0)
  await gm.keyboard.press('b')
  await see(tv, tv.locator('.placement-guides span'))
  await snap(tv, 'replace-minis')
  await action(gm, 'Finish & lock')
  await eventually(async () => (await tv.locator('.placement-guides').count()) === 0, 'Guides cleared')
  assert.deepEqual(await box(), after)
  assert.ok(
    await tv.evaluate(() => window.tableFrames.every(f => !JSON.stringify(f).includes('Goblin Scout'))),
  )
  await shiftMap(gm, 5, 6)
  assert.deepEqual(await box(), after)
  await gm.keyboard.press('m')
  await see(tv, tv.locator('.projection-art'))
  await gm.keyboard.press('m')
  await see(tv, tv.locator('.plane'))
  assert.deepEqual(await box(), after, 'Switching to artwork does not discard the locked position')
  await press(gm, 'Player display')
  await action(gm, 'TV setup')
  await clicks(gm, 'Lock table')
  await close(gm)
  await shiftMap(gm, 6.5, 5.5)
  await centered(tv, 6.5 / 21, 5.5 / 14)
  await gm.context().close()
})

test('hard lock captures a followed token and lets the GM direct only the hosted camera', async () => {
  const gm = await make(1430, 910)
  await press(gm, 'Battle map')
  const tv = await popup(gm)
  await action(gm, 'TV setup')
  await action(gm, 'Map position')
  await clicks(gm, 'Center on active token')
  await centered(tv, 9.5 / 21, 5.5 / 14)
  const before = await tv.locator('.plane').boundingBox()
  await clicks(gm, 'Lock table')
  await close(gm)
  const p = await guest(await asHost(gm))
  await close(gm)
  await press(gm, 'Next turn')
  await shiftMap(gm, 6.5, 8.5)
  await centered(p, 6.5 / 21, 8.5 / 14)
  assert.deepEqual(await tv.locator('.plane').boundingBox(), before)
  await menuItem(gm, 'Settings')
  await action(gm, 'Table')
  await dialog(gm)
    .getByRole('button', { name: /Player display/ })
    .click()
  await action(gm, 'TV setup')
  await action(gm, 'Reposition miniatures')
  await see(p, p.locator('.movement-notice'))
  assert.equal(await p.locator('.placement-guides').count(), 0)
  await gm.keyboard.press('Escape')
  await eventually(async () => !(await p.locator('.movement-notice').count()), 'Remote movement resumes')
  assert.deepEqual(await tv.locator('.plane').boundingBox(), before)
  await p.context().close()
  await gm.context().close()
})

test('miniature seats, number keys, manual fog and a shared marker honor pause and walls without dragging the TV', async () => {
  const gm = await make(1450, 915)
  await press(gm, 'Battle map')
  await mapCommand(gm, 'Walls')
  await boardAction(gm, 12, 1, 12, 11)
  await press(gm, 'Door')
  await boardAction(gm, 12, 6.5)
  const tv = await popup(gm)
  await action(gm, 'Seat cards')
  await action(gm, 'Seat party')
  await action(gm, 'TV setup')
  await clicks(gm, 'Use physical miniatures')

  await clicks(gm, 'Lock table')
  await close(gm)
  await see(tv, tv.locator('.table-seat'))
  const before = await tv.locator('.plane').boundingBox()
  await mapCommand(gm, 'GM free move')
  await mapCommand(gm, 'Track miniatures')
  await press(gm, 'Seating plan')
  if (screenshots) await gm.locator('.notice').waitFor({ state: 'hidden' })
  await snap(gm, 'seating-plan')
  await press(gm, 'Select Seat 2 · Theron Vale')
  const seat = btn(gm, 'Seat 2 · Theron Vale')
  assert.equal(await seat.getAttribute('aria-pressed'), 'true')
  await boardAction(gm, 13.5, 6.5)
  await checkText(gm.locator('.notice'), 'barrier blocks')
  assert.equal(await locationInCells(gm, 'Theron Vale'), 10.5)
  await press(gm, 'Open door 1')
  await gm.keyboard.press('Space')
  await boardAction(gm, 13.5, 6.5)
  assert.equal(await locationInCells(gm, 'Theron Vale'), 10.5)
  await gm.keyboard.press('Space')
  await boardAction(gm, 13.3, 6.6)
  assert.equal(await locationInCells(gm, 'Theron Vale'), 13.5)
  await snap(gm, 'track-miniatures')
  await gm.keyboard.press('1')
  assert.equal(await btn(gm, 'Seat 1 · Lyra Ashwood').getAttribute('aria-pressed'), 'true')
  await boardAction(gm, 8.5, 4.5)
  assert.equal(await locationInCells(gm, 'Lyra Ashwood'), 8.5)
  await gm.keyboard.press('9')
  await checkText(gm.locator('.notice'), 'No visible miniature in seat 9')
  await boardAction(gm, 6.5, 4.5)
  assert.equal(
    await locationInCells(gm, 'Lyra Ashwood'),
    8.5,
    'Invalid shortcuts cannot move the previous selection',
  )
  await gm.keyboard.press('1')
  const mode = named(gm, 'Miniature tracking')
  await mode.selectOption('manual')
  await press(gm, 'Cover')
  await boardAction(gm, 7.5, 4.5)
  await mode.selectOption('individual')
  await boardAction(gm, 7.5, 4.5)
  await checkText(gm.locator('.notice'), 'Reveal that square')
  assert.equal(await locationInCells(gm, 'Lyra Ashwood'), 8.5)
  await mode.selectOption('manual')
  await press(gm, 'Reveal')
  await boardAction(gm, 7.5, 4.5)
  await mode.selectOption('party')
  const marker = gm.locator('.party-marker')
  await see(gm, marker)
  const first = await marker.boundingBox()
  await boardAction(gm, 7.5, 4.5)
  assert.notDeepEqual(await marker.boundingBox(), first)
  assert.equal(await locationInCells(gm, 'Lyra Ashwood'), 8.5)
  await press(gm, 'Close door 1')
  await boardAction(gm, 13.5, 6.5)
  await checkText(gm.locator('.notice'), 'barrier blocks')
  assert.equal(await tv.locator('.map-token,.party-marker').count(), 0)
  assert.deepEqual(await tv.locator('.plane').boundingBox(), before)
  await press(gm, 'Reposition miniatures')
  await see(tv, tv.locator('.placement-guides span'))
  assert.equal(
    await tv.locator('.placement-guides span').count(),
    1,
    'One group guide, enemy behind closed door',
  )
  await action(gm, 'Cancel')
  await mode.selectOption('individual')
  assert.equal(await marker.count(), 0)
  await press(gm, 'Finish tracking')
  await gm.keyboard.press('2')
  await see(gm, seat)
  assert.equal(await seat.getAttribute('aria-pressed'), 'true')
  await gm.keyboard.press('Escape')
  assert.equal(await mode.count(), 0)
  await gm.context().close()
})

async function borderedMap(gm) {
  const png = await gm.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 1075
    c.height = 705
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#8b643d'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.fillStyle = '#eed8b3'
    ctx.fillRect(20, 17, 1000, 650)
    ctx.fillStyle = '#443321'
    for (let i = 0; i <= 20; i++) ctx.fillRect(20 + i * 50, 17, 2, 652)
    for (let i = 0; i <= 13; i++) ctx.fillRect(20, 17 + i * 50, 1002, 2)
    return c.toDataURL().split(',')[1]
  })
  await dialog(gm)
    .locator('input[type=file]')
    .setInputFiles({ name: 'Bordered map.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
  await see(gm, dialog(gm).getByText('Bordered map', { exact: true }))
}

test('imported grid traces a private 3 × 3 sample, aligns fog and snapping, keeps ruler calibration and survives reload', async () => {
  const gm = await make(1470, 970)
  await press(gm, 'Battle map')
  const tv = await popup(gm)
  await action(gm, 'TV setup')
  await clicks(gm, 'Auto-size grid for miniatures')
  const cell = await tv.evaluate(() => Math.hypot(screen.width, screen.height) / 55)
  await close(gm)
  await mapCommand(gm, 'Map settings')
  await borderedMap(gm)
  await eventually(async () => !(await tv.locator('.battle-art').count()), 'New live image stays covered')
  await action(gm, 'Align printed grid')
  await see(gm, named(gm, 'Cell size (px)'))
  const picture = gm.locator('.align-sample')
  await see(gm, picture)
  const box = await picture.boundingBox()
  const point = (x, y) => [box.x + (box.width * x) / 1075, box.y + (box.height * y) / 705]
  await drag(gm, picture, 100, 5)
  await see(gm, dialog(gm).getByRole('alert'))
  assert.ok(await btn(gm, 'Apply alignment').isDisabled())
  await gm.mouse.move(...point(520, 367))
  await gm.mouse.down()
  await gm.mouse.move(...point(370, 217), { steps: 7 })
  await snap(gm, 'trace-in-progress')
  await see(gm, gm.locator('.align-trace'))
  await gm.mouse.up()
  const val = async name => Number(await named(gm, name).inputValue())
  assert.ok(Math.abs((await val('Cell size (px)')) - 50) < 0.2)
  assert.ok(Math.abs((await val('First line X (px)')) - 20) < 2)
  assert.ok(Math.abs((await val('First line Y (px)')) - 17) < 2)
  assert.ok(
    Math.abs((await tv.locator('.plane').boundingBox()).width - cell * 21) < 0.1,
    'Draft stays private',
  )
  await named(gm, 'Cell size (px)').fill('50')
  await named(gm, 'First line X (px)').fill('19')
  await named(gm, 'First line Y (px)').fill('18')
  await action(gm, 'Shift grid right')
  await action(gm, 'Shift grid up')
  assert.equal(await val('First line X (px)'), 20)
  assert.equal(await val('First line Y (px)'), 17)
  await snap(gm, 'grid-trace')
  await action(gm, 'Zoom into artwork')
  await action(gm, 'Pan')
  await drag(gm, gm.locator('.align-viewport'), -96, -67)
  assert.ok(await gm.locator('.align-viewport').evaluate(el => el.scrollLeft > 0 && el.scrollTop > 0))
  await action(gm, 'Fit artwork')
  await action(gm, 'Apply alignment')
  await see(gm, named(gm, 'Columns'))
  assert.equal(await val('Columns'), 21.5)
  await close(gm)
  const width = async () => (await tv.locator('.plane').boundingBox()).width
  await eventually(
    async () => Math.abs((await width()) - 21.5 * cell) < 0.1,
    'Correctly sized fractional columns',
  )
  assert.equal(await tv.locator('.battle-art').count(), 0)
  const view = gm.locator('.plane')
  const click = async (x, y) => {
    const r = await view.boundingBox()
    await gm.mouse.click(r.x + (r.width * x) / 1075, r.y + (r.height * y) / 705)
  }
  const pattern = () => gm.locator('pattern').first().getAttribute('patternTransform')
  assert.equal(await pattern(), 'translate(0.4 0.34)')
  await mapCommand(gm, 'Fog of war')
  await press(gm, 'Reveal')
  await click(425, 330)
  await tv.waitForFunction(() => document.querySelector('.battle-art')?.naturalWidth > 100)
  const rgb = async (x, y) => (await pixels(tv, (21 * x) / 1075, (14 * y) / 705))[0]
  assert.ok((await rgb(445, 342)) > 160, 'Bright center of the exact revealed square')
  assert.ok(
    (await rgb(400, 342)) < 28 && (await rgb(445, 375)) < 28 && (await rgb(485, 342)) < 28,
    'All neighboring squares are still private',
  )
  await press(gm, 'Move tokens and pan')
  await tv.evaluate(() => {
    window.mapsReceived = 0
    addEventListener('message', e => {
      if (e.data?.type === 'frame' && e.data.media[e.data.frame.board?.image]) window.mapsReceived++
    })
  })
  await boardAction(gm, 9.5, 5.5, (21 * 445) / 1075, (14 * 342) / 705)
  await see(tv, btn(tv, 'Lyra Ashwood token'))
  assert.equal(
    await tv.evaluate(() => window.mapsReceived),
    0,
    'Moving under manual fog reuses the covered image',
  )
  await mapCommand(gm, 'Fog of war')
  await press(gm, 'Reveal all')
  await press(gm, 'Move tokens and pan')
  await drag(gm, btn(gm, 'Lyra Ashwood token'), -103, 35)
  const at = await btn(gm, 'Lyra Ashwood token').boundingBox(),
    plane = await view.boundingBox()
  const snapped = (v, origin) => Math.abs(((v - origin) % 50) - 25) < 0.2
  assert.ok(snapped(((at.x + at.width / 2 - plane.x) * 1075) / plane.width, 20))
  assert.ok(snapped(((at.y + at.height / 2 - plane.y) * 705) / plane.height, 17))
  await press(gm, 'Scene settings')
  await action(gm, 'Map')
  await action(gm, 'Align printed grid')
  await action(gm, 'Shift grid left')
  await action(gm, 'Apply alignment')
  await action(gm, 'Cancel')
  assert.equal(await pattern(), 'translate(0.4 0.34)')
  await gm.waitForTimeout(400)
  await gm.reload()
  await see(gm, gm.locator('.plane'))
  assert.equal(await pattern(), 'translate(0.4 0.34)')
  await gm.context().close()
})

async function offlineTable(t, device = {}, populated = true) {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ...device,
    offline: true,
    serviceWorkers: 'block',
  })
  const unexpected = []
  const filename = resolve('release/Adventure Frame.html')
  const local = 'http://127.0.0.1:37832/Adventure-Frame.html'
  await ctx.route(/^https?:/, async route => {
    const request = route.request()
    if (request.isNavigationRequest() && request.url().split(/[?#]/)[0] === local)
      return route.fulfill({ path: filename, contentType: 'text/html; charset=utf-8' })
    unexpected.push(request.url())
    return route.abort()
  })
  let gm = await ctx.newPage()
  await listen(gm)
  try {
    await gm.goto(pathToFileURL(filename).href)
  } catch (error) {
    if (!error.message.includes('ERR_BLOCKED_BY_ADMINISTRATOR')) throw error
    t.diagnostic(
      'Local file URLs disabled in managed Chromium. Supplying the standalone HTML in memory with the network offline.',
    )
    await gm.close()
    gm = await ctx.newPage()
    await listen(gm)
    await gm.goto(local)
  }
  if (populated) await importLayout(gm)
  return { ctx, gm, unexpected }
}
test('clean start • the standalone app only opens a campaign after a valid local import', async t => {
  const { ctx, gm, unexpected } = await offlineTable(t, {}, false)
  t.after(() => ctx.close())
  const upload = named(gm, 'Import campaign file')
  await see(gm, btn(gm, 'Import campaign'))
  assert.equal(await gm.locator('.campaign, .map-token, .order-row').count(), 0)
  assert.ok(await btn(gm, 'Create campaign').isDisabled())
  assert.deepEqual(
    await gm.evaluate(() => Object.keys(window.__files).filter(f => f.endsWith('.json'))),
    [],
  )
  await gm.evaluate(() => document.fonts.ready)
  await snap(gm, 'first-table')
  await gm.setViewportSize({ width: 375, height: 780 })
  await snap(gm, 'first-mobile')
  await upload.setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  })
  await checkText(gm.getByRole('alert'), 'Invalid campaign')
  await gm.reload()
  await see(gm, btn(gm, 'Import campaign'))
  await gm.setViewportSize({ width: 1440, height: 900 })
  await upload.setInputFiles('examples/Briar-Bridge.adventure.json')
  await checkText(gm.locator('.campaign'), 'The Bell at Briar Bridge')
  await checkText(gm.locator('h1'), 'Briar Bridge')
  await snap(gm, 'first-import')
  await press(gm, 'Battle map')
  await see(gm, gm.locator('.battle-art'))
  assert.equal(await gm.locator('.map-token').count(), 3)
  await snap(gm, 'first-bridge')
  const tv = await popup(gm)
  await see(tv, tv.locator('.battle-art'))
  assert.doesNotMatch(await tv.locator('body').innerText(), /pinned under|five-minute/)
  await snap(tv, 'first-tv')
  await tv.close()
  await close(gm)
  await campaigns(gm)
  assert.equal(await dialog(gm).locator('.touch-item').count(), 1)
  await gm.reload()
  await checkText(gm.locator('.campaign'), 'The Bell at Briar Bridge')
  assert.equal(await gm.locator('.map-token').count(), 3)
  assert.deepEqual(unexpected, [])
})

test('clean start • blank creation, manual import, switching and reload keep saves independent', async t => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  t.after(() => p.context().close())
  await listen(p)
  await p.goto(root)
  await named(p, 'Campaign name').fill('My table')
  await named(p, 'Campaign name').press('Enter')
  await checkText(p.locator('.campaign'), 'My table')
  await checkText(p.locator('h1'), 'Untitled scene')
  await snap(p, 'first-blank')
  await campaigns(p)
  assert.doesNotMatch(await dialog(p).innerText(), /Play The|starter adventure/)
  const exportFile = p.waitForEvent('download')
  await action(p, 'Export current')
  const empty = JSON.parse(await readFile(await (await exportFile).path(), 'utf8'))
  assert.equal(empty.scenes.length, 1)
  assert.equal(empty.scenes[0].art, 'dark')
  assert.equal(empty.scenes[0].board.image, '')
  assert.equal(empty.scenes[0].note, '')
  assert.equal(empty.phase, 'idle')
  for (const items of [
    empty.actors,
    empty.order,
    empty.entries,
    empty.encounters,
    empty.notes,
    empty.scenes[0].board.tokens,
  ])
    assert.deepEqual(items, [])
  await snap(p, 'first-menu')
  await named(p, 'Import campaign file').setInputFiles('examples/Briar-Bridge.adventure.json')
  await checkText(p.locator('.campaign'), 'The Bell at Briar Bridge')
  await campaigns(p)
  await dialog(p).locator('.touch-item').filter({ hasText: 'My table' }).click()
  await checkText(p.locator('.campaign'), 'My table')
  await p.reload()
  await checkText(p.locator('.campaign'), 'My table')
  await campaigns(p)
  assert.equal(await dialog(p).locator('.touch-item').count(), 2)
  await named(p, 'Campaign name').fill('Another table')
  await action(p, 'Create campaign')
  await checkText(p.locator('.campaign'), 'Another table')
  await checkText(p.locator('h1'), 'Untitled scene')
  await vaultEmpty(p)
})

async function vaultEmpty(p) {
  await press(p, 'Battle map')
  await mapCommand(p, 'Lighting')
  await dialog(p)
    .getByRole('button', { name: /Add vault map/ })
    .click()
  await action(p, 'Add scene')
  await see(p, p.locator('.battle-art'))
  assert.equal(await p.locator('.map-token').count(), 0)
}

test('offline Digital Table carries a timed torch through a door, combat and back to the same crawl', async t => {
  const { ctx, gm, unexpected } = await offlineTable(t)
  await campaigns(gm)
  await importLayout(gm, visionTable)
  await see(gm, gm.locator('.phase-crawl'))
  // Isolate live light from previously explored ground and the second lamp.
  await mapCommand(gm, 'Lighting')
  await clicks(gm, 'Remember explored ground')
  await close(gm)
  await tokenWheel(gm, 'Runa Gale')
  await action(gm, 'Extinguish')
  await action(gm, 'Close token actions')
  await tokenWheel(gm, 'Liv Reed')
  await action(gm, 'Extinguish')
  await action(gm, 'Light torch')
  await action(gm, 'Close token actions')
  await press(gm, 'Manage Liv Reed')
  await action(gm, 'Prone')
  await close(gm)
  const tv = await popup(gm)
  await tv.evaluate(() => {
    window.framesSeen = []
    addEventListener('message', e => {
      if (e.data?.type === 'frame') window.framesSeen.push(e.data.frame)
    })
  })
  await action(gm, 'Seat cards')
  await action(gm, 'Seat party')
  await clicks(gm, 'Reserve space for cards')
  await action(gm, 'TV setup')
  await clicks(gm, 'Use physical miniatures')
  await action(gm, 'Seat cards')
  const liv = tv.locator('.table-seat').filter({ hasText: 'Liv Reed' })
  const tor = tv.locator('.table-seat').filter({ hasText: 'Tor Falcon' })
  await checkText(liv, 'Your turn')
  await checkText(tor, 'Up next')
  await checkText(liv, 'Prone')
  await checkText(liv, '59:')
  assert.doesNotMatch(await liv.innerText(), /luck/i)
  await cardDetails(gm)
  await clicks(gm, 'Show system resources')
  await checkText(liv, 'No luck')
  await action(gm, 'TV setup')
  await clicks(gm, 'Auto-size grid for miniatures')
  await action(gm, '43″')
  await clicks(gm, 'Show reference squares')
  const ruler = tv.locator('.ruler-guide')
  await see(tv, ruler)
  const cell = (await ruler.boundingBox()).width / 3
  await named(gm, 'Measured width (mm)').fill('76.2')
  await action(gm, 'Calibrate')
  await clicks(gm, 'Lock table')
  await close(gm)
  const position = () => tv.locator('.plane').boundingBox()
  const timer = () => liv.locator('.seat-resources span').innerText()
  await see(tv, tv.locator('.seat-overlay.exploration'))
  const before = await position()
  assert.ok(Math.abs(before.width / 30 - cell) < 0.1)
  const time = await timer()
  await gm.keyboard.press('1')
  await see(gm, btn(gm, 'Seat 1 · Liv Reed'))
  const moveTo = (x, y) => boardAction(gm, (x * 21) / 30, (y * 14) / 20)
  const row = async () => {
    const token = await btn(gm, 'Liv Reed token').boundingBox()
    const plane = await gm.locator('.plane').boundingBox()
    return Math.round(((token.y + token.height / 2 - plane.y) * 200) / plane.height) / 10
  }
  const light = async () => (await pixels(tv, (14.5 * 21) / 30, (16.5 * 14) / 20))[0]
  const original = await tv.locator('.battle-art').getAttribute('src')
  await moveTo(14.5, 14.5)
  assert.equal(await row(), 14.5)
  await eventually(
    async () => (await tv.locator('.battle-art').getAttribute('src')) !== original,
    'The torch moved',
  )
  await moveTo(14.5, 16.5)
  await checkText(gm.locator('.notice'), 'barrier blocks')
  assert.equal(await row(), 14.5)
  assert.ok((await light()) < 25, 'Door blocks torchlight')
  await press(gm, 'Open door 1')
  await moveTo(14.5, 16.5)
  assert.equal(await row(), 16.5)
  await eventually(async () => (await light()) > 35, 'The floor is visible past the open door')
  assert.deepEqual(await position(), before)
  await snap(tv, 'digital-crawl')
  assert.ok(
    await liv.evaluate(
      card =>
        card.querySelector('.seat-details').offsetHeight <= card.clientHeight &&
        card.querySelector('.seat-resources').scrollWidth <=
          card.querySelector('.seat-resources').clientWidth,
    ),
    'The countdown, resource and condition fit together',
  )
  await gm.keyboard.press('Space')
  await see(tv, tv.locator('.movement-notice'))
  const pausedAt = await timer()
  const framesAtPause = await tv.evaluate(() => window.framesSeen.length)
  await gm.evaluate(() => {
    window.mapEncodes = 0
    const encode = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = function (...args) {
      window.mapEncodes++
      return encode.apply(this, args)
    }
  })
  await eventually(
    async () => (await timer()) !== pausedAt,
    'Torches keep burning while movement is paused',
  )
  assert.equal(
    await tv.evaluate(() => window.framesSeen.length),
    framesAtPause,
    'A clock tick needs no new frame',
  )
  await gm.keyboard.press('Space')
  await press(gm, 'Start combat')
  await action(gm, 'Roll & start')
  await see(tv, tv.locator('.seat-overlay.combat'))
  await checkText(liv, 'Init')
  await checkText(liv, 'Prone')
  assert.deepEqual(await position(), before)
  await snap(tv, 'digital-combat')
  await press(gm, 'End combat')
  await checkText(gm.locator('.order-row.active'), 'Liv Reed')
  await see(tv, tv.locator('.seat-overlay.exploration'))
  await checkText(liv, 'Your turn')
  await checkText(tor, 'Up next')
  assert.ok((await timer()) < time)
  assert.deepEqual(await position(), before)
  assert.equal(await tv.locator('.map-token').count(), 0)
  await press(gm, 'Player display')
  await action(gm, 'Seat cards')
  await cardDetails(gm)
  await named(gm, 'Card layout').selectOption('combat')
  await see(tv, tv.locator('.seat-overlay.combat'))
  for (const label of [
    'Show HP on cards',
    'Show conditions on cards',
    'Show current turn',
    'Show next turn',
    'Show system resources',
  ])
    await clicks(gm, label)
  await action(gm, 'Visibility')
  await clicks(gm, 'Show torch countdowns')
  await eventually(
    async () => (await liv.innerText()) === 'Liv Reed',
    'Only the permitted card details remain',
  )
  assert.equal(await tv.locator('.table-seat i,.table-seat.upcoming,.table-seat.acting').count(), 0)
  assert.deepEqual(await position(), before)
  assert.equal(
    await gm.evaluate(() => window.mapEncodes),
    0,
    'Card, pause and turn changes reuse the lit map',
  )
  await tv.evaluate(() => {
    const frames = window.framesSeen
    const json = JSON.stringify(frames)
    if (/Krik|Cinderwolf|PRIVATE CHECK|Private scene notes|"explored"/.test(json))
      throw Error('A secret reached the TV')
    const person = frame => frame.people.find(a => a.name === 'Liv Reed')
    const ends = new Set(frames.map(f => person(f)?.cardTimer?.until).filter(Boolean))
    if (ends.size !== 1) throw Error('Torch deadline changed during the encounter')
    const last = person(frames.at(-1))
    if (
      frames.at(-1).active ||
      frames.at(-1).order.length ||
      last.hp !== null ||
      last.max !== null ||
      last.conditions.length ||
      last.cardResource ||
      last.cardTimer ||
      last.upNext
    )
      throw Error('Disabled card fields were transmitted')
  })
  assert.deepEqual(unexpected, [])
  await ctx.close()
})

test('the lock survives reload and miniature controls stay usable on a small GM screen', async () => {
  const gm = await make(1320, 850)
  await press(gm, 'Battle map')
  await press(gm, 'Player display')
  await action(gm, 'Seat cards')
  await action(gm, 'Seat party')
  await action(gm, 'TV setup')
  await clicks(gm, 'Use physical miniatures')
  await action(gm, 'Seat cards')
  await cardDetails(gm)
  await named(gm, 'Card layout').selectOption('exploration')
  await clicks(gm, 'Show next turn')
  await action(gm, 'TV setup')
  await clicks(gm, 'Lock table')
  await close(gm)
  await mapCommand(gm, 'Track miniatures')
  await named(gm, 'Miniature tracking').selectOption('party')
  await boardAction(gm, 8.5, 5.5)
  const marker = () => gm.locator('.party-marker').evaluate(el => el.style.left)
  const first = await marker()
  await gm.waitForTimeout(450)
  await gm.reload()
  await see(gm, gm.locator('.party-marker'))
  assert.equal(await marker(), first)
  await press(gm, 'Player display')
  await dialog(gm).locator('.screen-next').click()
  assert.equal(await named(gm, 'Lock table').getAttribute('aria-checked'), 'true')
  await action(gm, 'Seat cards')
  await cardDetails(gm)
  assert.equal(await named(gm, 'Card layout').inputValue(), 'exploration')
  assert.equal(await named(gm, 'Show next turn').getAttribute('aria-checked'), 'false')
  await close(gm)
  await mapCommand(gm, 'Map settings')
  assert.ok(await named(gm, 'Columns').isDisabled())
  assert.ok(await btn(gm, 'Align printed grid').isDisabled())
  assert.ok(await btn(gm, 'Upload map').isDisabled())
  await close(gm)
  await mapCommand(gm, 'Track miniatures')
  await press(gm, 'Token tools')
  assert.ok(await btn(gm, 'GM free move').isDisabled())
  await gm.keyboard.press('Escape')
  await named(gm, 'Miniature tracking').selectOption('individual')
  const sizes = [
    [320, 568],
    [568, 320],
    [768, 900],
    [1024, 670],
    [1366, 768],
  ]
  for (const [width, height] of sizes) {
    await gm.setViewportSize({ width, height })
    await gm.waitForTimeout(150)
    await press(gm, 'Seating plan')
    await see(gm, gm.locator('.mini-plan'))
    await snap(gm, 'seat-plan-' + width)
    const blocked = await gm.locator('.mini-plan button').evaluateAll(buttons =>
      buttons
        .filter(button => {
          const b = button.getBoundingClientRect()
          return (
            b.x < 0 ||
            b.y < 0 ||
            b.right > innerWidth ||
            b.bottom > innerHeight ||
            !button.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
          )
        })
        .map(b => b.getAttribute('aria-label')),
    )
    assert.deepEqual(blocked, [], 'Seats reachable at ' + width)
    await press(gm, 'Select Seat 2 · Theron Vale')
    assert.equal(await btn(gm, 'Seat 2 · Theron Vale').getAttribute('aria-pressed'), 'true')
    await gm.keyboard.press('4')
    await eventually(
      async () =>
        btn(gm, 'Seat 4 · Selene Voss').evaluate(b => {
          const box = b.getBoundingClientRect()
          return b.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
        }),
      'Selected seat scrolled into view',
    )
    await gm.keyboard.press('1')
    assert.equal(await btn(gm, 'Seat 1 · Lyra Ashwood').getAttribute('aria-pressed'), 'true')
  }
  await press(gm, 'TV setup')
  await clicks(gm, 'Lock table')
  await close(gm)
  await mapCommand(gm, 'Map settings')
  await action(gm, 'Align printed grid')
  await see(gm, named(gm, 'Cell size (px)'))
  for (const [width, height] of sizes) {
    await gm.setViewportSize({ width, height })
    await gm.waitForTimeout(120)
    const fits = await dialog(gm).evaluate(el =>
      ['.modal-inner', '.modal-head', '.modal-body', '.modal-foot'].every(selector => {
        const node = el.querySelector(selector)
        return node.scrollWidth <= node.clientWidth + 1
      }),
    )
    if (width <= 568) await snap(gm, 'align-' + width)
    assert.ok(fits, 'Alignment editor at ' + width)
  }
  await gm.context().close()
})

test('party marker sight stays on the locked TV while an assigned online player keeps individual sight', async () => {
  const gm = await make(1430, 920)
  await press(gm, 'Battle map')
  await mapCommand(gm, 'Walls')
  await boardAction(gm, 12, 1, 12, 11)
  await press(gm, 'Door')
  await boardAction(gm, 12, 6.5)
  await mapCommand(gm, 'Lighting')
  await clicks(gm, 'Individual sight online')
  await close(gm)
  const tv = await popup(gm)
  await action(gm, 'TV setup')
  await clicks(gm, 'Use physical miniatures')
  await clicks(gm, 'Lock table')
  await close(gm)
  const guestPage = await guest(await asHost(gm))
  await named(gm, 'Assign character to Ivy').selectOption({ label: 'Theron Vale' })
  await see(guestPage, guestPage.locator('.map-token.owned'))
  await close(gm)
  const dark = async (p, x) => (await pixels(p, x, 5.4)).slice(0, 3).reduce((a, b) => a + b, 0) < 50
  const left = p => dark(p, 8.5),
    right = p => dark(p, 13.2)
  assert.ok((await right(tv)) && (await right(guestPage)))
  const before = await tv.locator('.plane').boundingBox()
  await mapCommand(gm, 'Track miniatures')
  await named(gm, 'Miniature tracking').selectOption('party')
  await boardAction(gm, 10.5, 6.5)
  await press(gm, 'Open door 1')
  await boardAction(gm, 14.5, 6.5)
  await see(guestPage, btn(guestPage, 'Goblin Scout token'))
  await press(gm, 'Close door 1')
  await eventually(
    async () => (await left(tv)) && !(await right(tv)),
    'Party viewpoint moved behind the door',
  )
  await eventually(
    async () => (await right(guestPage)) && !(await left(guestPage)),
    'Assigned seat remains on the first side',
  )
  assert.equal(await btn(guestPage, 'Goblin Scout token').count(), 0)
  assert.equal(await locationInCells(guestPage, 'Theron Vale'), 10.5)
  assert.deepEqual(await tv.locator('.plane').boundingBox(), before)
  await gm.keyboard.press('Space')
  await press(gm, 'Reposition miniatures')
  await see(tv, tv.locator('.placement-guides span'))
  assert.equal(await tv.locator('.placement-guides span').count(), 2)
  await action(gm, 'Cancel')
  await mapCommand(gm, 'Resume token movement', true)
  await see(guestPage, guestPage.locator('.movement-notice'))
  await gm.keyboard.press('Space')
  await named(gm, 'Miniature tracking').selectOption('individual')
  await eventually(async () => (await right(tv)) && !(await left(tv)), 'Original party positions restored')
  await named(gm, 'Miniature tracking').selectOption('manual')
  await press(gm, 'Cover all')
  await eventually(async () => !(await tv.locator('.battle-art').count()), 'All covered')
  await boardAction(gm, 9.5, 5.5)
  await eventually(
    async () => !!(await tv.locator('.battle-art').count()),
    'Cover all switches to the reveal brush',
  )
  assert.deepEqual(await tv.locator('.plane').boundingBox(), before)
  await guestPage.context().close()
  await gm.context().close()
})

test('grouped tools open next to Pan and Ruler and the GM can restore the classic layout across reloads', async t => {
  const gm = await make(1366, 780)
  t.after(() => gm.context().close())
  await press(gm, 'Battle map')
  const tools = gm.getByRole('toolbar', { name: 'Map tools' })
  assert.deepEqual(await tools.locator('.tool-key span').allTextContents(), [
    'Pan',
    'Ruler',
    'Tokens',
    'View',
    'Draw',
    'Map',
    'Walls',
    'Lights',
  ])
  const drawer = gm.locator('.tool-submenu')
  for (const [category, names] of Object.entries(toolCategories)) {
    await press(tools, category)
    assert.equal(await btn(tools, category).getAttribute('aria-expanded'), 'true')
    const shown = names.filter(n => n !== 'Resume token movement')
    assert.deepEqual((await drawer.locator('.tool-command span').allTextContents()).sort(), shown.sort())
    const a = await tools.boundingBox(),
      b = await drawer.boundingBox()
    assert.ok(b.x > a.x + a.width && b.y >= 0 && b.y + b.height <= 780, 'Drawer opens alongside toolbar')
    assert.ok((await btn(drawer, shown[0]).boundingBox()).width > b.width / 2, 'One command per row')
    if (category === 'Token tools') await snap(gm, 'grouped-tools')
    await gm.keyboard.press('Escape')
    assert.equal(await drawer.count(), 0)
    assert.equal(await tools.locator('button:focus').getAttribute('aria-label'), category)
  }
  await btn(tools, 'View tools').press('ArrowRight')
  await see(gm, drawer)
  await gm.keyboard.press('ArrowLeft')
  assert.equal(await drawer.count(), 0)
  await btn(tools, 'Lights').press('ArrowRight')
  await eventually(
    () => gm.locator('.mode-palette button:focus').count(),
    'Keyboard focus enters the tool panel',
  )
  await gm.keyboard.press('ArrowDown')
  assert.equal(
    await gm.locator('.mode-palette button:focus').getAttribute('aria-label'),
    'New light settings',
  )
  await gm.keyboard.press('ArrowLeft')
  assert.equal(await tools.locator('button:focus').getAttribute('aria-label'), 'Lights')
  await gm.keyboard.press('Escape')
  await press(gm, 'Drawing tools')
  await press(gm, 'Measure distance')
  assert.equal(await drawer.count(), 0)
  assert.equal(await btn(tools, 'Measure distance').getAttribute('aria-pressed'), 'true')
  await press(gm, 'Move tokens and pan')
  await menuItem(gm, 'Settings')
  await clicks(gm, 'Group map tools')
  await close(gm)
  await see(gm, btn(tools, 'More map tools'))
  await gm.reload()
  await press(gm, 'Battle map')
  await see(gm, btn(tools, 'More map tools'))
  await mapCommand(gm, 'Lights')
  await see(gm, btn(gm, 'Place light'))
  await press(gm, 'Finish lights')
  await mapCommand(gm, 'Walls')
  await see(gm, btn(gm, 'Finish walls'))
  await press(gm, 'Finish walls')
  await menuItem(gm, 'Settings')
  await clicks(gm, 'Group map tools')
  await close(gm)
  await see(gm, btn(tools, 'Walls'))
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [768, 850],
    [1024, 680],
  ]) {
    await gm.setViewportSize({ width, height })
    for (const category of ['Token tools', 'View tools', 'Drawing tools', 'Map tools', 'Walls', 'Lights']) {
      await press(tools, category)
      const menu = gm.locator('.tool-submenu,.mode-palette').first()
      const rect = await menu.boundingBox()
      assert.ok(
        rect &&
          rect.x >= 0 &&
          rect.y >= 0 &&
          rect.x + rect.width <= width &&
          rect.y + rect.height <= height,
        category + ' at ' + width,
      )
      for (const item of ['Move tokens and pan', 'Measure distance'])
        await btn(tools, item).click({ trial: true })
      if (category === 'Lights') await btn(menu, 'Finish lights').click({ trial: true })
      await gm.keyboard.press('Escape')
      assert.equal(await menu.count(), 0)
    }
  }
})

test('offline wall building hides guides and a secret locked door protects the TV until the GM opens it', async t => {
  const { ctx, gm, unexpected } = await offlineTable(t)
  t.after(() => ctx.close())
  await press(gm, 'Battle map')
  const tv = await popup(gm)
  await close(gm)
  await see(tv, btn(tv, 'Goblin Scout token'))
  await tv.evaluate(() => {
    window.delivered = []
    addEventListener('message', e => {
      if (e.data?.type === 'frame' && e.data.frame?.board) {
        window.delivered.push(e.data.frame.board)
      }
    })
  })
  const tvBox = await tv.locator('.plane').boundingBox()
  await press(gm, 'Walls')
  await press(gm, 'Room')
  await boardAction(gm, 12, 3, 19, 10)
  await press(gm, 'Door')
  await press(gm, 'Place secret doors')
  await press(gm, 'Place locked doors')
  await boardAction(gm, 12, 6.5)
  await eventually(async () => !(await btn(tv, 'Goblin Scout token').count()), 'Behind the sealed doorway')
  const wallPixel = async () => pixels(gm, 12, 4.5, '.light-layer')
  assert.ok((await wallPixel())[0] > 170, 'Gold construction outline')
  await gm.locator('.notice').waitFor({ state: 'hidden' })
  await snap(gm, 'build-walls')
  await press(gm, 'Finish walls')
  assert.ok((await wallPixel())[0] < 50, 'Construction lines leave with the tool')
  await see(gm, btn(gm, 'Secret door 1'))
  await boardAction(gm, 10.5, 6.5, 13.5, 6.5)
  assert.equal(await locationInCells(gm, 'Theron Vale'), 10.5)
  await press(gm, 'Secret door 1')
  for (const name of ['Secret door', 'Locked door'])
    assert.equal(await named(gm, name).getAttribute('aria-checked'), 'true')
  assert.ok(await named(gm, 'Open door').isDisabled())
  await snap(gm, 'secret-door')
  await clicks(gm, 'Secret door')
  await action(gm, 'Save door')
  await press(gm, 'Locked door 1')
  assert.ok(await named(gm, 'Open door').isDisabled())
  await clicks(gm, 'Locked door')
  await action(gm, 'Save door')
  assert.equal(await btn(tv, 'Goblin Scout token').count(), 0)
  await press(gm, 'Open door 1')
  await see(tv, btn(tv, 'Goblin Scout token'))
  assert.deepEqual(await tv.locator('.plane').boundingBox(), tvBox)
  await press(gm, 'Undo map change')
  await eventually(async () => !(await btn(tv, 'Goblin Scout token').count()), 'Undo closes the doorway')
  await press(gm, 'Undo map change')
  await see(gm, btn(gm, 'Locked door 1'))
  await press(gm, 'Undo map change')
  await see(gm, btn(gm, 'Secret door 1'))
  await mapCommand(gm, 'Preview player sight')
  for (const page of [gm, tv])
    assert.equal(await page.locator('.door-hit,.mode-palette,.map-drawer,.wall-draft').count(), 0)
  const delivered = await tv.evaluate(() => window.delivered)
  assert.ok(delivered.length)
  assert.doesNotMatch(JSON.stringify(delivered), /"(walls|secret|locked|drawWalls|lights)"/)
  assert.deepEqual(unexpected, [])
})

const groundLight = async (p, x, y) => (await pixels(p, x, y)).slice(0, 3).reduce((v, c) => v + c, 0)

test('touch lighting keeps drafts private on cancel and moves a cone without placing a second light', async t => {
  const ctx = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })
  t.after(() => ctx.close())
  const p = await ctx.newPage()
  await listen(p)
  await p.goto(root)
  await importLayout(p)
  const tap = name => btn(p, name).first().tap()
  await tap('Battle map')
  await tap('Table menu')
  await tap('Settings')
  await tap('OSR Ink')
  await tap('Close')
  await tap('Walls')
  await tap('Door')
  await tap('Place locked doors')
  await tap('Place secret doors')
  const hint = await p.locator('.mode-hint').boundingBox()
  assert.ok(hint.height < 65 && hint.x >= 0 && hint.x + hint.width <= 390, 'Door toggles fit together')
  await tap('Lights')
  await tap('New light settings')
  await tap('Cone')
  const pct = await p.locator('.light-brightness strong').boundingBox()
  assert.ok(pct.height < 26, '100% on one line')
  await tap('Use for new lights')
  const box = await p.locator('.plane').boundingBox()
  const point = (x, y) => ({ x: box.x + (x * box.width) / 21, y: box.y + (y * box.height) / 14 })
  const cdp = await ctx.newCDPSession(p)
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const draw = async (x, y, end) => {
    await touch('touchStart', point(x, y))
    await touch('touchMove', point(x + 2, y))
    await touch('touchMove', point(x + 4, y))
    await see(p, p.locator('.light-guide'))
    await touch(end)
  }
  await draw(5, 4, 'touchCancel')
  await p.locator('.light-guide').waitFor({ state: 'detached' })
  assert.equal(await p.locator('.light-handle').count(), 0)
  await draw(5, 4, 'touchEnd')
  const light = btn(p, 'Edit light 1')
  await see(p, light)
  const first = await light.boundingBox()
  await draw(5, 4, 'touchCancel')
  assert.deepEqual(await light.boundingBox(), first)
  await draw(5, 4, 'touchEnd')
  assert.equal(await p.locator('.light-handle').count(), 1)
  assert.ok((await light.boundingBox()).x - first.x > (box.width * 3.8) / 21)
  await tap('Edit light 1')
  assert.equal(await btn(dialog(p), 'Cone').getAttribute('aria-pressed'), 'true')
  assert.ok(Math.abs(Number(await named(p, 'Total range (ft)').inputValue()) - 20) < 0.25)
  await tap('Cancel')
  await tap('Token vision')
  await tap('Lyra Ashwood token')
  await named(p, 'Darkvision (ft)').fill('15')
  await tap('Save vision')
  await tap('Finish lights')
  assert.equal(await p.locator('.light-handle,.light-guide,.mode-palette').count(), 0)
})

test('fixed map lights cast, move and resize offline without shifting the locked miniature table', async t => {
  const { ctx, gm, unexpected } = await offlineTable(t)
  t.after(() => ctx.close())
  await press(gm, 'Battle map')
  const tv = await popup(gm)
  await tv.evaluate(() => {
    window.delivered = []
    addEventListener('message', e => {
      if (e.data?.type === 'frame' && e.data.frame?.board) window.delivered.push(e.data.frame.board)
    })
  })
  await action(gm, 'TV setup')
  await clicks(gm, 'Use physical miniatures')
  await clicks(gm, 'Lock table')
  await close(gm)
  await eventually(
    async () => !(await tv.locator('.map-token').count()),
    'No digital tokens under the miniatures',
  )
  const before = await tv.locator('.plane').boundingBox()
  await press(gm, 'Lights')
  await boardAction(gm, 8.5, 6.5, 12.5, 6.5)
  const alpha = async (x, y) => (await pixels(gm, x, y, '.light-layer'))[3]
  await eventually(
    async () => (await groundLight(tv, 8.35, 6.5)) > 120 && (await groundLight(tv, 14.5, 6.5)) < 50,
    'A radial light in an otherwise dark room',
  )
  assert.ok((await groundLight(tv, 5.2, 6.4)) > 80)
  assert.ok((await groundLight(tv, 8.5, 3.2)) > 80)
  await press(gm, 'Edit light 1')
  assert.equal(await btn(dialog(gm), 'Radial').getAttribute('aria-pressed'), 'true')
  assert.ok(Math.abs(Number(await named(gm, 'Total range (ft)').inputValue()) - 20) < 0.25)
  await action(gm, 'Frost light')
  await named(gm, 'Brightness').press('PageDown')
  await named(gm, 'Bright light (ft)').fill('10')
  await named(gm, 'Total range (ft)').fill('20')
  await snap(gm, 'light-editor')
  await action(gm, 'Save light')
  await boardAction(gm, 8.5, 6.5, 6.5, 5.5)
  await press(gm, 'Edit light 1')
  assert.equal(await named(gm, 'Brightness').inputValue(), '90')
  assert.equal(await named(gm, 'Total range (ft)').inputValue(), '20')
  await action(gm, 'Cancel')
  await eventually(async () => (await groundLight(tv, 11.5, 6.5)) < 50, 'Old light removed after the move')
  await press(gm, 'New light settings')
  await action(gm, 'Cone')
  await action(gm, 'Ember light')
  await named(gm, 'Beam width (°)').fill('75')
  await action(gm, 'Use for new lights')
  await boardAction(gm, 11.5, 6.5, 18.5, 6.5)
  await eventually(async () => (await groundLight(tv, 14.5, 6.5)) > 100, 'Illuminated inside cone')
  assert.ok((await groundLight(tv, 11, 6.5)) < 50)
  assert.ok((await groundLight(tv, 11.5, 3.5)) < 50)
  assert.ok((await alpha(14.5, 6.5)) < 80 && (await alpha(11, 6.5)) > 140)
  await gm.mouse.move(1, 1)
  await snap(gm, 'map-lights')
  await snap(tv, 'lights-tv')
  await press(gm, 'Edit light 2')
  assert.equal(await named(gm, 'Beam width (°)').inputValue(), '75')
  await named(gm, 'Direction (°)').fill('180')
  await action(gm, 'Save light')
  await eventually(async () => (await groundLight(tv, 14.5, 6.5)) < 50, 'Beam rotated away')
  await press(gm, 'Undo map change')
  await eventually(async () => (await groundLight(tv, 14.5, 6.5)) > 100, 'Undo restored direction')
  await press(gm, 'Edit light 2')
  await named(gm, 'Brightness').press('Home')
  await action(gm, 'Save light')
  await eventually(async () => (await groundLight(tv, 14.5, 6.5)) < 50, 'Zero brightness hides the target')
  await press(gm, 'Lighting options')
  await dialog(gm).locator('summary', { hasText: 'Map lights' }).click()
  await action(gm, 'Turn on light 2')
  await action(gm, 'Done')
  await eventually(async () => (await groundLight(tv, 14.5, 6.5)) > 100, 'Turned it back on')
  await press(gm, 'Finish lights')
  for (const p of [gm, tv]) assert.equal(await p.locator('.light-handle,.light-guide').count(), 0)
  await press(gm, 'Walls')
  await boardAction(gm, 12, 1, 12, 13)
  await eventually(async () => (await groundLight(tv, 14.5, 6.5)) < 50, 'Wall blocks the beam')
  await press(gm, 'Lights')
  await press(gm, 'Global illumination')
  await eventually(
    async () => (await groundLight(tv, 3.5, 8.5)) > 80,
    'Global illumination lights open ground',
  )
  assert.ok((await groundLight(tv, 14.5, 6.5)) < 50, 'The wall still protects the far side')
  await press(gm, 'Global illumination')
  await press(gm, 'Walls')
  await press(gm, 'Door')
  await boardAction(gm, 12, 6.5)
  await press(gm, 'Finish walls')
  await press(gm, 'Open door 1')
  await eventually(async () => (await groundLight(tv, 14.5, 6.5)) > 100, 'Light passes an open doorway')
  assert.deepEqual(await tv.locator('.plane').boundingBox(), before)
  const delivered = await tv.evaluate(() => window.delivered)
  assert.ok(delivered.length)
  assert.doesNotMatch(
    JSON.stringify(delivered),
    /"(lights|sightRange|darkvision|walls|arc|brightness|direction)"/,
  )
  await press(gm, 'Lights')
  await press(gm, 'Edit light 2')
  await action(gm, 'Remove map light')
  await eventually(
    async () => (await groundLight(tv, 14.5, 6.5)) < 50,
    'Deleting the lamp restores darkness',
  )
  await press(gm, 'Undo map change')
  await see(gm, btn(gm, 'Edit light 2'))
  await gm.waitForTimeout(430)
  await gm.reload()
  await press(gm, 'Lights')
  await press(gm, 'Edit light 2')
  assert.equal(await named(gm, 'Beam width (°)').inputValue(), '75')
  assert.deepEqual(unexpected, [])
})

test('token vision limits lit and unlit ground privately across preview, shared sight and assigned online seats', async t => {
  const gm = await make(1440, 900)
  t.after(() => gm.context().close())
  await press(gm, 'Battle map')
  await press(gm, 'Lights')
  await press(gm, 'Token vision')
  await press(gm, 'Lyra Ashwood token')
  await named(gm, 'Sight range (ft)').fill('10')
  await named(gm, 'Darkvision (ft)').fill('5')
  await snap(gm, 'token-vision')
  await action(gm, 'Save vision')
  assert.equal(await gm.locator('.torch-mark').count(), 0, 'Vision never creates a torch')
  await press(gm, 'Preview player sight')
  await named(gm, 'Preview sight').selectOption({ label: 'Lyra Ashwood' })
  const mask = async (x, y) => (await pixels(gm, x, y, '.light-layer'))[3]
  assert.ok((await mask(10.25, 5.5)) < 150)
  assert.equal(await mask(10.7, 5.5), 255)
  await press(gm, 'Exit preview')
  await press(gm, 'Place light')
  await boardAction(gm, 14.5, 5.5)
  await press(gm, 'Preview player sight')
  assert.equal(await btn(gm, 'Goblin Scout token').count(), 1)
  await named(gm, 'Preview sight').selectOption({ label: 'Lyra Ashwood' })
  assert.ok((await mask(11.25, 5.5)) < 150)
  assert.equal(await mask(12.5, 5.5), 255)
  assert.equal(await btn(gm, 'Goblin Scout token').count(), 0)
  await press(gm, 'Exit preview')
  await press(gm, 'Lighting options')
  await clicks(gm, 'Individual sight online')
  await action(gm, 'Done')
  const url = await asHost(gm)
  const ivy = await guest(url)
  t.after(() => ivy.context().close())
  const frames = []
  ivy.on('response', async r => {
    if (!r.url().endsWith('/api/sync') || !r.ok()) return
    try {
      const state = await r.json()
      if (state.frame?.board) frames.push(state)
    } catch {}
  })
  await named(gm, 'Assign character to Ivy').selectOption({ label: 'Lyra Ashwood' })
  await see(ivy, ivy.locator('.map-token.owned'))
  await close(gm)
  const target = async () => groundLight(ivy, 14.5, 6.5)
  assert.equal(await btn(ivy, 'Goblin Scout token').count(), 0)
  assert.ok((await target()) < 50)
  assert.ok((await groundLight(ivy, 10.8, 5.5)) > 80)
  await press(gm, 'Global illumination')
  await eventually(async () => frames.some(x => x.frame.board.tokens.length > 0), 'A private frame arrived')
  assert.equal(await btn(ivy, 'Goblin Scout token').count(), 0)
  assert.ok((await target()) < 50)
  await press(gm, 'Token vision')
  await btn(gm, 'Lyra Ashwood token').press('Enter')
  await named(gm, 'Sight range (ft)').fill('0')
  await action(gm, 'Save vision')
  await see(ivy, btn(ivy, 'Goblin Scout token'))
  assert.ok((await target()) > 100)
  await press(gm, 'Walls')
  await boardAction(gm, 12, 1, 12, 13)
  await press(gm, 'Door')
  await press(gm, 'Place locked doors')
  await press(gm, 'Place secret doors')
  await boardAction(gm, 12, 5.5)
  await press(gm, 'Finish walls')
  await see(gm, btn(gm, 'Secret door 1'))
  await eventually(async () => (await target()) < 50, 'Global illumination respects the closed door online')
  await boardAction(ivy, 9.5, 5.5, 13.5, 5.5)
  await see(ivy, ivy.getByText('A barrier blocks this move.'))
  assert.equal(await locationInCells(gm, 'Lyra Ashwood'), 9.5)
  for (const msg of frames) {
    assert.ok(!msg.barriers && !msg.views)
    assert.doesNotMatch(
      JSON.stringify(msg.frame.board),
      /"(vision|sightRange|darkvision|lights|walls|secret|locked|brightness)"/,
    )
  }
})

test('player wall outlines conceal the endpoints of secret doors pixel for pixel', async t => {
  const gm = await make(1366, 768)
  t.after(() => gm.context().close())
  await press(gm, 'Battle map')
  await press(gm, 'Walls')
  await boardAction(gm, 12, 1, 12, 13)
  await mapCommand(gm, 'Lighting')
  await clicks(gm, 'Draw barriers for players')
  await action(gm, 'Player preview')
  const strip = () =>
    gm
      .locator('.light-layer')
      .evaluate(c => [
        ...c
          .getContext('2d')
          .getImageData(
            Math.floor((c.width * 12) / 21) - 10,
            Math.floor((c.height * 5) / 14),
            20,
            Math.floor((c.height * 3) / 14),
          ).data,
      ])
  const plain = await strip()
  assert.ok(
    plain.some((value, i) => i % 4 === 0 && value > 65),
    'Visible solid wall outline',
  )
  await press(gm, 'Exit preview')
  await press(gm, 'Door')
  await press(gm, 'Place secret doors')
  await boardAction(gm, 12, 6.5)
  await press(gm, 'Finish walls')
  await see(gm, btn(gm, 'Secret door 1'))
  await mapCommand(gm, 'Preview player sight')
  assert.deepEqual(await strip(), plain)
  await press(gm, 'Exit preview')
  await press(gm, 'Secret door 1')
  await clicks(gm, 'Secret door')
  await action(gm, 'Save door')
  await mapCommand(gm, 'Preview player sight')
  assert.notDeepEqual(await strip(), plain)
})

test('stationary light and carried light update independently during movement, masking, undo and scene changes', async t => {
  const gm = await make(1416, 880)
  t.after(() => gm.context().close())
  await press(gm, 'Battle map')
  await press(gm, 'Lights')
  await boardAction(gm, 14.5, 6.5, 16.5, 6.5)
  await press(gm, 'Lighting options')
  await action(gm, 'Add torch to Lyra Ashwood')
  await named(gm, 'Total range (ft)').fill('10')
  await action(gm, 'Light torch')
  await action(gm, 'Done')
  await press(gm, 'Finish lights')
  const tv = await popup(gm)
  await close(gm)
  const heroSpot = () => groundLight(tv, 9.5, 5.5)
  const lampSpot = () => groundLight(tv, 14.5, 6.5)
  const nextSpot = () => groundLight(tv, 5.5, 4.5)
  await see(tv, tv.locator('.battle-art'))
  await eventually(
    async () => (await lampSpot()) > 100 && (await heroSpot()) > 100 && (await nextSpot()) < 50,
    'Two different lamps are on',
  )
  await boardAction(gm, 9.5, 5.5, 5.5, 4.5)
  await eventually(
    async () => (await lampSpot()) > 100 && (await heroSpot()) < 50 && (await nextSpot()) > 100,
    'Torch moved while fixed source stayed in place',
  )
  await mapCommand(gm, 'Fog of war')
  await boardAction(gm, 14.5, 6.5)
  const edge = () => groundLight(tv, 13.35, 6.35)
  await eventually(
    async () => (await lampSpot()) < 50 && (await edge()) < 50 && (await nextSpot()) > 100,
    'Painted fog disables a fixed light including uncovered edges',
  )
  await press(gm, 'Undo map change')
  await eventually(
    async () => (await lampSpot()) > 100 && (await edge()) > 80,
    'Undo restores the entire source',
  )
  await press(gm, 'Lights')
  await press(gm, 'Edit light 1')
  await clicks(gm, 'Light on')
  await action(gm, 'Save light')
  await eventually(
    async () => (await lampSpot()) < 50 && (await nextSpot()) > 100,
    'Turning the fixed light off keeps carried light',
  )
  await press(gm, 'Undo map change')
  await eventually(async () => (await lampSpot()) > 100, 'Undo relights the map light')
  await showTab(gm, 'Scenes')
  await gm.getByTitle('Switch to Whisperwood').click()
  await press(gm, 'Battle map')
  await press(gm, 'Lights')
  assert.equal(await gm.locator('[data-map-light]').count(), 0)
  await showTab(gm, 'Scenes')
  await gm.getByTitle('Switch to Emberfall Keep').click()
  await press(gm, 'Battle map')
  await press(gm, 'Lights')
  await see(gm, btn(gm, 'Edit light 1'))
  await eventually(
    async () => (await lampSpot()) > 100 && (await heroSpot()) < 50 && (await nextSpot()) > 100,
    'The original scene retains both lights',
  )
})

import expeditionTests from './expedition.mjs'
import hexTests from './hex-tools.mjs'
import deskTests from './desk.mjs'
for (const install of [expeditionTests, hexTests, deskTests])
  install({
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
  })
