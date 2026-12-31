import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { executablePath } from './engine.mjs'
import { resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
const folder = process.env.SCREENSHOTS || 'release/guide-images'
await mkdir(folder, { recursive: true })
const b = await chromium.launch({ executablePath })
const errs = []
try {
  let html = await readFile('release/Adventure-Frame-Guide.html')
  const p = await b.newPage()
  p.on('pageerror', err => errs.push(err.message))
  await p.route('**/*', r =>
    r.request().isNavigationRequest()
      ? r.fulfill({ body: html, contentType: 'text/html;charset=utf-8' })
      : (errs.push(r.request().url().slice(0, 70)), r.abort()),
  )
  await p.goto('http://127.0.0.1:37832/Adventure-Frame-Guide.html')
  await p.evaluate(() => document.fonts.ready)
  await p.locator('#shot').evaluate(im => im.decode())
  assert.equal(await p.locator('section').count(), 10)
  assert.equal(await p.locator('tr').count(), 7)
  const check = async () => {
    const src = await p.locator('#shot').evaluate(async im => {
      await im.decode()
      return [im.naturalWidth, im.naturalHeight, im.alt, im.getAttribute('src').length]
    })
    assert.equal(src[0] / src[1], 1.6)
    assert.ok(src[2].length > 40)
    assert.ok(src[3] > 10000)
  }
  for (const [width, height] of [
    [1440, 900],
    [1111, 790],
    [900, 790],
    [768, 1000],
    [390, 860],
    [320, 720],
  ]) {
    await p.setViewportSize({ width, height })
    const status = await p.evaluate(() => [
      document.documentElement.scrollWidth,
      document.querySelector('#shot').getBoundingClientRect().height,
    ])
    console.log(width, status)
    assert.equal(status[0], width)
    assert.ok(status[1] > 150)
    await p.screenshot({ path: resolve(folder, 'guide-' + width + '.png') })
  }
  await p.setViewportSize({ width: 1440, height: 900 })
  for (const v of ['gm', 'tv', 'liv', 'runa']) {
    await p.locator('[data-who="' + v + '"]').click()
    await check()
    for (const s of ['door', 'flame', 'door', 'flame']) {
      await p.locator('#' + s).click()
      await check()
    }
  }
  await p.locator('#view').click()
  await p.locator('dialog[open]').waitFor()
  await p.keyboard.press('Escape')
  await p.locator('dialog[open]').waitFor({ state: 'hidden' })
  await p.locator('a[href="#table"]').first().click()
  for (const label of [
    'GM table',
    'Building on the map',
    'Find a tool',
    'Online player',
    'Grouped tools',
    'Build walls',
    'Door settings',
    'Light the map',
    'Light on the TV',
    'Adjust a light',
    'Token vision',
    'GM view',
    'Player display',
    'Arrange handouts',
    'Clues on the TV',
    'GM camera',
    'TV camera',
    'Preview the display',
    'Set the scale',
    'Focus mode',
    'Seat cards',
    'Token wheel',
    'Conditions',
    'Trace the printed grid',
    'Crawling by torchlight',
    'Choose a miniature',
    'Place the pieces',
  ]) {
    await p.locator('[data-expand="' + label + '"]').click()
    assert.equal(await p.locator('#imageTitle').textContent(), label)
    assert.ok(
      await p.locator('#full').evaluate(async im => {
        await im.decode()
        return im.naturalWidth >= 1024
      }),
    )
    await p.locator('#back').click()
  }
  await p.locator('a[href="#adventure"]').first().click()
  await p.screenshot({ path: resolve(folder, 'guide-body.png') })
  const ready = p.waitForEvent('download')
  await p.locator('a[download$=".json"]').click()
  const download = await ready
  const file = await readFile(await download.path())
  assert.ok(file.equals(await readFile('examples/The-Dawn-Thief.adventure.json')))
  assert.ok((await p.locator('body').innerText()).includes('Total range'))
  const guideText = await p.locator('body').innerText()
  for (const control of [
    'Press /',
    'Pin to Turns',
    'New messages',
    'Shift + F10',
    'Shift + N',
    'Block dragging on TV',
    'TV setup',
    'Seat cards',
    'Minis',
    'View → Preview player sight',
    'Group map tools',
    'Lights → Vision',
    'Sight range',
    'Global illumination',
    'Locked',
    'Secret',
    'Lights → Place',
    'Defaults → Cone',
    'freeze all token movement',
    'Align printed grid',
    'Lock table',
    'Track miniatures',
    'Reposition miniatures',
    'Follow play',
    'Arrange on TV',
    'Edit handouts',
  ])
    assert.ok(guideText.includes(control))
  assert.ok(!guideText.includes('Shift + Space'))
  for (const [name, count] of [
    ['Workshop', 8],
    ['Handouts', 6],
    ['Expedition', 13],
  ]) {
    html = await readFile('release/' + name + '-Guide.html')
    await p.goto('http://127.0.0.1:37832/' + name + '-Guide.html')
    const steps = p.locator('nav button')
    assert.equal(await steps.count(), count)
    for (const step of await steps.all()) {
      await step.click()
      const views = p.locator('figure .tabs button')
      if (name !== 'Handouts') assert.ok((await views.count()) >= 2)
      const checkImages = () =>
        p.locator('figure img').evaluateAll(async images => {
          await Promise.all(images.map(im => im.decode()))
          return images.filter(im => im.naturalWidth && im.alt).length
        })
      if (name === 'Handouts') assert.equal(await checkImages(), 2)
      for (const view of await views.all()) {
        await view.click()
        assert.equal(await checkImages(), 1)
      }
    }
    if (name === 'Expedition') {
      for (const file of ['Wayfarer.calendar.json', 'Rainmoot-Crossing.adventure.json']) {
        const event = p.waitForEvent('download')
        await p.locator('a[download="' + file + '"]').click()
        const saved = await event
        assert.equal(saved.suggestedFilename(), file)
        assert.ok((await readFile(await saved.path())).equals(await readFile('examples/' + file)))
      }
      await steps.nth(3).click()
      await p.locator('figure .tabs button').nth(1).click()
      await p.locator('#enlarge').click()
      await p.locator('#zoom[open]').waitFor()
      const before = await p.locator('#large').getAttribute('alt')
      await p.keyboard.press('ArrowRight')
      assert.notEqual(before, await p.locator('#large').getAttribute('alt'))
      await p.keyboard.press('Escape')
      for (const width of [1440, 1024, 768, 390, 320]) {
        await p.setViewportSize({ width, height: 860 })
        await p.evaluate(() => document.fonts.ready)
        for (const step of await steps.all()) {
          await step.click()
          assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
        }
        if (width === 1440 || width === 320)
          await p.screenshot({ path: resolve(folder, 'rainmoot-guide-' + width + '.png'), fullPage: true })
        await steps.nth(3).click()
        await p.locator('figure .tabs button').nth(1).click()
        await p.locator('#screen').evaluate(im => im.decode())
        await p.screenshot({ path: resolve(folder, 'expedition-guide-' + width + '.png'), fullPage: true })
      }
    }
    if (name === 'Workshop') {
      const saved = p.waitForEvent('download')
      await p.locator('a[download]').click()
      const copy = await readFile(await (await saved).path())
      assert.ok(copy.equals(await readFile('examples/The-Lantern-Key.adventure.json')))
    }
    console.log(name, count, 'walkthrough steps verified')
  }
  assert.deepEqual(errs, [])
  console.log(
    'Guide OK, all 16 lighting views, tokens, player camera, hidden object comparisons, zoom, chapter list, table, offline fonts and backup download verified',
  )
} finally {
  await b.close()
}
