import {
  gallery,
  makeActor,
  makeScene,
  maps,
  tracks,
  type Barrier,
  type Campaign,
  type Point,
} from './model'
import { setBurning, torchPreset } from './vision'

// Editable geometry traced against the original 1536 by 1024 Vault artwork.
// Coordinates are normalized on creation like lines drawn by the GM.
export function torchlitVault(c: Campaign) {
  const s = makeScene('The Ember Vault', gallery[4][1])
  const b = s.board
  b.image = maps[4][1]
  b.columns = 30
  s.mapFirst = true
  b.vision = 'dark'
  b.flicker = { enabled: true, intensity: 50, speed: 90 }
  b.grid = false
  // The illustrated passages are narrower than a snapped grid in a few places.
  b.snap = false
  b.walls = []
  const point = (x: number, y: number): Point => ({ x: x / 1536, y: y / 1024 })
  const path = (kind: Barrier['kind'], ...coords: number[]) => {
    for (let i = 2; i < coords.length; i += 2)
      b.walls!.push({ a: point(coords[i - 2], coords[i - 1]), b: point(coords[i], coords[i + 1]), kind })
  }
  // Hall, two stairways and the four stone pillars.
  path(
    'wall',
    714,
    146,
    714,
    217,
    580,
    217,
    550,
    257,
    488,
    257,
    488,
    557,
    488,
    715,
    555,
    715,
    577,
    760,
    714,
    775,
    714,
    850,
    365,
    850,
    365,
    620,
    348,
    620,
    242,
    620,
    174,
    620,
    174,
    557,
    488,
    557,
  )
  path(
    'wall',
    821,
    146,
    821,
    217,
    945,
    217,
    980,
    257,
    1032,
    257,
    1032,
    557,
    1032,
    715,
    995,
    715,
    962,
    761,
    821,
    775,
    821,
    850,
    1035,
    850,
    1050,
    780,
    1272,
    615,
    1272,
    557,
    1032,
    557,
  )
  path('door', 714, 775, 821, 775)
  path('door', 714, 146, 821, 146)
  for (const x of [636, 900])
    for (const y of [337, 624]) {
      const p: number[] = []
      for (let i = 0; i <= 8; i++) {
        const angle = ((i + 0.5) * Math.PI) / 4
        p.push(x + 34 * Math.sin(angle), y + 39 * Math.cos(angle))
      }
      path('wall', ...p)
    }
  // Gallery, treasure room, crypt, lower passage and barred cells.
  path('wall', 442, 183, 442, 66, 1088, 66, 1088, 218, 1173, 219)
  path('wall', 488, 257, 511, 260, 511, 181, 545, 146, 714, 146)
  path('wall', 821, 146, 983, 146, 1013, 173, 1013, 257, 1032, 257)
  path(
    'wall',
    1173,
    219,
    1173,
    68,
    1228,
    22,
    1461,
    22,
    1506,
    73,
    1506,
    331,
    1472,
    365,
    1201,
    365,
    1173,
    317,
    1151,
    317,
    1151,
    467,
    1361,
    467,
    1361,
    590,
    1423,
    538,
    1527,
    672,
    1484,
    846,
    1333,
    976,
    1041,
    949,
    184,
    949,
    152,
    915,
    53,
    915,
    36,
    897,
    36,
    637,
    76,
    606,
    76,
    491,
    105,
    465,
    167,
    465,
    167,
    393,
    61,
    393,
    39,
    371,
    39,
    92,
    155,
    17,
    262,
    17,
    364,
    98,
    364,
    183,
    442,
    183,
  )
  path('door', 1173, 219, 1173, 317)
  path('wall', 364, 183, 364, 223)
  path('door', 364, 223, 364, 286)
  path('wall', 364, 286, 364, 368, 338, 393, 238, 393, 238, 465, 384, 465, 384, 286, 364, 286)
  path('window', 167, 393, 238, 393)
  path('wall', 174, 620, 174, 670, 174, 775, 174, 886, 73, 886, 73, 775, 73, 670, 76, 606)
  path('wall', 242, 620, 242, 670, 242, 805)
  path('wall', 348, 805, 348, 670, 348, 620)
  path('window', 73, 670, 174, 670)
  path('window', 73, 775, 174, 775)
  path('window', 242, 670, 348, 670)
  path('door', 242, 805, 348, 805)
  const heroes = c.actors.filter(a => !a.hidden && a.kind !== 'Enemy').slice(0, 4)
  if (!heroes.length && c.actors.length < 600) {
    const a = makeActor('Mara the Lamplighter')
    heroes.push(a)
    c.actors.push(a)
  }
  const spots = [
    [13.5, 9.5],
    [16.5, 10.5],
    [14.5, 12.5],
    [15.5, 16.5],
  ]
  b.tokens = heroes.map((a, i) => ({ id: a.id, x: spots[i][0] / 30, y: spots[i][1] / 20, size: 1 }))
  const scout = c.actors.find(a => !a.hidden && a.kind === 'Enemy')
  if (scout) b.tokens.push({ id: scout.id, x: 15.5 / 30, y: 2 / 20, size: 1 })
  if (heroes.length) {
    const flame = torchPreset('shadow', b.scale)
    setBurning(flame, true)
    b.tokens[0].flame = flame
  }
  if (heroes.length > 1) {
    const t = b.tokens[heroes.length - 1]
    t.flame = { lit: true, color: '#73caff', bright: 10, range: 25 }
  }
  s.note =
    'A flame trembles at the fault. Something is listening by the north stair. The treasury lies beyond the eastern gallery.\n\nUse the hand to open the brass doors. The bars let light into the crypt. Try moving your torchbearer around the pillars.'
  s.cue = { track: tracks[2].src, loops: { Cavern: 0.45, Fire: 0.28 }, repeat: true }
  return s
}
