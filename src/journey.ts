import type { HexTravel } from './hex'

// The first preview stored only a path. Its last stop is still the marker,
// and a multi-stop journey stays visible until its owner chooses Pin only.
export const recording = (h: HexTravel) => h.record ?? h.route.length > 1
export const partyHex = (h?: HexTravel) => h?.pin ?? h?.route.at(-1) ?? ''
export const maxStops = 2000

export function recordJourney(h: HexTravel, enable: boolean): HexTravel {
  if (recording(h) === enable) return h
  const pin = partyHex(h)
  if (!enable) return { ...h, record: false, pin }
  const append = !!pin && pin !== h.route.at(-1)
  if (append && h.route.length >= maxStops) return h
  const next = { ...h, record: true, route: append ? [...h.route, pin] : h.route }
  delete next.pin
  return next
}
export function clearJourney(h: HexTravel): HexTravel {
  return { ...h, record: false, route: [], pin: partyHex(h) }
}
export type StopEdit = { index: number; action: 'move' | 'insert' }
export function placeParty(h: HexTravel, key: string, edit?: StopEdit): HexTravel {
  if (!recording(h)) return key === partyHex(h) ? h : { ...h, pin: key }
  if (edit && (edit.index < 0 || edit.index >= h.route.length)) return h
  const route = h.route.slice()
  if (edit?.action === 'move') {
    if (route[edit.index] === key) return h
    route[edit.index] = key
  } else {
    const i = edit ? edit.index + 1 : route.length
    if (!key || route[i - 1] === key || route[i] === key || route.length >= maxStops) return h
    route.splice(i, 0, key)
  }
  return { ...h, record: true, route }
}
export function removeStop(h: HexTravel, index: number): HexTravel {
  if (!recording(h) || index < 0 || index >= h.route.length) return h
  const route = h.route.slice()
  route.splice(index, 1)
  return { ...h, record: true, route }
}
