import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

// Record the same player session the browser tests exercise. A release job
// can reuse the captures made by verify by passing --captured.
const folder = resolve(process.env.SCREENSHOTS || 'release/guide-images')
if (!process.argv.includes('--captured')) {
  execFileSync(
    process.execPath,
    [
      '--test',
      '--test-name-pattern=clean start •|campsite •|desk •|expedition •|overland •|grouped tools|offline wall building|fixed map lights|token vision limits|multiple handouts|display overview|a seating preview|focus keeps|Lighting workshop hybrid handoff|map props can be placed|the GM radial token HUD|Shift-click and pan player view|imported grid traces|miniature seats|hard table lock|offline Digital Table',
      'tests/browser.mjs',
    ],
    {
      stdio: 'inherit',
      env: { ...process.env, SCREENSHOTS: folder },
    },
  )
}
// Include the same reference print used for the alignment walkthrough.
writeFileSync('release/Greywater-Vale.png', readFileSync(resolve(folder, 'Greywater-Vale.png')))
const text = p => readFileSync(p, 'utf8')
const data = (p, type = 'image/png') => 'data:' + type + ';base64,' + readFileSync(p).toString('base64')
const comparison = p => data(resolve(folder, 'demo-' + p + '.jpg'), 'image/jpeg')
const pictures = Object.fromEntries(
  ['gm', 'tv', 'liv', 'runa'].map(k => [
    k,
    ['closed', 'open', 'closed-dark', 'open-dark'].map(s => comparison(k + '-' + s)),
  ]),
)
const md = text('docs/GUIDE.md')
const sections = md.split(/^## /m).slice(1)
const escape = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const fmt = s =>
  escape(s)
    .replace(/\x60([^\x60]+)\x60/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
const ids = ['table', 'adventure', 'vault', 'map', 'light', 'sight', 'scene', 'tv', 'turns', 'files']
assert.equal(sections.length, ids.length)
let contents = '',
  html = ''
for (const [index, source] of sections.entries()) {
  const [name, ...paragraphs] = source.trim().split('\n\n')
  const id = ids[index]
  contents +=
    '<a href="#' + id + '"><span>' + String(index + 1).padStart(2, '0') + '</span>' + fmt(name) + '</a>\n'
  html += '<section id="' + id + '"><h2>' + fmt(name) + '</h2>'
  for (const p of paragraphs) {
    if (p.startsWith('|')) {
      const lines = p.split('\n')
      html += '<table>'
      for (const [n, line] of lines.entries()) {
        if (n === 1) continue
        const cell = n === 0 ? 'th' : 'td'
        html +=
          '<tr>' +
          line
            .slice(1, -1)
            .split('|')
            .map(x => '<' + cell + '>' + fmt(x.trim()) + '</' + cell + '>')
            .join('') +
          '</tr>'
      }
      html += '</table>'
    } else if (/^(?:\d+\.|-) /.test(p)) {
      const tag = p.startsWith('-') ? 'ul' : 'ol'
      html +=
        '<' +
        tag +
        '>' +
        p
          .split('\n')
          .map(l => '<li>' + fmt(l.replace(/^(?:\d+\.|-) /, '')) + '</li>')
          .join('') +
        '</' +
        tag +
        '>'
    } else html += '<p>' + fmt(p) + '</p>'
  }
  const pair = {
    adventure: [
      [
        'first-table',
        'Start screen',
        'Create a campaign or import a local file. No game is saved until you choose.',
      ],
      ['first-blank', 'Blank campaign', 'Select Untitled scene to add a name, backdrop and battle map.'],
      [
        'first-import',
        'Imported scene',
        'The optional Briar Bridge file opens as a separate campaign. Read Scene notes privately.',
      ],
      ['first-bridge', 'Battle map', 'Two heroes and a wolf are ready for the short encounter.'],
    ],
    table: [
      ['desk-scene', 'GM table', 'Turns stays beside the scene. Click an initiative number to change it.'],
      [
        'desk-walls',
        'Building on the map',
        'Choose Walls at the left edge. Journal stays open on the right while you work.',
      ],
      [
        'desk-search',
        'Find a tool',
        'Search for hexes. Choose the result that takes you straight to grid alignment.',
      ],
      [
        'desk-player',
        'Online player',
        'Move and measure on the left. Check whispers, rolls and the chat audience on the right.',
      ],
    ],
    map: [
      [
        'grouped-tools',
        'Grouped tools',
        'The Tokens list opens next to the toolbar. Pan and Ruler stay above the categories.',
      ],
      [
        'build-walls',
        'Build walls',
        'The room hides the goblin. Both Locked and Secret are on for the new door. Done hides these construction lines.',
      ],
      [
        'secret-door',
        'Door settings',
        'Turn off Secret door to reveal the doorway. The lock can stay in place until someone opens it.',
      ],
      [
        'game-props',
        'GM view',
        'The GM sees a faded chest on the left and the goblin scout on the bridge. Both have a crossed eye.',
      ],
      [
        'game-props-tv',
        'Player display',
        'The goblin and the left chest are hidden. The barrels, table, campfire, tree and right chest are still visible.',
      ],
      [
        'trace-in-progress',
        'Trace the printed grid',
        'The highlighted block spans three printed squares in each direction. The brown border stays on the map.',
      ],
    ],
    light: [
      [
        'map-lights',
        'Light the map',
        'The GM places a blue radial light and a red cone. Move a bulb by dragging it or click to edit it.',
      ],
      [
        'lights-tv',
        'Light on the TV',
        'The same lights reach the locked table. The bulb markers stay with the GM. The empty grid is ready for miniatures.',
      ],
      [
        'light-editor',
        'Adjust a light',
        'Change brightness, color and the bright and total radii. Select Cone for a directional beam.',
      ],
      [
        'token-vision',
        'Token vision',
        'Lyra can see lit ground within 10 feet. Her darkvision reaches 5 feet without a light source.',
      ],
    ],
    turns: [
      [
        'token-wheel',
        'Token wheel',
        'Right-click Lyra to change HP, light a torch, hide her token or manage conditions.',
      ],
      [
        'token-conditions',
        'Conditions',
        'Prone and Stunned are selected. The GM has also added a custom condition called Fey mark.',
      ],
      [
        'digital-crawl',
        'Crawling by torchlight',
        'Liv’s seat shows her countdown and condition. Tor is up next. The physical pieces go on the lit map.',
      ],
    ],
    tv: [
      [
        'ui-overview',
        'Preview the display',
        'Check the shared view before opening the TV. Hidden characters and GM notes stay private.',
      ],
      [
        'ui-setup',
        'Set the scale',
        'Match the diagonal to your TV. For one-inch squares, measure 76.2 mm across the three squares.',
      ],
      [
        'ui-cards',
        'Seat cards',
        'Try a layout before showing the cards. If your group uses paper sheets, you can skip this.',
      ],
      [
        'ui-focus',
        'Focus mode',
        'Press F to tuck away the side panels. Advance the turn above the map or use N.',
      ],
      [
        'handout-layout',
        'Arrange handouts',
        'Choose art and a journal entry. Drag the corner to resize either one in the private preview.',
      ],
      [
        'handout-tv',
        'Clues on the TV',
        'The group sees both clues. End handouts brings back the locked map.',
      ],
      [
        'player-camera',
        'GM camera',
        'The gold frame marks the part of the map visible on the TV. Movement is paused while the GM pans.',
      ],
      [
        'player-camera-tv',
        'TV camera',
        'The players see the bridge at their display scale. The GM’s frame and controls stay private.',
      ],
      [
        'seating-plan',
        'Choose a miniature',
        'Select Theron on the left or press 2 on the GM keyboard. Tap his destination on the map.',
      ],
      [
        'replace-minis',
        'Place the pieces',
        'After the move, each visible piece returns to the same number in the new view. Keep the map locked.',
      ],
    ],
  }[id]
  if (pair) {
    html +=
      '<div class="compare">' +
      pair
        .map(
          ([file, title, caption]) =>
            '<button data-expand="' +
            title +
            '"><img loading="lazy" alt="' +
            caption +
            '" src="' +
            data(resolve(folder, file + '.jpg'), 'image/jpeg') +
            '"><strong>' +
            title +
            ' ↗</strong><span>' +
            caption +
            '</span></button>',
        )
        .join('') +
      '</div>'
  }
  html += '</section>\n'
}
const values = {
  sigil: data('public/art/sigil.svg', 'image/svg+xml'),
  inter: data('dist/fonts/inter.woff2', 'font/woff2'),
  crimson: data('dist/fonts/crimson-pro.woff2', 'font/woff2'),
  cinzel: data('dist/fonts/cinzel.woff2', 'font/woff2'),
  contents,
  sections: html,
  licenses: data('dist/notices.txt', 'text/plain;charset=utf-8'),
  shots: JSON.stringify(pictures),
  js: text('scripts/guide/viewer.js'),
}
const full = text('scripts/guide/index.html').replace(/@@(\w+)@@/g, (_, key) => values[key])
assert.ok(!full.includes('@@'))
writeFileSync('release/Adventure-Frame-Guide.html', full, { mode: 0o644 })
console.log('Wrote illustrated guide in English', full.length)

// Reuse the side-by-side viewer and keep screenshots out of the application.
// Each walkthrough embeds only the photos its chapters actually reference.
for (const name of ['Workshop', 'Handouts', 'Expedition']) {
  const dir = 'scripts/guide/' + name.toLowerCase()
  const expedition = name === 'Expedition'
  const steps = JSON.parse(text(dir + '/steps.json'))
  const pictures = {}
  if (name !== 'Handouts') {
    for (const step of steps)
      for (const [key] of step[4]) {
        if (!Object.hasOwn(pictures, key))
          pictures[key] = data(
            expedition ? resolve(folder, 'expedition-' + key + '.jpg') : dir + '/' + key + '.jpg',
            'image/jpeg',
          )
      }
  }
  const parts = {
    icon: data('public/art/icon-192.png'),
    inter: values.inter,
    cinzel: values.cinzel,
    crimson: values.crimson,
    title: expedition ? 'Travel and camp' : 'Map workshop',
    edition: expedition
      ? '1.5 Preview 6 &nbsp; / &nbsp; Travel and camp'
      : 'Digital Table &nbsp; / &nbsp; Workshop',
    resource: expedition
      ? '<a href="' +
        data('examples/Wayfarer.calendar.json', 'application/json') +
        '" download="Wayfarer.calendar.json" aria-label="Save calendar"><span>Save</span> calendar</a>'
      : '',
    steps: JSON.stringify(steps).replace(/<(?=\/script)/gi, '\\u003c'),
    pictures: JSON.stringify(pictures),
  }
  const page = text(expedition ? 'scripts/guide/workshop/index.html' : dir + '/index.html')
    .trimEnd()
    .replace(/@@photo_([a-z0-9-]+)@@/g, (_, key) => data(dir + '/' + key + '.jpg', 'image/jpeg'))
    .replace(/@@(\w+)@@/g, (tag, key) => parts[key] ?? tag)
  assert.ok(!page.includes('@@'), 'Unresolved placeholder in ' + name)
  writeFileSync('release/' + name + '-Guide.html', page)
}
