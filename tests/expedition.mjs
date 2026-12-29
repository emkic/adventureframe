import { test } from 'node:test'
import assert from 'node:assert/strict'

export default function expeditionTests({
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
    await press(gm, 'Travel')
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
    await action(gm, 'Done')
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
    await press(gm, 'Travel')
    await action(gm, 'Advance one day')
    await checkText(tv.locator('.scene-almanac'), '1 Long Sun, 147')
    await action(gm, 'Calendar')
    await clicks(gm, 'Show date to players')
    await action(gm, 'Save calendar')
    for (const p of [tv, player]) await p.locator('.scene-almanac').waitFor({ state: 'detached' })
    await action(gm, 'Done')
    await gm.reload()
    await press(gm, 'Travel')
    await checkText(dialog(gm), '1 Long Sun, 147')
  })
}
