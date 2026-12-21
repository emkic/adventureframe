'use strict'
const pictures = JSON.parse(document.getElementById('screens').textContent)
const descriptions = {
  gm: [
    'The GM can see both light sources and Krik in the north. The closed door keeps the amber torchlight and blue nightglass apart.',
    'Light spills through the open door. All four heroes can see each other. The northern door still conceals Krik.',
    'Only Runa’s nightglass is lit. The GM can still move any token or open a door.',
    'The nightglass lights the lower hall. Liv and Tor stand beyond its reach.',
  ],
  tv: [
    'The TV combines party sight. Both lights are visible even though the online players on opposite sides of the door see different rooms.',
    'The circles of light meet at the stairs. Shadows remain behind the columns.',
    'The group sees blue light south of the door. Heroes in the dark keep their own tokens so they can move.',
    'Bram is close enough for the nightglass to light him. Krik stays hidden behind the northern door.',
  ],
  liv: [
    'Liv, Tor and Bram stand in the torchlight. The door hides Runa. The amber clock shows how much time Liv’s torch has left.',
    'Liv can see Runa down the steps. Only a narrow part of the passage is in her line of sight.',
    'Liv can still move her own token, even in total darkness. Nobody else is visible.',
    'Liv stands in darkness but can see Bram and Runa in the blue light. Tor is outside its reach.',
  ],
  runa: [
    'Runa sees only her side of the door. Try opening it to find the others.',
    'Through the opening Runa sees all three companions in the torchlight. Walls and columns still hide parts of the hall.',
    'From this side of the closed door, Runa cannot tell that Liv’s torch went out.',
    'Runa sees Bram and the stairs in the glow of the nightglass. Liv and Tor are farther away in the darkness.',
  ],
}
let who = 'gm',
  openDoor = false,
  light = true
const el = id => document.getElementById(id)
const buttons = Array.from(document.querySelectorAll('[data-who]'))
function redraw() {
  const state = Number(openDoor) + (light ? 0 : 2)
  for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.who === who))
  const label = buttons.find(b => b.dataset.who === who).textContent
  el('door').setAttribute('aria-checked', String(openDoor))
  el('flame').setAttribute('aria-checked', String(light))
  el('door').lastElementChild.textContent = openDoor ? 'Open' : 'Closed'
  el('flame').lastElementChild.textContent = light ? 'Lit' : 'Out'
  el('shot').src = pictures[who][state]
  el('explain').textContent = descriptions[who][state]
  el('shot').dataset.title =
    label + ' · ' + (openDoor ? 'Open' : 'Closed') + ' door · Torch ' + (light ? 'lit' : 'out')
  el('shot').alt = el('shot').dataset.title + '. ' + el('explain').textContent
}
buttons.forEach(b =>
  b.addEventListener('click', () => {
    who = b.dataset.who
    redraw()
  }),
)
el('door').addEventListener('click', () => {
  openDoor = !openDoor
  redraw()
})
el('flame').addEventListener('click', () => {
  light = !light
  redraw()
})
function zoom(image, title) {
  el('imageTitle').textContent = title
  el('full').src = image.src
  el('full').alt = image.alt
  el('big').showModal()
}
el('view').addEventListener('click', () => zoom(el('shot'), el('shot').dataset.title))
document
  .querySelectorAll('[data-expand]')
  .forEach(b => b.addEventListener('click', () => zoom(b.querySelector('img'), b.dataset.expand)))
el('big').addEventListener('click', () => el('big').close())
redraw()
