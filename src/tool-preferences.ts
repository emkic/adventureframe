import { refresh } from './state'

// Tool arrangement belongs to this GM's browser, not the campaign or TV.
const key = 'af-group-map-tools'
export let groupedTools = true
try {
  groupedTools = localStorage.getItem(key) !== 'off'
} catch {
  /* Use the session default. */
}

export function groupTools(value: boolean) {
  groupedTools = value
  try {
    localStorage.setItem(key, value ? 'on' : 'off')
  } catch {
    /* Keep the in-memory preference. */
  }
  refresh()
}
