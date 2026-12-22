import { clamp, type TableSettings, type Zone, type Board, type Point, type DisplaySettings } from './model'

export type ScreenReport = {
  width: number
  height: number
  viewportWidth: number
  viewportHeight: number
  full: boolean
  boardWidth?: number
  boardHeight?: number
  guidePx: number
}

export const tableDefaults = (): TableSettings => ({
  actualSize: false,
  diagonal: 55,
  cellMM: 25.4,
  areas: false,
  reserve: false,
  zones: [],
  cardScale: 100,
  ribbon: true,
})

// The full panel is the physical reference, independent of the size of the
// map, browser chrome, initiative strip and unused margins. Fullscreen uses
// viewport CSS pixels, which also compensates for non-default browser zoom.
export function pixelsPerInch(display: ScreenReport, diagonal: number) {
  return Math.hypot(display.width, display.height) / diagonal
}
export function physicalCell(table: TableSettings, display: ScreenReport) {
  return table.actualSize ? (pixelsPerInch(display, table.diagonal) * table.cellMM) / 25.4 : 0
}
export function calibratedDiagonal(display: ScreenReport, measuredMM: number) {
  return display.guidePx > 0 && measuredMM > 0
    ? (Math.hypot(display.width, display.height) * measuredMM) / (25.4 * display.guidePx)
    : NaN
}
export type Seating = 'Around' | 'Across' | 'One side'
export function seats(ids: string[], layout: Seating): Zone[] {
  const people = ids.slice(0, 16)
  const n = people.length
  const groups: Zone['angle'][] =
    layout === 'One side' || n === 1 ? [0] : layout === 'Across' || n < 3 ? [0, 180] : [0, 180, 90, 270]
  // Longer edges can fit roughly twice as many seats as short edges.
  const counts = [0, 0, 0, 0]
  for (let i = 0; i < n; i++) {
    const edge = groups.length < 4 ? i % groups.length : [0, 1, 2, 3, 0, 1][i % 6]
    counts[edge]++
  }
  let i = 0
  const out: Zone[] = []
  for (const edge of [0, 2, 1, 3]) {
    const count = counts[edge]
    for (let j = 0; j < count; j++) {
      const v = (j + 0.5) / count
      const angle = groups[edge]
      const p =
        angle === 0
          ? { x: v, y: 0.933 }
          : angle === 180
            ? { x: 1 - v, y: 0.067 }
            : angle === 90
              ? { x: 0.045, y: v }
              : { x: 0.955, y: 1 - v }
      out.push({ id: people[i++], angle, ...p })
    }
  }
  return out
}
export function rotateZone(z: Zone, delta = 90) {
  return { ...z, angle: ((z.angle + delta + 360) % 360) as Zone['angle'] }
}
// Keep the whole card within the display even at its corners.
export function zoneStyle(z: Zone, width: number, height: number) {
  const vertical = z.angle % 180 !== 0
  const x = (vertical ? height : width) / 2 + 4,
    y = (vertical ? width : height) / 2 + 4
  return {
    left: 'clamp(' + x + 'px,' + clamp(z.x, 0, 1) * 100 + '%, calc(100% - ' + x + 'px))',
    top: 'clamp(' + y + 'px,' + clamp(z.y, 0, 1) * 100 + '%, calc(100% - ' + y + 'px))',
    width: width + 'px',
    height: height + 'px',
    transform: 'translate(-50%,-50%) rotate(' + z.angle + 'deg)',
  }
}

export function edgeZone(z: Zone): Zone {
  const delta = z.angle === 0 ? { y: 1 } : z.angle === 180 ? { y: 0 } : z.angle === 90 ? { x: 0 } : { x: 1 }
  return { ...z, ...delta }
}
export function occupiedEdges(t: TableSettings) {
  const sides = new Set(t.areas && t.reserve ? t.zones.map(z => z.angle) : [])
  return { top: sides.has(180), right: sides.has(270), bottom: sides.has(0), left: sides.has(90) }
}

// Camera coordinates are fractions of the map, independent of either screen's
// resolution, grid calibration and local browser zoom.
export function viewportOnMap(
  b: Board,
  d: DisplaySettings,
  monitor: ScreenReport | null,
  center: Point = { x: 0.5, y: 0.5 },
) {
  const width = monitor?.boardWidth || 0,
    height = monitor?.boardHeight || 0
  const actual = monitor && d.table?.actualSize ? b.columns * physicalCell(d.table, monitor) : 0
  const mapWidth = actual || (Math.min(width, height * b.aspect) * d.zoom) / 100
  const w = mapWidth ? width / mapWidth : 0,
    h = mapWidth ? (height * b.aspect) / mapWidth : 0
  const sign = d.rotate ? -1 : 1
  return { w, h, x: center.x - (d.offset.x / 100) * sign * w, y: center.y - (d.offset.y / 100) * sign * h }
}
export function dragCenter(
  start: Point,
  dx: number,
  dy: number,
  width: number,
  height: number,
  rotated = false,
): Point {
  const direction = rotated ? -1 : 1
  return {
    x: clamp(start.x - (direction * dx) / Math.max(1, width), 0, 1),
    y: clamp(start.y - (direction * dy) / Math.max(1, height), 0, 1),
  }
}
