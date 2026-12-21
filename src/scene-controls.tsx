import { useRef } from 'preact/hooks'
import { CheckLine, Num, Section, Slider } from './bits'
import { type Board, type Flicker } from './model'
import { steady } from './performance'

export const baseFlicker: Flicker = { enabled: false, intensity: 48, speed: 100 }
export const torchStyle = (f: Flicker) => ({
  '--glow-opacity': f.intensity / 100,
  '--glow-period': ((3.7 * 100) / f.speed).toFixed(2) + 's',
})
// Dragging a range should create one undo entry. A saved board may contain
// many trails, so don't deep copy the whole board for every thumb movement.
export function Adjustable({
  label,
  value,
  min,
  max = 100,
  unit = '%',
  set,
}: {
  label: string
  value: number
  min: number
  max?: number
  unit?: string
  set: (v: number, first: boolean) => void
}) {
  const dragging = useRef(false)
  function end() {
    dragging.current = false
  }
  function adjust(v: number) {
    if (value === v) return
    set(v, !dragging.current)
    dragging.current = true
  }
  return (
    <div class="range-edit" onPointerUp={end} onPointerCancel={end} onKeyUp={end} onFocusOut={end}>
      <span>{label}</span>
      <Slider label={label} value={value} min={min} max={max} step={1} set={adjust} />
      <div class="line">
        <Num compact label={label + ' value'} value={value} min={min} max={max} set={adjust} />
        {unit}
      </div>
    </div>
  )
}
export function GridOpacity({ b, set }: { b: Board; set: (v: number, first: boolean) => void }) {
  return <Adjustable label="Grid opacity" min={0} value={b.gridOpacity ?? 40} set={set} />
}
export function TorchEffects({ b, set }: { b: Board; set: (v: Flicker, first: boolean) => void }) {
  const f = b.flicker ?? baseFlicker
  return (
    <Section title="Torchlight">
      <CheckLine
        label="Animate torchlight"
        hint="Flicker within the existing light. Sight, range and real-time clocks stay unchanged."
        value={f.enabled}
        set={enabled => set({ ...f, enabled }, true)}
      />
      {f.enabled && (
        <>
          <Adjustable
            label="Flicker intensity"
            min={0}
            value={f.intensity}
            set={(intensity, first) => set({ ...f, intensity }, first)}
          />
          <Adjustable
            label="Animation speed"
            min={25}
            max={250}
            value={f.speed}
            set={(speed, first) => set({ ...f, speed }, first)}
          />
          {steady() || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? (
            <small>Motion is reduced on this device. Check Performance or your system settings.</small>
          ) : (
            <div class="flame-preview" aria-hidden="true">
              <i class="flicker-layer" style={torchStyle(f)} />
            </div>
          )}
        </>
      )}
    </Section>
  )
}
