const currency = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' })
const wholeCurrency = new Intl.NumberFormat(undefined, {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0,
})

export const money = (value) => currency.format(value || 0)
export const moneyShort = (value) => wholeCurrency.format(value || 0)
export const hours = (value) => `${Number((value || 0).toFixed(2))}h`

// ISO dates are calendar days. Adding a time keeps them from shifting a day
// when they are shown in a timezone west of UTC.
const asDay = (iso) => new Date(`${iso}T00:00`)

export const shortDay = (iso) =>
  asDay(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

export const fullDay = (iso) =>
  asDay(iso).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

export const tableDay = (iso) =>
  asDay(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`

export function toMinutes(time) {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export function eventHours(event) {
  return Math.max(0, toMinutes(event.end_time) - toMinutes(event.start_time)) / 60
}

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 }

/** Soonest due date first, undated last; ties go to the higher priority. */
export const byDueDate = (a, b) => (
  (a.due_date || '9999').localeCompare(b.due_date || '9999')
  || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
)

const DAY_MS = 86400000
const MAX_DAILY_BARS = 92

/**
 * Turn [{ name: ISO date, value }] into an even timeline: every day between the
 * first and last date, including empty ones, or months when the range is long.
 */
export function timeline(data) {
  if (!data.length) return { rows: [], monthly: false }
  const sorted = [...data].sort((a, b) => a.name.localeCompare(b.name))
  const first = Date.parse(sorted[0].name)
  const last = Date.parse(sorted[sorted.length - 1].name)
  const monthly = (last - first) / DAY_MS >= MAX_DAILY_BARS
  const keys = []
  if (monthly) {
    const cursor = new Date(`${sorted[0].name.slice(0, 7)}-01T00:00Z`)
    for (; cursor.getTime() <= last; cursor.setUTCMonth(cursor.getUTCMonth() + 1)) {
      keys.push(cursor.toISOString().slice(0, 7))
    }
  } else {
    for (let t = first; t <= last; t += DAY_MS) keys.push(new Date(t).toISOString().slice(0, 10))
  }
  const totals = Object.fromEntries(keys.map((key) => [key, 0]))
  sorted.forEach((row) => { totals[monthly ? row.name.slice(0, 7) : row.name] += row.value })
  return { rows: keys.map((name) => ({ name, value: totals[name] })), monthly }
}

export const monthLabel = (key) =>
  asDay(`${key}-01`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })

/** Sum `valueKey` for each distinct `groupKey`, as [{ name, value }]. */
export function sumBy(rows, groupKey, valueKey, fallback = 'Other') {
  const totals = {}
  rows.forEach((row) => {
    const key = row[groupKey] || fallback
    totals[key] = (totals[key] || 0) + row[valueKey]
  })
  return Object.entries(totals).map(([name, value]) => ({ name, value }))
}
