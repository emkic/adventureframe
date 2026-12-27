import { useState } from 'preact/hooks'
import {
  BrickWall,
  ChevronRight,
  Clock,
  Eye,
  Flame,
  FlameKindling,
  MapPlus,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  UsersRound,
  type LucideIcon,
} from 'lucide-preact'
import { Button, CheckLine, Face, IconBtn, Modal, Num, Section, TorchTime } from './bits'
import {
  actor,
  back,
  board,
  change,
  checkpoint,
  chooseScene,
  close,
  confirm,
  game,
  open,
  tableProtected,
  toast,
  ui,
} from './state'
import { fogged, torchLeft, type Board, type Token, type TokenLight, type VisionMode } from './model'
import {
  dynamic,
  flameColors,
  hasSight,
  isLit,
  partySight,
  setBurning,
  torchPreset,
  visibility,
} from './vision'
import { TorchEffects } from './scene-controls'
import { torchlitVault } from './vault'

const modes: [VisionMode, string, LucideIcon, string][] = [
  ['off', 'Manual', Eye, 'Only painted fog hides the map. Walls still block movement.'],
  ['day', 'Daylight', Sun, 'Sight stops at walls and closed doors. Windows let light through.'],
  ['dark', 'Darkness', Moon, 'Players see illuminated ground in line of sight, plus any darkvision.'],
]
export function preview(id = '*') {
  ui.assetDraft = null
  ui.eyes = id
  if (game.view !== 'board') {
    game.view = 'board'
    change()
  }
  close()
}

export function AddVault() {
  const newHero = !game.actors.some(a => !a.hidden && a.kind !== 'Enemy')
  function add() {
    if (tableProtected()) return
    if (game.scenes.length >= 300 || (newHero && game.actors.length >= 600)) {
      toast('This campaign is full. Make room for a scene and a hero first.', true)
      return
    }
    const s = torchlitVault(game)
    game.scenes.push(s)
    chooseScene(s.id, 'board')
    toast('Use the hand to open doors. Select a token to change its light.')
  }
  return (
    <button
      class="vault-entry"
      onClick={() =>
        confirm(
          'Add The Ember Vault?',
          'Create and switch to a new scene with editable walls, doors and a timed torch. Your current map stays intact.' +
            (newHero ? ' This also adds a torchbearer to your party.' : ''),
          'Add scene',
          add,
        )
      }
    >
      <MapPlus size={20} />
      <span class="fill">
        <strong>Try a torchlit dungeon</strong>
        <small>Add The Ember Vault as a new scene</small>
      </span>
      <ChevronRight size={17} />
    </button>
  )
}
function mutate(fn: () => void) {
  checkpoint()
  fn()
  change()
}

function pauseTimer(f: TokenLight) {
  const timer = f.timer!
  if (timer.until) {
    timer.remaining = torchLeft(timer)
    timer.until = 0
    if (!timer.remaining) f.lit = false
  } else setBurning(f, true)
}
export function toggleTorch(t: Token, b: Board) {
  const lit = isLit(t)
  mutate(() => {
    t.flame ??= torchPreset(game.system, b.scale, b.unit)
    setBurning(t.flame, !lit)
    if (!lit && !dynamic(b)) b.vision = 'dark'
  })
}
function LightRow({ t, b }: { t: Token; b: Board }) {
  const a = actor(t.id)
  if (!a) return null
  const f = t.flame,
    clock = f?.timer,
    lit = isLit(t)
  const status =
    a.hidden || t.hidden ? 'Hidden' : fogged(b, t) ? 'Covered' : hasSight(t, a) ? 'Sight' : 'No sight'
  return (
    <div class="light-row">
      <button
        class="light-name"
        onClick={() => open('tokenLight', t.id)}
        aria-label={'Light and vision for ' + a.name}
      >
        <Face a={a} size={37} />
        <span class="fill">
          <strong>{a.name}</strong>
          <small>
            {status}
            {t.darkvision ? ' · Darkvision ' + t.darkvision + ' ' + b.unit : ''}
            {f ? ' · ' + (lit ? f.range + ' ' + b.unit : 'Unlit') : ''}
          </small>
        </span>
      </button>
      {lit && clock && (
        <button
          class="light-clock"
          title={clock.until ? 'Pause timer' : 'Resume timer'}
          aria-label={(clock.until ? 'Pause timer for ' : 'Resume timer for ') + a.name}
          onClick={() => mutate(() => pauseTimer(f!))}
        >
          {clock.until ? <Pause size={13} /> : <Play size={13} />}
          <TorchTime timer={clock} />
        </button>
      )}
      {f && (
        <IconBtn
          label={(lit ? 'Extinguish ' : 'Relight ') + a.name + '’s torch'}
          active={lit}
          icon={Flame}
          onClick={() => toggleTorch(t, b)}
        />
      )}
      <IconBtn
        label={(f ? 'Edit light for ' : 'Add torch to ') + a.name}
        icon={f ? ChevronRight : Plus}
        onClick={() => open('tokenLight', t.id)}
      />
    </div>
  )
}

export function Lighting() {
  const b = board()
  const mode = b.vision || 'off'
  const sight = game.display.minis ? partySight(b, game.actors) : visibility(b, game.actors)
  const count = b.walls?.length || 0
  const newToLight = !b.vision && !count && !b.tokens.some(t => t.flame)
  const timed = b.tokens.filter(isLit).filter(t => t.flame.timer)
  const running = timed.filter(t => t.flame.timer?.until)
  const warning =
    dynamic(b) && sight.embedded.size
      ? 'Move tokens off wall lines to restore their light and sight.'
      : dynamic(b) && !sight.observers.length
        ? 'No uncovered tokens have sight. The player map is dark.'
        : mode === 'dark' && !sight.lamps.length && !sight.observers.some(t => !!t.darkvision)
          ? 'There is no light. Add a torch below or give a token darkvision.'
          : ''
  return (
    <Modal
      title="Lighting & vision"
      icon={Flame}
      footer={
        <>
          <Button label="Player preview" icon={Eye} click={() => preview()} />
          <div class="fill" />
          <Button label="Done" primary click={back} />
        </>
      }
    >
      <div class="light-modes">
        {modes.map(([key, label, Icon]) => (
          <button
            class={mode === key ? 'chosen' : ''}
            aria-pressed={mode === key}
            onClick={() => {
              if (mode !== key)
                mutate(() => {
                  b.vision = key
                })
            }}
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
      </div>
      <small>{modes.find(entry => entry[0] === mode)?.[3]} Painted fog always wins.</small>
      {warning && <div class="light-warning">{warning}</div>}
      {newToLight && <AddVault />}
      <Section
        title="Token lights"
        action={<Button label="Tokens" cls="small" icon={UsersRound} click={() => open('tokens')} />}
      >
        {b.tokens.length ? (
          <div class="light-list">
            {b.tokens.map(t => (
              <LightRow t={t} b={b} key={t.id} />
            ))}
          </div>
        ) : (
          <small>Place a token on the map to give it a torch or darkvision.</small>
        )}
        {timed.length > 1 && (
          <Button
            label={running.length ? 'Pause all torches' : 'Resume all torches'}
            cls="small"
            icon={running.length ? Pause : Play}
            click={() =>
              mutate(() => {
                for (const t of running.length ? running : timed) pauseTimer(t.flame)
              })
            }
          />
        )}
      </Section>
      <TorchEffects
        b={b}
        set={(v, first) => {
          if (first) checkpoint()
          b.flicker = v
          change()
        }}
      />
      <Section title="Player view">
        <CheckLine
          label="Remember explored ground"
          value={!!b.remember}
          set={v =>
            mutate(() => {
              b.remember = v
              if (v && !dynamic(b)) b.vision = 'day'
            })
          }
          hint="Keep dim terrain where a token has been. Creatures and drawings disappear when sight is lost."
        />
        {(b.partyMarker?.explored || b.tokens.some(t => t.explored)) && (
          <Button
            label="Reset exploration"
            icon={RotateCcw}
            cls="small"
            click={() =>
              confirm(
                'Forget explored ground?',
                'Clear exploration for every token on this map. Currently visible ground stays visible.',
                'Reset exploration',
                () =>
                  mutate(() => {
                    for (const t of b.tokens) delete t.explored
                    if (b.partyMarker) delete b.partyMarker.explored
                  }),
              )
            }
          />
        )}
        <CheckLine
          label="Individual sight online"
          value={!!b.individual}
          set={v =>
            mutate(() => {
              b.individual = v
            })
          }
          hint="Each player sees through their assigned token. Unassigned seats stay dark. The external display always shares party sight."
        />
        <CheckLine
          label="Draw barriers for players"
          value={b.drawWalls !== false}
          set={v =>
            mutate(() => {
              b.drawWalls = v
            })
          }
          hint="Turn off the outlines when walls are part of your map artwork."
        />
        <CheckLine
          label="Show torch countdowns"
          value={game.display.tokenTimers}
          set={v => {
            game.display.tokenTimers = v
            change()
          }}
          hint="Show time left beside a burning token. This setting applies to all maps."
        />
      </Section>
      {!!count && (
        <div class="line">
          <BrickWall size={17} />
          <small class="fill">
            {count} barrier{count === 1 ? '' : 's'} on this map
          </small>
          <Button
            label="Clear walls"
            cls="small"
            danger
            icon={Trash2}
            click={() =>
              confirm(
                'Clear all barriers?',
                'Remove every wall, door and window on this map. Lighting stays as configured.',
                'Clear walls',
                () =>
                  mutate(() => {
                    b.walls = []
                  }),
              )
            }
          />
        </div>
      )}
      {!newToLight && <AddVault />}
    </Modal>
  )
}

export function TokenLighting({ t }: { t: Token }) {
  const b = board()
  const a = actor(t.id)!
  const [f, update] = useState<TokenLight>(() =>
    structuredClone(t.flame || torchPreset(game.system, b.scale, b.unit)),
  )
  const [bright, setBright] = useState(f.bright)
  const [emitting, emit] = useState(t.flame ? isLit(t) : true)
  const [sight, see] = useState(hasSight(t, a))
  const [night, adjust] = useState(t.darkvision || 0)
  const [dark, blackout] = useState(b.vision === 'dark' || !t.flame)
  const [paused, setPaused] = useState(!!(isLit(t) && t.flame.timer && !t.flame.timer.until))
  const timer = f.timer
  const [recipient, pass] = useState('')
  const available = b.tokens.filter(o => o !== t && !o.flame && actor(o.id))
  function preset(rule: string) {
    const next = torchPreset(rule, b.scale, b.unit)
    setBright(next.bright)
    update(next)
    emit(true)
    setPaused(false)
    blackout(true)
  }
  function duration(minutes: number) {
    const seconds = Math.round(minutes * 60)
    update({ ...f, timer: { duration: seconds, remaining: seconds, until: 0 } })
  }
  function apply() {
    const next = structuredClone(f)
    const current = next.timer
    if (current?.until && torchLeft(current) === 0) {
      setBurning(next, false)
    } else if (!emitting) {
      setBurning(next, false)
    } else if (paused && current) {
      current.remaining = torchLeft(current) || current.duration
      current.until = 0
      next.lit = true
    } else if (!current?.until) setBurning(next, true)
    mutate(() => {
      t.sight = sight
      t.darkvision = night
      const to = available.find(o => o.id === recipient)
      if (emitting && to) {
        to.flame = next
        delete t.flame
      } else if (emitting || t.flame) t.flame = next
      if (dark && (emitting || night)) b.vision = 'dark'
      else if (!dark && (b.vision === 'dark' || (emitting && !dynamic(b)))) b.vision = 'day'
    })
    back()
  }
  const unit = b.unit || 'units'
  return (
    <Modal
      title="Light & vision"
      icon={Flame}
      footer={
        <>
          {t.flame && (
            <IconBtn
              label="Remove light"
              icon={Trash2}
              onClick={() => {
                mutate(() => {
                  delete t.flame
                })
                back()
              }}
            />
          )}
          <div class="fill" />
          <Button label="Cancel" click={back} />
          <Button
            label={
              emitting && recipient ? 'Pass torch' : emitting && !isLit(t) ? 'Light torch' : 'Save changes'
            }
            primary
            icon={Flame}
            click={apply}
          />
        </>
      }
    >
      <div class="line light-heading">
        <Face a={a} size={46} />
        <div class="fill">
          <h2>{a.name}</h2>
          <small>
            1 square = {b.scale} {unit} · This map only
          </small>
        </div>
        {isLit(t) && (
          <IconBtn
            icon={FlameKindling}
            label="Extinguish now"
            onClick={() => {
              mutate(() => setBurning(t.flame!, false))
              back()
            }}
          />
        )}
      </div>
      {(a.hidden || t.hidden || fogged(b, t)) && (
        <div class="light-warning">Hidden and covered tokens give no sight or light to players.</div>
      )}
      <CheckLine label="Emit light" value={emitting} set={emit} />
      {emitting && (
        <>
          <div class="preset-line">
            <button onClick={() => preset('shadow')}>
              <Flame size={15} />
              Shadowdark torch
            </button>
            <button onClick={() => preset('5e')}>
              <Flame size={15} />
              5e torch
            </button>
          </div>
          <div class="line">
            <Num
              label={'Bright light (' + unit + ')'}
              min={0}
              step={0.1}
              value={f.bright}
              max={100000}
              set={v => {
                setBright(v)
                update({ ...f, bright: v, range: Math.max(v, f.range) })
              }}
            />
            <Num
              label={'Total range (' + unit + ')'}
              min={0.1}
              step={0.1}
              max={100000}
              value={f.range}
              set={v => update({ ...f, range: v, bright: Math.min(v, bright) })}
            />
          </div>
          <small>
            Light fades from the bright radius to the total range of {+(f.range / b.scale).toFixed(2)}{' '}
            squares.
          </small>
          <div class="tints">
            {flameColors.map(([name, hex]) => (
              <button
                class={hex === f.color ? 'chosen' : ''}
                title={name}
                aria-label={name + ' light'}
                aria-pressed={hex === f.color}
                style={{ background: hex }}
                onClick={() => update({ ...f, color: hex })}
              />
            ))}
            <label class="custom-tint">
              Custom
              <input
                type="color"
                aria-label="Custom light color"
                value={f.color}
                onInput={e => update({ ...f, color: e.currentTarget.value })}
              />
            </label>
          </div>
          <CheckLine
            label="Burn timer"
            value={!!timer}
            set={v => {
              setPaused(false)
              if (v) duration(60)
              else update({ ...f, timer: undefined })
            }}
            hint="Optional real-time countdown. The light goes out at zero."
          />
          {timer && (
            <div class="timer-options">
              <Num label="Minutes" value={timer.duration / 60} min={1} max={1440} set={duration} />
              <div class="time-preview">
                <Clock size={16} />
                <TorchTime timer={timer} />
              </div>
              <IconBtn
                label={paused ? 'Resume timer' : 'Pause timer'}
                icon={paused ? Play : Pause}
                onClick={() => {
                  const remaining = torchLeft(timer)
                  setPaused(!paused)
                  update({ ...f, timer: { ...timer, remaining: remaining || timer.duration, until: 0 } })
                }}
              />
              <IconBtn
                label="Refill torch"
                icon={RotateCcw}
                onClick={() => duration(timer.duration / 60)}
              />
            </div>
          )}
        </>
      )}
      {emitting && isLit(t) && available.length > 0 && (
        <label class="field">
          <span>Pass torch to</span>
          <select aria-label="Pass torch to" value={recipient} onChange={e => pass(e.currentTarget.value)}>
            <option value="">Keep with {a.name}</option>
            {available.map(o => (
              <option value={o.id}>{actor(o.id)?.name}</option>
            ))}
          </select>
          <small>Transfer the remaining burn time and range to a token without a light.</small>
        </label>
      )}
      <Section title="Sight">
        <CheckLine
          label="Contribute to party sight"
          value={sight}
          set={see}
          hint="Tokens with sight can see lit ground through open doors and windows."
        />
        {sight && (
          <div class="line">
            <Num
              label={'Darkvision (' + unit + ')'}
              min={0}
              step={0.1}
              value={night}
              max={100000}
              set={adjust}
            />
            <small class="fill">See in darkness without casting light. Use 0 to turn off.</small>
          </div>
        )}
        {(emitting || night > 0) && (
          <CheckLine
            label="Use darkness on this map"
            value={dark}
            set={blackout}
            hint="Turn off to use daylight with wall shadows."
          />
        )}
      </Section>
    </Modal>
  )
}
