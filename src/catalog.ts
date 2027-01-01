import {
  gallery,
  sceneCover,
  maps,
  portraits,
  tracks,
  uid,
  type Campaign,
  type FileLabel,
  type Folder,
  type Media,
} from './model'
import { parseSheet, readData, readMedia } from './storage'

export const kinds = [
  'Artwork',
  'Maps',
  'Handouts',
  'Sheets',
  'Portraits',
  'Scenes',
  'Music',
  'Effects',
  'Documents',
] as const
export type Kind = (typeof kinds)[number]
export type LibraryItem = {
  key: string
  id: string
  kind: Kind
  name: string
  image?: string
  description?: string
  built?: boolean
}
export const nameFor = (name: string) =>
  (name.replace(/[^\p{L}\p{N} _.()-]/gu, '').trim() || 'Adventure Frame').slice(0, 100)
export const labels = (c: Campaign, key: string) => c.catalog?.[key] || {}
export function label(c: Campaign, key: string, info: FileLabel) {
  c.catalog ??= {}
  const entry = { ...c.catalog[key], ...info }
  if (!entry.folder && !entry.star && !entry.tags?.length) delete c.catalog[key]
  else c.catalog[key] = entry
}
export function folderPath(folders: Folder[], id: string) {
  const path: Folder[] = []
  const visited = new Set<string>()
  while (id && !visited.has(id)) {
    visited.add(id)
    const f = folders.find(f => f.id === id)
    if (!f) break
    path.unshift(f)
    id = f.parent
  }
  return path
}
export function fileFolder(c: Campaign, id: string) {
  return folderPath(c.folders || [], id)
    .map(f => f.name)
    .join(' / ')
}
export function saveFolder(c: Campaign, id: string, name: string, parent: string) {
  const folders = (c.folders ??= [])
  const current = folders.find(f => f.id === id)
  if (id && !current) throw Error('That folder no longer exists.')
  if (!name.trim() || name.length > 80) throw Error('Give your folder a short name.')
  if (parent && !folders.some(f => f.id === parent)) throw Error('Choose another parent folder.')
  if (id && folderPath(folders, parent).some(f => f.id === id))
    throw Error('A folder cannot contain itself.')
  if (
    folders.some(
      f => f.id !== id && f.parent === parent && f.name.toLowerCase() === name.trim().toLowerCase(),
    )
  )
    throw Error('A folder with this name is already here.')
  if (!current && folders.length >= 400) throw Error('This campaign has reached 400 folders.')
  const folder = { id: id || uid(), name: name.trim(), parent }
  if (current) Object.assign(current, folder)
  else folders.push(folder)
  return folder.id
}
export function removeFolder(c: Campaign, id: string) {
  const list = c.folders || []
  const folder = list.find(f => f.id === id)
  if (!folder) return ''
  for (const child of list) if (child.parent === id) child.parent = folder.parent
  for (const [key, info] of Object.entries(c.catalog || {}))
    if (info.folder === id) label(c, key, { folder: folder.parent })
  c.folders = list.filter(f => f.id !== id)
  return folder.parent
}

export function items(c: Campaign): LibraryItem[] {
  const data: LibraryItem[] = []
  const usedAsMap = new Set(c.scenes.map(s => s.board.image))
  const faces = new Set([c.avatar, ...c.actors.map(a => a.portrait)])
  for (const f of Object.values(c.files))
    data.push({
      key: 'media:' + f.id,
      id: f.id,
      name: f.name,
      kind: f.pdf
        ? 'Documents'
        : f.audio
          ? f.pad
            ? 'Effects'
            : 'Music'
          : usedAsMap.has(f.id)
            ? 'Maps'
            : faces.has(f.id)
              ? 'Portraits'
              : 'Artwork',
      image: f.audio || f.pdf ? undefined : f.id,
    })
  for (const n of c.notes)
    data.push({
      key: 'note:' + n.id,
      id: n.id,
      name: n.title,
      kind: 'Handouts',
      image: n.image,
      description: n.body,
    })
  for (const a of c.actors)
    data.push({
      key: 'sheet:' + a.id,
      id: a.id,
      name: a.name,
      kind: 'Sheets',
      image: a.portrait,
      description: a.title + ' · ' + a.kind + ' · Level ' + a.level,
    })
  for (const s of c.scenes)
    data.push({
      key: 'scene:' + s.id,
      id: s.id,
      name: s.name,
      kind: 'Scenes',
      image: sceneCover(s.art),
      description: s.note,
    })
  for (const [name, id] of gallery)
    data.push({ key: 'art:' + id, id, name, kind: 'Artwork', image: id, built: true })
  for (const [name, id] of maps)
    if (id && id !== 'paper')
      data.push({ key: 'map:' + id, id, name, kind: 'Maps', image: id, built: true })
  portraits.forEach((id, i) =>
    data.push({
      key: 'portrait:' + id,
      id,
      name: 'Portrait ' + (i + 1),
      kind: 'Portraits',
      image: id,
      built: true,
    }),
  )
  for (const t of tracks)
    data.push({
      key: 'music:' + t.src,
      id: t.src,
      name: t.title,
      kind: 'Music',
      image: t.cover,
      description: t.category,
      built: true,
    })
  return data
}
export function references(c: Campaign, id: string) {
  const used: string[] = []
  if (c.avatar === id) used.push('GM profile')
  if (c.display.image === id || c.display.handouts?.others.some(item => item.image === id))
    used.push('Player display')
  if (c.mixer.track === id) used.push('Music player')
  for (const a of c.actors) if (a.portrait === id) used.push(a.name)
  for (const n of c.notes) if (n.image === id) used.push(n.title)
  for (const s of c.scenes)
    if (
      s.art === id ||
      s.board.image === id ||
      s.board.assets?.some(a => a.src === id) ||
      s.cue?.track === id
    )
      used.push(s.name)
  return used
}
export function removeMedia(c: Campaign, id: string) {
  if (!c.files[id] || references(c, id).length) return false
  delete c.files[id]
  if (c.catalog) delete c.catalog['media:' + id]
  return true
}
function storeAsset(c: Campaign, f: Media, folder: string) {
  const duplicate = Object.values(c.files).find(old => !!old.pad === !!f.pad && old.src === f.src)
  if (duplicate) return duplicate.id
  c.files[f.id] = f
  if (folder) label(c, 'media:' + f.id, { folder })
  return f.id
}
export async function importAsset(c: Campaign, file: File, folder: string) {
  const name = (file.name.replace(/\.[^.]+$/, '') || 'Untitled').slice(0, 90)
  if (/\.json$/i.test(file.name)) {
    if (c.actors.length >= 600) throw Error('This campaign already has 600 characters.')
    if (file.size > 8 * 1024 ** 2) throw Error('Choose a sheet smaller than 8 MB.')
    const { sheet, portrait } = parseSheet(await file.text())
    if (portrait) sheet.portrait = storeAsset(c, portrait, folder)
    c.actors.push(sheet)
    label(c, 'sheet:' + sheet.id, { folder })
    return 'sheet:' + sheet.id
  }
  if (/\.(txt|md)$/i.test(file.name)) {
    if (c.notes.length >= 500) throw Error('This campaign already has 500 notes.')
    if (file.size > 200000) throw Error('Use a note shorter than 50,000 characters.')
    const body = await file.text()
    if (body.length > 50000) throw Error('Use a note shorter than 50,000 characters.')
    const id = uid()
    c.notes.unshift({ id, title: name, body, image: '' })
    label(c, 'note:' + id, { folder })
    return 'note:' + id
  }
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    if (file.size > 12 * 1024 ** 2) throw Error('Choose a PDF under 12 MB.')
    if ((await file.slice(0, 5).text()) !== '%PDF-') throw Error('Choose a PDF document.')
    const src = await readData(file.slice(0, file.size, 'application/pdf'))
    return (
      'media:' +
      storeAsset(c, { id: uid(), name, src, pdf: true, audio: false, duration: 0, aspect: 1 }, folder)
    )
  }
  return 'media:' + storeAsset(c, await readMedia(file), folder)
}
