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
}
