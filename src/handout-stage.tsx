import { useRef, useState } from 'preact/hooks'
import { MoveDiagonal2 } from 'lucide-preact'
import { useSize } from './bits'
import { adjustHandout, handoutBoxes, type Handout, type HandoutBox, type HandoutLayout } from './handouts'

type Drag = {
  pointer: number
  index: number
  resize: boolean
  x: number
  y: number
  bounds: DOMRect
  boxes: HandoutBox[]
}
type Props = {
  items: Handout[]
  layout: HandoutLayout
  src: (key: string) => string
  // The GM edits a scaled copy. Hit targets stay in real CSS pixels.
  screenWidth?: number
  selected?: number
  select?: (index: number) => void
  arrange?: (next: HandoutLayout) => void
}

export function HandoutStage({ items, layout, src, screenWidth, selected, select, arrange }: Props) {
  const [stage, size] = useSize<HTMLDivElement>()
  const drag = useRef<Drag | null>(null)
  const [pending, preview] = useState<HandoutLayout | null>(null)
  const [focused, setFocused] = useState(0)
  const aspect = size.width && size.height ? size.width / size.height : 16 / 9
  const boxes = handoutBoxes(items.length, pending || layout, aspect)
  const scale = screenWidth && size.width ? size.width / screenWidth : 1
  function pick(index: number) {
    setFocused(index)
    select?.(index)
  }
  function cancel() {
    drag.current = null
    preview(null)
  }
  function handle(index: number, resize: boolean) {
    const kind = resize ? 'Resize' : 'Move'
    function move(e: PointerEvent, commit: boolean) {
      const g = drag.current
      if (!g || e.pointerId !== g.pointer) return
      const dx = e.clientX - g.x,
        dy = e.clientY - g.y
      const next =
        Math.abs(dx) + Math.abs(dy) < 2
          ? null
          : adjustHandout(g.boxes, g.index, g.resize, dx / g.bounds.width, dy / g.bounds.height)
      if (commit) {
        cancel()
        if (next) arrange?.(next)
      } else preview(next)
    }
    return (
      <button
        type="button"
        class={'handout-' + (resize ? 'resize' : 'move')}
        aria-label={kind + ' handout ' + (index + 1)}
        title={
          resize
            ? 'Drag this corner or press the arrow keys to resize'
            : 'Drag or press the arrow keys to move. Shift + arrow resizes.'
        }
        onFocus={() => pick(index)}
        onPointerDown={e => {
          if (drag.current || !stage.current || e.button !== 0 || !e.isPrimary) return
          e.preventDefault()
          pick(index)
          const bounds = stage.current.getBoundingClientRect()
          drag.current = { pointer: e.pointerId, index, resize, x: e.clientX, y: e.clientY, bounds, boxes }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e => move(e, false)}
        onPointerUp={e => move(e, true)}
        onLostPointerCapture={e => {
          if (drag.current?.pointer === e.pointerId) cancel()
        }}
        onPointerCancel={cancel}
        onKeyDown={e => {
          if (e.key === 'Escape' && drag.current) {
            e.preventDefault()
            cancel()
            return
          }
          if (e.metaKey || e.ctrlKey || e.altKey || drag.current) return
          const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
          const y = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
          if (!x && !y) return
          e.preventDefault()
          e.stopPropagation()
          arrange?.(adjustHandout(boxes, index, resize || e.shiftKey, x * 0.01, y * 0.01))
        }}
        onClick={() => pick(index)}
      >
        {resize ? <MoveDiagonal2 size={16} /> : <span>{index + 1}</span>}
      </button>
    )
  }
  return (
    <div
      class={'handout-stage' + (items.length > 1 ? ' several' : '') + (arrange ? ' arranging' : '')}
      ref={stage}
    >
      {items.map((item, i) => {
        const b = boxes[i]
        const chosen = (selected ?? focused) === i
        return (
          <div
            key={i}
            class={'handout-slot' + (chosen && arrange ? ' selected' : '')}
            style={{
              left: b.x * 100 + '%',
              top: b.y * 100 + '%',
              width: b.w * 100 + '%',
              height: b.h * 100 + '%',
              zIndex: b.z,
            }}
          >
            <div
              class="handout-page"
              style={
                scale === 1
                  ? undefined
                  : {
                      width: 100 / scale + '%',
                      height: 100 / scale + '%',
                      transform: 'scale(' + scale + ')',
                    }
              }
            >
              <article
                class={'handout' + (item.body ? ' with-text' : '') + (item.image ? ' illustrated' : '')}
                aria-label={'Handout ' + (i + 1)}
              >
                {item.image && (
                  <img src={src(item.image)} alt={item.caption || 'Handout ' + (i + 1)} draggable={false} />
                )}
                {(item.caption || item.body) && (
                  <div class="handout-text">
                    {item.caption && <h1>{item.caption}</h1>}
                    {item.body && <p>{item.body}</p>}
                  </div>
                )}
              </article>
            </div>
            {arrange && (
              <>
                {handle(i, false)}
                {handle(i, true)}
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}
