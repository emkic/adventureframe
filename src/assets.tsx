import { useState } from 'preact/hooks'
import {
  BringToFront,
  Check,
  Copy,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Lock,
  LockOpen,
  Minus,
  Package,
  Plus,
  Repeat,
  RotateCw,
  SendToBack,
  Trash2,
  Upload,
  X,
} from 'lucide-preact'
import { clamp, uid, type Board, type MapAsset, type Point } from './model'
import {
  back,
  board,
  change,
  checkpoint,
  close,
  game,
  imageSrc,
  open,
  refresh,
  toast,
  ui,
  upload,
} from './state'
import { Button, CheckLine, Field, FileBtn, IconBtn, Modal, Num, Section, Slider, Tabs } from './bits'
import { items, labels, type LibraryItem } from './catalog'
import { assetLimit, atlas, makeAsset, permittedAssets, propIndex, props } from './props'
import type { Sight } from './vision'

export function beginAsset(a: MapAsset, repeat = false) {
  if ((board().assets?.length || 0) >= assetLimit)
    return toast('This map already has ' + assetLimit + ' assets.', true)
  ui.mobile = false
  game.view = 'board'
  ui.assetDraft = { ...a, id: uid(), locked: false }
  ui.assetRepeat = repeat
  ui.placement = ui.eyes = ''
  close()
  // Entering the map is visible. The draft stays on the GM screen.
  change()
}
export function fromLibrary(item: LibraryItem, hidden = true) {
  const aspect =
    game.files[item.id]?.aspect || (item.kind === 'Portraits' ? 1 : item.kind === 'Maps' ? 1.5 : 16 / 9)
  return makeAsset(item.id, item.name, Math.min(3, 3 * aspect), aspect, hidden)
}
export function commitAsset(p: Point) {
  const b = board()
  const draft = ui.assetDraft
  if (!draft) return
  if (/^[a-f0-9]{28}$/.test(draft.src) && !game.files[draft.src]) {
    ui.assetDraft = null
    return toast('That image has been removed from Files.', true)
  }
  if ((b.assets?.length || 0) >= assetLimit) {
    ui.assetDraft = null
    return toast('Remove an asset before placing another.', true)
  }
  checkpoint()
  b.assets ??= []
  b.assets.push({ ...draft, ...p, id: uid() })
  if (!ui.assetRepeat) ui.assetDraft = null
  change()
}
export function editAsset(a: MapAsset, update: Partial<MapAsset>) {
  checkpoint()
  Object.assign(a, update)
  change()
}
function layer(a: MapAsset, front: boolean) {
  const list = board().assets!
  checkpoint()
  list.splice(list.indexOf(a), 1)
  if (front) list.push(a)
  else list.unshift(a)
  change()
}
function remove(a: MapAsset) {
  checkpoint()
  board().assets = board().assets?.filter(item => item.id !== a.id)
  back()
  change()
}
function AssetImage({ src, flip = false }: { src: string; flip?: boolean }) {
  const i = propIndex(src)
  return (
    <span class={'asset-image ' + (flip ? 'reflected' : '')}>
      <img
        alt=""
        src={imageSrc(i === -1 ? src : atlas)}
        draggable={false}
        style={
          i === -1
            ? undefined
            : {
                width: '400%',
                height: '300%',
                left: -(i % 4) * 100 + '%',
                top: -Math.floor(i / 4) * 100 + '%',
              }
        }
      />
    </span>
  )
}
function AssetTile({ a, select }: { a: MapAsset; select: () => void }) {
  return (
    <button class="prop-tile" aria-label={'Place ' + a.name} title={a.name} onClick={select}>
      <div class="asset-thumb" style={{ aspectRatio: String(a.aspect) }}>
        <AssetImage src={a.src} />
      </div>
      <span>{a.name}</span>
    </button>
  )
}
export function AssetLibrary({ initial }: { initial: string }) {
  const [tab, pick] = useState(initial === 'placed' ? 'On map' : 'Props')
  const [search, find] = useState('')
  const [limit, more] = useState(48)
  const [folder, filter] = useState('')
  const [hidden, hide] = useState(ui.hideNewAssets)
  const [repeat, repeatMode] = useState(false)
  const placed = board().assets || []
  const query = search.toLowerCase().trim()
  const match = (name: string) => !query || name.toLowerCase().includes(query)
  const files =
    tab === 'Artwork'
      ? items(game).filter(f => {
          if (!['Maps', 'Artwork', 'Portraits'].includes(f.kind)) return false
          const info = labels(game, f.key)
          return (
            (!folder ||
              (folder === '*' ? info.star : folder === '+' ? !f.built : info.folder === folder)) &&
            match([f.name, ...(info.tags || [])].join(' '))
          )
        })
      : []
  const selection =
    tab === 'Props'
      ? props.flatMap(([name, size], i) =>
          match(name) ? [makeAsset('prop:' + i, name, size, 1, hidden)] : [],
        )
      : files.slice(0, limit).map(item => fromLibrary(item, hidden))
  const active = placed.filter(a => match(a.name)).reverse()
  return (
    <Modal
      title="Map assets"
      icon={Package}
      wide
      cls="asset-library"
      footer={
        <>
          <FileBtn
            label="Upload image"
            icon={Upload}
            onFile={f =>
              upload(f, key => {
                const m = game.files[key]
                beginAsset(makeAsset(key, m.name, Math.min(3, 3 * m.aspect), m.aspect, hidden), repeat)
              })
            }
          />
          <div class="fill" />
          <Button label="Done" primary click={back} />
        </>
      }
    >
      <Tabs
        value={tab}
        items={['Props', 'Artwork', 'On map']}
        set={k => {
          pick(k)
          find('')
          more(48)
        }}
      />
      {tab === 'On map' ? (
        <>
          <div class="spread">
            <strong>
              {placed.length} placed · {placed.filter(a => a.hidden).length} GM only
            </strong>
            <small>Front to back</small>
          </div>
          {!!placed.length && (
            <input
              aria-label="Search placed assets"
              type="search"
              value={search}
              onInput={e => find(e.currentTarget.value)}
              placeholder="Find a placed asset…"
            />
          )}
          {!active.length && (
            <div class="quiet">
              {!placed.length
                ? 'Choose Props or Artwork to place your first asset.'
                : 'No matching assets on this map.'}
            </div>
          )}
          <div class="placed-assets">
            {active.map(a => (
              <div class="placed-row" key={a.id}>
                <button
                  class="asset-summary"
                  aria-label={'Edit ' + a.name + ' asset'}
                  onClick={() => open('asset', a.id)}
                >
                  <span class="asset-mini">
                    <AssetImage src={a.src} flip={a.flip} />
                  </span>
                  <span class="stack">
                    <strong>{a.name}</strong>
                    <small>
                      {a.hidden ? 'GM only' : 'Players'} · {+a.width.toFixed(2)} cells · {a.angle}°
                    </small>
                  </span>
                </button>
                <IconBtn
                  label={(a.locked ? 'Unlock ' : 'Lock ') + a.name}
                  icon={a.locked ? Lock : LockOpen}
                  active={a.locked}
                  onClick={() => editAsset(a, { locked: !a.locked })}
                />
                <IconBtn
                  label={(a.hidden ? 'Reveal ' : 'Hide ') + a.name + ' asset'}
                  icon={a.hidden ? EyeOff : Eye}
                  active={a.hidden}
                  onClick={() => editAsset(a, { hidden: !a.hidden })}
                />
              </div>
            ))}
          </div>
          <small>
            Locked assets let you pan and move pieces over them. Choose a name to edit it. Revealed assets
            still respect fog, walls and lighting.
          </small>
        </>
      ) : (
        <>
          <div class="asset-options">
            <CheckLine
              label="Place hidden"
              hint="Only the GM will see new assets."
              value={hidden}
              set={v => {
                ui.hideNewAssets = v
                hide(v)
              }}
            />
            <CheckLine
              label="Keep placing"
              hint="Place more than one copy."
              value={repeat}
              set={repeatMode}
            />
          </div>
          {tab === 'Artwork' && (
            <div class="line asset-filters">
              <input
                type="search"
                placeholder="Search names and tags…"
                aria-label="Search artwork for map"
                value={search}
                onInput={e => {
                  find(e.currentTarget.value)
                  more(48)
                }}
              />
              <select
                aria-label="Source folder"
                value={folder}
                onChange={e => {
                  filter(e.currentTarget.value)
                  more(48)
                }}
              >
                <option value="">All artwork</option>
                <option value="+">Uploaded</option>
                <option value="*">Starred</option>
                {game.folders?.map(f => (
                  <option value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
          )}
          <div class="asset-tiles">
            {selection.map(a => (
              <AssetTile key={a.src} a={a} select={() => beginAsset(a, repeat)} />
            ))}
          </div>
          {!selection.length && <small>No matching artwork. Upload a PNG, WebP or other image.</small>}
          {tab === 'Artwork' && files.length > limit && (
            <Button label="Show more" click={() => more(limit + 48)} />
          )}
          <small>
            Choose an image, then click the map. Use the hand to drag it or click to edit. Add walls
            separately for objects that block sight or movement.
          </small>
        </>
      )}
    </Modal>
  )
}
export function AssetEditor({ a }: { a: MapAsset }) {
  const [data, set] = useState({ ...a })
  const update = (patch: Partial<MapAsset>) => set(v => ({ ...v, ...patch }))
  const list = board().assets!
  return (
    <Modal
      title="Edit asset"
      icon={Package}
      footer={
        <>
          <IconBtn label="Remove asset" class="red" icon={Trash2} onClick={() => remove(a)} />
          <div class="fill" />
          <Button label="Cancel" click={back} />
          <Button
            label="Save asset"
            icon={Check}
            disabled={!data.name.trim()}
            primary
            click={() => {
              editAsset(a, { ...data, name: data.name.trim() })
              back()
            }}
          />
        </>
      }
    >
      <div class="asset-edit">
        <div class="prop-preview">
          <div
            style={{
              width: Math.min(80, 80 * a.aspect) + '%',
              aspectRatio: String(a.aspect),
              transform: 'rotate(' + data.angle + 'deg)',
              opacity: data.opacity / 100,
            }}
          >
            <AssetImage src={a.src} flip={data.flip} />
          </div>
        </div>
        <div class="stack">
          <Field label="Asset name" value={data.name} max={90} set={name => update({ name })} />
          <Button
            label={a.hidden ? 'Reveal asset' : 'Hide asset'}
            icon={a.hidden ? Eye : EyeOff}
            click={() => {
              editAsset(a, { hidden: !a.hidden })
              update({ hidden: a.hidden })
            }}
          />
        </div>
      </div>
      <small>
        {a.hidden
          ? 'GM only. Revealing shares this asset where the map is visible.'
          : 'Players can see this asset in visible terrain. Hiding removes it from player views.'}{' '}
        Visibility changes immediately.
      </small>
      <div class="line asset-controls">
        <Num
          label="Width in cells"
          min={0.25}
          max={80}
          step={0.25}
          value={data.width}
          set={width => update({ width })}
        />
        <Num label="Rotation (°)" min={0} max={359} value={data.angle} set={angle => update({ angle })} />
        <IconBtn
          label="Rotate 90°"
          icon={RotateCw}
          onClick={() => update({ angle: (data.angle + 90) % 360 })}
        />
        <IconBtn
          label="Flip horizontally"
          icon={FlipHorizontal2}
          pressed={!!data.flip}
          active={data.flip}
          onClick={() => update({ flip: !data.flip })}
        />
      </div>
      <Section title={'Opacity · ' + data.opacity + '%'}>
        <Slider
          label="Asset opacity"
          value={data.opacity}
          min={5}
          max={100}
          step={1}
          set={opacity => update({ opacity })}
        />
      </Section>
      <CheckLine
        label="Lock position"
        value={data.locked}
        set={locked => update({ locked })}
        hint="Use Map assets → On map to edit a locked object."
      />
      <div class="wrap">
        <Button
          label="Bring to front"
          cls="small"
          disabled={list.at(-1) === a}
          icon={BringToFront}
          click={() => layer(a, true)}
        />
        <Button
          label="Send to back"
          cls="small"
          disabled={list[0] === a}
          icon={SendToBack}
          click={() => layer(a, false)}
        />
        <Button
          label="Duplicate"
          cls="small"
          icon={Copy}
          click={() => beginAsset({ ...data, name: data.name.trim() || a.name })}
        />
      </div>
      <small>
        Layer controls take effect immediately. All assets sit below grid lines and tokens. Use Undo on the
        map to reverse a change.
      </small>
    </Modal>
  )
}
export function PlacementBar({ a, exit }: { a: MapAsset; exit: () => void }) {
  function patch(values: Partial<MapAsset>) {
    Object.assign(a, values)
    refresh()
  }
  return (
    <div class="asset-place glass">
      <span class="asset-mini">
        <AssetImage src={a.src} flip={a.flip} />
      </span>
      <div>
        <b>{a.name}</b>
        <small>
          {a.hidden ? 'GM only' : 'Players'} · {+a.width.toFixed(2)} cells
        </small>
      </div>
      <IconBtn
        label="Shrink asset"
        icon={Minus}
        onClick={() => patch({ width: clamp(+(a.width - 0.25).toFixed(2), 0.25, 80) })}
      />
      <IconBtn
        label="Enlarge asset"
        icon={Plus}
        onClick={() => patch({ width: clamp(+(a.width + 0.25).toFixed(2), 0.25, 80) })}
      />
      <IconBtn
        label="Rotate before placing"
        icon={RotateCw}
        onClick={() => patch({ angle: (a.angle + 90) % 360 })}
      />
      <IconBtn
        label={a.hidden ? 'Place visibly' : 'Place hidden'}
        pressed={a.hidden}
        icon={a.hidden ? EyeOff : Eye}
        active={a.hidden}
        onClick={() => patch({ hidden: !a.hidden })}
      />
      <IconBtn
        label="Keep placing"
        pressed={ui.assetRepeat}
        icon={Repeat}
        active={ui.assetRepeat}
        onClick={() => {
          ui.assetRepeat = !ui.assetRepeat
          refresh()
        }}
      />
      <IconBtn label="Finish placing assets" icon={X} onClick={exit} />
    </div>
  )
}
export function AssetLayer({
  b,
  preview,
  sight,
  interactive,
  drag,
  draft,
}: {
  b: Board
  preview: boolean
  sight: Sight
  interactive: boolean
  drag: MapAsset | null
  draft: MapAsset | null
}) {
  const list = preview ? permittedAssets(b, sight) : b.assets || []
  if (!list.length && !draft) return null
  return (
    <div class="prop-layer">
      {[...list, ...(draft ? [draft] : [])].map(src => {
        const a = drag?.id === src.id ? drag : src
        const active = interactive && !a.locked && !draft
        return (
          <button
            class={'map-prop ' + (a.hidden ? 'gm-only ' : '') + (a === draft ? 'draft' : '')}
            type="button"
            key={a.id}
            aria-label={a.name + ' asset'}
            data-asset={a.id}
            title={a.name + (a.hidden ? ' · GM only' : '') + (a.locked ? ' · Locked' : '')}
            tabIndex={active ? 0 : -1}
            style={{
              left: a.x * 100 + '%',
              top: a.y * 100 + '%',
              width: (a.width * 100) / b.columns + '%',
              aspectRatio: String(a.aspect),
              pointerEvents: active ? 'auto' : 'none',
              transform: 'translate(-50%,-50%) rotate(' + a.angle + 'deg)',
            }}
            onKeyDown={e => {
              if (!active || e.ctrlKey || e.metaKey) return
              const d: Record<string, number[]> = {
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
              }
              const delta = d[e.key]
              if (delta)
                editAsset(a, {
                  x: clamp(a.x + delta[0] / b.columns, 0, 1),
                  y: clamp(a.y + (delta[1] * b.aspect) / b.columns, 0, 1),
                })
              else if (e.key === 'Enter') open('asset', a.id)
              else if (e.key.toLowerCase() === 'h') editAsset(a, { hidden: !a.hidden })
              else return
              e.preventDefault()
              e.stopPropagation()
            }}
          >
            <span class="prop-opacity" style={{ opacity: (a.opacity / 100) * (a.hidden ? 0.58 : 1) }}>
              <AssetImage src={a.src} flip={a.flip} />
            </span>
            {a.hidden && (
              <i class="concealed-mark" style={{ transform: 'rotate(' + -a.angle + 'deg)' }}>
                <EyeOff size={12} />
              </i>
            )}
          </button>
        )
      })}
    </div>
  )
}
