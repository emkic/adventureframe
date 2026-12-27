import { useEffect, useRef, useState } from 'preact/hooks'
import { ChevronUp, Eye, EyeOff, Flame, LockKeyhole, Monitor, Move, UsersRound, X } from 'lucide-preact'
import { movementBlocked } from '../server/geometry.mjs'
import {
  type Actor,
  type Board,
  type Point,
  type Tracking,
  fogCell,
  fogged,
  positionOnBoard,
} from './model'
import { hasSight, isLit } from './vision'
import { edgeZone, seats, zoneStyle } from './tabletop'
import {
  board,
  change,
  checkpoint,
  game,
  imageSrc,
  movementPaused,
  net,
  open,
  setTableLock,
  startReposition,
  toast,
} from './state'

// Assigned seats stay put when another character is hidden, covered or taken
// off the map. Unseated heroes and allies follow the configured seats.
export function miniatureSeats(b: Board) {
  const assigned = game.display.table?.zones || []
  const ids = new Set(assigned.map(z => z.id))
  const party = game.actors.filter(a => a.kind !== 'Enemy')
  const placed = new Map(b.tokens.map(t => [t.id, t]))
  const extra = party.filter(a => !ids.has(a.id) && placed.has(a.id))
  const layout = assigned.length
    ? assigned
    : seats(
        extra.map(a => a.id),
        'Around',
      )
  const people = new Map(party.map(a => [a.id, a]))
  const fog = new Set(b.fog)
  return [...assigned.map(z => z.id), ...extra.map(a => a.id)].flatMap((id, i) => {
    const a = people.get(id),
      token = placed.get(id)
    if (!a || a.hidden || !token || token.hidden || fog.has(fogCell(b, token))) return []
    return [{ a, token, number: i + 1, zone: layout[i] }]
  })
}
type Seat = ReturnType<typeof miniatureSeats>[number]
export function changeTracking(mode: Tracking, seat?: Seat) {
  const b = board()
  if (b.tracking === mode) return true
  if (mode === 'party' && !b.partyMarker) {
    if (movementPaused()) {
      toast('Resume movement before placing the party marker.')
      return false
    }
    const group = miniatureSeats(b).filter(s => hasSight(s.token, s.a))
    const start = (group.find(s => s.a.id === seat?.a.id) || group.find(s => isLit(s.token)) || group[0])
      ?.token
    if (!start) {
      toast('Place a visible hero or ally with sight to start the party marker.')
      return false
    }
    checkpoint()
    b.partyMarker = { x: start.x, y: start.y }
  } else checkpoint()
  b.tracking = mode
  change()
  return true
}

export function moveMiniature(id: string, p: Point) {
  if (movementPaused()) return toast('Resume movement to update miniatures.')
  const b = board()
  if (!game.display.minis || b.tracking === 'manual') return
  const marker = b.tracking === 'party' && b.partyMarker
  const token = marker ? { ...marker, size: 1 } : miniatureSeats(b).find(s => s.a.id === id)?.token
  if (!token) return toast('Select a visible hero or ally first.')
  const target = positionOnBoard(b, p, token.size)
  // GM free move is for editing with the hand, never a physical move.
  if (movementBlocked(b, token, target)) return toast('A barrier blocks this move.', true)
  if (fogged(b, target)) return toast('Reveal that square before moving a miniature.', true)
  if (token.x === target.x && token.y === target.y) return
  checkpoint()
  Object.assign(marker || token, target)
  change()
}

function MiniPortrait({ a }: { a: Actor }) {
  return <img class="portrait" src={imageSrc(a.portrait)} draggable={false} alt="" />
}

export function MiniatureBar({
  roster,
  selected,
  choose,
  reveal,
  paint,
  coverAll,
  exit,
}: {
  roster: Seat[]
  selected?: Seat
  choose: (seat: Seat) => void
  reveal: boolean
  paint: (v: boolean) => void
  coverAll: () => void
  exit: () => void
}) {
  const [plan, show] = useState(false)
  const strip = useRef<HTMLDivElement>(null)
  const d = game.display,
    b = board(),
    mode = b.tracking || 'individual'
  const name = (seat: Seat) => 'Seat ' + seat.number + ' · ' + seat.a.name
  const active = (seat: Seat) => selected?.a.id === seat.a.id
  useEffect(() => {
    if (selected && mode === 'individual') {
      show(false)
      strip.current?.querySelector('.selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [selected?.a.id, mode])
  return (
    <>
      {plan && d.minis && mode === 'individual' && (
        <div class="mini-plan glass" aria-label="Miniature seating plan">
          <small>GM side ↓</small>
          {roster
            .filter(s => s.zone)
            .map(seat => (
              <button
                key={seat.a.id}
                style={zoneStyle(
                  { ...(d.table?.reserve ? edgeZone(seat.zone) : seat.zone), angle: 0 },
                  80,
                  34,
                )}
                title={name(seat)}
                aria-label={'Select ' + name(seat)}
                aria-pressed={active(seat)}
                onClick={() => {
                  choose(seat)
                  show(false)
                }}
              >
                <b>{seat.number}</b>
                <span>{seat.a.name.split(' ')[0]}</span>
              </button>
            ))}
          <button class="close-plan" aria-label="Close seating plan" onClick={() => show(false)}>
            <X size={15} />
          </button>
        </div>
      )}
      <div class="tool-extra mini-strip glass" aria-label="Miniature controls">
        {!d.minis ? (
          <>
            <button
              class="selected"
              onClick={() => {
                d.minis = true
                change()
              }}
            >
              <EyeOff size={15} />
              Use physical miniatures
            </button>
            <small>Hide TV tokens and stop follow</small>
          </>
        ) : (
          <>
            <select
              aria-label="Miniature tracking"
              value={mode}
              onChange={e => {
                const select = e.currentTarget
                if (!changeTracking(select.value as Tracking, selected)) select.value = mode
                show(false)
                select.blur()
              }}
            >
              <option value="manual">Manual fog</option>
              <option value="party">Party marker</option>
              <option value="individual">Individual</option>
            </select>
            {mode === 'manual' ? (
              <>
                <button class={!reveal ? 'selected' : ''} onClick={() => paint(false)}>
                  <EyeOff size={14} />
                  Cover
                </button>
                <button class={reveal ? 'selected' : ''} onClick={() => paint(true)}>
                  <Eye size={14} />
                  Reveal
                </button>
                <button
                  onClick={() => {
                    coverAll()
                    paint(true)
                  }}
                >
                  Cover all
                </button>
                {b.vision && b.vision !== 'off' && (
                  <button onClick={() => open('lighting')}>Lighting also applies</button>
                )}
              </>
            ) : mode === 'party' ? (
              <small>Tap to move party sight and light</small>
            ) : !roster.length ? (
              <button onClick={() => open('tokens')}>Place a hero or ally</button>
            ) : (
              <>
                {roster.some(seat => seat.zone) && (
                  <button
                    aria-label="Seating plan"
                    title="Seating plan"
                    aria-pressed={plan}
                    onClick={() => show(!plan)}
                  >
                    <UsersRound size={15} />
                    <ChevronUp size={12} />
                  </button>
                )}
                <div class="mini-roster" ref={strip} role="group" aria-label="Select a miniature">
                  {roster.map(seat => (
                    <button
                      key={seat.a.id}
                      title={name(seat) + ' · Select, then tap the destination'}
                      aria-label={name(seat)}
                      aria-pressed={active(seat)}
                      class={active(seat) ? 'selected' : ''}
                      onClick={() => choose(seat)}
                    >
                      <kbd>{seat.number}</kbd>
                      <MiniPortrait a={seat.a} />
                      <span>{seat.a.name.split(' ')[0]}</span>
                      {isLit(seat.token) && <Flame size={14} />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
        <span class="vline" />
        {d.tableLock && net.display && (
          <button
            title="Reposition miniatures"
            aria-label="Reposition miniatures"
            onClick={startReposition}
          >
            <Move size={16} />
          </button>
        )}
        <button
          class={d.tableLock ? 'selected' : ''}
          title={d.tableLock ? 'Table locked · Open Projector' : 'Lock table'}
          aria-label={d.tableLock ? 'Table locked · Open Projector' : 'Lock table'}
          onClick={() => (d.tableLock ? open('display', 'Projector') : setTableLock(true))}
        >
          <LockKeyhole size={15} />
          {d.tableLock ? 'Locked' : 'Lock'}
        </button>
        <button
          aria-label="Projector settings"
          title="Projector settings"
          onClick={() => open('display', 'Projector')}
        >
          <Monitor size={16} />
        </button>
        <button aria-label="Finish tracking" title="Finish tracking" onClick={exit}>
          <X size={16} />
        </button>
      </div>
    </>
  )
}
