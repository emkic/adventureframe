import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { renderSVG } from 'uqr'
import { Desk, useSmallTable } from './desk'
import {
  ArrowUpRight,
  ArrowDown,
  BookOpen,
  Download,
  Settings,
  Check,
  Copy,
  Globe,
  Heart,
  LogOut,
  MessageCircle,
  Monitor,
  Radio,
  Send,
  Shield,
  Swords,
  UserMinus,
  UserRound,
  UsersRound,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-preact'
import { PerformanceControls } from './performance'
import { download } from './storage'
import { formulaFor, mod, proficiency, sceneCover, signed, skills } from './model'
import { back, close, confirm, game, imageSrc, net, open, refresh, toast } from './state'
import {
  assign,
  clearUnread,
  command,
  createRoom,
  followScore,
  invite,
  joinRoom,
  leaveRoom,
  localOnly,
  mediaSource,
  rejoin,
  room,
  type Seat,
  selfAddress,
  toggleListening,
} from './room'
import { AudienceControls, PlayerStage } from './display'
import { RollToast } from './art'
import {
  Button,
  CheckLine,
  D20,
  Field,
  IconBtn,
  Modal,
  Num,
  Picker,
  Section,
  Sigil,
  Slider,
  Tabs,
} from './bits'
import { DiceTray, LogEntry } from './tools'

function QR({ url }: { url: string }) {
  const src = useMemo(() => {
    try {
      return 'data:image/svg+xml,' + encodeURIComponent(renderSVG(url, { border: 4, ecc: 'M' }))
    } catch {
      return ''
    }
  }, [url])
  return src ? <img class="qr" alt="QR code to join this room" width="127" height="127" src={src} /> : null
}
// Keep the draft and its recipient together across tab switches. The seat
// object is discarded on leave. Never write private drafts to campaign storage.
type Draft = { text: string; to: string; sending: boolean }
const drafts = new WeakMap<Seat, Draft>()
export function Chat({ guest = false }: { guest?: boolean }) {
  const seat = room.seat!
  const state = drafts.get(seat) || { text: '', to: '', sending: false }
  drafts.set(seat, state)
  const [, update] = useState(0)
  const edit = (value: Partial<Draft>) => {
    Object.assign(state, value)
    update(n => n + 1)
  }
  const { text, sending, to } = state
  const logs = room.messages
  const left = !guest && !!to && !room.guests.some(m => m.id === to)
  useEffect(() => {
    if (guest) return
    net.chatOpen = true
    return () => {
      net.chatOpen = false
    }
  }, [])
  const messages = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const following = useRef(true)
  const [arrived, setArrived] = useState(false)
  function latest() {
    const el = messages.current
    if (el) el.scrollTop = el.scrollHeight
    following.current = true
    setArrived(false)
  }
  useLayoutEffect(() => {
    if (following.current || logs[0]?.sender === seat.id) latest()
    else setArrived(true)
    if (!guest) clearUnread()
  }, [logs[0]?.id])
  async function send() {
    const msg = text.trim()
    if (!msg || sending || left) return
    edit({ sending: true, text: '' })
    const isRoll = /^\/r(?:oll)?\s+/i.test(msg)
    const result = await command(
      isRoll
        ? { type: 'roll', to, formula: msg.replace(/^\/r(?:oll)?\s+/i, '') }
        : { type: 'chat', text: msg, to },
    )
    state.sending = false
    if (!result && !state.text) Object.assign(state, { text, to })
    if (room.seat !== seat) return
    refresh()
    if (
      document.activeElement === document.body ||
      input.current?.closest('form')?.contains(document.activeElement)
    )
      input.current?.focus()
  }
  return (
    <div class="chat">
      <div
        class="message-list"
        role="log"
        aria-label="Table messages"
        ref={messages}
        onScroll={e => {
          const el = e.currentTarget
          following.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 20
          if (following.current) setArrived(false)
        }}
      >
        {!logs.length && (
          <div class="quiet">
            <MessageCircle size={32} />
            Start the conversation.<small>Type /r 2d6+3 to roll in chat.</small>
          </div>
        )}
        {logs
          .slice()
          .reverse()
          .map(e => (
            <LogEntry key={e.id} entry={e} chat />
          ))}
      </div>
      {arrived && (
        <button class="follow-latest" onClick={latest}>
          <ArrowDown size={14} />
          New messages
        </button>
      )}
      <label class={'chat-target' + (to ? ' whisper' : '')}>
        <span>Send to</span>
        <select
          aria-label="Chat audience"
          value={to}
          disabled={sending}
          onChange={e => edit({ to: e.currentTarget.value })}
        >
          <option value="">Everyone at the table</option>
          {guest ? (
            <option value="gm">Whisper to the GM</option>
          ) : (
            room.guests.map(m => (
              <option key={m.id} value={m.id}>
                Whisper to {m.name}
              </option>
            ))
          )}
          {left && (
            <option value={to} disabled>
              Player left · Choose a recipient
            </option>
          )}
        </select>
      </label>
      <form
        class="line chat-form"
        onSubmit={e => {
          e.preventDefault()
          void send()
        }}
      >
        <input
          ref={input}
          aria-label="Message"
          maxLength={1400}
          class="fill"
          placeholder={to ? 'Whisper or /r 1d20' : 'Message or /r 1d20'}
          value={text}
          onInput={e => edit({ text: e.currentTarget.value })}
        />
        <IconBtn
          label="Send message"
          class="btn primary"
          icon={Send}
          size={17}
          onClick={() => void send()}
          disabled={!text.trim() || sending || left}
        />
      </form>
    </div>
  )
}
function Invite() {
  const [copied, set] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  const url = invite()
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      ref.current?.select()
      if (!document.execCommand('copy')) {
        toast('Copy the highlighted link with your browser.')
        return
      }
    }
    set(true)
    setTimeout(() => set(false), 2200)
  }
  return (
    <Section title="Invite players">
      <div class="invitation">
        <QR url={url} />
        <div class="fill stack">
          <input
            class="invite-field"
            value={url}
            aria-label="Player invitation link"
            onClick={e => e.currentTarget.select()}
            readOnly
            ref={ref}
          />
          <Button
            label={copied ? 'Link copied' : 'Copy invite link'}
            icon={copied ? Check : Copy}
            primary
            click={() => void copy()}
          />
          <small>
            Room code · <strong>{net.room}</strong>
          </small>
        </div>
      </div>
      {local && room.addresses.length > 0 && (
        <Picker
          label="Invite address"
          items={[
            [selfAddress(), 'This computer'],
            ...room.addresses.map((x): [string, string] => [x, 'LAN · ' + x]),
          ]}
          value={room.shareAddress || selfAddress()}
          set={v => {
            room.shareAddress = v
            set(false)
            refresh()
          }}
        />
      )}
      {local && (
        <small>
          {room.shareAddress && room.shareAddress !== selfAddress()
            ? 'Use this link only with players on your trusted local network.'
            : 'A localhost link opens only on this computer. Choose a LAN address for nearby devices.'}{' '}
          For internet play, run the server at a shared HTTPS address.
        </small>
      )}
      <CheckLine
        label="Lock new joins"
        hint="Anyone with the link can join while unlocked."
        value={room.locked}
        set={locked => void command({ type: 'lock', locked })}
      />
    </Section>
  )
}
function Participants({ editable = true }: { editable?: boolean }) {
  const members = room.guests
  const s = room.seat!
  return (
    <Section title={'Players · ' + members.length}>
      {!members.length && <small>Waiting for players to join…</small>}
      {members.map(m => (
        <div key={m.id} class="guest-row list-row">
          <i class={'state-light ' + (m.online ? 'connected' : '')} />
          <div class="fill">
            <strong>{m.name}</strong>
            <small>{m.online ? 'Connected' : 'Away'}</small>
          </div>
          {editable && (
            <>
              <select
                aria-label={'Assign character to ' + m.name}
                value={s.assignments[m.id] || ''}
                onChange={e => assign(m.id, e.currentTarget.value)}
              >
                <option value="">Spectator</option>
                {game.actors
                  .filter(a => !a.hidden && a.kind !== 'Enemy')
                  .map(a => (
                    <option
                      value={a.id}
                      disabled={Object.entries(s.assignments).some(([k, v]) => v === a.id && k !== m.id)}
                    >
                      {a.name}
                    </option>
                  ))}
              </select>
              <IconBtn
                label={'Disconnect ' + m.name}
                icon={UserMinus}
                onClick={() =>
                  confirm(
                    'Remove player?',
                    'Disconnect ' + m.name + ' from the room. Lock new joins to prevent re-entry.',
                    'Remove',
                    () => void command({ type: 'kick', id: m.id }),
                  )
                }
              />
            </>
          )}
        </div>
      ))}
      {editable && members.length > 0 && (
        <small>
          Assign a visible hero or ally to allow movement, HP changes, turn handoff and sheet rolls.
          Inventory is shared with the assigned player only.
        </small>
      )}
    </Section>
  )
}
function InvitationField() {
  const [input, set] = useState('')
  const valid = /^[a-zA-Z0-9_-]{16}$/.test(input.trim())
  function join() {
    const str = input.trim()
    if (valid && !localOnly) location.assign(selfAddress() + '#join=' + str)
    else {
      try {
        const url = new URL(str)
        if (
          !/^https?:$/.test(url.protocol) ||
          !/^#join=[a-zA-Z0-9_-]{16}$/.test(url.hash) ||
          url.password ||
          url.username
        )
          throw Error()
        location.assign(url.href)
      } catch {
        toast('Paste the full invitation link from the GM.', true)
      }
    }
  }
  return (
    <Section title="Join as a player">
      <form
        class="line"
        onSubmit={e => {
          e.preventDefault()
          join()
        }}
      >
        <input
          class="fill"
          type="text"
          aria-label="Invite link or room code"
          value={input}
          placeholder={localOnly ? 'Paste invitation link' : 'Invite link or room code'}
          onInput={e => set(e.currentTarget.value)}
        />
        <Button label="Join" icon={ArrowUpRight} type="submit" disabled={!input.trim()} />
      </form>
    </Section>
  )
}
export function OnlineMenu({ initial }: { initial: string }) {
  const [tab, pick] = useState(initial || (net.unread ? 'Chat' : 'Players'))
  useEffect(() => {
    if (tab === 'Chat') clearUnread()
  }, [tab])
  const host = !!net.room
  const error = room.error
  return (
    <Modal
      title={host ? 'Online table' : 'Online play'}
      icon={Globe}
      footer={
        host ? (
          <>
            <Button label="End room" icon={LogOut} danger click={leaveRoom} />
            <div class="fill" />
            <Button label="Back to table" primary click={close} />
          </>
        ) : (
          <Button label="Cancel" click={back} />
        )
      }
    >
      {error && (
        <div class="hint red">
          <WifiOff size={17} />
          {error}
        </div>
      )}
      {!host ? (
        <>
          <div class="online-cover">
            <img src={imageSrc(sceneCover(game.scenes[0].art))} alt="" />
            <h2>{game.name}</h2>
          </div>
          <Section title="Host this campaign">
            {localOnly ? (
              <>
                <p>
                  This is the portable offline edition. To host a room, open the included server folder and
                  run <strong>node server/index.mjs</strong>. Use the printed address in your browser.
                  Export your campaign here and import it on the server page.
                </p>
                <Button
                  icon={ArrowUpRight}
                  label="Open local server"
                  click={() => window.open('http://localhost:3000/', '_blank', 'noopener')}
                />
              </>
            ) : (
              <>
                <p>
                  Share the current scene or battle map, handouts, turn order and audio. Invite your party
                  by link, then assign characters.
                </p>
                <Button
                  label={room.connecting ? 'Opening room…' : 'Host online room'}
                  primary
                  icon={Radio}
                  click={() => void createRoom()}
                  disabled={room.connecting}
                />
                <small>
                  Keep the GM tab open during play. Rooms are temporary. Campaigns stay on the GM’s device.
                </small>
              </>
            )}
          </Section>
          <InvitationField />
        </>
      ) : (
        <>
          <div class="spread">
            <span class="line">
              <i class={'state-light ' + (room.connected ? 'connected' : '')} />
              {room.connected ? 'Room live' : 'Connecting…'}
            </span>
            <small>{net.people} online</small>
          </div>
          <Tabs value={tab} set={pick} items={['Players', 'Chat', 'Visibility']} />
          {tab === 'Players' && (
            <>
              <Invite />
              <Participants />
            </>
          )}
          {tab === 'Chat' && <Chat />}
          {tab === 'Visibility' && (
            <>
              <AudienceControls />
              <Button label="Show a handout" icon={Monitor} click={() => open('handouts')} />
            </>
          )}
        </>
      )}
    </Modal>
  )
}
function GuestSheet() {
  const ctl = room.control
  const [amount, setAmount] = useState(1),
    [style, set] = useState('Normal')
  if (!ctl)
    return (
      <div class="quiet">
        <UserRound size={35} />
        You’re watching the table.<small>The GM can assign you a character from the Players panel.</small>
      </div>
    )
  const a = ctl.character,
    r = ctl.rules
  const mode = style === 'Advantage' ? 'high' : style === 'Disadvantage' ? 'low' : 'plain'
  const adjust = (delta: number) => void command({ type: 'hp', id: a.id, delta })
  const spend = (resource: string, index?: number) =>
    void command({ type: 'resource', id: a.id, resource, index, mode })
  const roll = (formula: string, label: string) =>
    void command({ type: 'roll', formula, label: a.name + ' · ' + label })
  return (
    <div class="stack seat-sheet">
      <div class="line">
        <img src={mediaSource(a.portrait)} alt="" class="portrait lit" width="52" height="52" />
        <div class="fill">
          <h2>{a.name}</h2>
          <small>
            {a.title || a.kind} · Lv. {a.level}
          </small>
        </div>
      </div>
      <div class="spread">
        <span>
          <Heart size={15} />
          {a.hp}/{a.max} HP{a.tempHP ? ' · +' + a.tempHP + ' temp' : ''}
        </span>
        <span>
          <Shield size={15} />
          {a.ac} AC
        </span>
      </div>
      <div class="hp-line">
        <Button danger label="Damage" click={() => adjust(-amount)} />
        <Num compact label="HP change" min={1} max={9999} value={amount} set={setAmount} />
        <Button label="Heal" cls="healing" click={() => adjust(amount)} />
      </div>
      {a.conditions.length > 0 && (
        <div class="wrap">
          {a.conditions.map(k => (
            <span class="pill">{k}</span>
          ))}
        </div>
      )}
      {a.id === room.frame?.active && (
        <Button
          label="End my turn"
          primary
          icon={Swords}
          click={() => void command({ type: 'endTurn', id: a.id })}
        />
      )}
      {r.dice.replace(/^1/, '') === 'd20' && (
        <Tabs value={style} set={set} items={['Normal', 'Advantage', 'Disadvantage']} />
      )}
      {r.attributes.length > 0 && (
        <Section title={r.name}>
          <div class="seat-stats">
            {r.attributes.map(k => (
              <button
                class="option-btn"
                onClick={() => roll(formulaFor(r.dice, mode, mod(a, r, k)), k + ' check')}
              >
                <strong>{k}</strong>
                {signed(mod(a, r, k))}
              </button>
            ))}
          </div>
        </Section>
      )}
      {!!a.actions.length && (
        <Section title="Actions">
          {a.actions.map(x => (
            <button
              class="touch-item"
              onClick={() =>
                roll(
                  mode === 'plain'
                    ? x.formula
                    : x.formula.replace(/^1?d20(?=$|[+-])/i, formulaFor('d20', mode, 0)),
                  x.name,
                )
              }
            >
              <D20 size={16} />
              <div>
                <strong>{x.name}</strong>
              </div>
              <small>{x.formula}</small>
            </button>
          ))}
        </Section>
      )}
      {r.id === '5e' && (
        <details>
          <summary>Skills & saves</summary>
          {[...r.attributes, ...Object.keys(skills)].map(k => {
            const n = mod(a, r, skills[k] || k) + (a.proficient.includes(k) ? proficiency(a.level) : 0)
            return (
              <button
                class="touch-item"
                onClick={() => roll(formulaFor('d20', mode, n), k + (skills[k] ? '' : ' save'))}
              >
                <div>
                  {k}
                  {skills[k] ? '' : ' save'}
                </div>
                {signed(n)}
              </button>
            )
          })}
        </details>
      )}
      {['5e', 'shadow'].includes(r.id) && a.luck && (
        <Button label={r.id === '5e' ? 'Spend inspiration' : 'Spend luck'} click={() => spend('luck')} />
      )}
      {r.id === 'shadow' && (
        <small>
          {a.luck ? 'Luck available' : 'No luck token'} · {a.xp} XP
        </small>
      )}
      {r.id === '5e' && a.hp === 0 && (
        <Section title="Death saves">
          <p>
            {a.successes} successes · {a.failures} failures
          </p>
          {a.successes === 3 || a.failures === 3 ? (
            <strong>{a.failures === 3 ? 'Dead' : 'Stable'}</strong>
          ) : (
            <Button label="Roll death save" click={() => spend('death')} />
          )}
        </Section>
      )}
      {r.id === '5e' && a.slots.some(n => n > 0) && (
        <Section title="Spell slots">
          {a.slots.map((n, i) =>
            n > 0 ? (
              <div class="spread">
                <span>
                  Lv. {i + 1} · {n - a.spent[i]}/{n}
                </span>
                <Button
                  cls="small"
                  label={'Spend level ' + (i + 1) + ' slot'}
                  disabled={a.spent[i] >= n}
                  click={() => spend('slot', i)}
                />
              </div>
            ) : null,
          )}
        </Section>
      )}
      {['shadow', '5e'].includes(r.id) && a.spells.length > 0 && (
        <Section title="Spells">
          {a.spells.map((sp, index) => (
            <button
              class="touch-item"
              disabled={sp.lost && r.id === 'shadow'}
              onClick={() =>
                r.id === 'shadow'
                  ? spend('cast', index)
                  : roll(formulaFor('d20', mode, mod(a, r, a.casting) + proficiency(a.level)), sp.name)
              }
            >
              <div>{sp.name}</div>
              <span>
                {r.id === 'shadow'
                  ? sp.lost
                    ? 'Lost'
                    : 'DC ' + (10 + sp.tier)
                  : 'Attack ' + signed(mod(a, r, a.casting) + proficiency(a.level))}
              </span>
            </button>
          ))}
          <small>
            {r.id === 'shadow'
              ? 'A failed check marks the spell lost until the GM restores it.'
              : 'Select a spell to roll an attack. Spend its slot separately.'}
          </small>
        </Section>
      )}
      {a.inventory && (
        <Section title="Inventory">
          <small>{a.inventory}</small>
        </Section>
      )}
    </div>
  )
}
const playerNotes = new Map<string, string>()
function PlayerJournal() {
  const seat = room.seat!
  const key = 'af-notes-' + seat.room + '-' + seat.id
  const [draft, set] = useState(() => {
    try {
      return playerNotes.get(key) ?? localStorage.getItem(key) ?? ''
    } catch {
      return playerNotes.get(key) || ''
    }
  })
  const [volatile, warn] = useState(false)
  const f = room.frame!
  const scene = f.kind === 'blank' ? '' : f.scene
  return (
    <>
      {scene && (
        <div class="hint">
          <BookOpen size={18} />
          <div>{scene}</div>
        </div>
      )}
      <Field
        label="My private journal"
        large
        max={50000}
        rows={12}
        value={draft}
        set={text => {
          set(text)
          playerNotes.set(key, text)
          try {
            localStorage.setItem(key, text)
            warn(false)
          } catch {
            warn(true)
          }
        }}
        placeholder="Clues, names and next steps…"
      />
      <small>
        {volatile
          ? 'Storage unavailable. Download before leaving the table.'
          : 'Saved in this browser for this seat only. Download a copy before the GM ends the room.'}
      </small>
      <Button
        label="Download journal"
        disabled={!draft.length}
        icon={Download}
        click={() => download('Adventure-Frame-Journal.txt', draft, 'text/plain')}
      />
    </>
  )
}
export function Guest({ id }: { id: string }) {
  const small = useSmallTable()
  const [name, edit] = useState(''),
    [panel, setPanel] = useState(small ? '' : 'Chat'),
    [waiting, wait] = useState(true)
  const [lastRead, read] = useState('')
  const [ribbon, showRibbon] = useState(true)
  const f = room.frame
  useEffect(() => {
    if (small) setPanel('')
    const escape = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !e.defaultPrevented &&
        !(e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]'))
      )
        setPanel('')
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [small])
  useEffect(() => {
    rejoin(id)
    wait(false)
  }, [id])
  useEffect(() => {
    if (panel === 'Chat') read(room.messages[0]?.id || '')
  }, [room.messages[0]?.id, panel])
  if (!room.seat || !f)
    return (
      <div class="lobby">
        <img src={window.__files?.['art/emberfall.webp'] || 'art/emberfall.webp'} class="lobby-bg" alt="" />
        <div class="lobby-card stack">
          <Sigil size={62} />
          <h1>Adventure Frame</h1>
          {room.error && <div class="hint red">{room.error}</div>}
          {waiting || room.connecting || room.seat ? (
            <p>Joining the table…</p>
          ) : (
            <form
              class="stack"
              onSubmit={e => {
                e.preventDefault()
                void joinRoom(id, name.trim())
              }}
            >
              <Field
                value={name}
                label="Your name"
                set={edit}
                max={32}
                placeholder="Choose a display name"
                required
              />
              <Button
                label="Join table"
                icon={ArrowUpRight}
                type="submit"
                disabled={!name.trim()}
                primary
              />
            </form>
          )}
          <a
            href={selfAddress()}
            onClick={e => {
              e.preventDefault()
              leaveRoom()
            }}
          >
            Return to my campaigns
          </a>
        </div>
      </div>
    )
  const a = room.control?.character
  const unread = !!room.messages.length && room.messages[0].id !== lastRead
  return (
    <div class="guest-app workguest">
      <header class="guest-header">
        <div class="brand">
          <Sigil size={30} />
          <span>Adventure Frame</span>
        </div>
        <span class="vline" />
        <strong>{f.title}</strong>
        <div class="fill" />
        <span class="connection">
          <i class={'state-light ' + (room.connected && room.hostOnline ? 'connected' : '')} />
          {room.connected
            ? room.hostOnline
              ? room.guests.length === 1
                ? '1 player'
                : room.guests.length + ' players'
              : 'GM away'
            : 'Reconnecting'}
        </span>
        <button class={'btn ' + (room.audio ? 'chosen' : '')} onClick={toggleListening}>
          {room.audio ? <Volume2 size={16} /> : <VolumeX size={16} />}
          {room.audio ? 'Listening' : 'Listen'}
        </button>
        <IconBtn label="Leave room" icon={LogOut} onClick={() => setPanel('Leave')} />
      </header>
      <div class="guest-middle" inert={small && !!panel}>
        <div class="guest-stage">
          <PlayerStage
            frame={f}
            showRibbon={ribbon}
            src={mediaSource}
            online
            controlled={a?.id}
            move={(id, p) => {
              if (!f.movementPaused)
                void command({ type: 'move', id, p, moveStamp: f.moveStamp, map: f.boardId })
            }}
            mark={p => void command({ type: 'pin', p })}
            pin={room.pin}
          />
          {room.last && f.kind !== 'blank' && <RollToast entry={room.last} />}
          {(room.error || room.alert) && (
            <button
              class="guest-alert"
              onClick={() => {
                room.alert = ''
                refresh()
              }}
            >
              {room.error || room.alert} <X size={15} />
            </button>
          )}
        </div>
      </div>
      <Desk
        active={panel}
        select={setPanel}
        small={small}
        tabs={[
          { name: 'Chat', icon: MessageCircle, unread },
          { name: 'Dice', icon: D20, hint: 'Dice & rolls' },
          { name: 'Character', icon: UserRound, hint: 'Character sheet' },
          { name: 'Journal', icon: BookOpen, hint: 'My private journal' },
          { name: 'Table', icon: UsersRound, hint: 'Table, players & sound' },
          { name: 'Settings', icon: Settings },
        ]}
      >
        <section class="guest-panel panel-page" aria-label={panel}>
          <header class="panel-title">
            <h2>{panel}</h2>
          </header>
          {panel === 'Chat' ? (
            <Chat guest />
          ) : (
            <div class="panel-body">
              {panel === 'Dice' ? (
                <>
                  <DiceTray run={formula => void command({ type: 'roll', formula })} />
                  {room.messages
                    .filter(x => x.roll)
                    .slice(0, 8)
                    .map(e => (
                      <LogEntry entry={e} />
                    ))}
                </>
              ) : panel === 'Character' ? (
                <GuestSheet />
              ) : panel === 'Journal' ? (
                <PlayerJournal />
              ) : panel === 'Settings' ? (
                <>
                  <CheckLine
                    label="Turn ribbon"
                    hint="Show the turn order when the GM shares it."
                    value={ribbon}
                    set={showRibbon}
                  />
                  <PerformanceControls guest />
                </>
              ) : panel === 'Leave' ? (
                <>
                  <p>Leave this table? The GM’s room stays open.</p>
                  <Button danger icon={LogOut} label="Leave table" click={leaveRoom} />
                </>
              ) : (
                <>
                  {f.kind !== 'blank' && (
                    <Section title="Current scene">
                      <strong>
                        {f.scene ||
                          (f.kind === 'camp'
                            ? 'Campsite'
                            : f.kind === 'board'
                              ? 'Battle map'
                              : f.kind === 'handout'
                                ? 'Handout'
                                : 'Scene artwork')}
                      </strong>
                      {!!f.order.length && (
                        <small>
                          {f.phase === 'crawl' ? 'Crawl cycle' : 'Combat round'} {f.round} ·{' '}
                          {f.people.find(a => a.id === f.active)?.name || 'GM'} to act
                        </small>
                      )}
                    </Section>
                  )}
                  <Participants editable={false} />
                  <Section title="Audio">
                    <CheckLine
                      label="Listen to the GM"
                      hint={f.audio?.playing ? f.audio.title : 'Music is paused'}
                      value={room.audio}
                      set={toggleListening}
                    />
                    <Slider
                      label="Listening volume"
                      value={room.volume}
                      set={v => {
                        room.volume = v
                        followScore()
                        refresh()
                      }}
                    />
                  </Section>
                  <small>
                    Drag empty space to pan your own map. Shift-click to ping or select the pin. The GM can
                    center your view without changing your zoom.{' '}
                    {f.movementPaused
                      ? 'Token movement is paused.'
                      : 'Use the hand tool to drag your assigned token.'}{' '}
                    Open Character for checks, health and actions.
                  </small>
                </>
              )}
            </div>
          )}
        </section>
      </Desk>
    </div>
  )
}
