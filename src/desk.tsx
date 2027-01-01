import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { ChevronsLeft, GripVertical, PanelRightClose, X, type LucideIcon } from 'lucide-preact'
import { clamp } from './model'
import { D20, IconBtn } from './bits'

export type DeskTab = {
  name: string
  icon: LucideIcon | typeof D20
  hint?: string
  unread?: boolean
}

const widthKey = 'af-desk-width'
const minWidth = 336
const maxWidth = () => Math.max(minWidth, Math.min(520, Math.floor(innerWidth * 0.43)))
const fit = (value: number) => clamp(Math.round(value), minWidth, maxWidth())
const standard = () => fit(Math.min(388, Math.max(352, innerWidth * 0.252)))
function savedWidth() {
  try {
    const n = Number(localStorage.getItem(widthKey))
    return Number.isFinite(n) && n >= minWidth ? n : 0
  } catch {
    return 0
  }
}

export function useSmallTable() {
  const [small, setSmall] = useState(innerWidth <= 850)
  useEffect(() => {
    const monitor = matchMedia('(max-width: 850px)')
    const sync = () => setSmall(monitor.matches)
    sync()
    monitor.addEventListener('change', sync)
    return () => monitor.removeEventListener('change', sync)
  }, [])
  return small
}

// Shared by the host and guests. The audience-only TV has no workspace.
export function Desk({
  tabs,
  active,
  select,
  small,
  children,
}: {
  tabs: DeskTab[]
  active: string
  select: (name: string) => void
  small: boolean
  children: ComponentChildren
}) {
  const previous = useRef(tabs[0].name)
  if (active && tabs.some(t => t.name === active)) previous.current = active
  const [preferred, resize] = useState(savedWidth)
  const [, sync] = useState(0)
  const [dragging, drag] = useState(false)
  const start = useRef({ x: 0, width: 0, stored: 0 })
  const width = preferred ? fit(preferred) : standard()
  useEffect(() => {
    const onResize = () => sync(n => n + 1)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  function store(value: number) {
    resize(value)
    try {
      if (value) localStorage.setItem(widthKey, String(value))
      else localStorage.removeItem(widthKey)
    } catch {
      /* The session can still resize the panel. */
    }
  }
  const nav = useRef<HTMLElement>(null)
  function close() {
    nav.current
      ?.querySelector<HTMLButtonElement>('button[aria-pressed=true]')
      ?.focus({ preventScroll: true })
    select('')
  }
  return (
    <aside
      class={'desk' + (active ? ' is-open' : '') + (dragging ? ' is-resizing' : '')}
      aria-label="Table panels"
      onKeyDown={e => {
        if (!active || e.defaultPrevented || e.isComposing || e.key !== 'Escape') return
        if (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]'))
          return
        e.preventDefault()
        close()
      }}
      style={{ '--desk-width': width + 'px' }}
    >
      {small && active && <button tabIndex={-1} aria-hidden="true" class="desk-shade" onClick={close} />}
      <nav
        ref={nav}
        class="desk-tabs"
        aria-label="Table tools"
        onKeyDown={e => {
          const buttons = Array.from(e.currentTarget.querySelectorAll('button'))
          const idx = buttons.indexOf(e.target as HTMLButtonElement)
          if (
            idx < 0 ||
            !['ArrowLeft', 'ArrowRight', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(e.key)
          )
            return
          e.preventDefault()
          const offset = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1
          buttons[
            e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? buttons.length - 1
                : (idx + offset + buttons.length) % buttons.length
          ].focus()
        }}
      >
        {!active && !small && (
          <button
            class="desk-restore"
            title="Expand panel"
            aria-label="Expand panel"
            onClick={() => select(tabs.find(t => t.name === previous.current)?.name ?? tabs[0].name)}
          >
            <ChevronsLeft size={18} />
          </button>
        )}
        {tabs.map(({ name, icon: Icon, hint, unread }) => (
          <button
            key={name}
            class={'desk-tab tab-' + name.toLowerCase()}
            title={hint || name}
            aria-label={name}
            aria-pressed={active === name}
            aria-expanded={active === name}
            onClick={() => select(name === active ? '' : name)}
          >
            <Icon size={name === 'Dice' ? 20 : 18} />
            <span>{name}</span>
            {unread && <i class="tab-unread" aria-label="New messages" />}
          </button>
        ))}
      </nav>
      {active && (
        <>
          {!small && (
            <div
              class="desk-grip"
              role="separator"
              tabIndex={0}
              aria-label="Panel width"
              aria-orientation="vertical"
              aria-valuenow={width}
              aria-valuemin={minWidth}
              aria-valuemax={maxWidth()}
              title="Drag to resize · Double-click to reset"
              onPointerDown={e => {
                if (e.button !== 0 || !e.isPrimary) return
                e.preventDefault()
                e.currentTarget.setPointerCapture(e.pointerId)
                start.current = { x: e.clientX, width, stored: preferred }
                drag(true)
              }}
              onPointerMove={e => {
                if (e.currentTarget.hasPointerCapture(e.pointerId))
                  resize(fit(start.current.width + start.current.x - e.clientX))
              }}
              onPointerUp={e => {
                if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
                if (Math.abs(e.clientX - start.current.x) > 1)
                  store(fit(start.current.width + start.current.x - e.clientX))
                else resize(start.current.stored)
                drag(false)
              }}
              onPointerCancel={() => {
                resize(start.current.stored)
                drag(false)
              }}
              onLostPointerCapture={() => drag(false)}
              onDblClick={() => store(0)}
              onKeyDown={e => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter'].includes(e.key)) return
                e.preventDefault()
                store(
                  e.key === 'Enter'
                    ? 0
                    : e.key === 'Home'
                      ? minWidth
                      : e.key === 'End'
                        ? maxWidth()
                        : fit(width + (e.key === 'ArrowLeft' ? 16 : -16)),
                )
              }}
            >
              <GripVertical size={15} />
            </div>
          )}
          <div class={'desk-content panel-' + active.toLowerCase()} key={active}>
            <IconBtn
              label={small ? 'Close panel' : 'Collapse panel'}
              class="desk-close"
              icon={small ? X : PanelRightClose}
              size={17}
              onClick={close}
            />
            {children}
          </div>
        </>
      )}
    </aside>
  )
}
