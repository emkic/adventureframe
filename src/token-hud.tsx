import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Flame,
  FlameKindling,
  Heart,
  HeartCrack,
  Minus,
  Plus,
  Sparkles,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-preact'
import { adjustHealth } from '../server/rules.mjs'
import { clamp, type Actor, type Point, type Token } from './model'
import { board, change, open, toggleToken } from './state'
import { Face, IconBtn, Num, TorchTime } from './bits'
import { isLit } from './vision'
import { toggleTorch } from './lights'
import { Conditions } from './encounter'

type Props = { a: Actor; token: Token; point: Point; dismiss: () => void }
type Choice = {
  label: string
  hint: string
  icon: LucideIcon
  action: () => void
  mode?: string
  pressed?: boolean
  disabled?: boolean
}

export function TokenHUD({ a, token, point, dismiss }: Props) {
  const overlay = useRef<HTMLDialogElement>(null)
  const [amount, set] = useState(1)
  const [conditions, showConditions] = useState(false)
  const lit = isLit(token)
  const hidden = !!token.hidden
  const timer = lit ? token.flame.timer : undefined
  const closed = useRef(false)
  useLayoutEffect(() => {
    const el = overlay.current!
    el.showModal()
    return () => el.close()
  }, [])
  useLayoutEffect(() => {
    overlay.current
      ?.querySelector<HTMLButtonElement>(conditions ? '.hud-back' : '.hud-close')
      ?.focus({ preventScroll: true })
  }, [conditions])
  function exit() {
    if (conditions) showConditions(false)
    else dismiss()
  }
  function hp(delta: number) {
    adjustHealth(a, delta)
    change()
  }
  const choices: Choice[] = [
    {
      label: lit ? 'Extinguish' : 'Light torch',
      hint: lit ? 'Extinguish this torch' : 'Light this token’s torch',
      icon: lit ? FlameKindling : Flame,
      action: () => toggleTorch(token, board()),
      mode: 'fire',
      pressed: lit,
    },
    {
      label: 'Heal',
      hint: 'Restore ' + amount + ' HP',
      icon: Heart,
      action: () => hp(amount),
      mode: 'heal',
      disabled: a.hp >= a.max,
    },
    {
      label: 'Conditions',
      hint: 'Add or remove conditions',
      icon: Sparkles,
      action: () => showConditions(true),
      pressed: a.conditions.length > 0,
    },
    {
      label: 'Details',
      hint: a.hidden
        ? 'Character hidden in all scenes. Open details to change it.'
        : 'Open combatant details and light settings',
      icon: UserRound,
      action: () => {
        dismiss()
        open('quick', a.id)
      },
    },
    {
      label: hidden ? 'Reveal token' : 'Hide token',
      hint: hidden ? 'Reveal this token in this scene' : 'Hide this token in this scene',
      icon: hidden ? Eye : EyeOff,
      action: () => toggleToken(token),
      pressed: hidden,
    },
    {
      label: 'Damage',
      hint: 'Subtract ' + amount + ' HP',
      icon: HeartCrack,
      action: () => hp(-amount),
      mode: 'damage',
      disabled: a.hp === 0 && !a.tempHP,
    },
  ]
  return (
    <dialog
      ref={overlay}
      class={'token-hud' + (conditions ? ' hud-status' : '')}
      aria-label={a.name + ' token actions'}
      style={{ '--hud-x': point.x + 'px', '--hud-y': point.y + 'px' }}
      onContextMenu={e => e.preventDefault()}
      onPointerDown={e => {
        closed.current = e.target === overlay.current
      }}
      onClick={e => {
        if (e.target === overlay.current && closed.current) dismiss()
      }}
      onCancel={e => {
        e.preventDefault()
        exit()
      }}
      onKeyDown={e => {
        if (conditions || e.target instanceof HTMLInputElement) return
        if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
        e.preventDefault()
        e.stopPropagation()
        const list = Array.from(
          overlay.current!.querySelectorAll<HTMLButtonElement>('.hud-choice:not(:disabled)'),
        )
        const i = list.indexOf(e.target as HTMLButtonElement)
        const delta = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1
        list[i < 0 ? 0 : (i + delta + list.length) % list.length].focus()
      }}
    >
      {conditions ? (
        <div class="hud-panel">
          <header>
            <IconBtn label="Back to token actions" icon={ArrowLeft} class="hud-back" onClick={exit} />
            <Face a={a} size={30} />
            <strong>{a.name}</strong>
            <IconBtn label="Close token actions" icon={X} onClick={dismiss} />
          </header>
          <div class="hud-list">
            <Conditions a={a} />
          </div>
        </div>
      ) : (
        <>
          <div class="hud-wheel">
            {choices.map(({ label, hint, mode, icon: Icon, action, pressed, disabled }, i) => (
              <div key={i} class="hud-sector" style={{ '--angle': 60 * i + 'deg' }}>
                <button
                  class={'hud-choice ' + (mode || '')}
                  aria-label={label}
                  aria-pressed={pressed}
                  title={hint}
                  onClick={action}
                  disabled={disabled}
                >
                  <span>
                    <Icon size={21} />
                    <b>{label}</b>
                    {(mode === 'heal' || mode === 'damage') && (
                      <small>
                        {mode === 'heal' ? '+' : '−'}
                        {amount} HP
                      </small>
                    )}
                    {i === 0 && timer && (
                      <small>
                        <TorchTime timer={timer} />
                      </small>
                    )}
                    {i === 2 && a.conditions.length > 0 && <small>{a.conditions.length} active</small>}
                    {i === 3 && a.hidden && <small>GM only</small>}
                  </span>
                </button>
              </div>
            ))}
            <div class="hud-hub">
              <div class="hud-face">
                <Face a={a} size={44} />
                {(a.hidden || hidden) && (
                  <span title={a.hidden ? 'Character hidden in all scenes' : 'Token hidden in this scene'}>
                    <EyeOff size={13} />
                  </span>
                )}
              </div>
              <strong title={a.name}>{a.name}</strong>
              <output aria-live="polite">
                {a.hp}{' '}
                <span>
                  / {a.max} HP{a.tempHP ? ' · +' + a.tempHP + ' temp' : ''}
                </span>
              </output>
              <div class={'hud-health' + (a.hp / a.max <= 0.25 ? ' hurt' : '')}>
                <i style={{ width: (100 * a.hp) / a.max + '%' }} />
              </div>
              <div class="hud-amount">
                <IconBtn
                  label="Decrease HP change"
                  icon={Minus}
                  size={14}
                  onClick={() => set(clamp(amount - 1, 1, 99999))}
                />
                <Num label="HP change" min={1} value={amount} compact set={set} />
                <IconBtn
                  label="Increase HP change"
                  icon={Plus}
                  size={14}
                  onClick={() => set(clamp(amount + 1, 1, 99999))}
                />
              </div>
            </div>
          </div>
          <IconBtn label="Close token actions" class="hud-close" icon={X} onClick={dismiss} />
        </>
      )}
    </dialog>
  )
}
