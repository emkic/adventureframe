// A campaign's date is independent of the computer clock. Month numbers in
// files and in the editor start at one, even for a one-month calendar.
export type Month = { name: string; days: number }
export type Calendar = {
  name: string
  months: Month[]
  year: number
  month: number
  day: number
  visible: boolean
}
export const maxYear = 999999
export const maxMonths = 48
export const maxDays = 366
export const dangerLevels = ['Safe', 'Unsafe', 'Risky', 'Deadly'] as const
export type Danger = (typeof dangerLevels)[number]
export const fonts = ['Cinzel', 'Crimson', 'Inter'] as const
export const positions = ['Top', 'Center', 'Bottom'] as const
export type Announcement = {
  text: string
  font: (typeof fonts)[number]
  position: (typeof positions)[number]
  size: number
}
export function newCalendar(): Calendar {
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return {
    name: 'Campaign calendar',
    year: 1,
    month: 1,
    day: 1,
    visible: true,
    months: 'January February March April May June July August September October November December'
      .split(' ')
      .map((name, i) => ({ name, days: days[i] })),
  }
}
export function calendarLabel(c: Calendar) {
  return c.day + ' ' + c.months[c.month - 1].name + ', ' + c.year
}
export function stepDate(c: Calendar, delta: number): Calendar {
  const daysInYear = c.months.reduce((sum, m) => sum + m.days, 0)
  let offset =
    (c.year - 1) * daysInYear +
    c.day -
    1 +
    c.months.slice(0, c.month - 1).reduce((sum, m) => sum + m.days, 0)
  offset = Math.min(maxYear * daysInYear - 1, Math.max(0, offset + Math.trunc(delta)))
  const year = Math.floor(offset / daysInYear) + 1
  offset %= daysInYear
  let i = 0
  while (offset >= c.months[i].days) offset -= c.months[i++].days
  return { ...c, year, month: i + 1, day: offset + 1 }
}
const validTitle = (s: unknown, len: number): s is string =>
  typeof s === 'string' && s.length <= len && !!s.trim() && !/[\u0000-\u001f]/.test(s)
const numberWithin = (v: unknown, high: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= high
export function validCalendar(c: Calendar) {
  return (
    !!c &&
    validTitle(c.name, 60) &&
    Array.isArray(c.months) &&
    c.months.length >= 1 &&
    c.months.length <= maxMonths &&
    c.months.every(m => m && validTitle(m.name, 36) && numberWithin(m.days, maxDays)) &&
    numberWithin(c.year, maxYear) &&
    numberWithin(c.month, c.months.length) &&
    numberWithin(c.day, c.months[c.month - 1].days) &&
    typeof c.visible === 'boolean'
  )
}
export function validAnnouncement(a: Announcement) {
  return (
    !!a &&
    typeof a.text === 'string' &&
    !!a.text.trim() &&
    a.text.length <= 320 &&
    fonts.includes(a.font) &&
    positions.includes(a.position) &&
    numberWithin(a.size, 14) &&
    a.size >= 2
  )
}
// Construct a new value rather than including unknown fields from an imported
// template. An imported date stays in the editor until the GM chooses Save.
export function readCalendar(raw: string): Calendar {
  if (!raw.trim() || raw.length > 131072) throw Error('Choose a calendar file up to 128 KiB.')
  const text = raw.trim()
  let calendar: Partial<Calendar> & { date?: Partial<Calendar> }
  if (text.startsWith('{') || text.startsWith('[')) {
    let data
    try {
      data = JSON.parse(text)
    } catch {
      throw Error('Invalid calendar JSON. Check the quotes and commas.')
    }
    if (data?.version !== undefined && data.version !== 1) throw Error('Unsupported calendar version.')
    calendar = Array.isArray(data) ? { months: data } : data
  } else {
    const lines = text
      .split(/\r?\n/)
      .map(x => x.trim())
      .filter(Boolean)
    if (/^(month|name)\s*[,;\t]\s*days$/i.test(lines[0])) lines.shift()
    calendar = {
      months: lines.map((line, i) => {
        const match = /^(.+)[,;\t]\s*(\d+)$/.exec(line)
        if (!match)
          throw Error('Use one month per row, for example “Frostfall,28”. Check row ' + (i + 1) + '.')
        return {
          name: match[1]
            .replace(/^"(.*)"$/, '$1')
            .replace(/""/g, '"')
            .trim(),
          days: Number(match[2]),
        }
      }),
    }
  }
  if (
    !calendar ||
    !Array.isArray(calendar.months) ||
    calendar.months.length < 1 ||
    calendar.months.length > maxMonths
  )
    throw Error('Choose a calendar with 1–48 months.')
  const months = calendar.months.map((m, i) => {
    if (!m || !validTitle(m.name, 36) || !numberWithin(m.days, maxDays))
      throw Error('Month ' + (i + 1) + ' needs a name and 1–366 days.')
    return { name: m.name.trim(), days: m.days }
  })
  const date = calendar.date ?? calendar
  const result: Calendar = {
    name: calendar.name ?? 'Campaign calendar',
    months,
    year: date.year ?? 1,
    month: date.month ?? 1,
    day: date.day ?? 1,
    visible: calendar.visible ?? true,
  }
  if (!validCalendar(result))
    throw Error('Check the calendar name and date. Month and day numbers start at 1.')
  return result
}
export function calendarFile(c: Calendar) {
  return JSON.stringify({ version: 1, ...c }, null, 2)
}
