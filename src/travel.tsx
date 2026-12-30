import { enterHexes } from './hex-travel'
import { journeyLabel, journeyLength } from './hex'
import { Hexagon, CalendarDays, ChevronRight, Compass, EyeOff } from 'lucide-preact'
import { Modal, Picker, Button } from './bits'
import { dangerLevels, calendarLabel, stepDate, type Danger } from './almanac'
import { back, change, game, open, scene } from './state'

export function DangerPicker({ value, set }: { value?: Danger; set: (level?: Danger) => void }) {
  return (
    <Picker
      label="Danger level"
      items={[['', 'Off'], ...dangerLevels]}
      value={value || ''}
      set={v => set(v ? (v as Danger) : undefined)}
    />
  )
}

export function TravelMenu() {
  const s = scene(),
    c = game.calendar
  return (
    <Modal
      title="Travel & time"
      icon={Compass}
      cls="travel-menu"
      footer={<Button label="Done" primary click={back} />}
    >
      <div class="journey-heading">
        <small>Current scene</small>
        <h3>{s.name}</h3>
      </div>
      <div class="journey-danger">
        <DangerPicker
          value={s.danger}
          set={danger => {
            s.danger = danger
            change()
          }}
        />
        <small>
          {s.danger
            ? 'Players see this level on the scene and map.'
            : 'Set a danger level for this scene to show it to players.'}
        </small>
      </div>
      <button class="touch-item" aria-label="Hex travel" onClick={enterHexes}>
        <Hexagon size={21} />
        <div>
          <strong>Hex travel</strong>
          <small>
            {s.board.hex?.active
              ? journeyLabel(journeyLength(s.board.hex.route), s.board.hex) + ' · Open the map'
              : 'Plot the party route and cover individual hexes'}
          </small>
        </div>
        <ChevronRight size={17} />
      </button>
      <div class="travel-calendar">
        <button class="touch-item" aria-label="Calendar" onClick={() => open('calendar')}>
          <CalendarDays size={21} />
          <div>
            <strong>{c ? calendarLabel(c) : 'Calendar'}</strong>
            <small>
              {c
                ? c.visible
                  ? 'Calendar · Date shared'
                  : 'Calendar · GM only'
                : 'Set a date, customize months or import a calendar'}
            </small>
          </div>
          {c && !c.visible && <EyeOff size={15} />}
          <ChevronRight size={17} />
        </button>
        {c && (
          <Button
            label="Advance one day"
            cls="small"
            click={() => {
              game.calendar = stepDate(c, 1)
              change()
            }}
          />
        )}
      </div>
    </Modal>
  )
}
