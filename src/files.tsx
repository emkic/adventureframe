import { useState } from 'preact/hooks'
import {
  BookOpenText,
  Check,
  ChevronRight,
  Download,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Folders,
  Library,
  ListChecks,
  MapPlus,
  Monitor,
  Music,
  Pencil,
  Plus,
  Star,
  Trash2,
  Upload,
  UserRound,
  X,
} from 'lucide-preact'
import { Button, Field, FileBtn, IconBtn, Modal, Picker, readSelection } from './bits'
import {
  items,
  importAsset,
  labels,
  label,
  folderPath,
  fileFolder,
  kinds,
  nameFor,
  references,
  removeFolder,
  removeMedia,
  saveFolder,
  type LibraryItem,
} from './catalog'
import { selectTrack, triggerClip } from './audio'
import { beginAsset, fromLibrary } from './assets'
import { download, sheetBackup } from './storage'
import {
  back,
  change,
  clearHistory,
  close,
  confirm,
  failure,
  game,
  imageSrc,
  open,
  refresh,
  showHandout,
  toast,
  ui,
} from './state'
import { timeLabel, type Folder as FolderData } from './model'

function locations(title = 'Unfiled', except = ''): [string, string][] {
  const list = game.folders || []
  const options = list
    .filter(f => !except || !folderPath(list, f.id).some(p => p.id === except))
    .map(f => [f.id, fileFolder(game, f.id)] as [string, string])
  return [['', title], ...options.sort((a, b) => a[1].localeCompare(b[1]))]
}
function FolderForm({
  current,
  parent,
  done,
}: {
  current?: FolderData
  parent: string
  done: (folder: string) => void
}) {
  const [name, rename] = useState(current?.name || '')
  const [to, move] = useState(current?.parent ?? parent)
  function save() {
    try {
      const id = saveFolder(game, current?.id || '', name, to)
      done(id)
      change()
    } catch (e) {
      failure(e)
    }
  }
  return (
    <form
      class="folder-form"
      onSubmit={e => {
        e.preventDefault()
        save()
      }}
    >
      <Field label="Folder name" value={name} set={rename} max={80} focus required />
      <Picker label="Parent folder" value={to} items={locations('Library root', current?.id)} set={move} />
      <div class="wrap">
        {current && (
          <IconBtn
            label="Delete folder"
            class="red"
            icon={Trash2}
            onClick={() =>
              confirm(
                'Delete folder?',
                'Move its files and subfolders up one level. All contents will be kept.',
                'Delete folder',
                () => {
                  ui.libraryFolder = removeFolder(game, current.id)
                  change()
                },
              )
            }
          />
        )}
        <Button label="Cancel" click={() => done(parent)} />
        <Button
          label={current ? 'Save folder' : 'Create folder'}
          primary
          type="submit"
          disabled={!name.trim()}
        />
      </div>
    </form>
  )
}
function Thumb({ item }: { item: LibraryItem }) {
  const Icon =
    item.kind === 'Music' || item.kind === 'Effects'
      ? Music
      : item.kind === 'Handouts'
        ? BookOpenText
        : FileText
  return item.image ? (
    <img
      loading="lazy"
      alt=""
      class={item.kind === 'Sheets' || item.kind === 'Portraits' ? 'face' : ''}
      src={imageSrc(item.image)}
      draggable={false}
    />
  ) : (
    <Icon size={21} />
  )
}
function FileActions({ item }: { item: LibraryItem }) {
  const { kind, id, key } = item
  const a = kind === 'Sheets' ? game.actors.find(a => a.id === id) : null
  const n = kind === 'Handouts' ? game.notes.find(n => n.id === id) : null
  const f = key.startsWith('media:') ? game.files[id] : null
  const uses = f ? references(game, f.id) : []
  const picture = kind === 'Artwork' || kind === 'Portraits' || kind === 'Maps'
  function present() {
    if (n) showHandout(n.image, n.title, n.body)
    else if (picture) showHandout(id, item.name)
    close()
  }
  function saveFile() {
    if (a) download(nameFor(a.name) + '.sheet.json', sheetBackup(game, a))
    else if (n) download(nameFor(n.title) + '.txt', n.body, 'text/plain')
    else if (f) {
      const extension = f.src
        .slice(5, f.src.indexOf(';'))
        .split('/')[1]
        .replace(/^x-/, '')
        .replace('mpeg', 'mp3')
      const link = document.createElement('a')
      link.href = f.src
      link.download = nameFor(f.name) + '.' + extension
      link.click()
    }
  }
  return (
    <>
      <div class="file-actions wrap">
        {a && <Button cls="small" label="Open sheet" icon={UserRound} click={() => open('actor', a.id)} />}
        {n && <Button cls="small" label="Edit handout" icon={Pencil} click={() => open('note', n.id)} />}
        {(n || picture) && (
          <Button
            label="Show to players"
            disabled={!!n && !n.image && !n.body.trim()}
            cls="small"
            icon={Monitor}
            click={present}
          />
        )}
        {picture && (
          <>
            <Button
              cls="small"
              label="Place on map"
              icon={MapPlus}
              click={() => beginAsset(fromLibrary(item))}
            />
            <Button
              cls="small"
              label="New handout"
              icon={BookOpenText}
              click={() => open('newNote', 'file:' + item.id)}
            />
            <Button cls="small" label="New scene" icon={Plus} click={() => open('newScene', item.id)} />
            <Button cls="small" label="New map" icon={MapPlus} click={() => open('newMap', item.id)} />
          </>
        )}
        {kind === 'Scenes' && (
          <Button cls="small" label="Edit scene" icon={Pencil} click={() => open('editScene', id)} />
        )}
        {kind === 'Music' && (
          <Button label="Play music" icon={Music} cls="small" click={() => selectTrack(id)} />
        )}
        {kind === 'Effects' && (
          <Button label="Play effect" icon={Music} cls="small" click={() => triggerClip(id)} />
        )}
        {(a || n || f) && (
          <Button
            cls="small"
            label={a ? 'Export sheet' : n ? 'Save text' : 'Download'}
            icon={Download}
            click={saveFile}
          />
        )}
        {a && (
          <Button
            cls="small"
            label="Export player copy"
            icon={Download}
            click={() => download(nameFor(a.name) + '.player.sheet.json', sheetBackup(game, a, true))}
          />
        )}
        {f && (
          <IconBtn
            icon={Trash2}
            label="Delete file"
            class="red"
            disabled={!!uses.length}
            onClick={() =>
              confirm('Delete file?', 'Remove ' + f.name + ' from the campaign?', 'Delete file', () => {
                if (!removeMedia(game, id)) return toast('File is in use.', true)
                if (ui.assetDraft?.src === id) ui.assetDraft = null
                clearHistory()
                change()
              })
            }
          />
        )}
      </div>
      {a && (
        <small>
          Export sheet includes your GM notes. The player copy omits GM notes, visibility and the current
          initiative score. Both copies include the portrait, inventory and actions.
        </small>
      )}
      {picture && (
        <small>
          Place on map starts hidden. Show to players shares the whole image, including terrain normally
          covered by fog.
        </small>
      )}
      {n && <small>Only Show to players shares this text and attachment.</small>}
      {f?.pdf && <small>Private PDF reference. Download to open it in your preferred reader.</small>}
      {f && (
        <small>
          {Math.round((f.src.length * 0.75) / 1024)} KB {f.audio ? ' · ' + timeLabel(f.duration) : ''}
          {uses.length ? ' · Used by ' + uses.join(', ') : ''}
        </small>
      )}
    </>
  )
}

function InspectFile({ item, find }: { item: LibraryItem; find: (q: string) => void }) {
  const meta = labels(game, item.key)
  const [tags, edit] = useState(meta.tags?.join(', ') || '')
  const [name, rename] = useState(item.name)
  const [to, move] = useState(meta.folder || '')
  const media = item.key.startsWith('media:')
  function save() {
    const list = Array.from(
      new Set(
        tags
          .split(',')
          .map(t => t.trim())
          .filter(Boolean),
      ),
    )
    if (list.length > 16 || list.some(t => t.length > 72))
      return toast('Use up to 16 tags, each under 73 characters.', true)
    if (media && name.trim()) game.files[item.id].name = name.trim()
    label(game, item.key, { tags: list, folder: to })
    change()
    toast('File details saved')
  }
  return (
    <div class="file-inspector">
      <div class="line">
        <h3 class="fill">{item.name}</h3>
        <IconBtn
          label={meta.star ? 'Remove star' : 'Star file'}
          active={!!meta.star}
          pressed={!!meta.star}
          icon={Star}
          onClick={() => {
            label(game, item.key, { star: !meta.star })
            change()
          }}
        />
      </div>
      <div class="file-photo">
        <Thumb item={item} />
      </div>
      {item.description && <p class="file-description">{item.description.slice(0, 1600)}</p>}
      <FileActions item={item} />
      {media && <Field label="File name" value={name} max={90} set={rename} />}
      <Picker label="File folder" items={locations()} value={to} set={move} />
      <Field label="Tags" max={350} placeholder="town, clues, chapter 1" value={tags} set={edit} />
      <Button label="Save details" disabled={!name.trim()} cls="small" icon={Check} click={save} />
      {meta.tags?.length ? (
        <div class="wrap">
          {meta.tags.map(t => (
            <button class="pill" onClick={() => find(t)}>
              #{t}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function Files() {
  const [query, search] = useState('')
  const [kind, filter] = useState('All types')
  const [edit, setup] = useState<'new' | 'edit' | ''>('')
  const [selection, select] = useState<string[]>([])
  const [multi, group] = useState(false)
  const [to, move] = useState('')
  const [limit, reveal] = useState(48)
  const [busy, wait] = useState(false)
  const folders = game.folders || []
  const folder = folders.find(f => f.id === ui.libraryFolder)
  const section = folder?.id || ui.libraryFolder
  const q = query.trim().toLocaleLowerCase()
  function matches(item: LibraryItem) {
    const info = labels(game, item.key)
    return (
      (kind === 'All types' || kind === item.kind) &&
      (section === '' ||
        (section === '*'
          ? info.star
          : section === '+'
            ? !item.built
            : section === '-'
              ? !info.folder
              : info.folder === section)) &&
      (!q ||
        [item.name, item.description || '', item.kind, ...(info.tags || [])].some(s =>
          s.toLocaleLowerCase().includes(q),
        ))
    )
  }
  const library = items(game)
  const results = library.filter(matches)
  const selected = results.find(x => x.key === ui.librarySelection)
  const chosen = library.filter(x => selection.includes(x.key))
  function reset(id = '') {
    ui.libraryFolder = id
    ui.librarySelection = ''
    group(false)
    select([])
    search('')
    filter('All types')
    setup('')
    reveal(48)
    refresh()
  }
  function setActive(key: string) {
    if (multi) select(selection.includes(key) ? selection.filter(x => x !== key) : [...selection, key])
    else {
      ui.librarySelection = key
      refresh()
    }
  }
  const c = game
  async function add(f: File) {
    if (c !== game) return
    const key = await importAsset(c, f, folder?.id || '')
    if (c !== game) return
    if (folder && !c.folders?.some(item => item.id === folder.id)) label(c, key, { folder: '' })
    reset(labels(c, key).folder || '')
    ui.librarySelection = key
    change()
  }
  async function drop(files: FileList) {
    if (busy) return
    wait(true)
    await readSelection(files, add)
    wait(false)
  }
  function arrange(keys: string[], folder: string) {
    for (const key of keys) label(game, key, { folder })
    reset(folder)
    change()
    toast(keys.length + ' item' + (keys.length === 1 ? '' : 's') + ' moved')
  }
  const collections = [
    ['', Library, 'All files'],
    ['*', Star, 'Starred'],
    ['+', FolderInput, 'Campaign'],
    ['-', FileText, 'Unfiled'],
  ] as const
  const path = folderPath(folders, folder?.id || '')
  const branches = folders
    .filter(f => f.parent === (folder?.id || ''))
    .sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Modal
      title="File library"
      icon={Folders}
      wide
      cls="file-browser"
      footer={
        <>
          <Button cls="small" label="New folder" icon={FolderPlus} click={() => setup('new')} />
          <FileBtn
            cls="small"
            label="Import files"
            icon={Upload}
            multiple
            accept="image/png,image/webp,image/jpeg,image/avif,image/gif,audio/*,.txt,.md,.pdf,.json"
            onFile={add}
          />
          <div class="fill" />
          <Button label="Done" cls="small" primary click={back} />
        </>
      }
    >
      <div class="file-browser-top">
        <input
          type="search"
          placeholder="Search names, tags and notes…"
          aria-label="Search files"
          value={query}
          onInput={e => {
            search(e.currentTarget.value)
            reveal(48)
          }}
        />
        <select
          aria-label="File type"
          value={kind}
          onChange={e => {
            filter(e.currentTarget.value)
            reveal(48)
          }}
        >
          {['All types', ...kinds].map(k => (
            <option>{k}</option>
          ))}
        </select>
        <IconBtn
          label={multi ? 'Cancel selection' : 'Select multiple'}
          active={multi}
          icon={multi ? X : ListChecks}
          onClick={() => {
            group(!multi)
            select([])
          }}
        />
      </div>
      {edit && (
        <FolderForm
          key={edit}
          current={edit === 'edit' ? folder : undefined}
          parent={folder?.id || ''}
          done={reset}
        />
      )}
      <div
        class={'file-browser-main ' + (selected && !multi ? 'inspecting' : '')}
        onDragOver={e => e.preventDefault()}
        onDrop={e => {
          e.preventDefault()
          if (e.dataTransfer?.files.length) void drop(e.dataTransfer.files)
        }}
      >
        <nav class="file-folders" aria-label="Collections">
          {collections.map(([k, Icon, title]) => (
            <button aria-pressed={section === k} onClick={() => reset(k)}>
              <Icon size={17} />
              {title}
            </button>
          ))}
          <div class="file-folders-label">Folders</div>
          {folder && (
            <button onClick={() => reset(folder.parent)}>
              <Folder size={17} />
              Up a level
            </button>
          )}
          {branches.map(f => (
            <button
              aria-label={'Open folder ' + f.name}
              title={f.name}
              onDragOver={e => {
                if (e.dataTransfer?.types.includes('text/af-item')) e.preventDefault()
              }}
              onDrop={e => {
                const key = e.dataTransfer?.getData('text/af-item')
                if (!library.some(x => x.key === key)) return
                e.preventDefault()
                e.stopPropagation()
                arrange(multi && selection.includes(key!) ? selection : [key!], f.id)
              }}
              onClick={() => reset(f.id)}
            >
              <Folder size={17} />
              <span>{f.name}</span>
            </button>
          ))}
          {!branches.length && <small>No subfolders</small>}
        </nav>
        <div class="file-results">
          <div class="file-breadcrumbs">
            {folder ? (
              <>
                <button onClick={() => reset()}>Library</button>
                {path.map(f => (
                  <>
                    <ChevronRight size={14} />
                    <button onClick={() => reset(f.id)}>{f.name}</button>
                  </>
                ))}
                <IconBtn label="Edit folder" icon={Pencil} size={15} onClick={() => setup('edit')} />
              </>
            ) : (
              <strong>{collections.find(c => c[0] === section)?.[2] || 'All files'}</strong>
            )}
            <div class="fill" />
            <small>
              {results.length} {results.length === 1 ? 'item' : 'items'}
            </small>
          </div>
          {multi && (
            <div class="file-batch">
              <div class="line">
                <strong>{chosen.length} selected</strong>
                <button class="plain-link" onClick={() => select(results.map(x => x.key))}>
                  Select results
                </button>
              </div>
              <div class="line">
                <select
                  value={to}
                  onChange={e => move(e.currentTarget.value)}
                  aria-label="Move selected to"
                >
                  {locations().map(([id, title]) => (
                    <option value={id}>{title}</option>
                  ))}
                </select>
                <Button
                  cls="small"
                  disabled={!chosen.length}
                  label="Move"
                  icon={FolderInput}
                  click={() => arrange(selection, to)}
                />
                <IconBtn
                  label="Star selected"
                  icon={Star}
                  disabled={!chosen.length}
                  onClick={() => {
                    for (const key of selection) label(game, key, { star: true })
                    reset('*')
                    change()
                  }}
                />
              </div>
            </div>
          )}
          {!results.length ? (
            <div class="quiet">
              <FolderPlus size={27} />
              <span>{query ? 'No matching files.' : 'No files here yet.'}</span>
              <small>Drop files here, or choose Import files.</small>
            </div>
          ) : (
            <div class="file-grid">
              {results.slice(0, limit).map(item => {
                const mark = multi ? selection.includes(item.key) : selected === item
                return (
                  <button
                    key={item.key}
                    class={'file-item ' + (mark ? 'selected' : '')}
                    aria-pressed={mark}
                    aria-label={'Select ' + item.name}
                    draggable
                    onDragStart={e => e.dataTransfer?.setData('text/af-item', item.key)}
                    title={item.name}
                    onClick={() => setActive(item.key)}
                  >
                    <div class="file-photo">
                      <Thumb item={item} />
                    </div>
                    <span>{item.name}</span>
                    <small>{item.kind}</small>
                    {labels(game, item.key).star && (
                      <Star class="file-star" fill="currentColor" size={15} />
                    )}
                    {multi && mark && <Check size={18} class="file-mark" />}
                  </button>
                )
              })}
            </div>
          )}
          {results.length > limit && <Button label="Show more" click={() => reveal(limit + 48)} />}
        </div>
        {selected && !multi && (
          <div class="file-view">
            <button class="plain-link" onClick={() => setActive('')}>
              <X size={15} />
              Close details
            </button>
            <InspectFile
              key={selected.key}
              item={selected}
              find={tag => {
                reset()
                search(tag)
              }}
            />
          </div>
        )}
      </div>
      <small class="file-instructions">
        {busy
          ? 'Reading files…'
          : 'Drop images, audio, plain text, Markdown, PDFs or .sheet.json files here. Files stay private until shared.'}
      </small>
    </Modal>
  )
}
