// Layouts exercise existing map, sight and turn tests. They have no campaign
// header or story content and cannot be imported by the application.
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../src/model.ts', import.meta.url))],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
})
const { newCampaign } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64')
)

function layout(key, name) {
  const fields = JSON.parse(readFileSync(new URL('./fixtures/' + key + '.json', import.meta.url)))
  return Object.assign(newCampaign(name), fields)
}
export const testTable = (name = 'Table fixture') => layout('table', name)
export const travelTable = () => layout('travel', 'Travel fixture')
export const visionTable = () => layout('vision', 'Lighting workshop')

export async function importLayout(page, make = testTable) {
  const campaign = make()
  await page.getByLabel('Import campaign file', { exact: true }).setInputFiles({
    name: 'fixture.adventure.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(campaign)),
  })
  await page.locator('.campaign').filter({ hasText: campaign.name }).waitFor({ state: 'attached' })
}
