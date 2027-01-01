import { useState } from 'preact/hooks'
import {
  AudioLines,
  Bell,
  CirclePlay,
  CloudLightning,
  CloudRain,
  Coins,
  DoorOpen,
  Flame,
  Footprints,
  HeartPulse,
  LockKeyhole,
  Minus,
  MoonStar,
  Mountain,
  PawPrint,
  Play,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Swords,
  Target,
  Trash2,
  Trees,
  Upload,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-preact'
import {
  ambiences,
  getTracks,
  sceneCover,
  signed,
  sounds,
  timeLabel,
  tracks,
  type Entry,
  type Loop,
  type Mixer,
} from './model'
import {
  back,
  change,
  confirm,
  game,
  imageSrc,
  open,
  showPanel,
  roll,
  scene,
  toast,
  ui,
  upload,
} from './state'
import {
  activate,
  applyPreset,
  audioState,
  effect,
  playSceneCue,
  selectTrack,
  stopEffects,
  toggleLoop,
  toggleMute,
  togglePlay,
  triggerClip,
} from './audio'
import { Button, CheckLine, D20, FileBtn, IconBtn, Modal, PanelPage, Section, Slider, Tabs } from './bits'
import { NowPlaying } from './table'
import { pinAudio, pinnedAudio } from './tool-preferences'
import { CustomActions, RecentRoll } from './systems'

const loopIcons = [CloudRain, Flame, Wind, Trees, CloudLightning, Waves, MoonStar, Mountain]
const soundIcons = [
  CloudLightning,
  Swords,
  DoorOpen,
  Sparkles,
  Volume2,
  Footprints,
  Bell,
  Target,
  PawPrint,
  Coins,
  HeartPulse,
  Mountain,
]
const beds: Loop[][] = [['Wind', 'Forest'], ['Fire'], ['Cavern'], ['Thunder', 'Wind'], ['Night', 'River']]
export function AudioMenu() {
  const tab = ui.panels.Audio
  const set = (name: string) => showPanel('Audio', name)
  const m = game.mixer
  const save = () => {
    activate()
    change()
  }
  const muted = audioState.muted
  const pads = Object.values(game.files).filter(f => f.pad)
  function silent() {
    m.loops = {}
    stopEffects()
    void togglePlay(false)
    save()
  }
  const faders: [keyof Pick<Mixer, 'volume' | 'ambience' | 'effects'>, string][] = [
    ['volume', 'Music'],
    ['ambience', 'Ambience'],
    ['effects', 'Soundboard'],
  ]
  return (
    <PanelPage
      title="Audio"
      footer={
        <>
          <Button label={muted ? 'Unmute' : 'Mute'} icon={muted ? VolumeX : Volume2} click={toggleMute} />
          <div class="fill" />
          <Button label="Stop all" icon={Square} click={silent} />
          <Button
            label={pinnedAudio ? 'Unpin' : 'Pin to Turns'}
            icon={pinnedAudio ? PinOff : Pin}
            click={() => pinAudio(!pinnedAudio)}
          />
        </>
      }
    >
      <div class="card stack audio-now">
        <NowPlaying detailed />
        {!audioState.enabled && Object.keys(m.loops).length > 0 && (
          <Button label="Resume saved ambience" icon={Volume2} click={save} />
        )}
      </div>
      <Tabs items={['Music', 'Ambience', 'Soundboard', 'Mixer']} value={tab} set={set} />
      {(tab === 'Music' || tab === 'Ambience') && (
        <button class="touch-item" onClick={() => open('cues')}>
          <Volume2 size={18} />
          <div>
            <strong>Scene sound cues</strong>
            <small>
              {game.autoCue ? 'Following scene changes' : 'Save and recall a mix for each location'}
            </small>
          </div>
        </button>
      )}
      {tab === 'Music' && (
        <>
          <CheckLine
            label="Repeat track"
            hint="When off, music advances through the library."
            value={m.repeat}
            set={v => {
              m.repeat = v
              save()
            }}
          />
          <Section
            title="Music library"
            action={
              <FileBtn
                accept="audio/*"
                multiple
                label="Import audio"
                cls="small"
                icon={Upload}
                onFile={async f => {
                  if (!f.type.startsWith('audio/')) throw Error('Choose an audio file.')
                  await upload(f, () => toast('Track added to the library'))
                }}
              />
            }
          >
            {getTracks(game).map(t => {
              const active = t.src === m.track
              return (
                <button
                  class={'touch-item ' + (active ? 'chosen' : '')}
                  key={t.src}
                  onClick={() => (active ? void togglePlay() : selectTrack(t.src))}
                >
                  <img class="cover-small" alt="" src={imageSrc(t.cover)} width="44" height="44" />
                  <div>
                    <strong>{t.title}</strong>
                    <small>{t.category}</small>
                  </div>
                  <small>{timeLabel(t.duration)}</small>
                  {active && audioState.playing ? <AudioLines size={18} /> : <CirclePlay size={18} />}
                </button>
              )
            })}
            <small>
              Five original pieces composed for Adventure Frame. Import your own tracks up to 12 MB each.
            </small>
          </Section>
        </>
      )}
      {tab === 'Ambience' && (
        <>
          <Section title="Mood presets">
            <div class="menu-options">
              {tracks.map((t, i) => (
                <button onClick={() => applyPreset(t.src, beds[i])}>
                  <img class="cover-small" src={imageSrc(t.cover)} alt="" width="42" height="42" />
                  {t.category}
                </button>
              ))}
            </div>
            <small>Start a score with matching layers, or mix the sounds below.</small>
          </Section>
          <Section
            title="Ambient layers"
            action={
              <button
                class="plain-link"
                onClick={() => {
                  m.loops = {}
                  save()
                }}
              >
                Stop layers
              </button>
            }
          >
            <div class="ambient-list">
              {ambiences.map((key, i) => {
                const Icon = loopIcons[i]
                const selected = key in m.loops
                return (
                  <div class={'channel ' + (selected ? 'on' : '')} key={key}>
                    <button
                      class={'layer-button ' + key}
                      aria-pressed={selected}
                      aria-label={'Toggle ' + key}
                      onClick={() => toggleLoop(key)}
                    >
                      <Icon size={19} />
                      {key}
                    </button>
                    <Slider
                      label={key + ' level'}
                      value={m.loops[key] ?? 0}
                      set={v => {
                        m.loops[key] = v
                        save()
                      }}
                    />
                    <IconBtn
                      label={selected ? 'Stop ' + key : 'Start ' + key}
                      icon={selected ? Square : Play}
                      size={14}
                      onClick={() => toggleLoop(key)}
                    />
                  </div>
                )
              })}
            </div>
          </Section>
        </>
      )}
      {tab === 'Soundboard' && (
        <>
          <Section
            title="Sound effects"
            action={
              <button class="plain-link" onClick={() => stopEffects()}>
                Stop effects
              </button>
            }
          >
            <div class="grid-three sound-pads">
              {sounds.map((key, i) => {
                const Icon = soundIcons[i]
                return (
                  <button
                    aria-label={key}
                    title={key + (i < 9 ? ' · ' + (i + 1) : '')}
                    class={'option-btn pad ' + (ui.lastEffect === key ? 'chosen' : '')}
                    onClick={() => effect(key)}
                  >
                    <Icon size={23} />
                    {key}
                    {i < 9 && <span>{i + 1}</span>}
                  </button>
                )
              })}
            </div>
            <small>Trigger sounds with the number keys 1–9 while this panel is open.</small>
          </Section>
          <Section
            title="Your effects"
            action={
              <FileBtn
                label="Add sound"
                accept="audio/*"
                icon={Upload}
                cls="small"
                multiple
                onFile={async f => {
                  if (!f.type.startsWith('audio/')) throw Error('Choose an audio file.')
                  await upload(f, () => toast('Effect added to the soundboard'), true)
                }}
              />
            }
          >
            {pads.map(f => (
              <div class="line">
                <button
                  class={'touch-item ' + (ui.lastEffect === f.id ? 'chosen' : '')}
                  aria-label={'Play effect ' + f.name}
                  onClick={() => triggerClip(f.id)}
                >
                  <CirclePlay size={20} />
                  <div>
                    <strong>{f.name}</strong>
                  </div>
                  <small>{timeLabel(f.duration)}</small>
                </button>
                <IconBtn
                  label={'Remove effect ' + f.name}
                  icon={Trash2}
                  onClick={() =>
                    confirm(
                      'Remove this effect?',
                      'Remove ' + f.name + ' from the soundboard and this campaign?',
                      'Remove',
                      () => {
                        delete game.files[f.id]
                        if (game.catalog) delete game.catalog['media:' + f.id]
                        change()
                      },
                    )
                  }
                />
              </div>
            ))}
            <small>
              Import a recording up to 30 seconds and 2 MB. It plays over the music. Online listeners
              receive a copy when you trigger it.
            </small>
          </Section>
          <div class="line">
            <Volume2 size={17} />
            <Slider
              label="Effects volume"
              value={m.effects}
              set={v => {
                m.effects = v
                save()
              }}
            />
            <small>{Math.round(m.effects * 100)}%</small>
          </div>
        </>
      )}
      {tab === 'Mixer' && (
        <>
          {faders.map(([key, title]) => (
            <div class="stack">
              <div class="spread">
                <strong>{title}</strong>
                <small>{Math.round(m[key] * 100)}%</small>
              </div>
              <div class="line">
                <VolumeX size={16} class="dim" />
                <Slider
                  label={title + ' volume'}
                  value={m[key]}
                  set={v => {
                    m[key] = v
                    save()
                  }}
                />
                <Volume2 size={16} class="dim" />
              </div>
            </div>
          ))}
          <p>
            Music, ambience and effects have independent levels. Mute affects only this device. Online
            guests opt in to sound at their own volume.
          </p>
          <Button
            label="Reset levels"
            icon={RotateCcw}
            click={() => {
              Object.assign(m, { volume: 0.65, ambience: 0.48, effects: 0.72 })
              save()
            }}
          />
        </>
      )}
    </PanelPage>
  )
}
export function LogEntry({
  entry: e,
  repeat,
  chat = false,
}: {
  entry: Entry
  repeat?: (s: string) => void
  chat?: boolean
}) {
  return (
    <div class={'log-line ' + (e.roll ? 'is-roll' : '') + (e.secret ? ' is-whisper' : '')}>
      <div class="log-author">
        {e.secret ? <LockKeyhole size={13} /> : e.roll ? <D20 size={15} /> : null}
        <strong>
          {e.name}
          {e.recipient ? ' → ' + e.recipient : ''}
        </strong>
        {chat && e.sender === 'gm' && <span class="log-gm">GM</span>}
        <time>{new Date(e.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</time>
      </div>
      <div class="line">
        <div class="fill">
          {e.roll ? (
            <>
              <strong>
                {e.text && e.text + ' · '}
                {e.roll.formula}
              </strong>
              <small>
                {e.roll.detail} {e.roll.critical}
              </small>
            </>
          ) : (
            <p>{e.text}</p>
          )}
        </div>
        {e.roll && <b>{e.roll.total}</b>}
        {repeat && e.roll && (
          <IconBtn label="Repeat roll" icon={RotateCcw} size={15} onClick={() => repeat(e.roll!.formula)} />
        )}
      </div>
    </div>
  )
}
function DieIcon({ sides }: { sides: number }) {
  const shapes: Record<number, string> = {
    4: 'M12 2 1.7 20h20.6L12 2Zm0 0v13L1.7 20M12 15l10.3 5',
    6: 'm12 1.5 9.2 5.3v10.4L12 22.5l-9.2-5.3V6.8ZM2.8 6.8 12 12l9.2-5.2M12 12v10.5',
    8: 'M12 1.5 22 12 12 22.5 2 12ZM2 12l10-4 10 4M12 8V1.5M12 8v14.5',
    10: 'M12 1.5 22 10l-1.3 5L12 22.5 3.3 15 2 10ZM12 1.5l5.8 11.3L12 16l-5.8-3.2ZM2 10l4.2 2.8M22 10l-4.2 2.8M12 16v6.5',
    12: 'm12 1.5 6.2 2.1L22 9v6l-3.8 5.4-6.2 2.1-6.2-2.1L2 15V9l3.8-5.4ZM12 6l5.8 4-2.2 6.5H8.4L6.2 10ZM12 1.5V6M2 9l4.2 1M22 9l-4.2 1M8.4 16.5l-2.6 3.9M15.6 16.5l2.6 3.9',
    100: 'M4.5 19.5l15-15M9 7.25a2.75 2.75 0 110-0.01ZM20.5 16.75a2.75 2.75 0 110-0.01Z',
  }
  if (sides === 20) return <D20 size={24} />
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      stroke="currentColor"
      stroke-width="1.4"
      stroke-linejoin="round"
      stroke-linecap="round"
      fill="none"
      aria-hidden="true"
    >
      <path d={shapes[sides]} />
    </svg>
  )
}
export function DiceTray({
  run,
  initial = 'd20',
}: {
  run: (s: string, label?: string) => void
  initial?: string
}) {
  const [formula, set] = useState(initial)
  const [n, count] = useState(1),
    [bonus, add] = useState(0),
    [die, pick] = useState(20)
  function preset(quantity: number, modifier: number, sides = die) {
    const f = (quantity === 1 ? '' : quantity) + 'd' + sides + (modifier ? signed(modifier) : '')
    count(quantity)
    add(modifier)
    pick(sides)
    set(f)
    return f
  }
  return (
    <div class="stack">
      <div class="dice-tray">
        {[4, 6, 8, 10, 12, 20, 100].map(s => (
          <button onClick={() => run(preset(n, bonus, s))} aria-label={'Roll d' + s}>
            <DieIcon sides={s} />
            <span>d{s}</span>
          </button>
        ))}
      </div>
      <div class="dice-stepper">
        <div>
          <span>Dice</span>
          <IconBtn
            label="One fewer die"
            icon={Minus}
            size={15}
            disabled={n === 1}
            onClick={() => preset(n - 1, bonus)}
          />
          <b>{n}</b>
          <IconBtn
            label="One more die"
            icon={Plus}
            size={15}
            disabled={n === 100}
            onClick={() => preset(n + 1, bonus)}
          />
        </div>
        <div>
          <span>Bonus</span>
          <IconBtn
            label="Lower bonus"
            icon={Minus}
            size={15}
            disabled={bonus <= -999}
            onClick={() => preset(n, bonus - 1)}
          />
          <b>{signed(bonus)}</b>
          <IconBtn
            label="Raise bonus"
            icon={Plus}
            size={15}
            disabled={bonus >= 999}
            onClick={() => preset(n, bonus + 1)}
          />
        </div>
      </div>
      <form
        class="line"
        onSubmit={e => {
          e.preventDefault()
          run(formula)
        }}
      >
        <input
          class="fill dice-formula"
          maxLength={90}
          aria-label="Roll formula"
          placeholder="2d6+3"
          value={formula}
          onInput={e => set(e.currentTarget.value)}
        />
        <Button label="Roll" type="submit" primary disabled={!formula.trim()} />
      </form>
      <small>
        Tap a die to roll. In a formula, kh keeps the highest dice and kl the lowest. Try 2d20kh1+3, 4d6kl3
        or d8+d4.
      </small>
    </div>
  )
}
export function DiceMenu() {
  const tab = ui.panels.Dice
  const pick = (name: string) => showPanel('Dice', name)
  const [secret, setSecret] = useState(ui.privateRoll)
  const run = (expr: string, label = '') => {
    roll(expr, label, secret)
  }
  const entries = game.entries.filter(e => e.roll)
  return (
    <PanelPage
      title="Dice tray"
      footer={
        tab === 'History' &&
        entries.length > 0 && (
          <Button
            label="Clear history"
            danger
            icon={Trash2}
            click={() =>
              confirm(
                'Clear local rolls?',
                'This clears dice history from this campaign. Previously shared rolls may remain visible in an online room.',
                'Clear',
                () => {
                  game.entries = game.entries.filter(e => !e.roll)
                  ui.roll = null
                  change()
                },
              )
            }
          />
        )
      }
    >
      <Tabs value={tab} set={pick} items={['Roll', 'Shortcuts', 'History']} />
      <CheckLine
        value={secret}
        set={v => {
          ui.privateRoll = v
          setSecret(v)
        }}
        label="Private GM roll"
        hint={secret ? 'Only visible here.' : 'Shared with players when public rolls are enabled.'}
      />
      {tab === 'Roll' && <DiceTray run={run} />}
      {tab === 'Shortcuts' && (
        <>
          <RecentRoll />
          <CustomActions items={game.macros} run={run} />
        </>
      )}
      {tab !== 'Shortcuts' && (
        <Section title={tab === 'Roll' ? 'Recent rolls' : 'Roll history'}>
          {entries.length ? (
            entries
              .slice(0, tab === 'Roll' ? 3 : 140)
              .map(e => <LogEntry key={e.id} entry={e} repeat={run} />)
          ) : (
            <small>Roll the dice to start your history.</small>
          )}
        </Section>
      )}
    </PanelPage>
  )
}
export function SceneCues() {
  const s = scene(),
    tracks = getTracks(game)
  const audio = s.cue
  const m = game.mixer
  function save() {
    s.cue = { track: m.track, loops: { ...m.loops }, repeat: m.repeat }
    change()
    toast('Mix saved to ' + s.name)
  }
  return (
    <Modal icon={AudioLines} title="Scene sound cues" footer={<Button label="Done" primary click={back} />}>
      <CheckLine
        label="Follow scene changes"
        hint="Start each location’s saved music and ambience when you switch scenes. Scenes without a cue leave your audio alone."
        value={game.autoCue}
        set={v => {
          game.autoCue = v
          change()
        }}
      />
      <Section title={s.name}>
        {audio ? (
          <div class="card stack">
            <div class="line">
              <img class="cover-small" width="54" height="54" src={imageSrc(sceneCover(s.art))} alt="" />
              <div class="fill">
                <strong>{tracks.find(t => t.src === audio.track)?.title}</strong>
                <small>{Object.keys(audio.loops).join(' · ') || 'Music only'}</small>
              </div>
              <IconBtn
                icon={Trash2}
                label="Remove saved cue"
                onClick={() => {
                  delete s.cue
                  change()
                }}
              />
            </div>
            <Button label="Play scene cue" icon={Play} click={playSceneCue} />
          </div>
        ) : (
          <p>This scene has no saved sound yet.</p>
        )}
      </Section>
      <Section title="Current mix">
        <p>
          {tracks.find(t => t.src === m.track)?.title} · {Object.keys(m.loops).join(' · ') || 'Music only'}
        </p>
        <Button
          label={audio ? 'Replace cue with current mix' : 'Save current mix to scene'}
          icon={AudioLines}
          click={save}
        />
        <small>
          This saves the track, repeat setting and individual ambient layers. The three main volume controls
          stay the same across scenes.
        </small>
      </Section>
    </Modal>
  )
}
