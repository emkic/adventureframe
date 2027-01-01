import { useState } from 'preact/hooks'
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  Check,
  Images,
  Layers,
  Monitor,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-preact'
import { Button, Field, IconBtn, Modal, Num, Tabs } from './bits'
import { ArtLibrary } from './library'
import { gallery, maps, plainScene } from './model'
import { back, game, imageSrc, inHandout, net, open, scene, shareHandouts } from './state'
import { monitor } from './television'
import { HandoutStage } from './handout-stage'
import {
  addToLayout,
  adjustHandout,
  autoLayout,
  displayedItems,
  handoutBoxes,
  maxHandouts,
  minHandoutSide,
  removeFromLayout,
  type Handout,
  type HandoutLayout,
} from './handouts'

type Picked = Handout & { key: string; name: string }
type Draft = { items: Picked[]; selected: number; layout: HandoutLayout; limit?: boolean }

function imageName(key: string) {
  return (
    game.files[key]?.name ||
    [...gallery, ...maps].find(([, k]) => k === key)?.[0] ||
    game.actors.find(a => a.portrait === key)?.name ||
    'Artwork'
  )
}
function initialDraft(): Draft {
  return {
    items: displayedItems(game.display).map((h, i) => {
      const matches = game.notes.filter(n => n.image === h.image && n.body === h.body)
      const note =
        matches.find(n => n.title === h.caption) ||
        (h.body && matches.length === 1 ? matches[0] : undefined)
      return {
        ...h,
        key: note ? 'note:' + note.id : h.body ? 'shared:' + i : 'art:' + h.image,
        name: note?.title || (h.body ? h.caption || 'Journal entry' : imageName(h.image)),
      }
    }),
    selected: 0,
    layout: game.display.handouts?.layout || autoLayout,
  }
}
function without(d: Draft, index: number): Draft {
  const items = d.items.filter((_, i) => i !== index)
  return {
    items,
    selected: Math.max(0, Math.min(d.selected - Number(d.selected > index), items.length - 1)),
    layout: removeFromLayout(d.layout, index),
  }
}

export function Handouts() {
  const [draft, edit] = useState(initialDraft)
  const { items, selected, layout } = draft
  const [group, tab] = useState('Artwork')
  const active = items[selected]
  const current = inHandout()
  const w = monitor?.viewportWidth || 1280,
    h = monitor?.viewportHeight || 720
  const boxes = handoutBoxes(items.length, layout, w / h)
  const rect = boxes[selected]
  const pick = (selected: number) => edit(prev => ({ ...prev, selected }))
  const arrange = (layout: HandoutLayout) => edit(prev => ({ ...prev, layout }))
  function toggle(item: Picked) {
    edit(prev => {
      const idx = prev.items.findIndex(it => it.key === item.key)
      if (idx !== -1) return without(prev, idx)
      if (prev.items.length >= maxHandouts) return { ...prev, limit: true }
      return { items: [...prev.items, item], selected: prev.items.length, layout: addToLayout(prev.layout) }
    })
  }
  function addArt(image: string) {
    toggle({ image, body: '', caption: '', key: 'art:' + image, name: imageName(image) })
  }
  function shift(by: number) {
    const next = selected + by
    if (next < 0 || next >= items.length) return
    const order = items.slice()
    ;[order[next], order[selected]] = [order[selected], order[next]]
    edit({ ...draft, items: order, selected: next })
  }
  const setMode = (mode: string) => {
    if (mode === 'row' || mode === 'auto' || mode === 'stack') arrange({ mode })
  }
  const label = (item: Picked) => item.caption || item.name
  const publish = game.display.blank ? 'Keep hidden' : current ? 'Update display' : 'Show to players'
  return (
    <Modal
      title="Share handouts"
      icon={Images}
      wide
      cls="handout-editor"
      footer={
        <>
          {current && (
            <Button
              label={displayedItems(game.display).length > 1 ? 'End handouts' : 'End handout'}
              click={() => {
                shareHandouts([])
                back()
              }}
            />
          )}
          <div class="fill" />
          <Button label="Cancel" click={back} />
          <Button
            label={publish}
            icon={Monitor}
            primary
            disabled={!items.length}
            click={() => {
              shareHandouts(items, layout)
              back()
            }}
          />
        </>
      }
    >
      <div class="handout-library">
        <Tabs items={['Artwork', 'Journal']} value={group} set={tab} />
        {group === 'Artwork' ? (
          <ArtLibrary
            all
            value={active?.image || ''}
            checked={items.filter(item => item.key.startsWith('art:')).map(h => h.image)}
            set={addArt}
          />
        ) : game.notes.length ? (
          <div class="handout-journal">
            <small>Players see the entire selected entry, including its image.</small>
            {game.notes.map(x => {
              const key = 'note:' + x.id,
                chosen = items.some(item => item.key === key)
              return (
                <button
                  key={x.id}
                  class={'touch-item ' + (chosen ? 'chosen' : '')}
                  aria-pressed={chosen}
                  disabled={!x.body && !x.image}
                  onClick={() =>
                    toggle({ key, name: x.title, caption: x.title, image: x.image, body: x.body })
                  }
                >
                  {x.image ? (
                    <img src={imageSrc(x.image)} alt="" loading="lazy" />
                  ) : (
                    <BookOpenText size={18} />
                  )}
                  <div>
                    <strong>{x.title}</strong>
                    <small>
                      {x.body.slice(0, 95)}
                      {x.body.length > 95 ? '…' : ''}
                    </small>
                  </div>
                  {chosen && <Check size={16} />}
                </button>
              )
            })}
          </div>
        ) : (
          <Button label="Create a journal entry" icon={Plus} click={() => open('newNote')} />
        )}
      </div>
      <div class="handout-workspace">
        <div class="handout-heading">
          <h3>Player preview</h3>
          {items.length > 0 && (
            <small>
              {items.length} / {maxHandouts}
            </small>
          )}
          <div class="fill" />
          {items.length > 1 && (
            <select
              aria-label="Handout layout"
              value={layout.mode}
              onChange={e => setMode(e.currentTarget.value)}
            >
              <option value="auto">Automatic</option>
              <option value="row">Side by side</option>
              <option value="stack">Stacked</option>
              {layout.mode === 'custom' && (
                <option value="custom" disabled>
                  Custom
                </option>
              )}
            </select>
          )}
          {layout.mode === 'custom' && (
            <button
              aria-label="Auto arrange"
              title="Auto arrange"
              class="btn small"
              onClick={() => arrange(autoLayout)}
            >
              <RotateCcw size={16} />
              <span>Auto arrange</span>
            </button>
          )}
        </div>
        <div
          class="handout-desk"
          style={{
            aspectRatio: w + '/' + h,
            maxWidth: 'calc(clamp(178px, 100dvh - 478px, 452px) * ' + w / h + ')',
          }}
        >
          {active ? (
            <HandoutStage
              items={items}
              layout={layout}
              src={imageSrc}
              screenWidth={w}
              selected={selected}
              select={pick}
              arrange={arrange}
            />
          ) : (
            <div class="handout-empty">
              <Images size={32} />
              <strong>Choose artwork or journal entries</strong>
              <span>Select several to show them together.</span>
              {!plainScene(scene().art) && (
                <Button
                  label="Use current scene art"
                  icon={Plus}
                  cls="small"
                  click={() => addArt(scene().art)}
                />
              )}
            </div>
          )}
        </div>
        {draft.limit && (
          <small class="handout-limit" role="alert">
            You can share up to {maxHandouts} handouts. Remove one to add another.
          </small>
        )}
        {active && (
          <>
            <small class="handout-instruction">
              {items.length === 1 && layout.mode === 'auto'
                ? 'Drag the corner to shrink it, or choose another handout to show both.'
                : 'Drag a handout to move it. Drag its corner to resize.'}
            </small>
            <div class="handout-actions">
              <select
                aria-label="Selected handout"
                value={String(selected)}
                onChange={e => pick(+e.currentTarget.value)}
              >
                {items.map((item, i) => (
                  <option key={item.key} value={String(i)}>
                    {i + 1} · {label(item)}
                  </option>
                ))}
              </select>
              {items.length > 1 &&
                (layout.mode === 'custom' ? (
                  <IconBtn
                    label="Bring handout to front"
                    icon={Layers}
                    onClick={() => arrange(adjustHandout(boxes, selected, false, 0, 0))}
                    disabled={rect.z === items.length - 1}
                  />
                ) : (
                  <>
                    <IconBtn
                      label="Move handout earlier"
                      icon={ArrowLeft}
                      disabled={!selected}
                      onClick={() => shift(-1)}
                    />
                    <IconBtn
                      label="Move handout later"
                      icon={ArrowRight}
                      disabled={selected === items.length - 1}
                      onClick={() => shift(1)}
                    />
                  </>
                ))}
              <IconBtn
                label="Remove handout"
                icon={Trash2}
                onClick={() => edit(without(draft, selected))}
              />
            </div>
            <Field
              label={active.body ? 'Shared title' : 'Caption (optional)'}
              value={active.caption}
              max={256}
              placeholder="Add a caption for players"
              set={caption =>
                edit({ ...draft, items: items.map((it, i) => (i === selected ? { ...it, caption } : it)) })
              }
            />
            <details class="handout-precise">
              <summary>Position and size</summary>
              <div key={active.key}>
                {(['x', 'y', 'w', 'h'] as const).map((k, i) => {
                  const resizing = i >= 2
                  const other = rect[(['w', 'h', 'x', 'y'] as const)[i]]
                  return (
                    <Num
                      key={k}
                      label={['Left %', 'Top %', 'Width %', 'Height %'][i]}
                      min={resizing ? minHandoutSide * 100 : 0}
                      max={+((1 - other) * 100).toFixed(4)}
                      step={0.1}
                      value={+(rect[k] * 100).toFixed(2)}
                      set={value => {
                        const delta = value / 100 - rect[k]
                        arrange(
                          adjustHandout(
                            boxes,
                            selected,
                            resizing,
                            i % 2 === 0 ? delta : 0,
                            i % 2 ? delta : 0,
                          ),
                        )
                      }}
                    />
                  )
                })}
              </div>
              <small>With a handout focused, use arrow keys to move or Shift + arrow keys to resize.</small>
            </details>
          </>
        )}
        <div class="handout-privacy" role="status">
          {game.display.blank
            ? 'Blackout is on. Changes stay hidden until you reveal the screen.'
            : !net.display && !net.room
              ? 'No player screen connected. You can prepare your handouts now and open the display later.'
              : 'Only you see edits until you choose ' +
                publish +
                '.' +
                (net.room ? ' The online room will see the same handouts.' : '')}
        </div>
      </div>
    </Modal>
  )
}
