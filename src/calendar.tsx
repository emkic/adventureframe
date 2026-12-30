import { useRef, useState } from 'preact/hooks'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Download,
  Plus,
  Trash2,
  Upload,
  Eye,
  EyeOff,
} from 'lucide-preact'
import { Button, CheckLine, Field, FileBtn, IconBtn, Modal, Num, Picker, Tabs } from './bits'
import {
  calendarFile,
  calendarLabel,
  maxDays,
  maxMonths,
  maxYear,
  newCalendar,
  readCalendar,
  stepDate,
  validCalendar,
  type Calendar,
  type Month,
} from './almanac'
import { advanceDay } from './camp'
import { game, change, back } from './state'
import { download } from './storage'

export function CalendarMenu() {
  const [draft, set] = useState<Calendar>(() => game.calendar || newCalendar())
  const [tab, select] = useState('Date')
  const [feedback, status] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const { month, day, year, months, visible } = draft
  const active = months[month - 1]
  const valid = validCalendar(draft)
  const jump = (days: number) => set(stepDate(draft, days))
  const patch = (v: Partial<Calendar>) => {
    const next = { ...draft, ...v }
    next.month = Math.min(next.month, next.months.length)
    next.day = Math.min(next.day, next.months[next.month - 1].days)
    set(next)
  }
  function updateMonth(i: number, edit: Partial<Month>) {
    patch({ months: months.map((m, j) => (i === j ? { ...m, ...edit } : m)) })
  }
  function reorder(i: number, step: number) {
    const entries = months.slice()
    const [moving] = entries.splice(i, 1)
    entries.splice(i + step, 0, moving)
    patch({ months: entries, month: entries.indexOf(active) + 1 })
  }
  function addMonth() {
    patch({ months: [...months, { name: 'Month ' + (months.length + 1), days: 30 }] })
    requestAnimationFrame(() => {
      const input = list.current?.querySelector<HTMLInputElement>('.month-edit:last-child input')
      input?.focus()
      input?.select()
    })
  }
  function removeMonth(i: number) {
    if (months.length === 1) return
    patch({ months: months.filter((_, j) => i !== j), month: month > i + 1 ? month - 1 : month })
  }
  function save() {
    if (!valid) return
    advanceDay(game, {
      ...draft,
      name: draft.name.trim(),
      months: months.map(m => ({ ...m, name: m.name.trim() })),
    })
    change()
    back()
  }
  const first = year === 1 && month === 1,
    last = year === maxYear && month === months.length
  function switchMonth(step: number) {
    const m = month + step
    patch(
      m < 1
        ? { year: year - 1, month: months.length }
        : m > months.length
          ? { year: year + 1, month: 1 }
          : { month: m },
    )
  }
  async function load(f: File) {
    if (f.size > 131072) throw Error('Choose a calendar file up to 128 KiB.')
    const imported = readCalendar(await f.text())
    set(imported)
    status('Imported ' + imported.months.length + ' months. Check the date and save to use them.')
    select('Date')
  }
  return (
    <Modal
      title="Calendar"
      icon={CalendarDays}
      cls="calendar-menu"
      footer={
        <>
          <Button label="Cancel" click={back} />
          <Button label="Save calendar" primary click={save} disabled={!valid} />
        </>
      }
    >
      <Tabs items={['Date', 'Months', 'Import & export']} value={tab} set={select} />
      {feedback && (
        <small role="status" class="gold">
          {feedback}
        </small>
      )}
      {tab === 'Date' && (
        <>
          <div class="calendar-title">
            <IconBtn
              label="Previous month"
              icon={ChevronLeft}
              disabled={first}
              onClick={() => switchMonth(-1)}
            />
            <div>
              <small>{draft.name}</small>
              <h3>{calendarLabel(draft)}</h3>
            </div>
            <IconBtn
              label="Next month"
              icon={ChevronRight}
              disabled={last}
              onClick={() => switchMonth(1)}
            />
          </div>
          <div class="date-fields">
            <Num label="Day" min={1} max={active.days} value={day} set={day => patch({ day })} />
            <Picker
              label="Month"
              items={months.map((m, i) => [String(i + 1), m.name || 'Month ' + (i + 1)])}
              value={String(month)}
              set={n => patch({ month: Number(n) })}
            />
            <Num label="Year" min={1} max={maxYear} value={year} set={year => patch({ year })} />
          </div>
          <div class="date-grid" role="group" aria-label="Days of the month">
            {Array.from({ length: active.days }, (_, i) => (
              <button
                key={i}
                aria-label={'Day ' + (i + 1)}
                aria-pressed={day === i + 1}
                onClick={() => patch({ day: i + 1 })}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <div class="calendar-step">
            <Button
              label="Previous day"
              icon={ChevronLeft}
              click={() => jump(-1)}
              disabled={first && day === 1}
            />
            <Button
              label="Next day"
              icon={ChevronRight}
              click={() => jump(1)}
              disabled={last && day === active.days}
            />
          </div>
          <CheckLine
            label="Show date to players"
            set={visible => patch({ visible })}
            value={visible}
            hint="Share the date on scenes and maps. The calendar name and other months stay private."
          />
        </>
      )}
      {tab === 'Months' && (
        <>
          <Field label="Calendar name" max={60} value={draft.name} set={name => patch({ name })} />
          <div class="spread">
            <small>
              {months.length} of {maxMonths} months · {months.reduce((n, m) => n + m.days, 0)} days per year
            </small>
            <Button
              label="Add month"
              cls="small"
              icon={Plus}
              click={addMonth}
              disabled={months.length >= maxMonths}
            />
          </div>
          <div class="month-list" ref={list}>
            <div class="month-edit headings">
              <small>Month name</small>
              <small>Days</small>
            </div>
            {months.map((m, i) => (
              <div key={i} class={'month-edit' + (m === active ? ' current-month' : '')}>
                <input
                  type="text"
                  value={m.name}
                  maxLength={36}
                  aria-label={'Month ' + (i + 1) + ' name'}
                  onInput={e => updateMonth(i, { name: e.currentTarget.value })}
                />
                <Num
                  compact
                  label={'Month ' + (i + 1) + ' days'}
                  min={1}
                  max={maxDays}
                  value={m.days}
                  set={days => updateMonth(i, { days })}
                />
                <IconBtn
                  label={'Move month ' + (i + 1) + ' up'}
                  icon={ChevronUp}
                  disabled={!i}
                  onClick={() => reorder(i, -1)}
                />
                <IconBtn
                  label={'Move month ' + (i + 1) + ' down'}
                  icon={ChevronDown}
                  disabled={i === months.length - 1}
                  onClick={() => reorder(i, 1)}
                />
                <IconBtn
                  label={'Remove month ' + (i + 1)}
                  icon={Trash2}
                  disabled={months.length === 1}
                  onClick={() => removeMonth(i)}
                />
              </div>
            ))}
          </div>
          <small>
            Choose 1–366 days per month. Shortening a month moves an out-of-range date to its last day.
          </small>
        </>
      )}
      {tab === 'Import & export' && (
        <>
          <div class="calendar-share">
            {visible ? <Eye size={20} /> : <EyeOff size={20} />}
            <div>
              <strong>{draft.name}</strong>
              <small>
                {calendarLabel(draft)} · {visible ? 'Shared date' : 'GM only'}
              </small>
            </div>
          </div>
          <p>
            Import a calendar JSON file or a CSV with one month and day count per line. The current campaign
            only changes when you save.
          </p>
          <pre class="calendar-example">{'month,days\nFrostfall,28\nThaw,31\nHigh Sun,35'}</pre>
          <div class="wrap">
            <FileBtn
              label="Import calendar"
              icon={Upload}
              accept=".json,.csv,application/json,text/csv"
              onFile={load}
            />
            <Button
              label="Export calendar"
              icon={Download}
              disabled={!valid}
              click={() => download('Adventure-Frame.calendar.json', calendarFile(draft))}
            />
          </div>
          <small>
            Export saves the calendar, date and visibility as JSON. No campaign or character data is
            included.
          </small>
        </>
      )}
      {!valid && <small class="red">Give the calendar and each month a name before saving.</small>}
    </Modal>
  )
}
