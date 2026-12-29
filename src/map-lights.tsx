import { useState } from 'preact/hooks'
import {
  Check,
  Circle,
  Eye,
  Lightbulb,
  LightbulbOff,
  Moon,
  ScanEye,
  Settings2,
  SlidersHorizontal,
  Sun,
  Trash2,
  Triangle,
} from 'lucide-preact'
import { Button, CheckLine, IconBtn, Modal, Num, Slider } from './bits'
import { LightFields, preview } from './lights'
import {
  type Board,
  type LightSettings,
  type MapLight,
  type Point,
  clamp,
  fogged,
  mapLightLimit,
  uid,
} from './model'
import { back, board, change, checkpoint, game, open, toast, ui } from './state'
import { distanceInCells, dynamic, heading, torchPreset, type Sight } from './vision'

export type LightTool = 'place' | 'vision'

function defaults(b: Board): LightSettings {
  if (ui.lightDefaults) return ui.lightDefaults
  const { bright, range, color } = torchPreset(game.system, b.scale, b.unit)
  return { flame: { lit: true, bright, range, color }, arc: 360, direction: 0, brightness: 100 }
}

// Keep placement local during the gesture. One commit updates the map,
// exploration history, TV and undo stack when the GM releases the pointer.
export function planLight(
  b: Board,
  start: Point,
  end: Point,
  drag: boolean,
  original?: MapLight,
): MapLight {
  if (original) {
    return {
      ...original,
      x: clamp(original.x + end.x - start.x, 0, 1),
      y: clamp(original.y + end.y - start.y, 0, 1),
    }
  }
  const source = defaults(b)
  const light = { ...source, flame: { ...source.flame }, id: '', ...start }
  if (drag) {
    const range = clamp(+(distanceInCells(b, start, end) * b.scale).toFixed(1), 0.1, 100000)
    light.flame.bright = Math.min(range, +((range * source.flame.bright) / source.flame.range).toFixed(1))
    light.flame.range = range
    if (light.arc < 360) light.direction = +heading(b, start, end).toFixed(1)
  }
  return light
}

export function commitLight(b: Board, light: MapLight) {
  const current = light.id && b.lights?.find(l => l.id === light.id)
  if (light.id && !current) return
  if (!current && (b.lights?.length || 0) >= mapLightLimit)
    return toast('This map already has ' + mapLightLimit + ' fixed lights.', true)
  checkpoint()
  if (current) Object.assign(current, light)
  else {
    b.lights ??= []
    b.lights.push({ ...light, id: uid() })
    if (!dynamic(b)) b.vision = 'dark'
  }
  change()
  if (fogged(b, light)) toast('Painted fog covers this light. Reveal its square to light it.')
  else if (!current && b.lights?.length === 1 && b.vision === 'day')
    toast('Light placed. Turn off Global to see it in darkness.')
}

export function LightPalette({
  tool,
  pick,
  finish,
  draft,
  sight,
}: {
  tool: LightTool
  pick: (t: LightTool) => void
  finish: () => void
  draft: MapLight | null
  sight: Sight
}) {
  const b = board(),
    day = b.vision === 'day'
  const l = draft || defaults(b)
  const shape = l.arc === 360 ? 'Radial' : 'Cone'
  const status = day ? 'Global light' : dynamic(b) ? 'Darkness' : 'Manual fog'
  const hint = draft
    ? shape + ' · ' + l.flame.range + ' ' + b.unit + ' · ' + l.brightness + '%'
    : tool === 'vision'
      ? 'Choose a token to set its sight and darkvision.'
      : !dynamic(b)
        ? 'Place a light to turn on darkness. Drag to set its range.'
        : !sight.observers.length
          ? 'Players need an uncovered token with sight.'
          : sight.blockedLights.size
            ? 'Move lights off wall lines to restore their light.'
            : 'Tap to place or edit. Drag to set range or move a light.'
  return (
    <>
      <div class="mode-palette glass" role="group" aria-label="Light the map">
        <button
          aria-label="Place light"
          title="Place a light or drag to set its range"
          aria-pressed={tool === 'place'}
          onClick={() => pick('place')}
        >
          <Lightbulb size={17} />
          <span>Place</span>
        </button>
        <button
          aria-label="New light settings"
          title="Set the shape, range and brightness of new lights"
          onClick={() => open('mapLight')}
        >
          <SlidersHorizontal size={17} />
          <span>Defaults</span>
        </button>
        <button
          aria-label="Token vision"
          title="Select a token to set its vision"
          aria-pressed={tool === 'vision'}
          onClick={() => pick('vision')}
        >
          <ScanEye size={17} />
          <span>Vision</span>
        </button>
        <div class="tool-divider" />
        <button
          aria-label="Global illumination"
          title={day ? 'Switch to darkness' : 'Light all ground in sight. Walls still block sight.'}
          aria-pressed={day}
          onClick={() => {
            checkpoint()
            b.vision = day ? 'dark' : 'day'
            change()
            toast(
              day
                ? 'Darkness on. Players need light or darkvision.'
                : 'Global illumination on. Walls and closed doors still block sight.',
            )
          }}
        >
          <Sun size={17} />
          <span>Global</span>
        </button>
        <button
          aria-label="Lighting options"
          title="Lighting options, torches and painted fog"
          onClick={() => open('lighting')}
        >
          <Settings2 size={17} />
          <span>Options</span>
        </button>
        <button aria-label="Preview player sight" title="Preview player sight" onClick={() => preview()}>
          <Eye size={17} />
          <span>Preview</span>
        </button>
        <div class="tool-divider" />
        <button aria-label="Finish lights" title="Finish lights" onClick={finish}>
          <Check size={17} />
          <span>Done</span>
        </button>
      </div>
      <div class="mode-hint tool-extra glass">
        <strong>{status}</strong>
        <small>{hint}</small>
      </div>
    </>
  )
}

// Draft outlines are GM-only. The player view uses the occluded canvas mask.
function RangeGuide({ b, light: l }: { b: Board; light: MapLight }) {
  const rows = b.columns / b.aspect
  function path(units: number) {
    const r = units / b.scale
    if (!r) return null
    if (l.arc === 360) return <circle r={r} />
    const x = r * Math.cos((l.arc * Math.PI) / 360),
      y = r * Math.sin((l.arc * Math.PI) / 360)
    return (
      <path
        d={
          'M0,0 L' +
          x +
          ',' +
          -y +
          ' A' +
          r +
          ' ' +
          r +
          ' 0 ' +
          (l.arc > 180 ? 1 : 0) +
          ' 1 ' +
          x +
          ' ' +
          y +
          'Z'
        }
      />
    )
  }
  return (
    <svg
      class="light-guide"
      viewBox={'0 0 ' + b.columns + ' ' + rows}
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      <g
        transform={'translate(' + l.x * b.columns + ' ' + l.y * rows + ') rotate(' + l.direction + ')'}
        stroke={l.flame.color}
        fill={l.flame.color}
      >
        {path(l.flame.range)}
        {path(l.flame.bright)}
      </g>
    </svg>
  )
}
export function LightHandles({ b, draft, sight }: { b: Board; draft: MapLight | null; sight: Sight }) {
  const [selected, select] = useState('')
  const guide = draft || b.lights?.find(l => l.id === selected)
  return (
    <>
      {guide && <RangeGuide b={b} light={guide} />}
      {b.lights?.map((l, i) => {
        const p = draft?.id === l.id ? draft : l
        const on = p.flame.lit && p.brightness && !fogged(b, p) && !sight.blockedLights.has(p.id)
        const Icon = on ? Lightbulb : LightbulbOff
        const label = 'Edit light ' + (i + 1)
        return (
          <button
            key={l.id}
            class={'light-handle' + (on ? '' : ' off')}
            data-map-light={l.id}
            aria-label={label}
            title={label + ' · ' + p.flame.range + ' ' + b.unit + ' · ' + (on ? p.brightness + '%' : 'Off')}
            style={{ left: p.x * 100 + '%', top: p.y * 100 + '%', color: on ? p.flame.color : undefined }}
            onPointerEnter={() => select(l.id)}
            onPointerLeave={() => select('')}
            onFocus={() => select(l.id)}
            onBlur={() => select('')}
            onClick={e => {
              if (!e.detail) open('mapLight', l.id)
            }}
          >
            <Icon size={16} />
          </button>
        )
      })}
      {draft && !draft.id && (
        <span
          class="light-handle"
          aria-hidden="true"
          style={{ left: draft.x * 100 + '%', top: draft.y * 100 + '%', color: draft.flame.color }}
        >
          <Lightbulb size={16} />
        </span>
      )}
    </>
  )
}

export function MapLightEditor({ id }: { id: string }) {
  const b = board(),
    light = b.lights?.find(l => l.id === id)
  const [value, set] = useState<LightSettings>(() => structuredClone(light || defaults(b)))
  const { arc, brightness, direction, flame } = value
  const radial = arc === 360
  function apply() {
    const settings = { arc, brightness, direction, flame }
    if (light) commitLight(b, { ...light, ...settings })
    else ui.lightDefaults = settings
    back()
  }
  function remove() {
    checkpoint()
    b.lights = b.lights?.filter(l => l.id !== id)
    change()
    back()
    toast('Light removed. Undo restores it.')
  }
  return (
    <Modal
      title={light ? 'Map light' : 'New light settings'}
      icon={Lightbulb}
      footer={
        <>
          {light && <IconBtn label="Remove map light" icon={Trash2} onClick={remove} />}
          <div class="fill" />
          <Button label="Cancel" click={back} />
          <Button label={light ? 'Save light' : 'Use for new lights'} primary click={apply} />
        </>
      }
    >
      {light ? (
        <CheckLine
          label="Light on"
          value={flame.lit}
          set={lit => set({ ...value, flame: { ...flame, lit } })}
          hint="Drag its marker on the map to move it."
        />
      ) : (
        <small>
          Use these settings for lights you place next on this map. Existing lights stay as they are.
        </small>
      )}
      <div class="preset-line light-shape">
        <button aria-pressed={radial} onClick={() => set({ ...value, arc: 360 })}>
          <Circle size={16} /> Radial
        </button>
        <button aria-pressed={!radial} onClick={() => set({ ...value, arc: radial ? 90 : arc })}>
          <Triangle size={16} /> Cone
        </button>
      </div>
      {!radial && (
        <>
          <div class="line">
            <Num label="Beam width (°)" value={arc} min={5} max={359} set={arc => set({ ...value, arc })} />
            <Num
              label="Direction (°)"
              value={direction}
              min={0}
              max={360}
              step={0.1}
              set={direction => set({ ...value, direction })}
            />
          </div>
          <small>
            0° points right. Turn clockwise toward 90° down, 180° left or 270° up. Drag when placing to aim
            the beam.
          </small>
        </>
      )}
      <div class="light-brightness">
        <span>Brightness</span>
        <Slider
          label="Brightness"
          min={0}
          max={100}
          step={1}
          value={brightness}
          set={brightness => set({ ...value, brightness })}
        />
        <strong>{brightness}%</strong>
      </div>
      <LightFields f={flame} update={flame => set({ ...value, flame })} />
      {b.vision === 'day' && (
        <small class="line">
          <Sun size={16} />
          Global illumination is on. Switch it off to see the light in darkness.
        </small>
      )}
      {!brightness && (
        <small class="line">
          <Moon size={16} />
          At 0%, this light illuminates nothing.
        </small>
      )}
    </Modal>
  )
}
