import { build, transform } from 'esbuild'
import { mkdir, readFile, writeFile, copyFile, cp, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
process.chdir(resolve(dirname(fileURLToPath(import.meta.url)), '..'))
await mkdir('dist', { recursive: true })
await cp('public', 'dist', { recursive: true })
const read = p => readFile(p, 'utf8')
let licenses =
  'Adventure Frame · Third-party notices\n\n' +
  (await read('docs/RULES.md')).split('## Sources and attribution\n\n')[1]
for (const font of ['inter', 'crimson-pro', 'cinzel']) {
  const mod = 'node_modules/@fontsource-variable/' + font
  await mkdir('dist/fonts', { recursive: true })
  await copyFile(mod + '/files/' + font + '-latin-wght-normal.woff2', 'dist/fonts/' + font + '.woff2')
  licenses += '\n' + font + '\n' + (await read(mod + '/LICENSE'))
}
for (const mod of ['preact', 'lucide-preact', 'uqr'])
  licenses += '\n' + mod + '\n' + (await read('node_modules/' + mod + '/LICENSE'))
await writeFile('dist/notices.txt', licenses)
const files = await readdir('src')
let css = ''
const last = ['responsive.css', 'workspace.css', 'desk.css', 'desk-map.css']
const base = files.filter(f => f.endsWith('.css') && f !== 'theme.css' && !last.includes(f))
for (const sheet of ['theme.css', ...base, ...last]) {
  css += (await read('src/' + sheet)) + '\n'
}
css = (await transform(css, { loader: 'css', minify: true, target: 'es2022' })).code
const pkg = await build({
  entryPoints: ['src/main.tsx'],
  write: false,
  bundle: true,
  format: 'iife',
  target: 'es2022',
  jsx: 'automatic',
  jsxImportSource: 'preact',
  minify: true,
  legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
})
const js = pkg.outputFiles[0].text
const html = await read('index.html')
const cssSize = Buffer.byteLength(css)
await writeFile('dist/app.css', css)
await writeFile('dist/app.js', js)
await writeFile('dist/index.html', html)
const assets = ['index.html', 'app.css', 'app.js', 'notices.txt']
const packed = {}
const hash = createHash('sha256')
const adventure = 'The-Dawn-Thief.adventure.json'
const template = await read('examples/' + adventure)
await writeFile('dist/' + adventure, template)
assets.push(adventure)
hash.update(template)
packed[adventure] = 'data:application/json;base64,' + Buffer.from(template).toString('base64')
for (const dir of ['art', 'audio', 'fonts']) {
  for (const file of (await readdir('dist/' + dir)).sort()) {
    const name = dir + '/' + file
    const bytes = await readFile('dist/' + name)
    hash.update(bytes)
    assets.push(name)
    const mime = {
      webp: 'image/webp',
      svg: 'image/svg+xml',
      png: 'image/png',
      mp3: 'audio/mpeg',
      woff2: 'font/woff2',
    }[file.split('.').at(-1)]
    packed[name] = 'data:' + mime + ';base64,' + bytes.toString('base64')
  }
}
if ((await readdir('public')).includes('manifest.webmanifest')) assets.push('manifest.webmanifest')
const sw = await read('scripts/sw.js')
const tag = hash
  .update(js + css + html + sw + licenses + (await read('dist/manifest.webmanifest')))
  .digest('hex')
  .slice(0, 14)
await writeFile('dist/sw.js', sw.replace('__TAG__', tag).replace('__ASSETS__', JSON.stringify(assets)))
if (process.argv.includes('--portable')) {
  await mkdir('release', { recursive: true })
  css = css.replace(
    /url\((?:["']?)(?:\.\/)?(fonts\/[^"')]+)["']?\)/g,
    (_, path) => 'url(' + packed[path] + ')',
  )
  for (const k in packed) if (k.startsWith('fonts/')) delete packed[k]
  packed['notices.txt'] = 'data:text/plain;charset=utf-8;base64,' + Buffer.from(licenses).toString('base64')
  const page = html
    .replace(/<link rel="(?:manifest|icon)"[^>]+>/g, '')
    .replace('<link rel="stylesheet" href="./app.css">', () => '<style>' + css + '</style>')
    .replace('<script defer src="./app.js"></script>', '')
    .replace(
      '</body>',
      () =>
        '<script>window.__files=' +
        JSON.stringify(packed) +
        ';<\/script><script>' +
        js.replace(/<\/script/gi, '<\\/script') +
        '<\/script></body>',
    )
  await writeFile('release/Adventure Frame.html', page)
}
console.log(
  'Built ' +
    tag +
    ' · ' +
    Math.round(Buffer.byteLength(js) / 1024) +
    ' KiB JS · ' +
    Math.round(cssSize / 1024) +
    ' KiB CSS · ' +
    assets.length +
    ' offline assets',
)
