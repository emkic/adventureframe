import { useRef, useState } from 'preact/hooks'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Grid3X3,
  Hand,
  Minus,
  Plus,
  Scan,
} from 'lucide-preact'
import { Button, IconBtn, Modal, Num, useSize } from './bits'
import { type Grid, type Point, clamp, gridBounds } from './model'
import { imageSrc } from './state'
import { alignedGrid, traceGrid } from './grid'

type Trace = { a: Point; b: Point }

function PreviewGrid({ grid }: { grid: Grid }) {
  const { gridOrigin, columns, aspect } = grid
  const { cols, rows, x, y } = gridBounds(grid)
  const height = columns / aspect
  let d = ''
  for (let i = 0; i <= cols; i++) d += 'M' + (x + i) + ' 0V' + height
  for (let j = 0; j <= rows; j++) d += 'M0 ' + (y + j) + 'H' + columns
  return (
    <svg aria-hidden="true" viewBox={'0 0 ' + columns + ' ' + height} preserveAspectRatio="none">
      <path d={d} stroke="black" stroke-width="3" opacity=".6" vector-effect="non-scaling-stroke" />
      <path
        d={d}
        stroke={gridOrigin ? '#83ffe3' : '#fff'}
        stroke-width="1"
        vector-effect="non-scaling-stroke"
      />
    </svg>
  )
}

export function GridAlignment({
  b,
  apply,
  cancel,
}: {
  b: Grid & { image: string }
  apply: (grid: Grid) => void
  cancel: () => void
}) {
  const [grid, set] = useState<Grid>({ columns: b.columns, aspect: b.aspect, gridOrigin: b.gridOrigin })
  const [imageWidth, loaded] = useState(0)
  const [zoom, magnify] = useState(1)
  const [pan, move] = useState(false)
  const [box, size] = useSize<HTMLDivElement>()
  const [trace, draw] = useState<Trace | null>(null)
  const [error, warn] = useState('')
  const gesture = useRef<{ id: number; a: Point; pan: boolean; start: Point } | null>(null)
  const w = Math.min(size.width, size.height * b.aspect) * zoom
  const pitch = imageWidth / grid.columns
  const x = (grid.gridOrigin?.x || 0) * pitch,
    y = (grid.gridOrigin?.y || 0) * pitch
  function adjust(cell: number, left: number, top: number) {
    if (!imageWidth) return
    set(
      alignedGrid(imageWidth, b.aspect, clamp(cell, imageWidth / 80, imageWidth / 4), { x: left, y: top }),
    )
    warn('')
  }
  function local(e: PointerEvent & { currentTarget: HTMLDivElement }) {
    const r = e.currentTarget.getBoundingClientRect()
    return {
      x: clamp((e.clientX - r.left) / r.width, 0, 1),
      y: clamp((e.clientY - r.top) / r.height, 0, 1),
    }
  }
  function changeZoom(n: number) {
    const el = box.current!
    const center = {
      x: (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth,
      y: (el.scrollTop + el.clientHeight / 2) / el.scrollHeight,
    }
    magnify(n)
    if (n === 1) move(false)
    requestAnimationFrame(() => {
      el.scrollLeft = center.x * el.scrollWidth - el.clientWidth / 2
      el.scrollTop = center.y * el.scrollHeight - el.clientHeight / 2
    })
  }
  return (
    <Modal
      wide
      cls="align-dialog"
      icon={Grid3X3}
      title="Align printed grid"
      dismiss={cancel}
      footer={
        <>
          <Button
            label="Reset grid"
            click={() => {
              set({ columns: Math.round(b.columns), aspect: b.aspect, gridOrigin: undefined })
              warn('')
            }}
          />
          <div class="fill" />
          <Button label="Cancel" click={cancel} />
          <Button
            label="Apply alignment"
            primary
            icon={Check}
            disabled={!imageWidth || !!error}
            click={() => apply(grid)}
          />
        </>
      }
    >
      <p>
        Drag from one printed intersection to the opposite corner of a <strong>3 × 3</strong> block. Check
        the lines at the far edge. TV calibration stays unchanged.
      </p>
      <div class="wrap align-tools">
        <div class="line">
          <IconBtn
            icon={Minus}
            label="Zoom out of artwork"
            disabled={zoom === 1}
            onClick={() => changeZoom(zoom / 2)}
          />
          <span>{zoom}×</span>
          <IconBtn
            icon={Plus}
            label="Zoom into artwork"
            disabled={zoom >= 16}
            onClick={() => changeZoom(zoom * 2)}
          />
          <IconBtn icon={Scan} label="Fit artwork" onClick={() => changeZoom(1)} />
        </div>
        <Button cls="small" primary={!pan} icon={Grid3X3} label="Trace 3 × 3" click={() => move(false)} />
        <Button
          cls="small"
          primary={pan}
          disabled={zoom === 1}
          icon={Hand}
          label="Pan"
          click={() => move(true)}
        />
        <div class="fill" />
        <small>
          {+grid.columns.toFixed(3)} × {+(grid.columns / b.aspect).toFixed(3)} cells
        </small>
      </div>
      <div class="align-preview">
        <div class="align-viewport" ref={box}>
          <div
            class={'align-sample' + (pan ? ' panning' : '')}
            style={{ width: w + 'px', height: w / b.aspect + 'px' }}
            aria-label="Trace three by three squares"
            onPointerDown={e => {
              if (gesture.current || e.button > 1) return
              e.preventDefault()
              const a = local(e)
              e.currentTarget.setPointerCapture(e.pointerId)
              gesture.current = {
                id: e.pointerId,
                a,
                pan: pan || e.button === 1,
                start: { x: e.clientX + box.current!.scrollLeft, y: e.clientY + box.current!.scrollTop },
              }
              if (!gesture.current.pan) {
                warn('')
                draw({ a, b: a })
              }
            }}
            onPointerMove={e => {
              const g = gesture.current
              if (g?.id !== e.pointerId) return
              if (g.pan) {
                box.current!.scrollLeft = g.start.x - e.clientX
                box.current!.scrollTop = g.start.y - e.clientY
              } else draw({ a: g.a, b: local(e) })
            }}
            onPointerCancel={() => {
              gesture.current = null
              draw(null)
            }}
            onPointerUp={e => {
              const g = gesture.current
              if (g?.id !== e.pointerId) return
              gesture.current = null
              draw(null)
              if (g.pan) return
              const next = traceGrid(b.aspect, g.a, local(e))
              if (!next) return warn('Trace a square block of 3 × 3 cells on a map 4–80 cells wide.')
              set(next)
              warn('')
            }}
          >
            <img
              alt="Printed map"
              src={imageSrc(b.image)}
              draggable={false}
              onLoad={e => loaded(e.currentTarget.naturalWidth)}
              onError={() => warn('The map image could not be opened.')}
            />
            {!trace && <PreviewGrid grid={grid} />}
            {trace && (
              <div
                class="align-trace"
                style={{
                  left: Math.min(trace.a.x, trace.b.x) * 100 + '%',
                  top: Math.min(trace.a.y, trace.b.y) * 100 + '%',
                  width: Math.abs(trace.a.x - trace.b.x) * 100 + '%',
                  height: Math.abs(trace.a.y - trace.b.y) * 100 + '%',
                }}
              />
            )}
          </div>
        </div>
        {error && <small role="alert">{error}</small>}
      </div>
      {imageWidth > 0 && (
        <>
          <div class="line align-numbers">
            <Num
              label="Cell size (px)"
              value={+pitch.toFixed(3)}
              min={imageWidth / 80}
              max={imageWidth / 4}
              step={0.01}
              set={v => adjust(v, x, y)}
            />
            <Num
              label="First line X (px)"
              value={+x.toFixed(3)}
              min={0}
              max={pitch}
              step={0.1}
              set={v => adjust(pitch, v, y)}
            />
            <Num
              label="First line Y (px)"
              value={+y.toFixed(3)}
              min={0}
              max={pitch}
              step={0.1}
              set={v => adjust(pitch, x, v)}
            />
          </div>
          <div class="wrap align-nudge">
            <small>Nudge one pixel</small>
            <IconBtn label="Shift grid left" icon={ArrowLeft} onClick={() => adjust(pitch, x - 1, y)} />
            <IconBtn label="Shift grid up" icon={ArrowUp} onClick={() => adjust(pitch, x, y - 1)} />
            <IconBtn label="Shift grid down" icon={ArrowDown} onClick={() => adjust(pitch, x, y + 1)} />
            <IconBtn label="Shift grid right" icon={ArrowRight} onClick={() => adjust(pitch, x + 1, y)} />
          </div>
        </>
      )}
    </Modal>
  )
}
