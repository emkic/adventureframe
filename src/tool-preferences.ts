import { refresh } from './state'

// Table arrangement belongs to this browser. Neither campaign saves nor
// the public TV / player snapshots include these preferences.
function preference(key: string, initial: boolean) {
  try {
    const saved = localStorage.getItem(key)
    if (saved !== null) return saved === 'on'
  } catch {
    /* Use the session default. */
  }
  return initial
}
function remember(key: string, value: boolean) {
  try {
    localStorage.setItem(key, value ? 'on' : 'off')
  } catch {
    /* Keep the in-memory preference. */
  }
  refresh()
}

const groups = 'af-group-map-tools',
  audio = 'af-pin-audio'
export let groupedTools = preference(groups, true)
export let pinnedAudio = preference(audio, false)
export function groupTools(value: boolean) {
  groupedTools = value
  remember(groups, value)
}
export function pinAudio(value: boolean) {
  pinnedAudio = value
  remember(audio, value)
}
