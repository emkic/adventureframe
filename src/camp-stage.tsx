import { useEffect, useState } from 'preact/hooks'
import {
  Moon,
  Sunrise,
  Flame,
  FlameKindling,
  Compass,
  Feather,
  Dices,
  Swords,
  MessagesSquare,
  Hammer,
  Utensils,
  Eye,
  TreePine,
  Bed,
  BowArrow,
  Music,
  Sparkles,
  type LucideIcon,
} from 'lucide-preact'
import { useSize } from './bits'
import { campArt, type CampScene } from './camp-scene'
import { Campfire } from './campfire'
import { builtIn } from './storage'
import type { Task } from './camp'

const jobs = new Map<string, LucideIcon>(
  Object.entries({
    'Keep Watch': Eye,
    Firewood: TreePine,
    Cook: Utensils,
    Craft: Hammer,
    Rest: Bed,
    'Bed Down': Bed,
    Hunt: BowArrow,
    Predict: Sparkles,
    Entertain: Music,
  } satisfies Record<Task, LucideIcon>),
)

function cueHeading({ moment, fire }: CampScene): [LucideIcon, string] {
  if (moment === 'encounter') return [Swords, '']
  if (moment === 'story') return [MessagesSquare, 'Roleplaying scene']
  if (moment === 'rolling') return [Dices, 'Encounter check']
  if (moment === 'done') return [Sunrise, 'At first light']
  return fire ? [Flame, 'Campfire lit'] : [FlameKindling, 'Fire out']
}

function usePages<T>(all: T[], size: number, start: number, still: boolean) {
  const [offset, step] = useState(0)
  const count = Math.ceil(all.length / size)
  useEffect(() => {
    step(0)
    if (count < 2 || still) return
    const timer = window.setInterval(() => step(n => n + 1), 9000)
    return () => clearInterval(timer)
  }, [start, size, count, still])
  const page = count ? (Math.floor(Math.max(0, start) / size) + offset) % count : 0
  return {
    rows: all.slice(page * size, (page + 1) * size),
    page: count > 1 ? page + 1 + ' / ' + count : '',
  }
}

export function CampStage({
  view: v,
  date,
  danger,
  still = false,
}: {
  view: CampScene
  date?: string
  danger?: string
  still?: boolean
}) {
  const [box, { width, height }] = useSize<HTMLDivElement>()
  const portrait = width < height * 1.06
  const dawn = v.moment === 'done' || v.moment === 'dawn'
  const morning = v.moment === 'done'
  const watching = v.moment !== 'tasks' && !dawn
  const active = v.watches[v.index]
  const onDuty = (i: number) => watching && active.duty.includes(i)
  const actions = v.actions.map((m, i) => ({ ...m, active: onDuty(i) }))
  const rows = v.watches.flatMap((w, i) => {
    const names = w.duty.map(member => v.actions[member].name)
    const size = portrait ? 2 : 3
    return Array.from({ length: Math.max(1, Math.ceil(names.length / size)) }, (_, n) => ({
      ...w,
      i,
      names: names.slice(n * size, n * size + size).join(', '),
    }))
  })
  const party = usePages(
    actions,
    portrait ? 4 : 6,
    actions.findIndex(m => m.active),
    still,
  )
  const watches = usePages(
    rows,
    portrait ? 3 : 4,
    rows.findIndex(w => watching && w.i === v.index),
    still,
  )
  const breaks = v.watches.filter(w => w.broken).length
  const rested = actions.filter(m => m.rested).length
  const title = morning
    ? 'Morning summary'
    : dawn
      ? 'Breaking camp'
      : watching
        ? active.label
        : 'Making camp'
  const Icon = dawn ? Sunrise : Moon
  const moment = v.moment
  const [StageIcon, cueTitle] = cueHeading(v)
  const subtitle = watching
    ? active.time
    : v.hours + ' hours · ' + v.watches.length + (v.watches.length === 1 ? ' watch' : ' watches')
  return (
    <div
      class={'camp-stage' + (portrait ? ' tall' : '') + (dawn ? ' sunrise' : '')}
      ref={box}
      aria-label="Campsite"
      data-environment={v.environment}
      data-moment={moment}
    >
      <div class="camp-land" aria-hidden="true">
        <div class="camp-land-art">
          <img alt="" src={builtIn(campArt(v.environment))} />
          {v.fire && <Campfire still={still} />}
        </div>
      </div>
      <div class="camp-scrim" />
      <header class="camp-banner">
        <div class="camp-place-title">
          <Icon /> {[v.environment, date, danger].filter(Boolean).join(' · ')}
        </div>
        <h1>{title}</h1>
        <div class="camp-hours">{subtitle}</div>
      </header>
      <section class="camp-wing camp-party">
        <h2>
          <Compass />
          Camp actions <small>{party.page}</small>
        </h2>
        {party.rows.map((a, i) => {
          const Job = jobs.get(a.task) || Feather
          const outcome = [a.rested ? 'Full rest' : '', a.meal].filter(Boolean).join(' · ')
          return (
            <div class={'camp-duty' + (a.active ? ' active' : '')} key={i}>
              <div class="job-icon">
                <Job />
              </div>
              <div>
                <strong>{a.name}</strong>
                <span>{a.task}</span>
                {outcome && <em>{outcome}</em>}
              </div>
            </div>
          )
        })}
        {!actions.length && <p>No visible campers</p>}
      </section>
      <section class="camp-wing camp-schedule">
        <h2>
          <Moon />
          Watches <small>{watches.page}</small>
        </h2>
        {watches.rows.map((w, k) => (
          <div class={'camp-slot' + (watching && w.i === v.index ? ' active' : '')} key={k}>
            <div>
              <strong>{w.label}</strong>
              <time>{w.time}</time>
            </div>
            <span>{w.names || 'Unassigned'}</span>
            {w.broken && <em>Sleep interrupted</em>}
          </div>
        ))}
      </section>
      <div class={'camp-cue cue-' + moment} role="status" aria-live="polite">
        <div class="camp-cue-title">
          <StageIcon />
          {cueTitle}
        </div>
        {moment === 'encounter' ? (
          <p class={v.prompt.length > 48 ? 'long' : v.prompt.length > 16 ? 'medium' : ''}>{v.prompt}</p>
        ) : moment === 'story' ? (
          <p>{v.prompt}</p>
        ) : moment === 'rolling' ? (
          <p>Rolling events and encounters..</p>
        ) : morning ? (
          <p>
            {breaks
              ? breaks + (breaks === 1 ? ' watch interrupted' : ' watches interrupted')
              : 'An undisturbed night'}
            {rested ? ' · ' + rested + ' full ' + (rested === 1 ? 'rest' : 'rests') : ''}
          </p>
        ) : null}
      </div>
    </div>
  )
}
