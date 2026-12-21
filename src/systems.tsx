import { deathSave, setHealth, spellFailed, castingStat } from '../server/rules.mjs'
import { useEffect, useState } from 'preact/hooks'
import {
  Archive,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  Download,
  Flame,
  Heart,
  Library,
  Minus,
  Monitor,
  RotateCcw,
  Pause,
  Play,
  Plus,
  ScrollText,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  UserRound,
  Wand2,
  X,
} from 'lucide-preact'
import {
  activeSystem,
  switchRules,
  attribute,
  base,
  dnd,
  formulaFor,
  initBonus,
  mod,
  proficiency,
  shadow,
  signed,
  skills,
  torchLeft,
  type Actor,
  type System,
} from './model'
import {
  back,
  change,
  close,
  confirm,
  deleteActor,
  game,
  open,
  roll,
  showHandout,
  toast,
  ui,
} from './state'
import { download, readRules } from './storage'
import { rollDice } from '../server/dice.mjs'
import { ArtLibrary } from './library'
import { Conditions, HPControls, duplicate } from './encounter'
import {
  Button,
  CheckLine,
  D20,
  Face,
  Field,
  FileBtn,
  IconBtn,
  Modal,
  Num,
  Picker,
  Section,
  Tabs,
  TorchTime,
} from './bits'
import sampleSystem from '../examples/wayfarer-system.json'
export function Systems() {
  const current = activeSystem(game)
  function activate(r: System) {
    const install = r.id !== 'free' && !game.rules.some(x => x.id === r.id)
    if (install) game.rules.push(r)
    switchRules(game, r.id)
    change()
    toast(r.name + (install ? ' installed and active' : ' active'))
  }
  async function installFile(f: File) {
    if (f.size > 64000) throw Error('Rule definitions must be under 64 KB.')
    const r = readRules(JSON.parse(await f.text()))
    if ([...game.rules, base, dnd, shadow].some(x => x.name.toLowerCase() === r.name.toLowerCase()))
      throw Error('This system name is already in use.')
    activate(r)
  }
  const available = [base, dnd, shadow, ...game.rules.filter(x => !['5e', 'shadow'].includes(x.id))]
  return (
    <Modal title="Game systems" icon={Library} footer={<Button primary label="Done" click={close} />}>
      <p>
        Choose rules for this campaign. Switching systems keeps characters, maps, health and notes. Open a
        character sheet to use the active rules.
      </p>
      <div class="stack">
        {available.map(r => {
          const installed = r.id === 'free' || game.rules.some(x => x.id === r.id),
            on = current.id === r.id
          const Icon = r === base ? BookOpen : r === shadow ? Flame : r === dnd ? Swords : ScrollText
          return (
            <div class={'system-box card ' + (on ? 'chosen' : '')} key={r.id}>
              <div class="line">
                <div class="system-icon">
                  <Icon size={23} />
                </div>
                <div class="fill">
                  <h3>{r.name}</h3>
                  <small>{r.description}</small>
                </div>
              </div>
              {on && <small>{r.guide}</small>}
              <div class="wrap">
                {on ? (
                  <>
                    <span class="pill">
                      <Check size={14} />  Active
                    </span>
                    <div class="fill" />
                    {r.id === 'shadow' && (
                      <Button icon={Flame} label="Torch timer" cls="small" click={() => open('timer')} />
                    )}
                    <Button
                      icon={UserRound}
                      label="Character sheets"
                      cls="small"
                      click={() => open('party')}
                    />
                  </>
                ) : (
                  <>
                    {installed && <span class="dim">Installed</span>}
                    <div class="fill" />
                    {installed && r !== base && (
                      <IconBtn
                        icon={Trash2}
                        label={'Uninstall ' + r.name}
                        onClick={() =>
                          confirm(
                            'Uninstall ' + r.name + '?',
                            'Character details stay saved. You can install the system again later.',
                            'Uninstall',
                            () => {
                              game.rules = game.rules.filter(x => x.id !== r.id)
                              change()
                            },
                          )
                        }
                      />
                    )}
                    <Button
                      icon={installed ? Play : Download}
                      label={installed ? 'Activate' : 'Install & activate'}
                      cls="small"
                      click={() => activate(r)}
                    />
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <Section title="Install a custom system">
        <small>
          Use a JSON file to define attributes, the core roll, initiative and conditions. The example is
          editable. No plug-in code runs.
        </small>
        <div class="wrap">
          <FileBtn
            icon={Upload}
            label="Install from file"
            accept=".json,application/json"
            onFile={installFile}
          />
          <Button
            icon={Download}
            label="Example JSON"
            click={() => download('wayfarer-system.json', JSON.stringify(sampleSystem, null, 2))}
          />
        </div>
      </Section>
      <small>
        Independent tools for play. Bring your own rulebooks and character options. D&D 5e support follows
        the 2014-style SRD conventions. Shadowdark is a trademark of The Arcane Library, LLC. Adventure
        Frame is unaffiliated with either publisher.
      </small>
    </Modal>
  )
}
export function Timer() {
  const t = game.torch
  const [duration, set] = useState(Math.round(t.duration / 60))
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick(t => t + 1), 500)
    return () => clearInterval(id)
  }, [])
  const left = torchLeft(t)
  function reset() {
    t.duration = duration * 60
    t.remaining = t.duration
    t.until = 0
    change()
  }
  const running = !!t.until && left > 0
  return (
    <Modal title="Torch timer" icon={Flame} small footer={<Button primary label="Done" click={back} />}>
      <div class="torch-display">
        <Flame size={38} />
        <h2>
          <TorchTime timer={t} />
        </h2>
        <span>
          {running
            ? 'Burning'
            : !left
              ? 'The torch has gone out'
              : left < t.duration
                ? 'Paused'
                : 'Ready to light'}
        </span>
      </div>
      <div class="line">
        <Button
          label={running ? 'Pause' : left < t.duration && left > 0 ? 'Resume' : 'Light torch'}
          cls="fill"
          icon={running ? Pause : Play}
          primary
          click={() => {
            if (running) {
              t.remaining = left
              t.until = 0
            } else {
              t.remaining = left && t.duration === duration * 60 ? left : duration * 60
              t.duration = duration * 60
              t.until = Date.now() + 1000 * t.remaining
            }
            change()
          }}
        />
        <Button label="Reset" icon={RotateCcw} click={reset} />
      </div>
      <Num label="Minutes per torch" min={1} max={240} value={duration} set={set} />
      <small>
        This party clock continues in real time even if this tab closes. Reset to apply a new length. For
        light on the map, give a token its own torch.
      </small>
      <CheckLine
        label="Show timer to players"
        hint="Show the party clock once it starts. Choose Lighting for token countdowns."
        value={game.display.torch}
        set={v => {
          game.display.torch = v
          change()
        }}
      />
      <Button icon={Flame} label="Map lights" click={() => open('lighting')} />
    </Modal>
  )
}

export function CustomActions({
  items,
  run,
}: {
  items: Actor['actions']
  run: (formula: string, name: string) => void
}) {
  const [name, setName] = useState(''),
    [expression, edit] = useState('')
  function add() {
    try {
      rollDice(expression)
    } catch (e) {
      toast((e as Error).message, true)
      return
    }
    if (items.length >= 100) {
      toast('Remove an action to add more.', true)
      return
    }
    items.push({ name: name.trim() || expression, formula: expression })
    setName('')
    edit('')
    change()
  }
  return (
    <div class="stack">
      {items.map((item, i) => (
        <div class="line" key={i}>
          <button class="touch-item" onClick={() => run(item.formula, item.name)}>
            <D20 size={19} />
            <div>
              <strong>{item.name}</strong>
            </div>
            <span>{item.formula}</span>
          </button>
          <IconBtn
            icon={Trash2}
            label={'Delete ' + item.name}
            size={16}
            onClick={() => {
              items.splice(i, 1)
              change()
            }}
          />
        </div>
      ))}
      <form
        class="line form-line"
        onSubmit={e => {
          e.preventDefault()
          add()
        }}
      >
        <Field label="Name" value={name} set={setName} placeholder="Longbow" />
        <Field label="Dice formula" value={expression} set={edit} placeholder="1d8+3" max={80} />
        <Button label="Save" type="submit" icon={Plus} disabled={!expression.trim()} />
      </form>
    </div>
  )
}
function DeathSaves({ a }: { a: Actor }) {
  function save() {
    const r = roll('1d20', 'Death save', a.hidden, a.name)
    if (!r) return
    deathSave(a, r.total)
    change()
  }
  return (
    <Section
      title="Death saves"
      action={
        <button
          class="plain-link"
          onClick={() => {
            a.successes = a.failures = 0
            change()
          }}
        >
          Reset
        </button>
      }
    >
      <div class="line form-line">
        <Num
          label="Successes"
          value={a.successes}
          max={3}
          set={v => {
            a.successes = v
            change()
          }}
        />
        <Num
          label="Failures"
          value={a.failures}
          max={3}
          set={v => {
            a.failures = v
            change()
          }}
        />
        <Button
          label="Roll save"
          icon={Skull}
          disabled={a.failures === 3 || a.successes === 3}
          click={save}
        />
      </div>
      {(a.failures === 3 || a.successes === 3) && (
        <small>{a.failures === 3 ? 'Three failures · Dead' : 'Three successes · Stable'}</small>
      )}
    </Section>
  )
}
function Magic({ a, r, mode }: { a: Actor; r: System; mode: string }) {
  const [name, set] = useState(''),
    [tier, level] = useState(1)
  const dark = r.id === 'shadow'
  const bonus = mod(a, r, castingStat(a, r.id))
  const restore = () => {
    a.spells.forEach(s => (s.lost = false))
    a.spent.fill(0)
    change()
  }
  return (
    <div class="stack">
      <div class="line form-line">
        <Picker
          value={castingStat(a, r.id)}
          label="Casting ability"
          items={dark ? ['INT', 'WIS'] : r.attributes}
          set={v => {
            a.casting = v
            change()
          }}
        />
        <Button icon={RotateCcw} label="Restore on rest" click={restore} />
      </div>
      {!dark ? (
        <Section title="Spell slots">
          <div class="spread">
            <span class="pill">Spell save DC {8 + bonus + proficiency(a.level)}</span>
            <Button
              label={'Spell attack ' + signed(bonus + proficiency(a.level))}
              cls="small"
              icon={Wand2}
              click={() =>
                roll(
                  formulaFor(r.dice, mode, bonus + proficiency(a.level)),
                  'Spell attack',
                  a.hidden,
                  a.name,
                )
              }
            />
          </div>
          <div class="slot-grid">
            {a.slots.map((max, i) => (
              <div class="slot-card" key={i}>
                <div class="line">
                  <strong>Lv. {i + 1}</strong>
                  <Num
                    label={'Level ' + (i + 1) + ' slots'}
                    compact
                    value={max}
                    max={12}
                    set={v => {
                      a.slots[i] = v
                      a.spent[i] = Math.min(v, a.spent[i])
                      change()
                    }}
                  />
                </div>
                <div class="line">
                  <IconBtn
                    label={'Use level ' + (i + 1) + ' slot'}
                    icon={Minus}
                    size={14}
                    disabled={max <= a.spent[i]}
                    onClick={() => {
                      a.spent[i]++
                      change()
                    }}
                  />
                  <span class="fill">
                    {max - a.spent[i]}/{max}
                  </span>
                  <IconBtn
                    label={'Recover level ' + (i + 1) + ' slot'}
                    icon={Plus}
                    size={14}
                    disabled={a.spent[i] <= 0}
                    onClick={() => {
                      a.spent[i]--
                      change()
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
          <small>Enter the maximum per level. Use minus to spend a slot and plus to recover it.</small>
        </Section>
      ) : (
        <small>
          Cast against DC 10 + spell tier. A failed spell is marked lost until a rest. Resolve critical
          effects and special cases at the table.
        </small>
      )}
      <Section title={dark ? 'Spells' : 'Prepared spells'}>
        {a.spells.map((s, i) => (
          <div class="list-row">
            <Sparkles size={17} class="gold" />
            <div class="fill">
              <strong>{s.name}</strong>
              <small>
                {dark
                  ? 'Tier ' + s.tier + ' · DC ' + (10 + s.tier) + (s.lost ? ' · Lost' : '')
                  : 'Level ' + s.tier}
              </small>
            </div>
            {dark ? (
              <Button
                label={s.lost ? 'Restore' : 'Cast'}
                click={() => {
                  if (s.lost) s.lost = false
                  else {
                    const result = roll(
                      formulaFor('d20', mode, bonus),
                      s.name + ' · DC ' + (s.tier + 10),
                      a.hidden,
                      a.name,
                    )
                    if (!result) return
                    s.lost = spellFailed(result, s.tier)
                    toast(s.name + ' · ' + (s.lost ? 'Lost' : 'Success') + ' (' + result.total + ')')
                  }
                  change()
                }}
              />
            ) : (
              <Button
                label="Spend slot"
                disabled={a.slots[s.tier - 1] <= a.spent[s.tier - 1]}
                click={() => {
                  a.spent[s.tier - 1]++
                  change()
                }}
              />
            )}
            <IconBtn
              label={'Remove ' + s.name}
              icon={X}
              size={16}
              onClick={() => {
                a.spells.splice(i, 1)
                change()
              }}
            />
          </div>
        ))}
        <div class="line form-line">
          <Field label="Spell name" value={name} set={set} placeholder="Name" />
          <Num label={dark ? 'Tier' : 'Level'} value={tier} min={1} max={dark ? 5 : 9} set={level} />
          <Button
            label="Add spell"
            icon={Plus}
            disabled={!name.trim() || a.spells.length >= 100}
            click={() => {
              a.spells.push({ name: name.trim(), tier, lost: false })
              set('')
              change()
            }}
          />
        </div>
      </Section>
    </div>
  )
}
export function Abilities({
  a,
  r,
  mode,
  check,
}: {
  a: Actor
  r: System
  mode: string
  check: (formula: string, label: string) => void
}) {
  const trained = (key: string) => a.proficient.includes(key)
  const train = (k: string) => {
    a.proficient = trained(k) ? a.proficient.filter(s => s !== k) : [...a.proficient, k]
    change()
  }
  const prof = proficiency(a.level)
  return (
    <>
      <Section
        title="Abilities"
        action={r.id === '5e' && <span class="pill">Proficiency {signed(prof)}</span>}
      >
        <div class="stats">
          {r.attributes.map(k => {
            const bonus = mod(a, r, k)
            return (
              <div class="stat" key={k}>
                <Num
                  label={k}
                  value={attribute(a, r, k)}
                  min={r.modifier === 'score' ? 1 : -99}
                  max={99}
                  set={n => {
                    a.attributes[k] = n
                    change()
                  }}
                />
                <button
                  onClick={() => check(formulaFor(r.dice, mode, bonus), k + ' check')}
                  title={'Roll ' + k + ' check'}
                >
                  <D20 size={15} />
                  {signed(bonus)}
                </button>
              </div>
            )
          })}
        </div>
      </Section>
      {r.id === '5e' && (
        <>
          <Section title="Saving throws">
            <small>Select the circle to mark proficiency. Click the bonus to roll.</small>
            <div class="skill-grid">
              {r.attributes.map(k => {
                const bonus = mod(a, r, k) + (trained(k) ? prof : 0)
                return (
                  <div class="skill">
                    <button
                      class={'proficient ' + (trained(k) ? 'on' : '')}
                      aria-label={k + ' save proficiency'}
                      aria-pressed={trained(k)}
                      onClick={() => train(k)}
                    >
                      {trained(k) && <Check size={11} />}
                    </button>
                    <button onClick={() => check(formulaFor('d20', mode, bonus), k + ' save')}>
                      {k}
                      <span>{signed(bonus)}</span>
                    </button>
                  </div>
                )
              })}
            </div>
          </Section>
          <Section title="Skills">
            <div class="skill-grid">
              {Object.entries(skills).map(([k, v]) => {
                const bonus = mod(a, r, v) + (trained(k) ? prof : 0)
                return (
                  <div class="skill">
                    <button
                      class={'proficient ' + (trained(k) ? 'on' : '')}
                      aria-label={k + ' proficiency'}
                      aria-pressed={trained(k)}
                      onClick={() => train(k)}
                    >
                      {trained(k) && <Check size={11} />}
                    </button>
                    <button onClick={() => check(formulaFor('d20', mode, bonus), k)}>
                      {k}
                      <span>{signed(bonus)}</span>
                    </button>
                  </div>
                )
              })}
            </div>
          </Section>
        </>
      )}
      {r.id === 'shadow' && (
        <>
          <Section title="Progress">
            <div class="line">
              <Num
                label="Experience"
                value={a.xp}
                set={v => {
                  a.xp = v
                  change()
                }}
              />
              <span class="pill">Next level · {10 * a.level} XP</span>
              <Button icon={Flame} label="Torch timer" click={() => open('timer')} />
            </div>
          </Section>
        </>
      )}
    </>
  )
}
export function RecentRoll() {
  const e = ui.roll
  if (!e?.roll) return null
  return (
    <div class="recent-result" role="status">
      <D20 size={22} />
      <div class="fill">
        <strong>
          {e.name} · {e.text || e.roll.formula}
        </strong>
        <small>
          {e.roll.detail} {e.roll.critical}
        </small>
      </div>
      <b>{e.roll.total}</b>
    </div>
  )
}
export function ActorSheet({ a }: { a: Actor }) {
  const r = activeSystem(game),
    d20 = r.id === '5e' || r.id === 'shadow'
  const [tab, pick] = useState('Overview'),
    [mode, choose] = useState('Normal')
  const m = mode === 'Advantage' ? 'high' : mode === 'Disadvantage' ? 'low' : 'plain'
  const abilities = !!r.attributes.length
  const run = (expression: string, label: string) => roll(expression, label, a.hidden, a.name)
  function field<K extends keyof Actor>(key: K, v: Actor[K]) {
    a[key] = v
    change()
  }
  const items = [
    'Overview',
    ...(abilities ? ['Abilities'] : []),
    'Actions',
    ...(d20 ? ['Magic'] : []),
    'Gear & notes',
    'Profile',
  ]
  return (
    <Modal
      wide
      title={a.name || 'Character sheet'}
      icon={UserRound}
      footer={
        <>
          <span class="pill">{r.name}</span>
          <div class="fill" />
          <Button
            label="Show portrait"
            icon={Monitor}
            click={() => {
              showHandout(a.portrait, a.name)
              close()
            }}
          />
          <Button primary label="Done" disabled={!a.name.trim()} click={back} />
        </>
      }
    >
      <div class="sheet-head">
        <button onClick={() => pick('Profile')} title="Edit portrait">
          <Face a={a} size={64} active />
        </button>
        <div class="fill">
          <h2>{a.name}</h2>
          <small>
            {a.title || a.kind} · Level {a.level}
          </small>
        </div>
        <span class="sheet-value">
          <Heart size={16} class="red" />
          {a.hp}/{a.max}
        </span>
        <span class="sheet-value">
          <Shield size={16} class="gold" />
          {a.ac}
        </span>
      </div>
      <Tabs items={items} value={tab} set={pick} />
      {['Actions', 'Abilities', 'Magic'].includes(tab) && (
        <>
          <RecentRoll />
          {r.dice.replace(/^1/, '') === 'd20' && (
            <Tabs items={['Normal', 'Advantage', 'Disadvantage']} value={mode} set={choose} />
          )}
        </>
      )}
      {tab === 'Overview' && (
        <>
          <div class="grid-two">
            <div class="stack card">
              <div class="line">
                <Num
                  label="Current HP"
                  value={a.hp}
                  max={a.max}
                  set={n => {
                    setHealth(a, n)
                    change()
                  }}
                />
                <Num
                  label="Max HP"
                  value={a.max}
                  min={1}
                  set={n => {
                    a.hp = Math.min(a.hp, n)
                    field('max', n)
                  }}
                />
                <Num label={d20 ? 'Armor class' : 'Defense'} value={a.ac} set={n => field('ac', n)} />
              </div>
              <HPControls a={a} />
              {r.id === '5e' && <DeathSaves a={a} />}
            </div>
            <div class="stack card">
              <div class="line">
                <Num label="Level" value={a.level} min={1} max={99} set={n => field('level', n)} />
                <Num
                  label="Initiative"
                  value={a.initiative}
                  min={-9999}
                  set={v => field('initiative', v)}
                />
                <Num
                  label="Extra bonus"
                  value={a.bonus}
                  min={-999}
                  max={999}
                  set={v => field('bonus', v)}
                />
              </div>
              <Button
                label={'Roll initiative · ' + r.dice + signed(initBonus(a, r))}
                icon={Swords}
                click={() => {
                  const result = roll(
                    formulaFor(r.dice, 'plain', initBonus(a, r)),
                    'Initiative',
                    a.hidden,
                    a.name,
                  )
                  if (result) field('initiative', result.total)
                }}
              />
              {d20 && (
                <CheckLine
                  label={r.id === 'shadow' ? 'Luck token' : 'Inspiration'}
                  value={a.luck}
                  set={v => field('luck', v)}
                />
              )}
              <CheckLine label="Hidden from players" value={a.hidden} set={v => field('hidden', v)} />
              <RecentRoll />
            </div>
          </div>
          <Conditions a={a} />
          {!abilities && (
            <button class="touch-item" onClick={() => open('systems')}>
              <Library />
              <div>
                <strong>System-neutral character</strong>
                <small>Use Actions for custom rolls, or install a game system.</small>
              </div>
              <ChevronRight size={18} />
            </button>
          )}
        </>
      )}
      {tab === 'Abilities' && <Abilities a={a} r={r} mode={m} check={run} />}
      {tab === 'Actions' && (
        <Section title="Attacks & custom rolls">
          <CustomActions
            items={a.actions}
            run={(formula, label) =>
              run(
                m === 'plain' ? formula : formula.replace(/^1?d20(?=$|[+-])/i, formulaFor('d20', m, 0)),
                label,
              )
            }
          />
          <small>Add an attack, damage or other roll. Try 1d20+4 or 2d6+2.</small>
        </Section>
      )}
      {tab === 'Magic' && <Magic a={a} r={r} mode={m} />}
      {tab === 'Gear & notes' && (
        <>
          {r.id === 'shadow' && (
            <div class="hint">
              <Archive size={17} />
              {a.inventory.split('\n').filter(s => s.trim()).length} /{' '}
              {Math.max(10, attribute(a, r, 'STR'))} base gear slots. Use one line per slot. Record extra
              allowances in your notes.
            </div>
          )}
          <Field
            label="Inventory"
            large
            max={50000}
            rows={7}
            value={a.inventory}
            set={v => field('inventory', v)}
          />
          <Field
            label="Private GM notes"
            large
            max={50000}
            rows={5}
            value={a.notes}
            set={v => field('notes', v)}
          />
        </>
      )}
      {tab === 'Profile' && (
        <>
          <div class="line">
            <Field label="Name" value={a.name} set={v => field('name', v)} />
            <Picker
              label="Role"
              value={a.kind}
              items={['Hero', 'Enemy', 'Ally']}
              set={v => field('kind', v as Actor['kind'])}
            />
          </div>
          <Field label="Class or description" value={a.title} set={v => field('title', v)} />
          <ArtLibrary faces value={a.portrait} set={k => field('portrait', k)} />
          <div class="wrap">
            <Button label="Duplicate" icon={Copy} click={() => duplicate(a, false)} />
            <div class="fill" />
            <Button
              danger
              icon={Trash2}
              label="Delete character"
              click={() =>
                confirm(
                  'Delete character?',
                  a.name + ' will also be removed from initiative and every map.',
                  'Delete',
                  () => deleteActor(a.id),
                )
              }
            />
          </div>
        </>
      )}
    </Modal>
  )
}
