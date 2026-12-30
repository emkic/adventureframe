import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import {
  ArrowLeft,
  ArrowRight,
  ArrowDown,
  ArrowUp,
  Check,
  Crosshair,
  Move,
  Hand,
  Scan,
  Plus,
  Minus,
  Eye,
  EyeOff,
  Hexagon,
  RotateCcw,
} from 'lucide-preact'
import { hexAt, hexCenter } from '../server/hex.mjs'
import { Button, CheckLine, IconBtn, Modal, Num, Picker, Slider, useSize } from './bits'
import { anchorHex, traceHex } from './hex-fit'
import { paintHexGrid, maxHexColumns, type HexTravel } from './hex'
import { clamp, type Board, type Point } from './model'
import { imageSrc } from './state'

type Mode = 'trace' | 'shift' | 'pan'
type Trace = { a: Point; b?: Point }
type Gesture = {
  id: number
  kind: Mode | 'a' | 'b'
  start: Point
  view: Point
  anchor: Point
  prior: Trace | null
  moved: boolean
}
const middle = { x: 0.5, y: 0.5 }
const round = (v: number) => +v.toFixed(4)
const themes = ['#71ffdd', '#ffce60', '#fc8dc6', '#ffffff']

export function HexAlignment({
  b,
  initial,
  apply,
  cancel,
}: {
  b: Board
  initial: HexTravel
  apply: (h: HexTravel) => void
  cancel: () => void
}) {
  const [box, size] = useSize<HTMLDivElement>()
  const overlay = useRef<HTMLCanvasElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const [grid, set] = useState(initial)
  const [marks, mark] = useState<Trace | null>(null)
  const [steps, count] = useState(1)
  const [tilt, rotate] = useState(false)
  const [mode, tool] = useState<Mode>('trace')
  const [pending, waitForSecond] = useState(false)
  const [zoom, magnify] = useState(1)
  const [view, aim] = useState(middle)
  const [problem, warn] = useState('')
  const [loadError, fail] = useState(false)
  const [color, ink] = useState(themes[0])
  const [opacity, fade] = useState(78)
  const [lines, show] = useState(true)
  const [imageWidth, loaded] = useState(0)
  const hasImage = !!b.image && b.image !== 'paper'
  // On a plain map use the original square grid as a reference for nudging.
  const resolution = hasImage ? imageWidth : Math.round(b.columns * 100)
  const aspect = b.aspect,
    width = Math.min(size.width, size.height * aspect) * zoom,
    height = width / aspect
  const left = size.width / 2 - view.x * width,
    top = size.height / 2 - view.y * height
  const density = Math.min(2, window.devicePixelRatio || 1)
  const board = { ...b, hex: grid }
  const anchor = marks?.a ?? hexCenter(board, hexAt(board, middle))
  const pitch = resolution / grid.columns
  const limit = maxHexColumns(aspect, grid.stretch)
  const point = (p: Point) => ({ x: left + p.x * width, y: top + p.y * height })
  const [first, second] = [marks && point(marks.a), marks?.b && point(marks.b)]

  // The canvas is only as large as the window onto the map, even at 16× zoom.
  // Use the exact grid painter used by the tabletop and shared terrain.
  useLayoutEffect(() => {
    const canvas = overlay.current
    if (!canvas || !width) return
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (!lines) return
    ctx.save()
    ctx.beginPath()
    ctx.rect(left * density, top * density, width * density, height * density)
    ctx.clip()
    paintHexGrid(ctx, { ...b, hex: grid }, mode === 'trace' && !marks?.b ? opacity * 0.3 : opacity, {
      x: left * density,
      y: top * density,
      width: width * density,
      ink: color,
      density,
    })
    ctx.restore()
  }, [
    grid,
    b,
    mode,
    marks?.b,
    opacity,
    color,
    lines,
    width,
    height,
    left,
    top,
    density,
    size.width,
    size.height,
  ])

  function local(p: MouseEvent) {
    const rect = box.current!.getBoundingClientRect()
    return { x: p.clientX - rect.left, y: p.clientY - rect.top }
  }
  function map(p: Point) {
    return { x: clamp((p.x - left) / width, 0, 1), y: clamp((p.y - top) / height, 0, 1) }
  }
  function zoomAt(level: number, around?: Point) {
    const n = clamp(level, 1, 16)
    if (n === 1) aim(middle)
    else if (around && width) {
      const k = 1 - zoom / n
      aim({
        x: clamp(view.x + ((around.x - size.width / 2) * k) / width, 0, 1),
        y: clamp(view.y + ((around.y - size.height / 2) * k) / height, 0, 1),
      })
    }
    magnify(n)
  }
  function measure(t: Trace, n = steps, angled = tilt) {
    mark(t)
    waitForSecond(!t.b)
    warn('')
    if (!t.b) return false
    const next = traceHex(grid, aspect, t.a, t.b, n, angled)
    if (!next) {
      warn(
        'Check the number of steps or pick two different centers. This map fits 2–' +
          maxHexColumns(aspect) +
          ' spacings across.',
      )
      return false
    }
    set(next)
    show(true)
    return true
  }
  function tune(delta: Partial<HexTravel>, p = anchor) {
    const next = { ...grid, ...delta }
    next.columns = clamp(next.columns, 2, maxHexColumns(aspect, next.stretch))
    set(anchorHex(next, aspect, p))
    mark({ a: p })
    waitForSecond(false)
    tool('shift')
    warn('')
    show(true)
  }
  function nudge(x: number, y: number) {
    if (!resolution) return
    tune({}, { x: anchor.x + x / resolution, y: anchor.y + (y * aspect) / resolution })
  }
  function begin(e: PointerEvent & { currentTarget: HTMLDivElement }) {
    if (gesture.current || e.button > 1 || !width) return
    const p = local(e)
    const near = (v?: Point | null) =>
      v && Math.hypot(p.x - v.x, p.y - v.y) < (e.pointerType === 'touch' ? 17 : 10)
    const kind =
      e.button === 1 || mode === 'pan'
        ? 'pan'
        : marks?.b && near(first)
          ? 'a'
          : marks?.b && near(second)
            ? 'b'
            : mode
    if (kind !== 'pan' && (p.x < left || p.y < top || p.x > left + width || p.y > top + height)) return
    e.preventDefault()
    e.currentTarget.focus({ preventScroll: true })
    e.currentTarget.setPointerCapture(e.pointerId)
    gesture.current = { id: e.pointerId, kind, start: p, view, anchor, prior: marks, moved: false }
  }
  function drag(e: PointerEvent, finish = false) {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    const p = local(e)
    const dx = p.x - g.start.x,
      dy = p.y - g.start.y
    if (!g.moved && Math.hypot(dx, dy) > 4) g.moved = true
    if (!g.moved && !finish) return
    if (g.kind === 'pan') {
      aim({ x: clamp(g.view.x - dx / width, 0, 1), y: clamp(g.view.y - dy / height, 0, 1) })
      return
    }
    if (g.kind === 'shift') {
      if (g.moved) tune({}, { x: g.anchor.x + dx / width, y: g.anchor.y + dy / height })
      return
    }
    if (g.kind === 'a' || g.kind === 'b') {
      if (g.moved && g.prior) measure({ ...g.prior, [g.kind]: map(p) })
      return
    }
    const t = g.moved
      ? { a: map(g.start), b: map(p) }
      : g.prior && !g.prior.b
        ? { a: g.prior.a, b: map(p) }
        : { a: map(p) }
    if (measure(t) && finish) tool('shift')
  }
  function choose(next: Mode) {
    if (next === 'trace') {
      if (!pending || mode !== 'pan') {
        mark(null)
        waitForSecond(false)
      }
      warn('')
      show(true)
    } else if (next === 'shift' && pending) {
      tune({})
    }
    tool(next)
  }
  function reset() {
    set(initial)
    waitForSecond(false)
    mark(null)
    count(1)
    rotate(false)
    choose('trace')
    zoomAt(1)
  }
  const prompt =
    mode === 'pan'
      ? pending
        ? 'Pan the map, then use Pick centers to place B.'
        : 'Drag the map to inspect another area.'
      : mode === 'shift'
        ? marks?.b
          ? 'Drag A or B to refine the fit. Drag elsewhere to shift the grid.'
          : 'Drag anywhere to shift the grid. Check both edges of the map.'
        : marks && !marks.b
          ? steps === 1
            ? 'Click the center of a neighboring hex.'
            : `Click the center ${steps} steps away along a straight row.`
          : 'Click two neighboring hex centers, or drag from one center to the next.'
  return (
    <Modal
      wide
      title="Align hex grid"
      icon={Hexagon}
      cls="align-dialog hex-align"
      dismiss={cancel}
      footer={
        <>
          <Button label="Reset" icon={RotateCcw} click={reset} />
          <div class="fill" />
          <Button label="Cancel" click={cancel} />
          <Button
            label="Use alignment"
            icon={Check}
            primary
            disabled={!!problem || loadError || !resolution || pending}
            click={() => apply(grid)}
          />
        </>
      }
    >
      <div class="hex-fit-tools">
        <div class="hex-operations">
          {(
            [
              ['trace', Crosshair, 'Pick centers'],
              ['shift', Move, 'Drag grid'],
              ['pan', Hand, 'Pan'],
            ] as const
          ).map(([id, Icon, label]) => (
            <button key={id} class="btn small" aria-pressed={mode === id} onClick={() => choose(id)}>
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
        <div class="hex-view-controls">
          <IconBtn
            icon={Minus}
            label="Zoom out of map"
            disabled={zoom <= 1}
            onClick={() => zoomAt(zoom / 2)}
          />
          <small>{+zoom.toFixed(1)}×</small>
          <IconBtn
            icon={Plus}
            label="Zoom into map"
            disabled={zoom >= 16}
            onClick={() => zoomAt(zoom * 2)}
          />
          <IconBtn icon={Scan} label="Fit map" onClick={() => zoomAt(1)} />
          <IconBtn
            icon={lines ? Eye : EyeOff}
            pressed={lines}
            label="Preview grid lines"
            onClick={() => show(!lines)}
          />
        </div>
      </div>
      <div class="hex-fit-layout">
        <div class="hex-fit-map">
          <p aria-live="polite">
            <strong>{prompt}</strong>
          </p>
          <div
            class={'hex-fit-window ' + mode}
            role="group"
            aria-label="Align hexes on map"
            ref={box}
            tabIndex={0}
            title="Arrow keys nudge one pixel. Hold Shift for tenths."
            onKeyDown={e => {
              const dir = (
                { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] } as Record<
                  string,
                  number[]
                >
              )[e.key]
              if (!dir) return
              e.preventDefault()
              const d = e.shiftKey ? 0.1 : 1
              nudge(dir[0] * d, dir[1] * d)
            }}
            onWheel={e => {
              e.preventDefault()
              if (!gesture.current) zoomAt(zoom * (e.deltaY < 0 ? 1.25 : 0.8), local(e))
            }}
            onPointerDown={begin}
            onPointerMove={e => drag(e)}
            onPointerCancel={() => {
              gesture.current = null
            }}
            onPointerUp={e => {
              drag(e, true)
              gesture.current = null
            }}
          >
            <div
              class={'hex-fit-art ' + (b.image === 'paper' ? 'paper' : '')}
              style={{ left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px' }}
            >
              {hasImage && (
                <img
                  src={imageSrc(b.image)}
                  alt="Map to align"
                  draggable={false}
                  onLoad={e => loaded(e.currentTarget.naturalWidth)}
                  onError={() => fail(true)}
                />
              )}
            </div>
            <canvas
              width={Math.round(size.width * density)}
              height={Math.round(size.height * density)}
              ref={overlay}
              aria-hidden="true"
            />
            {first && lines && (
              <svg aria-hidden="true">
                {second && (
                  <line
                    x1={first.x}
                    y1={first.y}
                    x2={second.x}
                    y2={second.y}
                    stroke="#ffd083"
                    stroke-width="2"
                    stroke-dasharray="5 4"
                  />
                )}
                {[first, second].map(
                  (v, i) =>
                    v && (
                      <g transform={'translate(' + v.x + ',' + v.y + ')'}>
                        <circle r="9" fill="#16130a70" stroke="#201914" stroke-width="4" />
                        <circle r="9" fill="none" stroke="#ffd083" stroke-width="2" />
                        <circle r="2" fill="#fff" />
                        <text
                          x="0"
                          y="-16"
                          text-anchor="middle"
                          fill="#ffda95"
                          stroke="#0c0c10"
                          stroke-width="3"
                          paint-order="stroke"
                          font-size="14"
                          font-weight="700"
                        >
                          {i ? 'B' : 'A'}
                        </text>
                      </g>
                    ),
                )}
              </svg>
            )}
            {(problem || loadError) && (
              <small role="alert">{loadError ? 'Could not open this map.' : problem}</small>
            )}
          </div>
          <div class="hex-overlay-controls">
            <div class="hex-colors">
              {themes.map((c, i) => (
                <button
                  style={{ background: c }}
                  aria-pressed={c === color}
                  aria-label={['Mint', 'Gold', 'Pink', 'White'][i] + ' preview lines'}
                  onClick={() => {
                    ink(c)
                    show(true)
                  }}
                />
              ))}
            </div>
            <Slider
              label="Preview line opacity"
              min={10}
              max={100}
              step={5}
              value={opacity}
              set={v => {
                fade(v)
                show(true)
              }}
            />
            <small>GM preview</small>
          </div>
        </div>
        <div class="hex-fit-panel">
          <div>
            <Num
              label="Steps between centers"
              value={steps}
              min={1}
              max={999}
              set={v => {
                count(v)
                if (marks?.b) measure(marks, v)
              }}
            />
            <small>
              Neighbors are 1 step apart. For a closer fit, span a straight row of 6 centers and enter 5.
            </small>
          </div>
          <CheckLine
            label="Match printed tilt"
            hint="For rotated scans."
            value={tilt}
            set={v => {
              rotate(v)
              if (marks?.b) measure(marks, steps, v)
            }}
          />
          <div class="hex-fit-results">
            <strong>{grid.orientation === 'pointy' ? 'Point up' : 'Flat top'}</strong>
            <small>{round(grid.columns)} spacings across</small>
          </div>
          <div class="align-nudge">
            <small>Nudge one pixel</small>
            <div class="line">
              <IconBtn label="Shift hex grid left" icon={ArrowLeft} onClick={() => nudge(-1, 0)} />
              <IconBtn label="Shift hex grid up" icon={ArrowUp} onClick={() => nudge(0, -1)} />
              <IconBtn label="Shift hex grid down" icon={ArrowDown} onClick={() => nudge(0, 1)} />
              <IconBtn label="Shift hex grid right" icon={ArrowRight} onClick={() => nudge(1, 0)} />
            </div>
          </div>
          {resolution > 0 && (
            <details>
              <summary>Fine adjustments</summary>
              <Picker
                label="Grid direction"
                items={[
                  ['pointy', 'Point up'],
                  ['flat', 'Flat top'],
                ]}
                value={grid.orientation}
                set={v => tune({ orientation: v as HexTravel['orientation'] })}
              />
              <Num
                label="Spacing (px)"
                value={round(pitch)}
                min={resolution / limit}
                max={resolution / 2}
                step={0.01}
                set={v => tune({ columns: resolution / v })}
              />
              <div class="line">
                <Num
                  label="Height (%)"
                  min={65}
                  max={155}
                  step={0.1}
                  value={round((grid.stretch ?? 1) * 100)}
                  set={v => tune({ stretch: v / 100 })}
                />
                <Num
                  label="Angle (°)"
                  min={-30}
                  max={30}
                  step={0.01}
                  value={round(grid.angle ?? 0)}
                  set={angle => tune({ angle })}
                />
              </div>
              <div class="line">
                <Num
                  label="Center X (px)"
                  min={-pitch}
                  max={resolution + pitch}
                  step={0.1}
                  value={round(anchor.x * resolution)}
                  set={x => tune({}, { ...anchor, x: x / resolution })}
                />
                <Num
                  label="Center Y (px)"
                  min={-pitch}
                  max={resolution / aspect + pitch}
                  step={0.1}
                  value={round((anchor.y * resolution) / aspect)}
                  set={y => tune({}, { ...anchor, y: (y * aspect) / resolution })}
                />
              </div>
              <small>
                {hasImage
                  ? 'Map in this campaign · ' +
                    resolution +
                    ' × ' +
                    Math.round(resolution / aspect) +
                    ' px.'
                  : 'Plain maps use 100 pixels per square.'}{' '}
                Select the map and use Shift + arrows for tenths of a pixel.
              </small>
            </details>
          )}
        </div>
      </div>
    </Modal>
  )
}
