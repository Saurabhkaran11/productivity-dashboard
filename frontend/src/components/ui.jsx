import React, { useEffect, useState } from 'react'
import { AlertCircle, Trash2 } from 'lucide-react'
import { toMinutes } from '../utils/format'

export function PageHeader({ title, description, children }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </header>
  )
}

export function Panel({ title, note, action, flush = false, className = '', children }) {
  return (
    <section className={`panel ${flush ? 'panel-flush' : ''} ${className}`}>
      {(title || action) && (
        <div className="panel-head">
          <div>
            <h2>{title}</h2>
            {note && <p>{note}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

/** One row of figures. Each item: { label, value, detail, alert }. */
export function Stats({ items, label }) {
  return (
    <dl className="stats" aria-label={label}>
      {items.map((item) => (
        <div className="stat" key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
          {item.detail && <dd className={`stat-detail ${item.alert ? 'is-alert' : ''}`}>{item.detail}</dd>}
        </div>
      ))}
    </dl>
  )
}

export function Empty({ children }) {
  return <p className="empty">{children}</p>
}

export function LoadError({ message, onRetry }) {
  return (
    <div className="alert error" role="alert">
      <AlertCircle size={18} aria-hidden="true" />
      <span>{message}</span>
      {onRetry && <button type="button" className="btn btn-outline btn-small" onClick={onRetry}>Try again</button>}
    </div>
  )
}

export function DeleteButton({ label, onClick }) {
  return (
    <button type="button" className="row-delete" onClick={onClick} aria-label={`Delete ${label}`} title="Delete">
      <Trash2 size={16} aria-hidden="true" />
    </button>
  )
}

/** Ranked horizontal bars. Plain HTML, so labels wrap and scale with text size. */
export function RankedBars({ data, format, empty, limit }) {
  if (!data.length) return <Empty>{empty}</Empty>
  const sorted = [...data].sort((a, b) => b.value - a.value)
  const top = sorted[0].value || 1
  const total = sorted.reduce((sum, d) => sum + d.value, 0) || 1
  const shown = limit && sorted.length > limit + 1
    ? [...sorted.slice(0, limit), {
      name: `${sorted.length - limit} more`,
      value: sorted.slice(limit).reduce((sum, d) => sum + d.value, 0),
    }]
    : sorted
  return (
    <ul className="ranked">
      {shown.map((d) => (
        <li key={d.name}>
          <span className="ranked-name">{d.name}</span>
          <span className="ranked-value">{format(d.value)}</span>
          <span className="ranked-share">{Math.round((d.value / total) * 100)}%</span>
          <span className="ranked-track" aria-hidden="true">
            <span style={{ width: `${(d.value / top) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  )
}

function useNowMinutes(active) {
  const read = () => new Date().getHours() * 60 + new Date().getMinutes()
  const [now, setNow] = useState(read)
  useEffect(() => {
    if (!active) return undefined
    const timer = setInterval(() => setNow(read()), 60000)
    return () => clearInterval(timer)
  }, [active])
  return now
}

/** Put overlapping events on separate rows. */
function assignLanes(events) {
  const laneEnds = []
  return events.map((event) => {
    const start = toMinutes(event.start_time)
    const end = Math.max(toMinutes(event.end_time), start + 15)
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start)
    if (lane === -1) lane = laneEnds.length
    laneEnds[lane] = end
    return { event, start, end, lane }
  })
}

/** The day drawn to scale: events as blocks, with a marker for the current time (or for `at`, in minutes). */
export function DayStrip({ events, showNow, at: fixedNow }) {
  const clock = useNowMinutes(showNow && fixedNow === undefined)
  const now = fixedNow ?? clock
  const sorted = [...events].sort((a, b) => (a.start_time < b.start_time ? -1 : 1))
  const placed = assignLanes(sorted)
  const from = Math.floor(Math.min(7 * 60, ...placed.map((p) => p.start)) / 60)
  const to = Math.min(24, Math.ceil(Math.max(20 * 60, ...placed.map((p) => p.end)) / 60))
  const span = (to - from) * 60
  const at = (minutes) => `${((minutes - from * 60) / span) * 100}%`
  const lanes = Math.max(1, ...placed.map((p) => p.lane + 1))
  const ticks = Array.from({ length: to - from + 1 }, (_, i) => from + i)
  const nowVisible = showNow && now >= from * 60 && now <= to * 60

  return (
    <div className="day-strip-scroll" tabIndex={0} role="group" aria-label="Timeline of the day">
      <div className="day-strip" style={{ '--lanes': lanes }}>
        <div className="day-hours" aria-hidden="true">
          {ticks.filter((hour) => !nowVisible || Math.abs(hour * 60 - now) > 24).map((hour) => (
            <span key={hour} style={{ left: at(hour * 60) }}>{String(hour).padStart(2, '0')}</span>
          ))}
        </div>
        <div className="day-track">
          {ticks.map((hour) => <i key={hour} style={{ left: at(hour * 60) }} aria-hidden="true" />)}
          {placed.map(({ event, start, end, lane }) => (
            <div
              key={event.id}
              className={`day-event ${showNow && end <= now ? 'is-past' : ''}`}
              style={{ left: at(start), width: `${((end - start) / span) * 100}%`, '--lane': lane }}
              title={`${event.title}, ${event.start_time} to ${event.end_time}`}
            >
              {end - start >= 40 && <><strong>{event.title}</strong><span>{event.start_time}</span></>}
              {end - start < 40 && <span className="sr-only">{event.title}, {event.start_time}</span>}
            </div>
          ))}
          {!placed.length && <p className="day-empty">Nothing scheduled</p>}
          {nowVisible && <div className="day-now" style={{ left: at(now) }}><span>Now</span></div>}
        </div>
      </div>
    </div>
  )
}
