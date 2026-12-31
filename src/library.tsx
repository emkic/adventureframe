import { groupedTools, groupTools } from './tool-preferences'
import type { ComponentChildren } from 'preact'
import { useState, useEffect } from 'preact/hooks'
import {
  ArrowLeft,
  ArrowRight,
  Book,
  BookOpen,
  Castle,
  Check,
  ChevronRight,
  CircleHelp,
  CloudSun,
  Copy,
  Crown,
  Download,
  EyeOff,
  Feather,
  FolderOpen,
  Gauge,
  Grid3X3,
  Images,
  Library,
  Map,
  MapPlus,
  Monitor,
  NotebookPen,
  Pencil,
  Plus,
  Save,
  ScrollText,
  Settings,
  ShieldCheck,
  Skull,
  Sparkles,
  Trash2,
  Trees,
  Upload,
  Volume2,
  X,
} from 'lucide-preact'
import { GridOpacity, TorchEffects } from './scene-controls'
import { hasHexCover } from './hex'
import { HexLayer } from './hex-travel'
import { DangerPicker } from './travel'
import { GridAlignment } from './alignment'
import {
  activeSystem,
  ambiences,
  gallery,
  makeScene,
  maps,
  portraits,
  sceneColor,
  sceneCover,
  skyNames,
  themes,
  times,
  uid,
  getTracks,
  remapFog,
  sameGrid,
  coveredGrid,
  type Board,
  type Scene,
  type VisionMode,
  type Mood,
  type Light,
} from './model'
import {
  back,
  change,
  chooseScene,
  tableProtected,
  checkpoint,
  clearHistory,
  close,
  confirm,
  exportGame,
  failure,
  game,
  showPanel,
  imageSrc,
  importGame,
  net,
  open,
  refresh,
  scene,
  showHandout,
  startCampaign,
  switchGame,
  toast,
  ui,
  upload,
} from './state'
import { references, removeMedia, labels, items, fileFolder } from './catalog'
import { builtIn, forgetGame, index } from './storage'
import { Backdrop, skyIcon, timeIcon } from './art'
import {
  Button,
  CheckLine,
  Face,
  Field,
  FileBtn,
  Gem,
  IconBtn,
  Modal,
  PanelPage,
  usePanelSearch,
  Num,
  Picker,
  Section,
  Slider,
  Tabs,
} from './bits'

export function Confirmation() {
  const item = ui.confirm!
  return (
    <Modal
      small
      title={item.title}
      footer={
        <>
          <Button label="Cancel" click={back} />
          <Button
            label={item.label}
            danger
            click={() => {
              back()
              item.do()
            }}
          />
        </>
      }
    >
      <p>{item.message}</p>
    </Modal>
  )
}
export function ArtLibrary({
  value,
  set,
  faces = false,
  all = false,
  checked,
}: {
  value: string
  set: (id: string) => void
  faces?: boolean
  all?: boolean
  checked?: string[]
}) {
  const [q, search] = useState('')
  const [folder, pick] = useState('')
  const picked = (k: string) => (checked ? checked.includes(k) : k === value)
  const media = Object.values(game.files).filter(f => !f.audio && !f.pdf)
  const group = faces
    ? [...portraits.map((f, i) => ['Portrait ' + (i + 1), f]), ...media.map(m => [m.name, m.id])]
    : [
        ...media.map(m => [m.name, m.id]),
        ...gallery,
        ...(all
          ? [
              ...maps.filter(([, key]) => key && key !== 'paper'),
              ...game.actors.filter(a => !game.files[a.portrait]).map(a => [a.name, a.portrait]),
            ]
          : []),
      ]
  return (
    <Section
      title={faces ? 'Portrait' : 'Artwork'}
      action={
        <FileBtn
          label={faces ? 'Upload portrait' : 'Upload art'}
          multiple={!!checked}
          cls="small"
          onFile={f => upload(f, set)}
        />
      }
    >
      {group.length > 6 || game.folders?.length ? (
        <div class="line art-filter">
          <input
            aria-label="Filter artwork"
            type="search"
            placeholder="Name or tag…"
            value={q}
            onInput={e => search(e.currentTarget.value)}
          />
          <select aria-label="Artwork folder" value={folder} onChange={e => pick(e.currentTarget.value)}>
            <option value="">All folders</option>
            <option value="*">Starred</option>
            {(game.folders || []).map(f => (
              <option value={f.id}>{fileFolder(game, f.id)}</option>
            ))}
          </select>
        </div>
      ) : null}
      <div class={faces ? 'portraits' : 'art-list'}>
        {group
          .filter(([name, k]) => {
            const key = game.files[k]
              ? 'media'
              : portraits.includes(k)
                ? 'portrait'
                : maps.some(m => m[1] === k)
                  ? 'map'
                  : 'art'
            const info = labels(game, key + ':' + k)
            return (
              (!folder || (folder === '*' ? info.star : info.folder === folder)) &&
              [name, ...(info.tags || [])].some(s => s.toLowerCase().includes(q.toLowerCase()))
            )
          })
          .map(([name, k], i) => (
            <button
              key={k + i}
              title={name}
              aria-label={name}
              class={'art-choice ' + (picked(k) ? 'picked' : '')}
              aria-pressed={picked(k)}
              onClick={() => set(k)}
            >
              <img loading="lazy" src={imageSrc(k)} alt="" />
              {!faces && (
                <>
                  <b>{name}</b>
                  {picked(k) && <Check size={14} />}
                </>
              )}
            </button>
          ))}
      </div>
    </Section>
  )
}
export function ScenesMenu() {
  const [q, filter] = usePanelSearch('Scenes')
  const list = game.scenes.filter(s => s.name.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <PanelPage
      remember="Scenes"
      title="Scenes"
      footer={
        <>
          <Button label="New map" icon={MapPlus} click={() => open('newMap')} />
          <div class="fill" />
          <Button label="Add scene" icon={Plus} primary click={() => open('newScene')} />
        </>
      }
    >
      <div class="line">
        <input
          type="search"
          aria-label="Find a scene"
          placeholder="Find a scene…"
          value={q}
          onInput={e => filter(e.currentTarget.value)}
        />
        <Button
          label="Scene settings"
          cls="small"
          icon={Pencil}
          click={() => open('editScene', game.scene)}
        />
      </div>
      <div class="gallery-grid">
        {list.map(s => (
          <div key={s.id} class={'gallery-card ' + (s === scene() ? 'on' : '')}>
            <button
              class="scene-choose"
              title={'Switch to ' + s.name}
              aria-label={'Switch to ' + s.name}
              aria-current={s === scene() ? 'true' : undefined}
              onClick={() => chooseScene(s.id)}
            >
              <span class="cover">
                {s.mapFirst && (!s.board.image || s.board.image === 'paper') ? (
                  <span class={'map-sample ' + s.board.image}>
                    <svg
                      class="mini-map"
                      viewBox={'0 0 100 ' + 100 / s.board.aspect}
                      preserveAspectRatio="xMidYMid meet"
                    >
                      {s.board.walls?.map(w => (
                        <line
                          x1={w.a.x * 100}
                          y1={(w.a.y * 100) / s.board.aspect}
                          x2={w.b.x * 100}
                          y2={(w.b.y * 100) / s.board.aspect}
                          stroke={s.board.image ? '#403728' : '#dab47b'}
                          stroke-width=".9"
                        />
                      ))}
                    </svg>
                  </span>
                ) : (
                  <img
                    src={imageSrc(s.mapFirst ? s.board.image : sceneCover(s.art))}
                    alt={s.name}
                    loading="lazy"
                  />
                )}
              </span>
              {s === scene() && (
                <span class="stamp">
                  <Gem /> Current
                </span>
              )}
              <span class="scene-card-meta fill">
                <strong>{s.name}</strong>
                <small>
                  {s.mapFirst ? 'Map' : 'Art'} · {+s.board.columns.toFixed(2)} columns ·{' '}
                  {s.board.vision === 'dark'
                    ? 'Darkness'
                    : s.board.vision === 'day'
                      ? 'Global light'
                      : 'Manual'}
                </small>
              </span>
            </button>
            <IconBtn
              icon={Pencil}
              label={'Edit ' + s.name}
              size={16}
              onClick={() => open('editScene', s.id)}
            />
          </div>
        ))}
        {!list.length && <small>No matching scenes.</small>}
      </div>
      <small>
        Each scene remembers its weather, notes and battle map. Choose a scene to show it at the table.
      </small>
    </PanelPage>
  )
}
export function EditScene({ id }: { id: string }) {
  const s = game.scenes.find(s => s.id === id)
  const [tab, pick] = useState('Scene')
  const [draft, set] = useState<Scene>(() =>
    s
      ? { ...s, board: { ...s.board } }
      : makeScene(game.files[id]?.name || (id ? items(game).find(a => a.id === id)?.name : '') || '', id),
  )
  const [position, move] = useState(s ? game.scenes.indexOf(s) : game.scenes.length)
  const [pickedMap, chooseMap] = useState(false)
  const [aligning, align] = useState(false)
  const b = draft.board
  const update = (p: Partial<Scene>) => set(prev => ({ ...prev, ...p }))
  const grid = (p: Partial<Board>) => set(prev => ({ ...prev, board: { ...prev.board, ...p } }))
  const protect = !!(net.room || net.display || s?.board.fog.length || hasHexCover(s?.board.hex))
  const locked = s === scene() && !!game.display.tableLock
  const changedMap = b.image !== s?.board.image
  const travelGrid = !changedMap && b.hex?.active ? b.hex : undefined
  function edit(image: string) {
    chooseMap(true)
    const blank = !image || image === 'paper'
    const aspect =
      blank && s && (!s.board.image || s.board.image === 'paper')
        ? s.board.aspect
        : game.files[image]?.aspect || 1.5
    if (image === b.image) return
    const previous = s?.board.image === image ? s.board : undefined
    grid({
      image,
      aspect,
      gridOrigin: previous?.gridOrigin,
      columns: previous?.columns ?? Math.round(b.columns),
    })
  }
  function prepare(): Scene {
    const current = s?.board
    const next = { ...b }
    if (current) {
      // Keep live token, clock, and exploration updates made while editing.
      next.assets = current.assets
      next.tokens = current.tokens
      next.walls = current.walls
      next.lights = current.lights
      next.paths = current.paths
      next.fog = remapFog(current, b)
    }
    if (changedMap) {
      delete next.hex
      delete next.tracking
      delete next.partyMarker
      next.fog = protect ? coveredGrid(next) : []
      next.tokens = next.tokens.map(t => ({ ...t, explored: undefined }))
    }
    return { ...draft, name: draft.name.trim(), board: next }
  }
  function apply() {
    if (!draft.name.trim()) return
    if ((!s || (s === scene() && (changedMap || !sameGrid(b, s.board)))) && tableProtected()) return
    const item = prepare()
    if (s) {
      if (s === scene()) checkpoint()
      Object.assign(s, item)
      game.scenes.splice(game.scenes.indexOf(s), 1)
      game.scenes.splice(position, 0, s)
      back()
      change()
    } else {
      if (game.scenes.length >= 300) return toast('This campaign already has 300 scenes.', true)
      game.scenes.push(item)
      chooseScene(item.id)
    }
    if (changedMap && protect) toast('New map covered. Reveal areas with Fog of war.')
  }
  function remove() {
    if (!s) return
    if (s === scene() && tableProtected()) return
    confirm(
      'Remove scene?',
      s.name + ' and its map and notes will be removed from this campaign.',
      'Remove',
      () => {
        const current = s === scene()
        game.scenes.splice(game.scenes.indexOf(s), 1)
        if (game.catalog) delete game.catalog['scene:' + s.id]
        if (current) chooseScene(game.scenes[0].id)
        showPanel('Scenes')
        change()
      },
    )
  }
  const cue = draft.cue
  const tracks = getTracks(game)
  const choices = [
    ...maps,
    ...Object.values(game.files)
      .filter(f => !f.audio && !f.pdf)
      .map(f => [f.name, f.id]),
  ]
  if (aligning)
    return (
      <GridAlignment
        b={b}
        cancel={() => align(false)}
        apply={value => {
          chooseMap(true)
          grid(value)
          align(false)
        }}
      />
    )
  return (
    <Modal
      cls="scene-settings"
      title={s ? 'Scene settings' : 'New scene'}
      icon={Images}
      footer={
        <>
          {s && (
            <>
              <IconBtn
                label="Remove scene"
                class="red"
                icon={Trash2}
                disabled={game.scenes.length === 1}
                onClick={remove}
              />
              <div class="fill" />
            </>
          )}
          <Button label="Cancel" click={back} />
          <Button
            label={s ? 'Save scene' : 'Create scene'}
            primary
            disabled={!draft.name.trim()}
            click={apply}
          />
        </>
      }
    >
      <Tabs value={tab} items={['Scene', 'Map', 'Lighting', 'Sound', 'Notes']} set={pick} />
      {tab === 'Scene' && (
        <>
          <Field
            label="Scene name"
            focus
            placeholder="Name this location"
            value={draft.name}
            set={name => update({ name })}
          />
          <div class="container-art">
            <Backdrop name={draft.name} art={imageSrc(draft.art)} sky={draft.sky} light={draft.light} />
          </div>
          <div class="plain-scenes" role="group" aria-label="No artwork">
            {['', 'dark'].map(art => (
              <button class="btn small" aria-pressed={draft.art === art} onClick={() => update({ art })}>
                <i style={{ background: sceneColor(art) }} />
                {art ? 'Dark' : 'Blank'}
                {draft.art === art && <Check size={14} />}
              </button>
            ))}
            <small>Artwork is optional. Your map stays separate.</small>
          </div>
          <div class="line">
            <Picker
              label="Time of day"
              value={draft.light}
              items={[...times]}
              set={light => update({ light: light as Light })}
            />
            <Picker
              label="Weather"
              value={draft.sky}
              items={[...skyNames]}
              set={sky => update({ sky: sky as Mood })}
            />
          </div>
          <div class="journey-danger">
            <DangerPicker value={draft.danger} set={danger => update({ danger })} />
            <small>
              {draft.danger
                ? 'Players will see this danger level on scenes and maps.'
                : 'Show the scene’s danger level to players.'}
            </small>
          </div>
          <CheckLine
            label="Open on the battle map"
            value={!!draft.mapFirst}
            set={mapFirst => update({ mapFirst })}
            hint="Start here when switching to this scene."
          />
          <CheckLine
            label="Hide location name"
            hint="Keep the scene title private on player displays."
            value={!!draft.hideTitle}
            set={hideTitle => update({ hideTitle })}
          />
          <ArtLibrary
            value={draft.art}
            set={art => {
              const name = draft.name || game.files[art]?.name || gallery.find(g => g[1] === art)?.[0] || ''
              const match = makeScene(name, art)
              update({
                art,
                name,
                ...(!s && !pickedMap
                  ? { board: { ...b, image: match.board.image, columns: match.board.columns } }
                  : {}),
              })
            }}
          />
          {s && (
            <Section title={'Scene order · ' + (position + 1) + ' of ' + game.scenes.length}>
              <div class="wrap">
                <Button
                  label="Move left"
                  icon={ArrowLeft}
                  disabled={!position}
                  click={() => move(position - 1)}
                />
                <Button
                  label="Move right"
                  icon={ArrowRight}
                  disabled={position >= game.scenes.length - 1}
                  click={() => move(position + 1)}
                />
                <Button
                  label="Duplicate"
                  disabled={game.scenes.length >= 300}
                  icon={Copy}
                  click={() => {
                    const copy = structuredClone(prepare())
                    copy.id = uid()
                    copy.name = copy.name.slice(0, 60) + ' (copy)'
                    game.scenes.splice(position + 1, 0, copy)
                    showPanel('Scenes')
                    change()
                  }}
                />
              </div>
            </Section>
          )}
        </>
      )}
      {tab === 'Map' && (
        <>
          <div
            class={'grid-sample ' + (b.image === 'paper' ? 'paper' : '')}
            style={{
              '--step': 100 / b.columns + 'cqw',
              aspectRatio: String(b.aspect),
              width: 'min(100%,' + b.aspect * 220 + 'px)',
            }}
          >
            {b.image && b.image !== 'paper' && <img src={imageSrc(b.image)} alt="Map preview" />}
            {b.grid && travelGrid && (
              <HexLayer b={b} width={520} mask={false} gm draft={null} paint="party" />
            )}
            {b.grid && !travelGrid && (
              <i
                style={{
                  opacity: (b.gridOpacity ?? 40) / 100,
                  backgroundPosition: b.gridOrigin
                    ? (100 * b.gridOrigin.x) / b.columns +
                      'cqw ' +
                      (100 * b.gridOrigin.y) / b.columns +
                      'cqw'
                    : undefined,
                }}
              />
            )}
            <span class="pill">
              {travelGrid ? (
                'Hexes · ' + travelGrid.scale + ' ' + travelGrid.unit + ' each'
              ) : (
                <>
                  {+b.columns.toFixed(2)} × {+(b.columns / b.aspect).toFixed(1)} cells · {b.scale} {b.unit}
                </>
              )}
            </span>
          </div>
          {!travelGrid && b.image && b.image !== 'paper' && (
            <Button label="Align printed grid" icon={Grid3X3} disabled={locked} click={() => align(true)} />
          )}
          <small>
            {travelGrid
              ? 'To realign hexes, open this scene and choose Travel → Hex travel → Align.'
              : 'For a hex map, save the scene and choose Travel → Hex travel → Align to map.'}
          </small>
          {locked && (
            <small>Unlock the table in TV setup to change the background or grid dimensions.</small>
          )}
          <CheckLine
            label={travelGrid ? 'Show hex grid' : 'Show grid'}
            value={b.grid}
            set={v => grid({ grid: v })}
          />
          <GridOpacity b={b} set={gridOpacity => grid({ gridOpacity })} />
          {travelGrid && <small>Square grid for fog and wall building</small>}
          <div class="line">
            <Num
              label="Columns"
              value={+b.columns.toFixed(3)}
              step={b.gridOrigin ? 0.01 : 1}
              disabled={locked}
              min={4}
              max={80}
              set={columns => {
                chooseMap(true)
                grid({ columns })
              }}
            />
            <Num
              label="Units per cell"
              value={b.scale}
              min={0.1}
              max={1000}
              step={0.1}
              set={scale => grid({ scale })}
            />
            <Field label="Unit" max={10} value={b.unit} set={unit => grid({ unit })} />
          </div>
          <CheckLine label="Snap tokens to cells" value={b.snap} set={snap => grid({ snap })} />
          <Section
            title="Map background"
            action={
              <FileBtn label="Upload map" cls="small" disabled={locked} onFile={f => upload(f, edit)} />
            }
          >
            <div class="map-library">
              {choices.map(([name, key]) => (
                <button
                  class={'map-choice ' + (key === b.image ? 'chosen' : '')}
                  aria-pressed={key === b.image}
                  disabled={locked}
                  onClick={() => edit(key)}
                >
                  {key && key !== 'paper' ? (
                    <img src={imageSrc(key)} loading="lazy" alt="" />
                  ) : (
                    <span class={'map-sample ' + key} />
                  )}
                  <strong>{name}</strong>
                </button>
              ))}
            </div>
            {protect && (
              <small>Changing the map background covers it completely until you reveal it.</small>
            )}
            <small>
              {b.tokens.length} tokens · {b.assets?.length || 0} assets · {b.lights?.length || 0} lights ·{' '}
              {b.walls?.length || 0} barriers · {b.fog.length} covered cells. Resize the grid without
              exposing covered terrain.
            </small>
          </Section>
        </>
      )}
      {tab === 'Lighting' && (
        <>
          <Picker
            label="Map visibility"
            value={b.vision || 'off'}
            items={[
              ['off', 'Manual fog'],
              ['day', 'Global illumination with walls'],
              ['dark', 'Darkness and light sources'],
            ]}
            set={vision => grid({ vision: vision as VisionMode })}
          />
          <CheckLine
            label="Draw barriers for players"
            hint="Optional outlines for the player view. A secret door looks like a wall."
            value={!!b.drawWalls}
            set={drawWalls => grid({ drawWalls })}
          />
          <CheckLine
            label="Remember explored ground"
            value={!!b.remember}
            set={remember => grid({ remember })}
            hint="Keep explored ground dimly visible as the party moves."
          />
          <CheckLine
            label="Individual player sight"
            value={!!b.individual}
            set={individual => grid({ individual })}
            hint="Use each assigned token’s line of sight online. The TV shows shared sight."
          />
          <TorchEffects b={b} set={flicker => grid({ flicker })} />
          <small>
            Use Lights on the map for fixed sources. Select a token for its torch and timer. Painted fog
            always hides covered ground.
          </small>
        </>
      )}
      {tab === 'Sound' && (
        <>
          <CheckLine
            label="Save a sound cue"
            value={!!cue}
            hint="Remember a track and a set of ambient layers for this location."
            set={yes =>
              update({
                cue: yes
                  ? { track: game.mixer.track, loops: { ...game.mixer.loops }, repeat: game.mixer.repeat }
                  : undefined,
              })
            }
          />
          {cue && (
            <>
              <Picker
                label="Scene music"
                items={tracks.map(t => [t.src, t.title])}
                value={cue.track}
                set={track => update({ cue: { ...cue, track } })}
              />
              <CheckLine
                label="Repeat track"
                value={cue.repeat}
                set={repeat => update({ cue: { ...cue, repeat } })}
              />
              <Section title="Ambience">
                <div class="wrap">
                  {ambiences.map(k => (
                    <button
                      class={'btn small ' + (k in cue.loops ? 'chosen' : '')}
                      aria-pressed={k in cue.loops}
                      onClick={() => {
                        const loops = { ...cue.loops }
                        if (k in loops) delete loops[k]
                        else loops[k] = 0.55
                        update({ cue: { ...cue, loops } })
                      }}
                    >
                      {k}
                    </button>
                  ))}
                </div>
                {ambiences
                  .filter(k => k in cue.loops)
                  .map(k => (
                    <div class="line">
                      <span>{k}</span>
                      <Slider
                        label={k + ' cue level'}
                        value={cue.loops[k]!}
                        set={n => update({ cue: { ...cue, loops: { ...cue.loops, [k]: n } } })}
                      />
                    </div>
                  ))}
              </Section>
              <Button
                label="Use current mix"
                icon={Volume2}
                click={() =>
                  update({
                    cue: {
                      track: game.mixer.track,
                      loops: { ...game.mixer.loops },
                      repeat: game.mixer.repeat,
                    },
                  })
                }
              />
            </>
          )}
          <small>
            {game.autoCue
              ? 'Automatic cues are enabled. The saved mix plays when you enter this scene.'
              : 'Automatic cues are off. Use the Audio panel to play a cue or enable automatic playback.'}
          </small>
        </>
      )}
      {tab === 'Notes' && (
        <>
          <Field
            label="Private scene notes"
            max={50000}
            large
            rows={13}
            value={draft.note}
            set={note => update({ note })}
            placeholder="Read-aloud text, secrets, characters and discoveries…"
          />
          <small>Only the GM sees these notes. Use the journal to share a handout.</small>
        </>
      )}
    </Modal>
  )
}
export function Weather() {
  const s = scene()
  return (
    <Modal
      title="Scene atmosphere"
      icon={CloudSun}
      footer={
        <>
          <Button label="Audio mixer" icon={Volume2} click={() => showPanel('Audio', 'Mixer')} />
          <div class="fill" />
          <Button primary label="Done" click={back} />
        </>
      }
    >
      <div class="container-art">
        <Backdrop name={s.name} art={imageSrc(s.art)} light={s.light} sky={s.sky} />
        <div class="preview-tag">{s.name}</div>
      </div>
      <Section title="Time of day">
        <div class="menu-options">
          {times.map(t => {
            const Icon = timeIcon[t]
            return (
              <button
                class={s.light === t ? 'chosen' : ''}
                aria-pressed={s.light === t}
                onClick={() => {
                  s.light = t
                  change()
                }}
              >
                <Icon size={21} />
                {t}
              </button>
            )
          })}
        </div>
      </Section>
      <Section title="Weather & effects">
        <div class="grid-three">
          {skyNames.map(t => {
            const Icon = skyIcon[t]
            return (
              <button
                class={'option-btn ' + (s.sky === t ? 'chosen' : '')}
                aria-pressed={s.sky === t}
                onClick={() => {
                  s.sky = t
                  change()
                }}
              >
                <Icon size={22} />
                {t}
              </button>
            )
          })}
        </div>
        <small>Weather and light appear on player screens. Sound is independent.</small>
      </Section>
      <Button label="Scene sound cue" icon={Volume2} click={() => open('cues', s.id)} />
    </Modal>
  )
}
export function Journal() {
  const [q, filter] = usePanelSearch('Journal')
  const items = game.notes.filter(n => (n.title + ' ' + n.body).toLowerCase().includes(q.toLowerCase()))
  return (
    <PanelPage
      remember="Journal"
      title="Journal"
      footer={
        <>
          <Button label="Share handout" icon={Monitor} click={() => open('handouts')} />
          <div class="fill" />
          <Button label="New note" icon={Plus} primary click={() => open('newNote')} />
        </>
      }
    >
      <button class="touch-item" onClick={() => open('note', 'scene')}>
        <NotebookPen size={20} />
        <div>
          <strong>{scene().name}</strong>
          <small>Current scene · GM notes</small>
        </div>
        <ChevronRight size={16} />
      </button>
      <button class="touch-item" aria-label="Files" onClick={() => open('files')}>
        <FolderOpen size={20} />
        <div>
          <strong>Files</strong>
          <small>Maps, artwork and audio</small>
        </div>
        <ChevronRight size={16} />
      </button>
      <Section
        title="Campaign notes"
        action={
          <span class="pill">
            <EyeOff size={14} />  GM only
          </span>
        }
      >
        <input
          type="search"
          aria-label="Search notes"
          placeholder="Search the journal…"
          value={q}
          onInput={e => filter(e.currentTarget.value)}
        />
        {items.map(n => (
          <button class="touch-item" onClick={() => open('note', n.id)} key={n.id}>
            {n.image ? (
              <img src={imageSrc(n.image)} width="50" height="50" style={{ borderRadius: '6px' }} alt="" />
            ) : (
              <ScrollText size={20} />
            )}
            <div>
              <strong>{n.title}</strong>
              <small>
                {n.body.slice(0, 110)}
                {n.body.length > 110 ? '…' : ''}
              </small>
            </div>
            <ChevronRight size={16} />
          </button>
        ))}
        {!items.length && (
          <small>{q ? 'No matching entries.' : 'Use New note to record your adventure.'}</small>
        )}
      </Section>
    </PanelPage>
  )
}
export function Editor({ id }: { id: string }) {
  const existing = game.notes.find(n => n.id === id)
  const seed = id.startsWith('file:') ? id.slice(5) : ''
  const [title, setTitle] = useState(
      existing?.title || (seed ? items(game).find(a => a.id === seed)?.name : '') || '',
    ),
    [body, setBody] = useState(existing?.body || ''),
    [image, setImage] = useState(existing?.image || seed)
  const [working, setWorking] = useState<string>(seed ? '' : id)
  const [picking, select] = useState(false)
  const canShare = title.trim() && !!(body.trim() || image)
  function save() {
    const note = { id: working || uid(), title: title.trim() || 'Untitled', body, image }
    const old = game.notes.find(n => n.id === working)
    if (old) Object.assign(old, note)
    else game.notes.unshift(note)
    setWorking(note.id)
    change()
  }
  if (id === 'scene') {
    const s = scene()
    return (
      <Modal
        title={s.name}
        icon={NotebookPen}
        footer={
          <>
            <span class="dim">Saved automatically</span>
            <div class="fill" />
            <Button label="Done" primary click={back} />
          </>
        }
      >
        <Field
          label="Private scene notes"
          placeholder="Secrets, reminders, details for the party…"
          value={s.note}
          set={v => {
            s.note = v
            change()
          }}
          large
          rows={12}
          max={50000}
        />
        <small>Only you can see these notes. Open the Journal to prepare a handout for players.</small>
      </Modal>
    )
  }
  return (
    <Modal
      title={existing ? 'Edit note' : 'New note'}
      icon={Feather}
      footer={
        <>
          {existing && (
            <IconBtn
              icon={Trash2}
              class="red"
              label="Delete entry"
              onClick={() =>
                confirm(
                  'Delete this note?',
                  existing.title + ' will be removed from your journal.',
                  'Delete',
                  () => {
                    game.notes = game.notes.filter(n => n.id !== existing.id)
                    if (game.catalog) delete game.catalog['note:' + existing.id]
                    back()
                    change()
                  },
                )
              }
            />
          )}
          <div class="fill" />
          <Button
            label="Show to players"
            icon={Monitor}
            disabled={!canShare}
            click={() => {
              save()
              showHandout(image, title, body)
              close()
            }}
          />
          <Button
            label="Save note"
            primary
            click={() => {
              save()
              back()
            }}
            disabled={!title.trim()}
          />
        </>
      }
    >
      <Field label="Title" set={setTitle} value={title} focus={!existing} />
      <Field label="Note" set={setBody} value={body} large rows={9} max={50000} />
      {image ? (
        <div class="preview-picture">
          <img src={imageSrc(image)} alt="Attachment" />
          <IconBtn label="Remove attachment" icon={X} onClick={() => setImage('')} />
        </div>
      ) : picking ? (
        <ArtLibrary
          all
          value={image}
          set={v => {
            setImage(v)
            select(false)
          }}
        />
      ) : (
        <div class="wrap">
          <FileBtn label="Attach image" onFile={f => upload(f, setImage)} />
          <Button label="Choose from library" icon={Images} click={() => select(true)} />
        </div>
      )}
      <small>Notes are private. “Show to players” saves and shares the entire entry.</small>
    </Modal>
  )
}

export function Campaigns() {
  const [name, rename] = useState(''),
    [sample, setSample] = useState(false)
  const [loading, load] = useState(false)
  async function dawn() {
    const file = 'The-Dawn-Thief.adventure.json'
    load(true)
    try {
      const embedded = window.__files?.[file]
      let blob: Blob
      if (embedded) blob = new Blob([Uint8Array.from(atob(embedded.split(',')[1]), c => c.charCodeAt(0))])
      else {
        const response = await fetch(file)
        if (!response.ok)
          throw Error('Could not open the adventure. You can also import it from the examples folder.')
        blob = await response.blob()
      }
      await importGame(new File([blob], file))
    } catch (e) {
      failure(e)
    } finally {
      load(false)
    }
  }
  const items = index.length ? index : [{ id: game.id, name: game.name, updated: 0 }]
  function remove(id: string, title: string) {
    confirm(
      'Delete campaign?',
      '“' +
        title +
        '” and all its local files will be removed. Export a backup first if you might want it later.',
      'Delete campaign',
      async () => {
        try {
          await forgetGame(id)
          refresh()
        } catch (e) {
          failure(e)
        }
      },
    )
  }
  return (
    <Modal
      title="Campaigns"
      icon={BookOpen}
      footer={
        <>
          <FileBtn
            label="Import backup"
            icon={Upload}
            accept=".json,application/json"
            onFile={importGame}
          />
          <Button label="Export current" icon={Download} click={exportGame} />
        </>
      }
    >
      <div class="stack">
        {items.map(item => {
          const current = game.id === item.id
          return (
            <div class="line" key={item.id}>
              <button
                class={'touch-item ' + (current ? 'chosen' : '')}
                onClick={() => (current ? close() : void switchGame(item.id))}
              >
                <Book size={20} />
                <div>
                  <strong>{current ? game.name : item.name}</strong>
                  <small>
                    {current
                      ? activeSystem(game).name + ' · Current campaign'
                      : 'Saved ' + new Date(item.updated).toLocaleDateString('en-GB')}
                  </small>
                </div>
                {current ? <Check size={17} /> : <ChevronRight size={17} />}
              </button>
              {current ? (
                <IconBtn label="Rename campaign" icon={Pencil} onClick={() => open('rename')} />
              ) : (
                <IconBtn
                  label={'Delete ' + item.name}
                  icon={Trash2}
                  onClick={() => remove(item.id, item.name)}
                />
              )}
            </div>
          )
        })}
      </div>
      <button
        class="touch-item adventure-template"
        disabled={loading}
        onClick={() => void dawn()}
        aria-label="Play The Dawn Thief"
      >
        <img src={imageSrc(gallery[3][1])} alt="" width={72} height={55} />
        <div>
          <strong>Play The Dawn Thief</strong>
          <small>
            Shadowdark · 2–4 players · 45–75 min
            <br />
            Open a fresh copy with three maps and four heroes.
          </small>
        </div>
        <ChevronRight size={17} />
      </button>
      <Section title="Start a new campaign">
        <Field label="Campaign name" placeholder="The road to…" value={name} set={rename} />
        <CheckLine
          label="Include the starter adventure"
          hint="Five scenes, a party, an encounter and journal entries"
          value={sample}
          set={setSample}
        />
        <Button
          label="Create campaign"
          icon={Plus}
          primary
          disabled={!name.trim()}
          click={() => void startCampaign(name.trim(), sample)}
        />
      </Section>
      {ui.temporary ? (
        <div class="hint red">
          This session has unsaved changes. Export each campaign you need before closing the tab or
          refreshing.
        </div>
      ) : (
        <small>
          Campaigns are saved in this browser. Export a backup to move to another device or keep a second
          copy.
        </small>
      )}
      {net.room && <small>Opening a different campaign ends your online room.</small>}
    </Modal>
  )
}
export function Rename() {
  const [name, set] = useState(game.name)
  return (
    <Modal
      title="Rename campaign"
      small
      icon={Pencil}
      footer={
        <Button
          label="Save name"
          primary
          disabled={!name.trim()}
          click={() => {
            game.name = name.trim()
            change()
            back()
          }}
        />
      }
    >
      <Field label="Campaign name" value={name} set={set} focus />
    </Modal>
  )
}
export function Profile() {
  const [name, setName] = useState(game.gm),
    [face, setFace] = useState(game.avatar)
  return (
    <Modal
      title="Game Master"
      icon={Crown}
      footer={
        <Button
          primary
          label="Save profile"
          disabled={!name.trim()}
          click={() => {
            game.gm = name.trim()
            game.avatar = face
            change()
            back()
          }}
        />
      }
    >
      <div class="line">
        <Face size={68} src={face} active />
        <Field label="Display name" value={name} max={32} set={setName} />
      </div>
      <ArtLibrary value={face} set={setFace} faces />
    </Modal>
  )
}
export function SettingsMenu() {
  const Icons = [Castle, Skull, Trees, Sparkles, Crown, Feather]
  const [tab, pick] = useState('Appearance')
  const [offline, ready] = useState(
    !!window.__files || location.protocol === 'file:' || !!navigator.serviceWorker?.controller,
  )
  useEffect(() => {
    if (!offline && navigator.serviceWorker) void navigator.serviceWorker.ready.then(() => ready(true))
  }, [offline])
  return (
    <Modal
      title="Settings"
      icon={Settings}
      footer={
        <>
          <Button label="Help & shortcuts" icon={CircleHelp} click={() => open('help')} />
          <div class="fill" />
          <Button primary label="Done" click={back} />
        </>
      }
    >
      <Tabs value={tab} items={['Appearance', 'Table', 'Storage']} set={pick} />
      {tab === 'Appearance' && (
        <>
          <Section title="Campaign theme">
            <div class="theme-list">
              {themes.map((theme, i) => {
                const Icon = Icons[i]
                return (
                  <button
                    key={theme}
                    class={game.theme === theme ? 'chosen' : ''}
                    data-theme={theme}
                    aria-pressed={game.theme === theme}
                    onClick={() => {
                      game.theme = theme
                      change()
                    }}
                  >
                    <Icon size={19} />
                    {theme}
                    {game.theme === theme && <Check size={17} />}
                  </button>
                )
              })}
            </div>
          </Section>
          <button class="touch-item" onClick={() => open('performance')}>
            <Gauge size={19} />
            <div>
              <strong>Performance</strong>
              <small>Battery use, motion and map detail</small>
            </div>
            <ChevronRight size={16} />
          </button>
          <CheckLine
            label="Group map tools"
            hint="Show categories beside Pan and Ruler. Turn off for the original toolbar with More. This browser only."
            value={groupedTools}
            set={groupTools}
          />
          <CheckLine
            label="Scene strip"
            hint="Keep thumbnails at the bottom of the table."
            value={game.dock}
            set={v => {
              game.dock = v
              change()
            }}
          />
          <button class="touch-item" onClick={() => open('profile')}>
            <Face active size={35} />
            <div>
              <strong>{game.gm}</strong>
              <small>Game Master profile</small>
            </div>
            <ChevronRight size={17} />
          </button>
        </>
      )}
      {tab === 'Table' && (
        <div class="touch-list">
          <button class="touch-item" onClick={() => open('campaigns')}>
            <BookOpen />
            <div>
              <strong>{game.name}</strong>
              <small>Manage campaigns</small>
            </div>
            <ChevronRight size={17} />
          </button>
          <button class="touch-item" onClick={() => open('systems')}>
            <Library />
            <div>
              <strong>{activeSystem(game).name}</strong>
              <small>Install and switch rule systems</small>
            </div>
            <ChevronRight size={17} />
          </button>
          <button class="touch-item" onClick={() => open('display')}>
            <Monitor />
            <div>
              <strong>Player display</strong>
              <small>Second screen, initiative and reveal controls</small>
            </div>
            <ChevronRight size={17} />
          </button>
          <button class="touch-item" onClick={() => open('initiative')}>
            <ShieldCheck />
            <div>
              <strong>Initiative</strong>
              <small>Turn order and combat settings</small>
            </div>
            <ChevronRight size={17} />
          </button>
          <button class="touch-item" onClick={() => open('boardSettings')}>
            <Map />
            <div>
              <strong>Battle map</strong>
              <small>Background, grid and distance units</small>
            </div>
            <ChevronRight size={17} />
          </button>
        </div>
      )}
      {tab === 'Storage' && (
        <>
          <Section title="This browser">
            <div class="hint">
              <Save size={18} />
              <div>
                {ui.temporary
                  ? 'Saving unavailable'
                  : ui.saving
                    ? 'Saving campaign…'
                    : 'Campaign saved on this device'}
                <br />
                {offline
                  ? 'Offline files available'
                  : 'Offline files need localhost, HTTPS or the portable file.'}
              </div>
            </div>
            <p>
              Local saves are tied to the browser and address. Private browsing, storage cleanup or moving a
              portable file can remove access to them.
            </p>
            <div class="wrap">
              <Button label="Export backup" icon={Download} primary click={exportGame} />
              <FileBtn
                label="Import as copy"
                icon={Upload}
                accept=".json,application/json"
                onFile={importGame}
              />
            </div>
          </Section>
          <MediaShelf />
        </>
      )}
    </Modal>
  )
}
function MediaShelf() {
  const files = Object.values(game.files)
  return (
    <Section
      title={
        'Imported files · ' +
        (files.reduce((n, f) => n + f.src.length * 0.75, 0) / 1048576).toFixed(1) +
        ' MB'
      }
    >
      <Button label="File library" icon={Library} click={() => open('files')} />
      {!files.length ? (
        <small>No imported files yet.</small>
      ) : (
        <small>
          Only files no longer used by a character, scene, handout or active track can be removed.
        </small>
      )}
      {files.map(f => (
        <div class="list-row">
          {f.pdf ? (
            <BookOpen size={18} />
          ) : f.audio ? (
            <Volume2 size={18} />
          ) : (
            <img src={f.src} width="40" height="40" alt="" />
          )}
          <div class="fill">
            <strong>{f.name}</strong>
            <small>{Math.round((f.src.length * 0.75) / 1024)} KB</small>
          </div>
          <IconBtn
            label={'Remove ' + f.name}
            icon={Trash2}
            disabled={!!references(game, f.id).length}
            onClick={() =>
              confirm('Delete file?', 'Remove ' + f.name + ' from this campaign?', 'Delete', () => {
                removeMedia(game, f.id)
                clearHistory()
                change()
              })
            }
          />
        </div>
      ))}
    </Section>
  )
}
function HelpTopic({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <details class="help-topic">
      <summary>{title}</summary>
      <div class="stack">{children}</div>
    </details>
  )
}

export function Help() {
  const command = (group: string, item: string) => (groupedTools ? group : 'More') + ' → ' + item
  const lights = groupedTools ? 'Lights' : 'More → Lights'
  return (
    <Modal
      title="Table guide"
      icon={CircleHelp}
      cls="table-guide"
      footer={<Button primary label="Back to table" click={close} />}
    >
      <Section title="At the table">
        <p>
          Press <strong>/</strong> or click the magnifying glass to find a tool. Try “locked door”, “TV
          setup” or “calendar”. Use the arrow keys and Enter to open a result. Each result shows where to
          find it next time.
        </p>
        <p>
          <strong>F</strong> hides the header and side panel. Press it again to bring them back.
          {groupedTools
            ? ' Pan and Ruler stay on the left. Choose a category below them to open its tools.'
            : ' More opens drawing tools, walls, lighting and token settings.'}{' '}
          Change the layout under <strong>Table menu → Settings → Appearance → Group map tools</strong>.
        </p>
        <p>
          <strong>B</strong> blacks out the TV and online views.
          <strong> Space</strong> pauses token movement. Neither stops a torch clock.
        </p>
      </Section>
      <div class="help-topics">
        <HelpTopic title="Where did the controls go?">
          <p>
            <strong>Top left</strong> • Open the crest for campaigns, files, systems, your profile, settings
            and help. The campaign name also opens backups.
          </p>
          <p>
            <strong>Right side</strong> • Use Turns for initiative, Scenes for maps, Party for characters
            and Journal for notes, files and handouts. Travel groups the calendar, danger, camping and
            hexes. Dice and Audio each have a tab. Choose Audio → Pin to Turns to keep playback controls
            with initiative.
          </p>
          <p>
            Click the active tab again to make space. Drag the divider to resize the panel, or double-click
            to reset it. With a tab focused, use the arrow keys and Enter. On small screens, use the tabs
            along the bottom.
          </p>
          <p>
            <strong>Online players</strong> • Use Chat for messages and whispers, Dice for rolls, Character
            for your sheet, Journal for private notes and Table for the group. Pick the recipient above the
            message box before sending a whisper.
          </p>
        </HelpTopic>
        <HelpTopic title="What does the player screen show?">
          <p>
            <strong>Player display → Overview</strong> previews the shared screen. The TV shows the public
            view without tools or chat. Extend your desktop so only you see the GM window. Choose{' '}
            <strong>Open display</strong>, move the new window to the TV and double-click there for full
            screen. You can use the TV offline.
          </p>
          <p>
            <strong>TV setup</strong> sizes, positions and locks the battle map.
            <strong> Seat cards</strong> puts optional character information around the edges. Skip cards if
            you use paper sheets.
          </p>
          <p>
            <strong>Visibility</strong> controls public information, including turn order, rolls and enemy
            HP. Sharing a handout or changing scenes also affects online players.
          </p>
          <p>
            <strong>Announce</strong> previews a message privately. Choose the font, size and position, then
            press <strong>Show announcement</strong>. End the announcement to remove it. Blackout hides the
            message until the screen is revealed again.
          </p>
          <p>
            <strong>Share handout</strong> lets you pick up to eight images or journal entries. Two appear
            side by side on a wide TV. Drag a corner to resize, then drag the item to move it.
            <strong> Show to players</strong> shares the arrangement, including the full text of selected
            entries.
          </p>
          <p>
            Use <strong>Edit handouts</strong> for private changes or <strong>Arrange on TV</strong> for
            live adjustments. Press <strong>Done</strong> on the TV to hide the handles.
            <strong> End handouts</strong> restores the previous view.
          </p>
          <p>
            <strong>Done</strong> leaves the TV running. <strong>Close display</strong> closes its window.
          </p>
          <Button label="Player display" icon={Monitor} click={() => open('display')} />
        </HelpTopic>
        <HelpTopic title="Travel, danger and calendar">
          <p>
            <strong>Travel</strong> sets the current scene’s danger. <strong>Calendar</strong> lets you name
            months, change their length or import JSON or CSV. Save to share the date across scenes. Turn
            off <strong>Show date to players</strong> to track it privately.
          </p>
          <p>
            <strong>Hex travel → Align to map</strong> opens a private preview. Click two neighboring hex
            centers. For a more precise fit, use six centers in a straight row. Enter <strong>5</strong>{' '}
            steps and click the first and last. Check the far edge, then choose{' '}
            <strong>Use alignment</strong> and
            <strong> Start hex travel</strong>. On an active map, choose <strong>Align</strong> to adjust
            the grid.
          </p>
          <p>
            New maps start dark. <strong>Cycle</strong> changes one hex with each click. The first click
            dims the terrain, the second covers it with a solid tile and the third reveals it. Dim leaves
            details visible. <strong>Hide</strong> restores darkness. Other fog and lighting still apply.
          </p>
          <p>
            Choose <strong>Party pin</strong> and click to place or move one pin. Optional{' '}
            <strong>Record route</strong> connects stops for the GM. Drag a numbered stop or use{' '}
            <strong>Edit route</strong> to move, insert or delete one. Turn recording off to hide the trail
            and keep it saved.
          </p>
          <p>
            <strong>Done</strong> leaves the grid on. <strong>Setup → Use squares</strong> keeps covered
            terrain private. To remove all hex cover, choose <strong>Setup → Map cover → Revealed</strong>{' '}
            and apply the settings.
          </p>
          <Button label="Travel" click={() => showPanel('Travel')} />
        </HelpTopic>
        <HelpTopic title="Camping and watches">
          <p>
            Open <strong>Travel → Camping</strong>. Choose the campers and their tasks. Close the panel at
            any time after starting to save your place. Players only see watch progress when you switch it
            on.
          </p>
          <p>
            In Shadowdark, enter shared torches and rations. Resolve Firewood first or spend three torches
            to light the fire. For each PC, choose one task or Rest. Use physical dice or roll in the app.
            Without an attended fire, starred tasks use the lower of two d20s.
          </p>
          <p>
            Choose <strong>Begin watches</strong> to lock the results. Resolve encounters at the table and
            record interruptions. At dawn, mark who ate and who earned a full rest before finishing. Shared
            supplies carry over separately from character inventory notes.
          </p>
          <Button label="Camping" click={() => open('camp')} />
        </HelpTopic>
        <HelpTopic title="Physical miniatures">
          <p>
            For a printed grid, use <strong>{command('Map', 'Map settings')} → Align printed grid</strong>.
            Trace three squares across and three down. Check the far edge and apply.
          </p>
          <p>
            Open the TV in full screen. Under <strong>Player display → TV setup</strong>, turn on
            <strong> Use physical miniatures</strong>. Under <strong>Grid size</strong>, enable automatic
            sizing, enter the TV diagonal and check the three reference squares with a ruler. At one inch
            per square they should span 76.2 mm. Use <strong>Map position</strong> to center the room.
          </p>
          <p>
            Choose <strong>Lock table</strong> before placing your pieces. The TV cannot detect movement.
            Use <strong>{groupedTools ? 'Tokens → Track miniatures' : 'Minis'}</strong> on the GM map to
            tell it where the pieces are. In Individual mode select a seat or press <strong>1–9</strong> and
            tap a destination. You can also move one party marker or paint manual fog. Doors, walls and
            movement pause still apply.
          </p>
          <p>
            Use <strong>Reposition miniatures</strong> to move the locked map. Lift pieces before moving,
            replace them on their numbered rings, then choose <strong>Finish &amp; lock</strong>. Keep track
            of unmarked pieces by hand.
          </p>
        </HelpTopic>
        <HelpTopic title="Set up a session">
          <p>
            Click the campaign name to start a new game or export a backup. In the starter adventure, open{' '}
            <strong>Scene notes</strong> at Emberfall Keep to begin. Save the lineup in{' '}
            <strong>Initiative options → Saved encounters</strong>.
          </p>
          <p>
            Choose <strong>Scenes → Add scene</strong> and enter a name. Keep <strong>Blank</strong> for a
            gray background, choose <strong>Dark</strong> for black or pick an illustration. The
            <strong> Map</strong> tab lets you add a separate map.
          </p>
          <p>
            Under <strong>Audio → Scene sound cues</strong>, follow scene changes to recall the local score
            and ambience. You can add your own short recordings under <strong>Soundboard</strong>.
          </p>
          <p>
            Open <strong>Table menu → Systems</strong> to choose a rules module or keep the neutral sheet.
            Click a name in initiative for health and conditions. Use the three dots to open the complete
            sheet.
          </p>
          <p>
            To play remotely, use <strong>Online room → Host online room</strong> on a running Adventure
            Frame server. Send the link to your players and assign each person a character.
          </p>
        </HelpTopic>
        <HelpTopic title="Workspace and turns">
          <p>
            Select the number beside a name to edit initiative. Press Enter to save or Escape to cancel. Use{' '}
            <strong>Sort by score</strong> to reorder combat while keeping the current turn. A crawling seat
            number moves the character in clockwise order.
          </p>
          <p>
            Choose <strong>Turns → Initiative options</strong> to manage the tracker. Choose{' '}
            <strong>Scenes → Scene settings → Map</strong> to preview grid opacity. Save the scene to apply
            your changes.
          </p>
          <p>
            Drag files into <strong>Files</strong> to organize artwork, handouts, music, sheets and PDF
            references. Star items you use often. Choose <strong>Export player copy</strong> for a sheet
            without private GM notes. Assigned online players get a filtered sheet.
          </p>
          <p>
            Choose <strong>Play The Dawn Thief</strong> from the campaign menu to try Shadowdark. Start with{' '}
            <strong>Journal → Embers Beneath the Sea</strong>. Take exploration turns clockwise, then choose{' '}
            <strong>Start combat</strong> when a fight begins. <strong>End combat</strong> returns to the
            paused crawl. <strong>Hide combat pane</strong> keeps turns running.
          </p>
        </HelpTopic>
        <HelpTopic title="Map controls">
          <p>
            Drag a token or pan empty space. Zoom with the wheel or pinch. Choose{' '}
            <strong>{groupedTools ? 'View → Fog of war' : 'Fog'}</strong> to paint fog,{' '}
            <strong>{groupedTools ? 'Ruler' : 'Measure'}</strong> for distance or{' '}
            <strong>{command('Draw', 'Ping the map')}</strong> to point something out. Right-click empty
            space to leave a tool. Undo works on movement, walls, lights, assets, drawings and fog. Changing
            a map during live play covers the replacement. Use <strong>Fog → Reveal</strong> to uncover it.
            Anything you already revealed may have been saved by the players.{' '}
            <strong>{command('Tokens', 'GM free move')}</strong> ignores walls and grid snapping until you
            switch scenes or click the badge. Players still follow movement rules.
          </p>
        </HelpTopic>
        <HelpTopic title="Token actions and player view">
          <p>
            Right-click a token or hold it with the hand tool on a touchscreen. Choose an HP amount in the
            center, then <strong>Damage</strong> or <strong>Heal</strong>. Use the other wedges for a torch,
            visibility and conditions. Open <strong>Details</strong> to adjust the light or edit the
            character.
          </p>
          <p>
            Press <strong>Space</strong> to pause token movement for everyone, including the GM. Press it
            again to resume. You can still adjust HP, run turns and pan. Torch clocks keep ticking.
          </p>
          <p>
            <strong>Shift-click</strong> to center player maps on a point. <strong>Shift-drag</strong> to
            pan the TV live and send the final view to online players. You can also choose{' '}
            <strong>{groupedTools ? 'View → Pan player view' : net.room ? 'Players' : 'Pan TV'}</strong> on
            the left. The frame shows the connected TV’s view.
          </p>
          <p>
            Drag an unlocked TV to pan just that view.{' '}
            <strong>Map position → Fine adjustments → Block dragging on TV</strong> stops TV drags.{' '}
            <strong>Lock table</strong> also protects the TV from GM camera commands.
          </p>
        </HelpTopic>
        <HelpTopic title="Map assets and secret pieces">
          <p>
            Click <strong>{command('Map', 'Map assets')}</strong>. Choose a prop, pick artwork from Files or
            upload an image. Set <strong>Place hidden</strong> before placing a secret. Click the map to
            place it. Use <strong>Keep placing</strong> for repeated copies and Escape to finish.
          </p>
          <p>
            Drag with the hand to move an asset. Click it to resize, rotate, hide or lock it. Use{' '}
            <strong>Map assets → On map</strong> to edit locked or overlapping pieces. A visible asset still
            needs a visible center. Draw a wall separately to block movement or sight.
          </p>
          <p>
            Click a token and choose <strong>Hide token</strong> for this scene. It leaves player
            initiative, sight and control until you reveal it. Use{' '}
            <strong>{command('Tokens', 'Manage tokens')} → Place new tokens hidden</strong> for an ambush.
            Hiding the character in Party affects all scenes.
          </p>
        </HelpTopic>
        <HelpTopic title="Walls and doors">
          <p>
            Choose <strong>Scenes → New map</strong> for slate, parchment or an upload. Under{' '}
            <strong>{groupedTools ? 'Walls' : 'More → Walls'}</strong>, drag to draw a wall or room. Tap a
            wall with the door or window tool. The hand opens and closes doors. Windows pass light and stop
            movement. Choose <strong>Adjust</strong> to drag a corner. <strong>Done</strong> hides the
            construction lines.
          </p>
          <p>
            Right-click the segment with Pan or Walls, or hold it in Walls on a touchscreen. Choose{' '}
            <strong>Wall</strong>, <strong>Window</strong> or <strong>Door</strong> and save. The endpoints
            stay in place.
          </p>
          <p>
            Choose <strong>Door</strong> and turn on <strong>Locked</strong>, <strong>Secret</strong> or
            both before placing it. Tap an existing door with that tool to change it. Secret doors look like
            walls to players. Reveal and unlock a door before opening it. The GM can also right-click any
            door marker to edit it.
          </p>
        </HelpTopic>
        <HelpTopic title="Lights, vision and torches">
          <p>
            In <strong>{lights} → Place</strong>, tap to add a radial light or drag to set its range. Drag a
            bulb to move it. Tap it to change brightness, color, range or shape.
            <strong> Defaults</strong> sets up the next lights. Drag from a cone’s source to aim it as you
            place it.
          </p>
          <p>
            Under <strong>{lights} → Vision</strong>, choose a token. Sight range limits how far it can see.
            Use 0 for unlimited distance on lit ground. Darkvision is the distance it can see without light.
            Use 0 to require light. This gives the token no torch.
          </p>
          <p>
            Turn on <strong>Global</strong> for a bright map. Walls and closed doors block sight. Turn it
            off for darkness. <strong>Options → Manual</strong> lets you control visibility with painted fog
            alone.
          </p>
          <p>
            Use <strong>{command('Tokens', 'Manage tokens')}</strong> to place a hero. Select a token and
            choose <strong>Light & vision</strong> to change its radius, tint, darkvision or optional timer.
            A spent torch goes out. Use <strong>Pass torch to</strong> to keep the remaining time when
            changing bearers. The Shadowdark party timer runs separately. In{' '}
            <strong>{command('View', 'Lighting')}</strong>, switch on <strong>Animate torchlight</strong> to
            change flicker intensity and speed. <strong>Settings → Performance → Battery</strong> keeps
            lights steady and reduces map resolution.
          </p>
          <p>
            Under <strong>Lighting</strong>, enable <strong>Remember explored ground</strong> for dim
            terrain. <strong>{command('View', 'Preview player sight')}</strong> checks party or individual
            sight. Painted fog always covers a square. For a working example, try{' '}
            <strong>Lighting → Try a torchlit dungeon</strong>.
          </p>
        </HelpTopic>
        <HelpTopic title="Keyboard shortcuts">
          {[
            ['Find a tool', '/ · Ctrl or ⌘ + K'],
            ['Pause / resume movement', 'Space'],
            ['Next / previous turn', 'N · Shift + N'],
            ['Token actions', 'Shift + F10'],
            ['Center player view', 'Shift + click'],
            ['Pan player view', 'Shift + drag'],
            ['Previous / next scene', '← · →'],
            ['Scene or battle map', 'M'],
            ['Open dice / journal', 'D · J'],
            ['Play or pause music', 'K'],
            ['Soundboard', 'S'],
            ['Toggle focus mode', 'F'],
            ['Black out player view', 'B'],
            ['Undo / redo map edit', 'Ctrl + Z · Ctrl + Y'],
            ['Close or go back', 'Esc'],
            ['Help', '?'],
          ].map(([label, key]) => (
            <div class="spread">
              <small>{label}</small>
              <kbd>{key}</kbd>
            </div>
          ))}
        </HelpTopic>
      </div>
      <Section title="About Adventure Frame">
        <small>
          Five original scores and two starter adventures are included. Local play works offline. Export
          your campaign for backups. Game titles belong to their respective owners. This independent play
          aid is unaffiliated with Wizards of the Coast and The Arcane Library.
        </small>
        <small>
          Fifth-edition mechanics are adapted from the{' '}
          <a
            href="https://dnd.wizards.com/resources/systems-reference-document"
            target="_blank"
            rel="noreferrer"
          >
            System Reference Document 5.1
          </a>{' '}
          by Wizards of the Coast LLC, licensed under{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
            CC BY 4.0
          </a>
          . Shadowdark RPG is a trademark of The Arcane Library, LLC.
        </small>
        <small>
          <a href={builtIn('notices.txt')} download="Adventure-Frame-notices.txt">
            Download license notices
          </a>
        </small>
      </Section>
    </Modal>
  )
}
