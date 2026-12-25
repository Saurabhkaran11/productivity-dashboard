import React, { useState, useEffect } from 'react'
import { ChevronLeft, ChevronRight, Plus, Repeat } from 'lucide-react'
import { getSchedule, addSchedule, deleteSchedule } from '../utils/api'
import { todayIso } from '../utils/quickCapture'
import { eventHours, fullDay, hours, sumBy } from '../utils/format'
import { useConfirm } from './ConfirmDialog'
import DonutChart from './DonutChart'
import {
  DayStrip, DeleteButton, Empty, LoadError, PageHeader, Panel, RankedBars, Stats,
} from './ui'

function shiftDay(iso, days) {
  const date = new Date(`${iso}T00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().split('T')[0]
}

export default function Schedule({ refreshKey = 0 }) {
  const confirm = useConfirm()
  const [schedule, setSchedule] = useState([])
  const [selectedDate, setSelectedDate] = useState(todayIso())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({
    title: '', start_time: '09:00', end_time: '10:00', date: todayIso(), recurring: false, notes: '',
  })

  useEffect(() => {
    let current = true
    loadData(() => current)
    return () => { current = false }
  }, [selectedDate, refreshKey])

  async function loadData(isCurrent = () => true) {
    try {
      const res = await getSchedule(selectedDate)
      if (!isCurrent()) return
      setSchedule(res.data)
      setError('')
    } catch (err) {
      if (!isCurrent()) return
      console.error('Failed to load schedule:', err)
      setError('Your schedule could not be loaded.')
    }
    setLoading(false)
  }

  function goTo(date) {
    if (!date) return
    setSelectedDate(date)
    setForm((f) => ({ ...f, date }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.title || !form.start_time || !form.end_time) return
    if (form.end_time <= form.start_time) {
      setError('The end time must be after the start time.')
      return
    }
    try {
      await addSchedule({
        title: form.title,
        start_time: form.start_time,
        end_time: form.end_time,
        date: form.date,
        recurring: form.recurring,
        notes: form.notes || null,
      })
      setForm({ ...form, title: '', recurring: false, notes: '' })
      if (form.date === selectedDate) loadData()
      else setSelectedDate(form.date)
    } catch (err) {
      console.error('Failed to add schedule:', err)
      setError('The event was not saved. Try again.')
    }
  }

  async function handleDelete(event) {
    const ok = await confirm({
      title: 'Delete this event?',
      body: `“${event.title}”, ${event.start_time} to ${event.end_time}. This cannot be undone.`,
      action: 'Delete event',
    })
    if (!ok) return
    try {
      await deleteSchedule(event.id)
      loadData()
    } catch (err) {
      console.error('Failed to delete:', err)
      setError('The event was not deleted. Try again.')
    }
  }

  const byActivity = sumBy(schedule.map((s) => ({ ...s, hours: eventHours(s) })), 'title', 'hours')
    .filter((d) => d.value > 0)
  const booked = byActivity.reduce((sum, d) => sum + d.value, 0)

  return (
    <>
      <PageHeader title="Schedule" description={fullDay(selectedDate)}>
        <div className="date-nav">
          <button type="button" className="icon-btn" onClick={() => goTo(shiftDay(selectedDate, -1))} aria-label="Previous day"><ChevronLeft size={18} /></button>
          <input type="date" value={selectedDate} onChange={(e) => goTo(e.target.value)} aria-label="Date" />
          <button type="button" className="icon-btn" onClick={() => goTo(shiftDay(selectedDate, 1))} aria-label="Next day"><ChevronRight size={18} /></button>
          <button type="button" className="btn btn-outline" onClick={() => goTo(todayIso())}>Today</button>
        </div>
        <button type="button" className="btn btn-primary" aria-expanded={adding} onClick={() => setAdding((o) => !o)}>
          <Plus size={17} aria-hidden="true" /> Add event
        </button>
      </PageHeader>

      {error && <LoadError message={error} />}

      {adding && (
        <Panel title="New event">
          <form onSubmit={handleSubmit} className="form-row">
            <div className="form-group form-group-wide">
              <label htmlFor="ev-title">Title</label>
              <input id="ev-title" type="text" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required autoFocus placeholder="Team stand-up" />
            </div>
            <div className="form-group">
              <label htmlFor="ev-date">Date</label>
              <input id="ev-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            </div>
            <div className="form-group">
              <label htmlFor="ev-start">Start</label>
              <input id="ev-start" type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} required />
            </div>
            <div className="form-group">
              <label htmlFor="ev-end">End</label>
              <input id="ev-end" type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} required />
            </div>
            <div className="form-group">
              <label htmlFor="ev-recurring">Recurring</label>
              <select id="ev-recurring" value={String(form.recurring)} onChange={(e) => setForm({ ...form, recurring: e.target.value === 'true' })}>
                <option value="false">No</option><option value="true">Yes</option>
              </select>
            </div>
            <div className="form-group form-group-full">
              <label htmlFor="ev-notes">Notes</label>
              <input id="ev-notes" type="text" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
            <button type="submit" className="btn btn-primary">Save event</button>
          </form>
        </Panel>
      )}

      <Panel className="panel-day">
        <DayStrip events={schedule} showNow={selectedDate === todayIso()} />
      </Panel>

      <Stats
        label="Day summary"
        items={[
          { label: 'Events', value: schedule.length },
          { label: 'Time booked', value: hours(booked), detail: `${Math.round((booked / 24) * 100)}% of the day` },
          { label: 'Recurring', value: schedule.filter((s) => s.recurring).length },
        ]}
      />

      <div className="grid-main">
        <Panel title="Events" flush>
          {schedule.length === 0 ? <Empty>{loading ? 'Loading' : 'No events on this day.'}</Empty> : (
            <ul className="agenda">
              {schedule.map((ev) => (
                <li key={ev.id}>
                  <span className="agenda-time">{ev.start_time} – {ev.end_time}</span>
                  <div className="tasks-text">
                    <strong>
                      {ev.title}
                      {ev.recurring ? <Repeat size={14} role="img" aria-label="Recurring" /> : null}
                    </strong>
                    {ev.notes && <span>{ev.notes}</span>}
                  </div>
                  <DeleteButton label={ev.title} onClick={() => handleDelete(ev)} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <div>
          <Panel title="Share of booked time">
            <DonutChart data={byActivity} format={hours} center={hours(booked)} centerLabel="booked" empty="Nothing booked on this day." />
          </Panel>
          <Panel title="Hours per activity">
            <RankedBars data={byActivity} format={hours} empty="Nothing booked on this day." />
          </Panel>
        </div>
      </div>
    </>
  )
}
