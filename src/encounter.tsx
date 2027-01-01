import { adjustHealth } from '../server/rules.mjs'
import { useState } from 'preact/hooks'
import {
  Archive,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Flame,
  Heart,
  MapPin,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Swords,
  Trash2,
  UserPlus,
  UserRound,
  UsersRound,
  X,
} from 'lucide-preact'
import {
  activeSystem,
  activeTurn,
  phase,
  startCombat,
  encounterSnapshot,
  loadEncounter,
  initBonus,
  makeActor,
  ordered,
  portraits,
  removeInitiative,
  rollInitiative,
  signed,
  uid,
  type Actor,
} from './model'
import {
  actor,
  addMapToken,
  addToOrder,
  back,
  board,
  change,
  close,
  confirm,
  game,
  finishCombat,
  toggleTracker,
  toggleToken,
  go,
  open,
  placeOnMap,
  scene,
  setTurn,
  toast,
} from './state'
import {
  Button,
  CheckLine,
  Face,
  Field,
  IconBtn,
  Modal,
  PanelPage,
  usePanelSearch,
  Num,
  Picker,
  Section,
  Tabs,
} from './bits'
import { ArtLibrary } from './library'

export function Party({ inline = false }: { inline?: boolean }) {
  const Frame = inline ? PanelPage : Modal
  const [q, set] = usePanelSearch('Party', inline),
    [filter, pick] = usePanelSearch('group', inline)
  const actors = game.actors.filter(
    a =>
      (a.name + ' ' + a.title).toLowerCase().includes(q.toLowerCase()) &&
      (filter === 'All' || (filter === 'Enemies') === (a.kind === 'Enemy')),
  )
  return (
    <Frame
      remember="Party"
      title="Party & creatures"
      icon={UsersRound}
      footer={
        <>
          <Button label="Map tokens" icon={UsersRound} click={() => open('tokens')} />
          <div class="fill" />
          <Button label="New character" icon={Plus} primary click={() => open('newActor')} />
        </>
      }
    >
      <Tabs value={filter} set={pick} items={['All', 'Party', 'Enemies']} />
      <input
        type="search"
        placeholder="Find a character…"
        aria-label="Search characters"
        value={q}
        onInput={e => set(e.currentTarget.value)}
      />
      <div class="touch-list">
        {actors.map(a => (
          <div key={a.id} class="roster-row">
            <button class="touch-item" onClick={() => open('actor', a.id)}>
              <Face a={a} size={44} />
              <div>
                <strong>
                  {a.name} {a.hidden ? ' · Hidden' : ''}
                </strong>
                <small>
                  {a.title || a.kind} · Lv. {a.level}
                </small>
              </div>
              <span class="roster-hp">
                <Heart size={14} /> {a.hp}/{a.max}
                {a.tempHP ? ' +' + a.tempHP : ''}
              </span>
              <ChevronRight size={18} />
            </button>
            <IconBtn
              icon={Swords}
              label={(game.order.includes(a.id) ? 'Remove from' : 'Add to') + ' initiative · ' + a.name}
              active={game.order.includes(a.id)}
              onClick={() => {
                if (game.order.includes(a.id)) {
                  removeInitiative(game, a.id)
                  change()
                } else addToOrder(a)
              }}
            />
          </div>
        ))}
      </div>
      {!actors.length && (
        <small>
          {game.actors.length
            ? 'No matching characters.'
            : 'Create a hero, an ally or a creature to begin.'}
        </small>
      )}
      <small>Open a character to edit their sheet. Crossed swords indicate who is in initiative.</small>
    </Frame>
  )
}
export function NewActor({ from }: { from: string }) {
  const [draft, setDraft] = useState(() =>
    makeActor('', from === 'add' ? portraits[4] : portraits[7], 10, from === 'add' ? 'Enemy' : 'Hero'),
  )
  const [inOrder, setInOrder] = useState(from === 'add')
  const [place, onMap] = useState(from === 'token')
  function patch(part: Partial<Actor>) {
    setDraft({ ...draft, ...part })
  }
  function create() {
    const a = { ...draft, name: draft.name.trim(), hp: draft.max }
    game.actors.push(a)
    if (inOrder) addToOrder(a)
    if (place) {
      if (!addMapToken(a.id)) return
    } else change()
    back()
    if (from === 'add') close()
    toast(a.name + ' added' + (inOrder ? ' to initiative' : ''))
  }
  return (
    <Modal
      title="New character"
      icon={UserPlus}
      footer={
        <>
          <Button label="Cancel" click={back} />
          <Button label="Create character" disabled={!draft.name.trim()} primary click={create} />
        </>
      }
    >
      <div class="line">
        <Face a={draft} size={64} />
        <Field
          label="Name"
          set={name => patch({ name })}
          value={draft.name}
          placeholder="Character or creature"
          focus
        />
      </div>
      <div class="line">
        <Picker
          label="Role"
          items={['Hero', 'Ally', 'Enemy']}
          value={draft.kind}
          set={kind => patch({ kind: kind as Actor['kind'] })}
        />
        <Field label="Class or description" value={draft.title} set={title => patch({ title })} />
      </div>
      <div class="line">
        <Num label="Max HP" value={draft.max} min={1} set={max => patch({ max })} />
        <Num label="Defense / AC" value={draft.ac} set={ac => patch({ ac })} />
        <Num
          label="Initiative"
          value={draft.initiative}
          min={-1000}
          set={initiative => patch({ initiative })}
        />
      </div>
      <ArtLibrary faces value={draft.portrait} set={portrait => patch({ portrait })} />
      <div class="stack">
        <CheckLine label="Include in initiative" value={inOrder} set={setInOrder} />
        <CheckLine label="Place a token on this map" value={place} set={onMap} />
        <CheckLine label="Hidden from players" value={draft.hidden} set={hidden => patch({ hidden })} />
      </div>
    </Modal>
  )
}
export function AddCombatant() {
  const rest = game.actors.filter(a => !game.order.includes(a.id))
  return (
    <Modal title="Add combatant" icon={Swords} small>
      <Button label="Create new combatant" primary icon={UserPlus} click={() => open('newActor', 'add')} />
      <Section title="From the roster">
        {!rest.length && (
          <small>
            {game.actors.length
              ? 'All characters are already in initiative. Duplicate a creature below to add another of its kind.'
              : 'Your roster is empty.'}
          </small>
        )}
        {rest.map(a => (
          <button
            class="touch-item"
            onClick={() => {
              addToOrder(a)
              close()
            }}
          >
            <Face a={a} />
            <div>
              <strong>{a.name}</strong>
              <small>{a.title || a.kind}</small>
            </div>
            <Plus size={18} />
          </button>
        ))}
      </Section>
      {!!game.actors.filter(a => a.kind === 'Enemy').length && (
        <Section title="Duplicate a creature">
          {game.actors
            .filter(a => a.kind === 'Enemy')
            .map(a => (
              <button class="touch-item" onClick={() => duplicate(a, true)}>
                <Face a={a} />
                <div>
                  <strong>{a.name}</strong>
                  <small>
                    {a.max} HP · {a.ac} AC
                  </small>
                </div>
                <Copy size={16} />
              </button>
            ))}
        </Section>
      )}
    </Modal>
  )
}
export function duplicate(a: Actor, inOrder: boolean) {
  const name = a.name.replace(/ #\d+$/, '')
  let i = 2
  while (game.actors.some(x => x.name === name + ' #' + i)) i++
  const b = { ...structuredClone(a), name: name + ' #' + i, id: uid(), hp: a.max, conditions: [] }
  game.actors.push(b)
  if (inOrder) addToOrder(b)
  close()
  change()
  toast('Added ' + b.name)
}
export function HPControls({ a }: { a: Actor }) {
  const [amount, set] = useState(1)
  const adjust = (delta: number) => {
    adjustHealth(a, delta)
    change()
  }
  return (
    <div class="stack">
      <div class="spread">
        <strong>Hit points</strong>
        <span class="pill">
          {a.hp} / {a.max} HP{a.tempHP ? ' · +' + a.tempHP + ' temporary' : ''}
        </span>
      </div>
      <div class="hp-line">
        <Button label="Damage" icon={Minus} danger click={() => adjust(-amount)} />
        <Num label="HP change" value={amount} min={1} compact set={set} />
        <Button label="Heal" icon={Plus} cls="healing" click={() => adjust(amount)} />
      </div>
    </div>
  )
}
export function Conditions({ a }: { a: Actor }) {
  const [custom, setCustom] = useState('')
  function toggle(s: string) {
    a.conditions = a.conditions.includes(s) ? a.conditions.filter(k => k !== s) : [...a.conditions, s]
    change()
  }
  return (
    <Section
      title="Conditions"
      action={
        a.conditions.length > 0 && (
          <button
            class="plain-link"
            onClick={() => {
              a.conditions = []
              change()
            }}
          >
            Clear all
          </button>
        )
      }
    >
      <div class="wrap">
        {[...new Set([...activeSystem(game).conditions, ...a.conditions])].map(k => (
          <button
            class={'chip ' + (a.conditions.includes(k) ? 'chosen' : '')}
            aria-pressed={a.conditions.includes(k)}
            onClick={() => toggle(k)}
          >
            {a.conditions.includes(k) && <Check size={13} />}
            {k}
          </button>
        ))}
      </div>
      <form
        class="line"
        onSubmit={e => {
          e.preventDefault()
          if (custom.trim() && !a.conditions.includes(custom.trim())) toggle(custom.trim())
          setCustom('')
        }}
      >
        <input
          class="fill"
          placeholder="Custom condition"
          aria-label="Custom condition"
          value={custom}
          maxLength={32}
          onInput={e => setCustom(e.currentTarget.value)}
        />
        <Button label="Add" type="submit" icon={Plus} disabled={!custom.trim()} />
      </form>
    </Section>
  )
}
export function Quick({ a }: { a: Actor }) {
  const active = activeTurn(game) === a.id
  const token = board().tokens.find(t => t.id === a.id)
  return (
    <Modal
      title="Combatant"
      icon={Swords}
      small
      footer={
        <>
          <Button label="Character sheet" icon={UserRound} click={() => open('actor', a.id)} />
          <div class="fill" />
          <Button
            label={phase(game) === 'idle' ? 'Start combat' : active ? 'Next turn' : 'Set turn'}
            primary
            icon={Play}
            click={() => {
              if (active) setTurn(1)
              else {
                if (!game.order.includes(a.id)) addToOrder(a)
                if (phase(game) === 'idle') startCombat(game)
                game.active = a.id
                change()
              }
              close()
            }}
          />
        </>
      }
    >
      <div class="line">
        <Face a={a} size={58} active={active} />
        <div class="fill">
          <h2>{a.name}</h2>
          <small>
            {a.title || a.kind} · {a.ac} {game.system === 'free' ? 'Defense' : 'AC'}
          </small>
        </div>
        <IconBtn
          label={a.hidden ? 'Reveal character' : 'Hide character'}
          icon={a.hidden ? EyeOff : Eye}
          active={a.hidden}
          onClick={() => {
            a.hidden = !a.hidden
            change()
          }}
        />
      </div>
      {token && (
        <>
          <div class="wrap">
            <Button
              label={token.hidden ? 'Reveal token' : 'Hide token'}
              icon={token.hidden ? Eye : EyeOff}
              click={() => toggleToken(token)}
            />
            <Button
              label="Light & vision"
              icon={Flame}
              cls="light-link"
              click={() => open('tokenLight', a.id)}
            />
            <Button
              label="Reposition"
              icon={MapPin}
              disabled={!!game.movementPaused}
              click={() => placeOnMap(a.id)}
            />
          </div>
          <small>
            {a.hidden
              ? 'Character hidden in every scene. Use the eye beside the name to reveal the character.'
              : token.hidden
                ? 'Token hidden in this scene. Players cannot see it, use its sight or control it.'
                : 'Hide token affects this scene. The eye beside the name hides the character across all scenes.'}
          </small>
        </>
      )}
      <HPControls a={a} />
      <Conditions a={a} />
      <Section title="Initiative">
        <div class="line">
          <Num
            label="Initiative score"
            value={a.initiative}
            min={-9999}
            set={v => {
              a.initiative = v
              change()
            }}
          />
          <Num
            label="Bonus"
            value={a.bonus}
            min={-999}
            max={999}
            set={v => {
              a.bonus = v
              change()
            }}
          />
        </div>
        <div class="wrap">
          {game.order.includes(a.id) ? (
            <Button
              label="Remove from order"
              icon={Minus}
              click={() => {
                removeInitiative(game, a.id)
                change()
                back()
              }}
            />
          ) : (
            <Button label="Join turn order" icon={Plus} click={() => addToOrder(a)} />
          )}
          <Button label="Duplicate" icon={Copy} click={() => duplicate(a, true)} />
        </div>
      </Section>
    </Modal>
  )
}
export function InitiativeSettings() {
  const list = ordered(game)
  const mode = phase(game)
  const crawl = mode === 'crawl'
  function shift(i: number, d: number) {
    game.order.splice(i + d, 0, ...game.order.splice(i, 1))
    change()
  }
  function reset() {
    game.round = 1
    game.active = game.order[0] || ''
    change()
  }
  return (
    <Modal
      title="Initiative settings"
      icon={Swords}
      footer={
        <>
          <Button
            label="Clear order"
            danger
            disabled={!list.length}
            click={() =>
              confirm(
                'Clear initiative?',
                'This removes everyone from the turn order. Their character sheets and map tokens stay in the campaign.',
                'Clear',
                () => {
                  game.order = []
                  reset()
                  back()
                },
              )
            }
          />
          <div class="fill" />
          <Button label="Done" primary click={close} />
        </>
      }
    >
      <div class="phase-head">
        <h3>{crawl ? 'Crawling initiative' : mode === 'combat' ? 'Combat initiative' : 'Combat ended'}</h3>
        <small>
          {crawl
            ? 'Take exploration turns clockwise. A fight pauses the crawl and starts a separate round counter.'
            : game.system === 'shadow'
              ? 'Highest roll first, then clockwise. End combat to return to the saved crawl.'
              : mode === 'combat'
                ? 'End combat to stop turns and remove initiative from player screens.'
                : 'Set up a roster, then start combat when you are ready.'}
        </small>
        <div class="wrap">
          {mode === 'combat' && <Button label="End combat" icon={Swords} click={finishCombat} />}
          <Button
            label={game.combatPane === false ? 'Show combat pane' : 'Hide combat pane'}
            click={toggleTracker}
          />
        </div>
      </div>
      <div class="line form-line">
        <Num
          label={crawl ? 'Cycle' : 'Round'}
          value={game.round}
          min={1}
          set={v => {
            game.round = v
            change()
          }}
        />
        <Button label={crawl ? 'Reset crawl' : 'Reset round'} icon={RotateCcw} click={reset} />
        <Button
          label={crawl || mode === 'idle' ? 'Start combat' : 'Roll initiative'}
          icon={Swords}
          click={() => open('sort')}
          disabled={!list.length}
        />
      </div>
      <Section
        title={(crawl ? 'Clockwise seats · ' : 'Turn order · ') + list.length}
        action={<Button label="Add" cls="small" icon={Plus} click={() => open('add')} />}
      >
        {list.map((a, i) => (
          <div class={'list-row init-edit ' + (a.id === game.active ? 'gold' : '')} key={a.id}>
            {crawl ? (
              <strong class="crawl-seat">{i + 1}</strong>
            ) : (
              <Num
                label={a.name + ' initiative'}
                compact
                value={a.initiative}
                min={-9999}
                set={v => {
                  a.initiative = v
                  change()
                }}
              />
            )}
            <Face a={a} size={32} />
            <button
              class="plain-name"
              onClick={() => {
                if (phase(game) === 'idle') startCombat(game)
                game.active = a.id
                change()
              }}
              title="Set active turn"
            >
              {a.name}
            </button>
            <IconBtn
              label={'Move ' + a.name + ' earlier'}
              icon={ChevronUp}
              disabled={!i}
              onClick={() => shift(i, -1)}
            />
            <IconBtn
              label={'Move ' + a.name + ' later'}
              icon={ChevronDown}
              disabled={i === list.length - 1}
              onClick={() => shift(i, 1)}
            />
            <IconBtn
              label={(a.hidden ? 'Reveal ' : 'Hide ') + a.name}
              icon={a.hidden ? EyeOff : Eye}
              active={a.hidden}
              size={16}
              onClick={() => {
                a.hidden = !a.hidden
                change()
              }}
            />
            <IconBtn
              label={'Remove ' + a.name}
              icon={X}
              size={16}
              onClick={() => {
                removeInitiative(game, a.id)
                change()
              }}
            />
          </div>
        ))}
        {!crawl && list.length > 1 && (
          <Button
            label="Sort by score"
            icon={ArrowUpDown}
            click={() => {
              game.order = list.sort((a, b) => b.initiative - a.initiative).map(a => a.id)
              change()
            }}
          />
        )}
        <small>
          {crawl
            ? 'Set the first explorer by clicking a name. Use the arrows to arrange seats.'
            : 'Click a name to give them the turn. Edit a score or move a row without rerolling.'}
        </small>
      </Section>
      <button class="touch-item" aria-label="Saved encounters" onClick={() => open('encounters')}>
        <Archive size={19} />
        <div>
          <strong>Saved encounters</strong>
          <small>Save the current order or prepare a group from map tokens</small>
        </div>
        <ChevronRight size={16} />
      </button>
      <Section title="Initiative preferences">
        <CheckLine
          label="Skip characters at 0 HP"
          value={game.skipDown}
          set={v => {
            game.skipDown = v
            change()
          }}
        />
        <CheckLine
          label="Show initiative to players"
          value={game.display.initiative}
          set={v => {
            game.display.initiative = v
            change()
          }}
        />
        <CheckLine
          label="Show enemies in turn order"
          value={game.display.enemyOrder}
          set={v => {
            game.display.enemyOrder = v
            change()
          }}
        />
        <CheckLine
          label="Show enemy HP to players"
          value={game.display.enemyHP}
          set={v => {
            game.display.enemyHP = v
            change()
          }}
        />
      </Section>
    </Modal>
  )
}
export function InitiativeRoll() {
  const r = activeSystem(game)
  const crawl = phase(game) === 'crawl'
  const [ids, set] = useState(() => {
    const order = game.order.slice()
    if (crawl)
      for (const t of board().tokens) {
        const a = actor(t.id)
        if (a && a.kind === 'Enemy' && !a.hidden && !t.hidden && !order.includes(t.id)) order.push(t.id)
      }
    return order
  })
  const choices = [...new Set([...game.order, ...board().tokens.map(t => t.id)])]
  function begin(roll: boolean) {
    if (!ids.length) return
    if (roll) rollInitiative(game, ids)
    else startCombat(game, ids)
    change()
    close()
    toast('Round 1 · ' + actor(game.active)?.name + ' acts first')
  }
  return (
    <Modal
      small
      title={phase(game) === 'combat' ? 'Roll initiative' : 'Start combat'}
      icon={Swords}
      footer={
        <>
          <Button label="Cancel" click={back} />
          <Button
            primary
            disabled={!ids.length}
            label="Roll & start"
            icon={Play}
            click={() => begin(true)}
          />
        </>
      }
    >
      {crawl && (
        <div class="hint">
          Crawl cycle {game.round} will pause at {actor(game.active)?.name || 'the first seat'}. End combat
          to return here.
        </div>
      )}
      <p>
        {r.id === 'shadow'
          ? 'Roll for the first turn, then go clockwise. Enemies share a GM roll using their best bonus and act together.'
          : 'Each combatant rolls ' +
            r.dice +
            (r.initiative ? ' plus ' + r.initiative : '') +
            ' and their bonus. The highest total acts first.'}{' '}
        This starts a new first round.
      </p>
      <Section title={'Participants · ' + ids.length}>
        {choices.map(id => {
          const a = actor(id)
          if (!a) return null
          return (
            <button
              class={'combat-pick ' + (ids.includes(id) ? 'included' : '')}
              key={id}
              aria-label={'Include ' + a.name}
              aria-pressed={ids.includes(id)}
              onClick={() => {
                const selected = new Set(ids)
                if (selected.has(id)) selected.delete(id)
                else selected.add(id)
                set(choices.filter(id => selected.has(id)))
              }}
            >
              <Face a={a} size={32} />
              <strong class="fill">
                {a.name}{' '}
                {(a.hidden || board().tokens.some(t => t.id === a.id && t.hidden)) && (
                  <EyeOff size={13} />
                )}{' '}
              </strong>
              <span>
                {r.dice}
                {signed(initBonus(a, r))}
              </span>
              {ids.includes(id) ? <Check size={16} /> : <Plus size={16} />}
            </button>
          )
        })}
      </Section>
      <Button label="Start in listed order" disabled={!ids.length} click={() => begin(false)} />
      <button class="plain-link" onClick={() => go('initiative')}>
        Edit scores and turn order manually <ChevronRight size={16} />
      </button>
    </Modal>
  )
}
export function Encounters() {
  const [name, setName] = useState(scene().name)
  const [source, setSource] = useState('Current order')
  const fromMap = source === 'Map tokens'
  const entries = game.encounters || []
  const existing = entries.find(e => e.name.toLowerCase() === name.trim().toLowerCase())
  const members = fromMap ? board().tokens.length : game.order.length
  function save() {
    const shot = encounterSnapshot(game, name.trim(), fromMap)
    if (!shot.members.length) return
    const store = () => {
      game.encounters = [shot, ...entries.filter(e => e !== existing)]
      change()
      setName('')
      toast('Saved ' + shot.name)
    }
    if (existing)
      confirm(
        'Replace this encounter?',
        'This replaces the saved turn order for ' + existing.name + '.',
        'Replace',
        store,
      )
    else store()
  }
  return (
    <Modal title="Saved encounters" icon={Archive} footer={<Button label="Done" primary click={back} />}>
      <p>
        Recall a roster, initiative scores, active turn and round. Characters keep their current HP,
        visibility, conditions and resources. Your scene and map stay in place.
      </p>
      <Section title="Save a lineup">
        <Tabs value={source} set={setSource} items={['Current order', 'Map tokens']} />
        {fromMap && (
          <small>
            {scene().name} · Start at round one with this map’s characters, including hidden tokens.
          </small>
        )}
        <Field
          label="Encounter name"
          value={name}
          set={setName}
          max={72}
          placeholder="Name the encounter"
        />
        <div class="spread">
          <small>
            {members} {members === 1 ? 'combatant' : 'combatants'}
          </small>
          <Button
            label={existing ? 'Replace encounter' : 'Save encounter'}
            primary
            icon={Archive}
            disabled={!members || !name.trim() || (entries.length >= 500 && !existing)}
            click={save}
          />
        </div>
      </Section>
      <Section title="Saved in this campaign">
        {!entries.length && <small>Save an encounter to bring it back during play.</small>}
        {entries.map(e => (
          <div class="card stack" key={e.id}>
            <div class="line">
              <strong class="fill">{e.name}</strong>
              <span class="pill">Round {e.round}</span>
              <IconBtn
                icon={Trash2}
                label={'Delete encounter ' + e.name}
                onClick={() =>
                  confirm(
                    'Delete saved encounter?',
                    'Remove ' + e.name + ' from saved encounters? All characters stay in the roster.',
                    'Delete',
                    () => {
                      game.encounters = entries.filter(row => row.id !== e.id)
                      change()
                    },
                  )
                }
              />
            </div>
            <small>{e.members.map(m => actor(m.id)?.name + ' (' + m.score + ')').join(' · ')}</small>
            <Button
              label="Load encounter"
              cls="small"
              icon={Swords}
              click={() => {
                if (loadEncounter(game, e)) {
                  close()
                  change()
                  toast('Loaded ' + e.name)
                }
              }}
            />
          </div>
        ))}
      </Section>
    </Modal>
  )
}
