import { useRef, useState } from 'preact/hooks'
import {
  Check,
  ChevronLeft,
  Dices,
  Eye,
  Flame,
  MessagesSquare,
  Monitor,
  Moon,
  Sun,
  Swords,
  Tent,
  Undo2,
  UsersRound,
} from 'lucide-preact'
import { throwDie } from '../server/dice.mjs'
import { Button, CheckLine, Face, Field, Modal, Num, Picker, Section } from './bits'
import { calendarLabel, stepDate } from './almanac'
import {
  balance,
  beginWatches,
  benefits,
  camper,
  campfireLit,
  campsites,
  canUndoTask,
  checkTotal,
  chooseTask,
  disadvantage,
  earned,
  finishCamp,
  lightCamp,
  newCamp,
  nextWatch,
  passed,
  pendingChecks,
  products,
  resolveTask,
  rewardCount,
  taskChoices,
  taskNames,
  taskProblem,
  tasks,
  undoTask,
  watchList,
  watchName,
  watchTime,
  type Camp,
  type Camper,
  type Task,
} from './camp'
import { mod, shadow, signed, type Actor } from './model'
import {
  actor,
  back,
  board,
  change,
  confirm,
  game,
  hideCampsite,
  inHandout,
  open,
  scene,
  ui,
} from './state'
import { publicRoster } from './tabletop'
import { builtIn } from './storage'
import { campArt, campMoment, campScene, story } from './camp-scene'
import { CampStage } from './camp-stage'

const nameOf = (id: string) => actor(id)?.name || 'Former camper'
function patch<T extends object>(item: T, fields: Partial<T>) {
  Object.assign(item, fields)
  change()
}
function CampProgress({ c, setup = false }: { c: Camp; setup?: boolean }) {
  const step = setup ? 0 : c.stage === 'tasks' ? 1 : c.stage === 'watches' ? 2 : 3
  return (
    <ol class="camp-progress" aria-label="Camp progress">
      {['Set up', 'Tasks', 'Watches', 'Dawn'].map((label, i) => (
        <li key={label} aria-current={i === step ? 'step' : undefined} class={i < step ? 'past' : ''}>
          <span>{i < step ? <Check size={14} /> : i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  )
}

function CampSetup({ c, set }: { c: Camp; set: (camp: Camp | null) => void }) {
  const [show, present] = useState(false)
  const roster = game.actors.filter(a => a.kind !== 'Enemy')
  function toggle(a: Actor, on: boolean) {
    set({ ...c, members: on ? [...c.members, camper(a.id)] : c.members.filter(m => m.id !== a.id) })
  }
  const stock = (key: keyof Camp['stock'], label: string) => (
    <Num
      label={label}
      value={c.stock[key]}
      max={999999}
      set={v => set({ ...c, stock: { ...c.stock, [key]: v } })}
    />
  )
  return (
    <Modal
      title="Camping"
      cls="camp"
      icon={Tent}
      wide
      footer={
        <>
          <Button
            label={game.camp ? 'Back to report' : 'Cancel'}
            click={game.camp ? () => set(null) : back}
          />
          <div class="fill" />
          <Button
            label="Start camp"
            primary
            icon={Tent}
            disabled={!c.members.length}
            click={() => {
              game.camp = c
              ui.campsite = show
              ui.campCue = null
              set(null)
              change()
            }}
          />
        </>
      }
    >
      <CampProgress c={c} setup />
      <div class="camp-setting" role="group" aria-label="Campsite environment">
        {campsites.map(environment => (
          <button
            key={environment}
            aria-pressed={(c.environment || 'Forest') === environment}
            onClick={() => set({ ...c, environment })}
          >
            <img src={builtIn(campArt(environment))} alt="" />
            <span>{environment}</span>
            {environment === c.environment && <Check size={17} />}
          </button>
        ))}
      </div>
      <div class="camp-options">
        <CheckLine
          label="Show campsite on start"
          hint="Share names, actions, watches and the morning summary."
          value={show}
          set={present}
        />
        <CheckLine
          label="Roleplaying scenes"
          hint="Open each watch with a short, optional question."
          value={!!c.roleplay}
          set={roleplay => set({ ...c, roleplay })}
        />
      </div>
      <div class="camp-grid">
        <Section title={'Campers · ' + c.members.length}>
          {roster.length ? (
            <div class="camp-list">
              {roster.map(a => (
                <div class="line" key={a.id}>
                  <Face a={a} size={32} />
                  <CheckLine
                    label={a.name}
                    value={c.members.some(m => m.id === a.id)}
                    set={v => toggle(a, v)}
                  />
                </div>
              ))}
            </div>
          ) : (
            <>
              <p>Add a hero or ally to set up camp.</p>
              <Button label="Party & creatures" icon={UsersRound} click={() => open('party')} />
            </>
          )}
        </Section>
        <Section title={c.shadow ? 'Shadowdark · 8 hours' : 'Watch schedule'}>
          {c.shadow ? (
            <>
              <p>
                Each camper can take one task. Resolve checks in any order, then play two four-hour watches.
              </p>
              <div class="camp-stock">
                {stock('torches', 'Torches')}
                {stock('rations', 'Rations')}
                {stock('ammo', 'Ammunition')}
              </div>
              <small>
                Shared supplies carry over to the next camp. Character inventory text stays as written.
              </small>
            </>
          ) : (
            <>
              <div class="line">
                <Num
                  label="Watches"
                  min={1}
                  max={8}
                  value={c.watches.length}
                  set={v => set({ ...c, watches: watchList(v) })}
                />
                <Num
                  label="Hours per watch"
                  min={1}
                  max={8}
                  value={c.hours}
                  set={v => set({ ...c, hours: v })}
                />
              </div>
              <p>
                {c.watches.length * c.hours} hours of rest. Write a task for each camper and assign any
                number of people to each watch.
              </p>
            </>
          )}
          <CheckLine
            ariaLabel="Show camp progress to players"
            label="Progress badge on map"
            hint="Show just the phase and time when the campsite is hidden."
            value={c.share}
            set={share => set({ ...c, share })}
          />
        </Section>
      </div>
      {game.camp && (
        <small>
          Starting a new camp replaces the last report. Export a campaign backup to keep that record.
        </small>
      )}
    </Modal>
  )
}

function CampConsole({ c }: { c: Camp }) {
  const [preview, look] = useState(false)
  const done = c.stage === 'done'
  const night = c.stage === 'tasks' || c.stage === 'watches'
  const content = ui.campsite ? 'the campsite' : 'the encounter message'
  const blocked = game.display.blank
    ? 'Blackout is on. Press B to reveal when ready.'
    : inHandout()
      ? 'End handouts to reveal ' + content + '.'
      : ui.calibrate || ui.reposition
        ? 'Finish TV setup before sharing ' + content + '.'
        : ''
  const view = preview ? campScene(c, publicRoster(board(), game.actors, null), ui.campCue) : null
  return (
    <div class="camp-console">
      <div class="camp-controls">
        <div class="camp-select">
          <img src={builtIn(campArt(c.environment))} alt="" />
          <Picker
            label="Environment"
            value={c.environment || 'Forest'}
            items={[...campsites]}
            set={environment => patch(c, { environment: environment as Camp['environment'] })}
          />
        </div>
        {night && !c.shadow && (
          <CheckLine
            label="Campfire"
            value={c.visualFire !== false}
            set={visualFire => patch(c, { visualFire })}
          />
        )}
        {night && (
          <CheckLine
            label="Roleplay"
            ariaLabel="Roleplaying scenes"
            value={!!c.roleplay}
            set={roleplay => {
              if (roleplay && c.stage === 'watches') c.watches[c.index].storyDone = false
              patch(c, { roleplay })
            }}
          />
        )}
        <div class="wrap">
          <Button
            cls="small"
            icon={Eye}
            label={preview ? 'Close preview' : 'Preview'}
            click={() => look(!preview)}
          />
          <Button
            cls="small"
            primary={!ui.campsite}
            icon={Monitor}
            label={ui.campsite ? 'Hide campsite' : done ? 'Show morning summary' : 'Show campsite'}
            click={() => {
              if (ui.campsite) hideCampsite()
              else ui.campsite = true
              change()
            }}
          />
        </div>
      </div>
      {view && (
        <div class="camp-preview">
          <CampStage
            still
            view={view}
            date={game.calendar?.visible ? calendarLabel(game.calendar) : undefined}
            danger={scene().danger}
          />
        </div>
      )}
      {(ui.campsite || ui.campCue) && blocked ? (
        <small role="status">{blocked}</small>
      ) : (
        <small>
          {done && ui.campsite
            ? 'Morning summary on the player display. Choose Done to return to the table.'
            : ui.campsite
              ? 'Players see names, actions and watches. Rolls and GM notes stay private.'
              : 'Campsite hidden. Preview names, actions and watches before sharing.'}
        </small>
      )}
    </div>
  )
}

function Supplies({ c }: { c: Camp }) {
  const s = balance(c)
  return (
    <div class="camp-balance">
      <span>
        <b>{s.torches}</b> torches
      </span>
      <span>
        <b>{s.rations}</b> rations
      </span>
      <span>
        <b>{s.ammo}</b> ammunition
      </span>
    </div>
  )
}

function Fire({ c }: { c: Camp }) {
  const b = board(),
    spot = c.spot,
    burning = campfireLit(c)
  const anchor = b.tokens.filter(t => c.members.some(m => m.id === t.id))
  const [edit, supplies] = useState(false)
  return (
    <div class="camp-fire">
      <div class="camp-fire-top">
        <strong class={burning ? 'gold' : ''}>
          <Flame size={18} />
          {c.fire === 'none' ? 'No campfire' : burning ? 'Campfire lit' : 'Unattended'}
        </strong>
        <Supplies c={c} />
        {c.fire === 'none' ? (
          <Button
            label="Light fire · 3 torches"
            cls="small"
            disabled={balance(c).torches < 3}
            click={() => {
              lightCamp(c)
              change()
            }}
          />
        ) : (
          <CheckLine label="PC nearby" value={c.attended} set={attended => patch(c, { attended })} />
        )}
      </div>
      {c.fire === 'none' && (
        <small>
          Spend three torches or succeed at Firewood. Tasks marked * have disadvantage without a fire.
        </small>
      )}
      <div class="wrap">
        <button class="plain-link" aria-expanded={edit} onClick={() => supplies(!edit)}>
          {edit ? 'Done editing' : c.fire === 'none' ? 'Edit supplies' : 'Supplies & map light'}
        </button>
        {c.fire !== 'none' && (
          <small>
            {benefits(c, 'Firewood').length ? 'Free from Firewood' : '3 torches spent'} · 8 hours · Near
            light{spot ? ' · Placed on map' : ''}
          </small>
        )}
      </div>
      {edit && (
        <div class="camp-stock">
          <Num
            label="Starting torches"
            min={Math.max(0, c.stock.torches - balance(c).torches)}
            max={999999}
            value={c.stock.torches}
            set={torches => patch(c.stock, { torches })}
          />
          <Num
            label="Starting rations"
            max={999999}
            value={c.stock.rations}
            set={rations => patch(c.stock, { rations })}
          />
          <Num
            label="Starting ammunition"
            max={999999}
            value={c.stock.ammo}
            set={ammo => patch(c.stock, { ammo })}
          />
        </div>
      )}
      {edit && c.fire !== 'none' && (
        <div class="camp-place">
          <Picker
            label="Campfire on map"
            items={[
              ['', 'No map light'],
              ...(spot
                ? [
                    [
                      '@here',
                      'Placed · ' + (game.scenes.find(s => s.id === spot.scene)?.name || 'Previous scene'),
                    ] as [string, string],
                  ]
                : []),
              ['@center', 'Map center'],
              ...(b.partyMarker ? [['@party', 'At the party marker'] as [string, string]] : []),
              ...anchor.map(t => [t.id, 'At ' + nameOf(t.id)] as [string, string]),
            ]}
            value={spot ? '@here' : ''}
            set={v => {
              if (v === '@here') return
              const p =
                v === '@center'
                  ? { x: 0.5, y: 0.5 }
                  : v === '@party'
                    ? b.partyMarker
                    : anchor.find(t => t.id === v)
              patch(c, { spot: p ? { x: p.x, y: p.y, scene: scene().id } : undefined })
            }}
          />
          <small>
            {b.vision === 'dark'
              ? 'A fixed light follows normal fog and wall rules.'
              : 'Choose Darkness under Lights to reveal nearby terrain.'}
          </small>
        </div>
      )}
    </div>
  )
}

function outcome(m: Camper) {
  if (!m.result) return m.task === 'Rest' ? 'No check' : 'Pending'
  if (!passed(m)) return 'Failed'
  switch (m.task) {
    case 'Hunt':
      return '+' + earned(m) + ' rations'
    case 'Craft':
      return m.product === 'Torch'
        ? '+1 torch'
        : m.product === 'Repair'
          ? 'Repaired ' + m.detail
          : '+' + earned(m) + ' ammunition'
    case 'Entertain':
      return 'Luck for ' + nameOf(m.target)
    case 'Keep Watch':
      return 'Protected · ' + (m.half === 0 ? 'first half' : 'second half')
    case 'Firewood':
      return 'Free campfire available'
    case 'Cook':
      return '+2 temporary HP with a ration'
    case 'Bed Down':
      return 'Protected rest'
    case 'Predict':
      return 'Weather reroll'
    default:
      return 'Success'
  }
}
function TaskRoll({ c, m, a }: { c: Camp; m: Camper; a: Actor }) {
  const manual = c.manual
  const [values, record] = useState<string[]>([])
  const rolled = values.map(Number)
  const low = disadvantage(c, m)
  const n = low ? 2 : 1,
    bonus = mod(a, shadow, m.ability)
  const hasRoll = Array.from({ length: n }, (_, i) => rolled[i]).every(
    v => Number.isInteger(v) && v >= 1 && v <= 20,
  )
  const won = hasRoll && Math.min(...rolled.slice(0, n)) + bonus >= m.dc
  const extra = won ? rewardCount(m) : 0
  const problem = taskProblem(c, m)
  function roll() {
    if (manual) {
      let i = 0
      resolveTask(c, a, () => rolled[i++])
    } else resolveTask(c, a)
    change()
  }
  return (
    <>
      {problem ? (
        <small class="red">{problem}</small>
      ) : (
        <>
          <div class="camp-dice">
            <strong class={low ? 'gold' : ''}>
              {low ? 'Disadvantage · lower of 2d20' : '1d20'} {signed(bonus)}
            </strong>
            <button class="plain-link" onClick={() => patch(c, { manual: !manual })}>
              {manual ? 'Use digital dice' : 'Enter physical dice'}
            </button>
          </div>
          {manual && (
            <div class="camp-stock camp-manual">
              {Array.from({ length: n + extra }, (_, i) => {
                const label = i < n ? 'd20' + (n > 1 ? ' · ' + (i + 1) : '') : 'd4 · ' + (i - n + 1)
                return (
                  <label class="field" key={label}>
                    <span>{label}</span>
                    <input
                      aria-label={label}
                      type="number"
                      min={1}
                      max={i < n ? 20 : 4}
                      inputMode="numeric"
                      placeholder="—"
                      value={values[i] || ''}
                      onInput={e => {
                        const copy = values.slice()
                        copy[i] = e.currentTarget.value
                        record(copy)
                      }}
                    />
                  </label>
                )
              })}
            </div>
          )}
          <Button
            label={manual ? 'Record check' : 'Roll check'}
            icon={Dices}
            click={roll}
            disabled={
              manual &&
              (!hasRoll ||
                Array.from({ length: extra }, (_, i) => rolled[n + i]).some(
                  v => !Number.isInteger(v) || v < 1 || v > 4,
                ))
            }
          />
        </>
      )}
    </>
  )
}

function TaskEditor({ c, m }: { c: Camp; m: Camper }) {
  const a = actor(m.id),
    r = m.result
  if (!a && !r)
    return (
      <div class="stack">
        <p>This character has left the party.</p>
        {m.task !== 'Rest' && (
          <Button label="Skip task" click={() => patch(m, { task: 'Rest', ability: '' })} />
        )}
      </div>
    )
  if (r)
    return (
      <div class="camp-result" role="status">
        <strong class={passed(m) ? 'gold' : 'red'}>
          {m.task} · {passed(m) ? 'Success' : 'Failed'}
        </strong>
        <p>
          {m.ability} · {r.dice.length === 2 ? 'Lower of ' : ''}
          {r.dice.join(' and ')} {signed(r.bonus)} = {checkTotal(r)} vs DC {m.dc}
        </p>
        {passed(m) && (
          <p>
            <strong>{outcome(m)}</strong>
            {r.reward.length ? ' · ' + r.reward.length + 'd4 rolled ' + r.reward.join(' + ') : ''}
          </p>
        )}
        <small>{tasks[m.task].benefit}</small>
        {canUndoTask(c, m) && (
          <Button
            icon={Undo2}
            label="Undo latest check"
            click={() => {
              undoTask(c, m)
              change()
            }}
          />
        )}
      </div>
    )
  const choice = tasks[m.task],
    fire = choice.fire
  return (
    <div class="stack">
      <div class={'camp-task-fields' + (m.task === 'Rest' ? ' rest' : '')}>
        <Picker
          label="Camp task"
          value={m.task}
          items={taskNames.map(t => [t, t + (tasks[t].fire ? ' *' : '')])}
          set={v => {
            chooseTask(m, v as Task, a!)
            change()
          }}
        />
        {m.task !== 'Rest' && (
          <Picker
            label="Ability"
            items={taskChoices(m).map(k => [k, k + ' ' + signed(mod(a!, shadow, k))])}
            value={m.ability}
            set={ability => patch(m, { ability })}
          />
        )}
        {m.task !== 'Rest' && <Num label="DC" value={m.dc} min={1} max={99} set={dc => patch(m, { dc })} />}
      </div>
      <p>{choice.benefit}</p>
      {m.task !== 'Rest' && (
        <>
          {m.task === 'Hunt' && (
            <CheckLine
              label="Pushed during travel today"
              value={m.pushed}
              set={pushed => patch(m, { pushed })}
            />
          )}
          {m.task === 'Entertain' && (
            <Picker
              label="Give luck to"
              value={m.target}
              items={[
                ['', 'Choose another PC'],
                ...c.members
                  .filter(v => v !== m && actor(v.id))
                  .map(v => [v.id, nameOf(v.id)] as [string, string]),
              ]}
              set={target => patch(m, { target })}
            />
          )}
          {m.task === 'Craft' && (
            <>
              <Picker
                label="Craft or repair"
                value={m.product}
                items={[...products]}
                set={product => patch(m, { product: product as Camper['product'] })}
              />
              {m.product === 'Repair' && (
                <Field
                  label="Mundane gear"
                  value={m.detail}
                  max={90}
                  set={detail => patch(m, { detail })}
                />
              )}
            </>
          )}
          {m.task === 'Keep Watch' && (
            <Picker
              label="Watch"
              items={c.watches.map((_, i) => [String(i), watchName(c, i) + ' · ' + watchTime(c, i)])}
              value={String(m.half)}
              set={v => patch(m, { half: Number(v) })}
            />
          )}

          <TaskRoll key={m.task + String(fire && campfireLit(c)) + m.product} c={c} m={m} a={a!} />
        </>
      )}
    </div>
  )
}

function CampTasks({ c }: { c: Camp }) {
  const [id, select] = useState(c.members[0].id)
  const grid = useRef<HTMLDivElement>(null)
  function openTask(id: string) {
    select(id)
    if (innerWidth <= 675)
      requestAnimationFrame(() => grid.current?.lastElementChild?.scrollIntoView({ block: 'nearest' }))
  }
  const chosen = c.members.find(m => m.id === id)!
  if (!c.shadow)
    return (
      <Section title="Camp tasks">
        <p>
          Write each action and select watch numbers. Blank means rest. Publish when the text is ready for
          players.
        </p>
        {c.members.map(m => (
          <div class="camp-plan" key={m.id}>
            <Field
              label={'Task · ' + nameOf(m.id)}
              value={m.detail}
              max={320}
              placeholder="Rest"
              set={detail => patch(m, { detail })}
            />
            <div role="group" aria-label={'Watches · ' + nameOf(m.id)}>
              <small>Watches</small>
              {c.watches.map((w, i) => (
                <button
                  key={i}
                  class="btn small"
                  aria-pressed={w.ids.includes(m.id)}
                  aria-label={'Watch ' + (i + 1) + ' · ' + nameOf(m.id)}
                  onClick={() =>
                    patch(w, {
                      ids: w.ids.includes(m.id) ? w.ids.filter(id => id !== m.id) : [...w.ids, m.id],
                    })
                  }
                >
                  {i + 1}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div class="wrap">
          <Button
            label={c.members.some(m => m.sharedTask) ? 'Update actions' : 'Publish actions'}
            cls="small"
            disabled={c.members.every(m => (m.sharedTask || '') === m.detail.trim())}
            click={() => {
              for (const m of c.members) m.sharedTask = m.detail.trim()
              change()
            }}
          />
          {c.members.some(m => m.sharedTask) && (
            <Button
              cls="small"
              label="Hide actions"
              click={() => {
                for (const m of c.members) delete m.sharedTask
                change()
              }}
            />
          )}
          <small>Unpublished edits stay private.</small>
        </div>
      </Section>
    )
  const pending = pendingChecks(c).length
  return (
    <>
      <Fire c={c} />
      <div class="camp-grid camp-tasks" ref={grid}>
        <Section title="One task per PC">
          <div class="camp-list camp-members">
            {c.members.map(m => (
              <button
                key={m.id}
                class="camp-member"
                aria-pressed={m === chosen}
                aria-label={'Task · ' + nameOf(m.id)}
                onClick={() => openTask(m.id)}
              >
                <Face a={actor(m.id)} size={36} />
                <span>
                  <strong>{nameOf(m.id)}</strong>
                  <small>
                    {m.task}
                    {m.task !== 'Rest'
                      ? ' · ' + (m.result ? (passed(m) ? 'Success' : 'Failed') : 'Pending')
                      : ''}
                  </small>
                </span>
                {m.result && <Check size={16} />}
              </button>
            ))}
          </div>
          <small>
            {pending
              ? pending + ' pending. Resolve each check or choose Rest.'
              : 'Choose campers in any order. The same task can be chosen by multiple PCs.'}
          </small>
        </Section>
        <Section title={nameOf(chosen.id)}>
          <TaskEditor key={chosen.id} c={c} m={chosen} />
        </Section>
      </div>
      {!!benefits(c, 'Entertain').length && (
        <small>Beginning the watches gives luck to the selected recipients.</small>
      )}
    </>
  )
}
const defaultEncounter = 'Encounter!'
function CampWatch({ c }: { c: Camp }) {
  const w = c.watches[c.index]
  const role = campMoment(c, ui.campCue) === 'story'
  const rolling = ui.campCue?.type === 'rolling'
  const live = ui.campCue?.type === 'encounter' ? ui.campCue.message : ''
  const [draft, write] = useState(live || defaultEncounter)
  const message = draft.trim() || defaultEncounter
  function clearCue() {
    ui.campCue = null
    change()
  }
  const prompt = story(c)
  return (
    <>
      <div class="camp-heading">
        <Moon size={23} />
        <h3>{watchName(c, c.index)}</h3>
        <span>{watchTime(c, c.index)}</span>
      </div>
      {c.roleplay &&
        !ui.campCue &&
        (role ? (
          <section class="camp-story">
            <strong>
              <MessagesSquare size={16} /> Roleplaying scene
            </strong>
            <p>{prompt.text}</p>
            <div class="wrap">
              <Button
                cls="small"
                label="Another prompt"
                click={() => patch(w, { prompt: story(c, 1).index })}
              />
              <Button cls="small" label="End scene" click={() => patch(w, { storyDone: true })} />
            </div>
          </section>
        ) : (
          <button class="plain-link" onClick={() => patch(w, { storyDone: false })}>
            Play roleplaying scene
          </button>
        ))}
      <div class="camp-grid">
        <Section title="On watch">
          {c.shadow ? (
            <>
              {w.ids.length ? (
                w.ids.map(id => {
                  const member = c.members.find(m => m.id === id)!
                  return (
                    <div class="line" key={id}>
                      <Face a={actor(id)} size={36} />
                      <div>
                        <strong>{nameOf(id)}</strong>
                        <small>
                          {passed(member) ? 'Cannot be surprised this watch' : 'Normal surprise rules'}
                        </small>
                      </div>
                    </div>
                  )
                })
              ) : (
                <p>No one chose this watch.</p>
              )}
              {c.fire !== 'none' ? (
                <CheckLine
                  label="PC nearby"
                  value={c.attended}
                  set={attended => patch(c, { attended })}
                  hint={
                    campfireLit(c)
                      ? 'Campfire lit · Near light until dawn'
                      : 'Campfire unattended · No light'
                  }
                />
              ) : (
                <small>No campfire</small>
              )}
            </>
          ) : (
            c.members.map(m => (
              <CheckLine
                key={m.id}
                label={nameOf(m.id)}
                value={w.ids.includes(m.id)}
                set={on => patch(w, { ids: on ? [...w.ids, m.id] : w.ids.filter(i => i !== m.id) })}
              />
            ))
          )}
        </Section>
        <Section title="Events">
          <p>
            Use your normal encounter procedure{scene().danger ? ' · ' + scene().danger + ' danger' : ''}.
          </p>
          {ui.campsite && !ui.campCue && (
            <>
              <Button
                label="Check for events"
                icon={Dices}
                click={() => {
                  ui.campCue = { type: 'rolling' }
                  patch(w, { storyDone: true })
                }}
              />
              <small>Show the rolling message before using physical dice or the built-in d6.</small>
            </>
          )}
          {rolling && (
            <strong class="gold" role="status">
              Rolling events and encounters..
            </strong>
          )}
          {(rolling || w.roll || (!ui.campsite && !live)) && (
            <div class="wrap">
              {(!ui.campsite || rolling) && !live && (
                <Button
                  label={w.roll ? 'Reroll d6' : 'Roll encounter d6'}
                  cls="small"
                  icon={Dices}
                  click={() => patch(w, { roll: throwDie(6) })}
                />
              )}
              {rolling && <Button label="Finish rolling" cls="small" click={clearCue} />}
              {w.roll && (
                <strong class="gold" role="status">
                  Rolled {w.roll}
                </strong>
              )}
            </div>
          )}
          <div class="camp-encounter">
            <Field
              label="Encounter message"
              value={draft}
              set={write}
              placeholder={defaultEncounter}
              max={96}
            />
            <div class="wrap">
              {(!live || live !== message) && (
                <Button
                  label={live ? 'Update message' : 'Show encounter'}
                  icon={Swords}
                  cls="small"
                  primary={rolling || !!live}
                  click={() => {
                    ui.campCue = { type: 'encounter', message }
                    patch(w, { storyDone: true })
                  }}
                />
              )}
              {live && <Button label="End encounter" cls="small" click={clearCue} />}
            </div>
            <small role="status">
              {live
                ? 'Live message · ' + live
                : ui.campsite
                  ? 'Edit privately, then choose Show encounter.'
                  : 'Show the message over the table without sharing the campsite.'}
            </small>
          </div>
          <CheckLine
            label="Sleep interrupted"
            value={w.interrupted}
            set={interrupted => patch(w, { interrupted })}
          />
          <Field
            label="GM watch notes"
            large
            rows={3}
            max={2000}
            value={w.notes}
            set={notes => patch(w, { notes })}
          />
        </Section>
      </div>
    </>
  )
}

function Dawn({ c }: { c: Camp }) {
  const interrupted = c.watches.some(w => w.interrupted),
    remaining = balance(c).rations,
    cooked = !!benefits(c, 'Cook').length
  const cal = game.calendar
  return (
    <>
      <div class="camp-heading">
        <Sun size={23} />
        <h3>Break camp</h3>
        {c.shadow && <Supplies c={c} />}
      </div>
      <div class="stack">
        {interrupted && (
          <p>
            <strong>Sleep was interrupted.</strong> Resolve rest checks at the table.{' '}
            {c.shadow ? 'A successful Bed Down skips the check.' : ''}
          </p>
        )}
        <p>
          Mark a full rest only after resolving the night. This restores HP, spells and spell slots.
          {cooked ? ' Cook grants 2 temporary HP for one day to each camper who eats a ration.' : ''}
        </p>
        {c.shadow && remaining === 0 && (
          <small>No unassigned rations remain. Adjust the starting supply if needed.</small>
        )}
      </div>
      <div class="camp-review">
        {c.members.map(m => (
          <div key={m.id} class="camp-review-row">
            <div>
              <strong>{nameOf(m.id)}</strong>
              <small>
                {c.shadow ? (m.task === 'Rest' ? 'Rest' : m.task + ' · ' + outcome(m)) : m.detail || 'Rest'}
              </small>
              {interrupted && c.shadow && (
                <small class={m.task === 'Bed Down' && passed(m) ? 'gold' : ''}>
                  {m.task === 'Bed Down' && passed(m) ? 'No rest check needed' : 'Resolve interrupted rest'}
                </small>
              )}
            </div>
            {c.shadow && (
              <CheckLine
                label="Ration"
                ariaLabel={'Ration · ' + nameOf(m.id)}
                value={m.ate}
                disabled={!actor(m.id) || (!m.ate && remaining < 1)}
                set={ate => patch(m, { ate })}
              />
            )}
            <CheckLine
              label="Full rest"
              ariaLabel={'Full rest · ' + nameOf(m.id)}
              value={m.restore}
              disabled={!actor(m.id)}
              set={restore => patch(m, { restore })}
            />
          </div>
        ))}
      </div>
      <div class="camp-pair dawn-settings">
        {c.shadow && (
          <Num
            label="Starting rations"
            value={c.stock.rations}
            min={Math.max(0, c.stock.rations - remaining)}
            max={999999}
            set={rations => patch(c.stock, { rations })}
          />
        )}
        {cal && (
          <CheckLine
            label="Advance one day"
            hint={calendarLabel(cal) + ' → ' + calendarLabel(stepDate(cal, 1))}
            value={c.advance}
            set={advance => patch(c, { advance })}
          />
        )}
      </div>
    </>
  )
}
function CampReport({ c }: { c: Camp }) {
  const predictions = benefits(c, 'Predict').length - c.forecastsUsed
  return (
    <>
      <div class="camp-heading">
        <Sun size={23} />
        <h3>Rest complete</h3>
        {c.shadow && <Supplies c={c} />}
      </div>
      {predictions > 0 && (
        <div class="camp-fire">
          <strong>
            Predict · {predictions} weather {predictions === 1 ? 'reroll' : 'rerolls'} left
          </strong>
          <p>After learning the day’s weather, reroll at the table and record each use here.</p>
          <Button
            label="Use weather reroll"
            cls="small"
            click={() => patch(c, { forecastsUsed: c.forecastsUsed + 1 })}
          />
        </div>
      )}
      <div class="camp-grid">
        <Section title="Campers">
          {c.members.map(m => (
            <div key={m.id}>
              <strong>{nameOf(m.id)}</strong>
              <small>
                {c.shadow
                  ? m.task +
                    (m.result ? ' · ' + checkTotal(m.result) + ' vs DC ' + m.dc + ' · ' + outcome(m) : '')
                  : m.detail || 'Rest'}
              </small>
              <small>
                {[
                  m.ate ? 'Ration eaten' : '',
                  m.ate && benefits(c, 'Cook').length ? '+2 temporary HP' : '',
                  m.restore ? 'Full rest' : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            </div>
          ))}
        </Section>
        <Section title="Watches">
          {c.watches.map((w, i) => (
            <div key={i}>
              <strong>
                {watchName(c, i)} · {watchTime(c, i)}
              </strong>
              <small>
                {w.ids.map(nameOf).join(', ') || 'No one on watch'}
                {w.roll ? ' · d6 rolled ' + w.roll : ''}
                {w.interrupted ? ' · Sleep interrupted' : ''}
              </small>
              {w.notes && <p>{w.notes}</p>}
            </div>
          ))}
        </Section>
      </div>
    </>
  )
}

export function Camping() {
  const c = game.camp
  const [draft, set] = useState<Camp | null>(() => (c ? null : newCamp(game)))
  if (draft || !c) return <CampSetup c={draft || newCamp(game)} set={set} />
  const done = c.stage === 'done',
    tasks = c.stage === 'tasks',
    dawn = c.stage === 'dawn'
  const last = c.index === c.watches.length - 1
  const previous = () => {
    ui.campCue = null
    patch(c, dawn ? { stage: 'watches' } : { index: c.index - 1 })
  }
  function leave() {
    if (done && ui.campsite) {
      hideCampsite()
      change()
    }
    back()
  }
  function cancel() {
    confirm(
      'Discard this camp?',
      'This clears the tasks, campfire and supplies for this camp. Close the panel to keep them and resume later.',
      'Discard camp',
      () => {
        delete game.camp
        hideCampsite()
        change()
      },
    )
  }
  return (
    <Modal
      key={c.stage + c.index}
      title="Camping"
      dismiss={done ? leave : undefined}
      cls="camp"
      icon={Tent}
      wide
      footer={
        done ? (
          <>
            <Button label="New camp" click={() => set(newCamp(game))} />
            <Button label="Done" primary click={leave} />
          </>
        ) : (
          <>
            {tasks ? (
              <button class="plain-link" onClick={cancel}>
                Discard camp
              </button>
            ) : (
              (dawn || c.index > 0) && <Button label="Previous watch" icon={ChevronLeft} click={previous} />
            )}
            <div class="fill" />
            {tasks ? (
              <Button
                label="Begin watches"
                icon={Moon}
                primary
                disabled={pendingChecks(c).length > 0}
                click={() => {
                  beginWatches(game)
                  change()
                }}
              />
            ) : dawn ? (
              <Button
                label="Finish rest"
                icon={Sun}
                primary
                click={() => {
                  finishCamp(game)
                  change()
                }}
              />
            ) : (
              <Button
                label={last ? 'Review rest' : 'Next watch'}
                primary
                icon={last ? Sun : Moon}
                click={() => {
                  ui.campCue = null
                  nextWatch(c)
                  change()
                }}
              />
            )}
          </>
        )
      }
    >
      {!done && (
        <div class="camp-top">
          <CampProgress c={c} />
          <CheckLine
            ariaLabel="Show camp progress to players"
            label="Map badge"
            value={c.share}
            set={share => patch(c, { share })}
          />
        </div>
      )}
      <CampConsole c={c} />
      {done ? (
        <CampReport c={c} />
      ) : tasks ? (
        <CampTasks c={c} />
      ) : dawn ? (
        <Dawn c={c} />
      ) : (
        <CampWatch c={c} />
      )}
    </Modal>
  )
}
