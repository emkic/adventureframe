import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { ArrowLeft, ImagePlus, X, type LucideIcon } from 'lucide-preact'
import { back, close, failure, game, imageSrc, ui } from './state'
import { clamp, timeLabel, torchLeft, type Actor, type Torch } from './model'

export function Sigil({ size = 42 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 52 52" aria-hidden="true" fill="none" class="sigil">
      <path d="M6 36V16L26 4l20 12v20L26 48z" stroke="currentColor" stroke-width="1.6" />
      <path d="M3 29V14L15 7m34 22V14L37 7M11 42l15 8.4L41 42" stroke="currentColor" stroke-width=".8" />
      <path
        d="M2 39l17-22 3 4L26 12l18 30-18-7-12 5 12-11 8 5-8-16-9 15 2-8-9 12 4-1-6 6z"
        fill="currentColor"
      />
      <path
        d="M26 0l1.9 5.5L33 7l-5.1 1.2L26 14l-1.9-5.8L19 7l5.1-1.5zM26 38l1.2 3.2 3.3 1.2-3.3 1.2L26 47l-1.2-3.4-3.3-1.2 3.3-1.2z"
        fill="currentColor"
      />
    </svg>
  )
}
export function D20({ size = 22, class: cls = '' }: { size?: number; class?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      class={cls}
      stroke="currentColor"
      stroke-width="1.55"
      stroke-linejoin="round"
      stroke-linecap="round"
      fill="none"
      aria-hidden="true"
    >
      <path d="M12 1.5 21.3 7v10L12 22.5 2.7 17V7zM12 6l6.5 10.5h-13L12 6zM2.7 7 12 6l9.3 1-2.8 9.5L12 22.5l-6.5-6L2.7 7M12 1.5V6m-9.3 11 2.8-.5m13 0 2.8.5" />
    </svg>
  )
}
export function Gem() {
  return <span class="diamond" aria-hidden="true" />
}
export function IconBtn({
  label,
  icon: Icon,
  onClick,
  active = false,
  size = 18,
  class: cls = '',
  disabled = false,
  children,
  pressed,
}: {
  label: string
  icon?: LucideIcon
  onClick: () => void
  active?: boolean
  size?: number
  class?: string
  disabled?: boolean
  children?: ComponentChildren
  pressed?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      class={'icon-btn ' + cls + (active ? ' active' : '')}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
    >
      {Icon ? <Icon size={size} /> : children}
    </button>
  )
}
export function Face({
  a,
  active = false,
  src = '',
  size = 40,
}: {
  a?: Pick<Actor, 'kind' | 'portrait'>
  active?: boolean
  src?: string
  size?: number
}) {
  return (
    <img
      class={'portrait ' + (active ? 'lit ' : '') + (a?.kind === 'Enemy' ? 'foe' : '')}
      src={imageSrc(src || a?.portrait || game.avatar)}
      alt=""
      width={size}
      height={size}
      draggable={false}
    />
  )
}
export function usePanelSearch(name: keyof typeof ui.panels.searches, inline = true) {
  const [text, set] = useState(inline ? ui.panels.searches[name] : name === 'group' ? 'All' : '')
  return [
    text,
    (value: string) => {
      if (inline) ui.panels.searches[name] = value
      set(value)
    },
  ] as const
}
export function PanelPage({
  title,
  children,
  cls = '',
  footer,
  remember,
}: {
  remember?: keyof typeof ui.panels.scroll
  title: string
  children: ComponentChildren
  cls?: string
  footer?: ComponentChildren
}) {
  const body = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (remember && body.current) body.current.scrollTop = ui.panels.scroll[remember]
  }, [remember])
  return (
    <section class={'panel-page ' + cls} aria-label={title}>
      <header class="panel-title">
        <h2>{title}</h2>
      </header>
      <div
        class="panel-body"
        ref={body}
        onScroll={
          remember
            ? e => {
                ui.panels.scroll[remember] = e.currentTarget.scrollTop
              }
            : undefined
        }
      >
        {children}
      </div>
      {footer && <footer class="panel-foot">{footer}</footer>}
    </section>
  )
}
export function Modal({
  title,
  children,
  icon: Icon,
  wide = false,
  small = false,
  footer,
  cls = '',
  dismiss,
}: {
  title: string
  children?: ComponentChildren
  icon?: LucideIcon
  wide?: boolean
  small?: boolean
  footer?: ComponentChildren
  cls?: string
  dismiss?: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const start = useRef(false)
  const leave = dismiss || back
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    const reset = el.querySelector<HTMLElement>('[data-focus]')
    reset?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      class={'modal ' + (wide ? 'wide' : small ? 'small' : '') + ' ' + cls}
      aria-label={title}
      onPointerDown={e => {
        start.current = e.target === dialog.current
      }}
      onClick={e => {
        if (e.target === dialog.current && start.current) leave()
      }}
      onCancel={e => {
        e.preventDefault()
        leave()
      }}
    >
      <div class="modal-inner">
        <header class="modal-head">
          {ui.stack.length > 1 && !dismiss && <IconBtn label="Back" icon={ArrowLeft} onClick={back} />}
          {Icon && <Icon class="gold" size={22} />} <h2>{title}</h2>
          <IconBtn label="Close" icon={X} size={21} onClick={dismiss || close} />
        </header>
        <div class="modal-body">{children}</div>
        {footer && <footer class="modal-foot">{footer}</footer>}
        {ui.toast && (
          <div class={'notice modal-notice ' + (ui.error ? 'err' : '')} role="status">
            {ui.toast}
          </div>
        )}
      </div>
    </dialog>
  )
}
export function Section({
  title,
  action,
  children,
}: {
  title: string
  action?: ComponentChildren
  children?: ComponentChildren
}) {
  return (
    <section class="section">
      <div class="section-head">
        <h3>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}
export function Tabs({ value, set, items }: { value: string; set: (s: string) => void; items: string[] }) {
  return (
    <div class="tabs">
      {items.map(s => (
        <button
          class={value === s ? 'chosen' : ''}
          aria-pressed={value === s}
          onClick={() => set(s)}
          key={s}
        >
          {s}
        </button>
      ))}
    </div>
  )
}
export function Button({
  label,
  icon: Icon,
  click,
  primary = false,
  danger = false,
  disabled = false,
  cls = '',
  type = 'button',
}: {
  label: string
  icon?: LucideIcon
  click?: () => void
  primary?: boolean
  danger?: boolean
  disabled?: boolean
  cls?: string
  type?: 'button' | 'submit'
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={click}
      class={'btn ' + (primary ? 'primary ' : danger ? 'danger ' : '') + cls}
    >
      {Icon && <Icon size={16} />}
      {label}
    </button>
  )
}
export function CheckLine({
  label,
  ariaLabel,
  hint,
  value,
  set,
  disabled,
}: {
  label: string
  hint?: string
  ariaLabel?: string
  value: boolean
  set: (v: boolean) => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      class="check-line"
      disabled={disabled}
      role="switch"
      aria-label={ariaLabel || label}
      aria-checked={value}
      onClick={() => set(!value)}
    >
      <span>
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </span>
      <span class="switch">
        <i />
      </span>
    </button>
  )
}
export function Field({
  label,
  value,
  set,
  max = 72,
  placeholder = '',
  large = false,
  focus = false,
  rows = 4,
  required = false,
}: {
  label: string
  value: string
  set: (v: string) => void
  max?: number
  placeholder?: string
  large?: boolean
  focus?: boolean
  rows?: number
  required?: boolean
}) {
  const props = {
    value,
    placeholder,
    'aria-label': label,
    'data-focus': focus || undefined,
    required,
    maxLength: max,
    onInput: (e: Event) => set((e.target as HTMLInputElement).value),
  }
  return (
    <label class="field">
      <span>{label}</span>
      {large ? <textarea rows={rows} {...props} /> : <input type="text" {...props} />}
    </label>
  )
}
export function Num({
  label,
  value,
  set,
  min = 0,
  max = 99999,
  step = 1,
  compact = false,
  disabled = false,
}: {
  label: string
  value: number
  set: (v: number) => void
  min?: number
  max?: number
  step?: number
  compact?: boolean
  disabled?: boolean
}) {
  // Keep a draft only during typing. A preset or remote update can then
  // change the displayed value in the very same render as the underlying rule.
  const [raw, update] = useState<string | null>(null)
  function apply(str: string) {
    let n = Number(str)
    if (!str || !Number.isFinite(n)) return
    set(clamp(step === 1 ? Math.round(n) : n, min, max))
  }
  return (
    <label class={'field num ' + (compact ? 'compact' : '')}>
      <span>{label}</span>
      <input
        aria-label={label}
        type="number"
        disabled={disabled}
        inputMode={min >= 0 && step === 1 ? 'numeric' : 'decimal'}
        min={min}
        max={max}
        step={step}
        value={raw ?? String(value)}
        onFocus={e => e.currentTarget.select()}
        onInput={e => {
          const s = e.currentTarget.value
          update(s)
          apply(s)
        }}
        onBlur={() => update(null)}
        onKeyDown={e => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
    </label>
  )
}
export function Picker({
  disabled = false,
  value,
  set,
  items,
  label,
}: {
  value: string
  set: (v: string) => void
  disabled?: boolean
  items: (string | [string, string])[]
  label: string
}) {
  return (
    <label class="field">
      <span>{label}</span>
      <select
        disabled={disabled}
        aria-label={label}
        value={value}
        onChange={e => set(e.currentTarget.value)}
      >
        {items.map(item =>
          typeof item === 'string' ? (
            <option value={item}>{item}</option>
          ) : (
            <option value={item[0]}>{item[1]}</option>
          ),
        )}
      </select>
    </label>
  )
}
export function Slider({
  label,
  value,
  set,
  min = 0,
  max = 1,
  step = 0.01,
}: {
  label: string
  value: number
  set: (n: number) => void
  min?: number
  max?: number
  step?: number
}) {
  return (
    <input
      type="range"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={value}
      style={{ '--percentage': clamp(((value - min) * 100) / (max - min || 1), 0, 100) + '%' }}
      onInput={e => set(e.currentTarget.valueAsNumber)}
    />
  )
}
// Process one file at a time so that a multi-file import needs only one
// decode buffer. A bad file should not cancel the rest of the selection.
export async function readSelection(files: File[] | FileList, onFile: (f: File) => void | Promise<void>) {
  const errors: string[] = []
  for (const f of Array.from(files)) {
    try {
      await onFile(f)
    } catch (err) {
      errors.push(f.name + ' — ' + (err instanceof Error ? err.message : 'Could not import this file.'))
    }
  }
  if (errors.length)
    failure(new Error(errors[0] + (errors.length === 1 ? '' : ' (' + errors.length + ' files skipped)')))
}
export function FileBtn({
  label,
  accept = 'image/png,image/jpeg,image/webp,image/avif,image/gif',
  onFile,
  icon: Icon = ImagePlus,
  cls = '',
  multiple = false,
  disabled = false,
}: {
  label: string
  accept?: string
  onFile: (file: File) => void | Promise<void>
  icon?: LucideIcon
  cls?: string
  multiple?: boolean
  disabled?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [pending, set] = useState(false)
  return (
    <>
      <Button
        label={pending ? 'Reading…' : label}
        disabled={pending || disabled}
        cls={cls}
        icon={Icon}
        click={() => ref.current?.click()}
      />
      <input
        hidden
        type="file"
        aria-label={label + ' file'}
        multiple={multiple}
        disabled={disabled}
        accept={accept}
        ref={ref}
        onChange={async e => {
          const list = Array.from(e.currentTarget.files || [])
          e.currentTarget.value = ''
          set(true)
          try {
            await readSelection(list, onFile)
          } finally {
            set(false)
          }
        }}
      />
    </>
  )
}
export function TorchTime({ timer }: { timer: Torch }) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (timer.until) {
      const t = setInterval(() => tick(n => n + 1), 500)
      return () => clearInterval(t)
    }
  }, [timer.until])
  const left = torchLeft(timer)
  return <span class={left < 300 ? 'red' : ''}>{timeLabel(left)}</span>
}
export function useSize<T extends HTMLElement>(layout?: boolean) {
  const ref = useRef<T>(null)
  const [size, set] = useState({ width: 0, height: 0 })
  // Read a changed tool panel before the next pointer event. Waiting for
  // ResizeObserver alone can leave an old map scale for one frame.
  useLayoutEffect(() => {
    const el = ref.current!
    const measure = () => {
      const width = el.clientWidth,
        height = el.clientHeight
      set(prev => (prev.width === width && prev.height === height ? prev : { width, height }))
    }
    const obs = new ResizeObserver(measure)
    obs.observe(el)
    measure()
    return () => obs.disconnect()
  }, [layout])
  return [ref, size] as const
}
