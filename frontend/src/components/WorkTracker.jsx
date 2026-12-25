import React, { useState, useEffect } from 'react'
import { Plus } from 'lucide-react'
import { getWorkLog, addWorkLog, deleteWorkLog } from '../utils/api'
import { todayIso } from '../utils/quickCapture'
import { hours, plural, sumBy, tableDay } from '../utils/format'
import { useConfirm } from './ConfirmDialog'
import DailyChart from './DailyChart'
import DonutChart from './DonutChart'
import {
  DeleteButton, LoadError, PageHeader, Panel, RankedBars, Stats,
} from './ui'

export default function WorkTracker({ refreshKey = 0 }) {
  const confirm = useConfirm()
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({
    task: '', project: '', hours: '', date: todayIso(), notes: '',
  })

  useEffect(() => {
    loadData()
  }, [refreshKey])

  async function loadData() {
    try {
      const res = await getWorkLog()
      setLogs(res.data)
      setError('')
    } catch (err) {
      console.error('Failed to load work log:', err)
      setError('Your work log could not be loaded.')
    }
    setLoading(false)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.task || !form.hours || !form.date) return
    try {
      await addWorkLog({
        task: form.task,
        project: form.project || null,
        hours: parseFloat(form.hours),
        date: form.date,
        notes: form.notes || null,
      })
      setForm({ ...form, task: '', project: '', hours: '', notes: '' })
      loadData()
    } catch (err) {
      console.error('Failed to add work log:', err)
      setError('The time entry was not saved. Try again.')
    }
  }

  async function handleDelete(log) {
    const ok = await confirm({
      title: 'Delete this time entry?',
      body: `${hours(log.hours)} on ${log.task}, ${tableDay(log.date)}. This cannot be undone.`,
      action: 'Delete entry',
    })
    if (!ok) return
    try {
      await deleteWorkLog(log.id)
      loadData()
    } catch (err) {
      console.error('Failed to delete:', err)
      setError('The time entry was not deleted. Try again.')
    }
  }

  const totalHours = logs.reduce((s, l) => s + l.hours, 0)
  const byDate = sumBy(logs, 'date', 'hours')
  const byProject = sumBy(logs, 'project', 'hours', 'No project')

  return (
    <>
      <PageHeader title="Work tracker">
        <button type="button" className="btn btn-primary" aria-expanded={adding} onClick={() => setAdding((o) => !o)}>
          <Plus size={17} aria-hidden="true" /> Log time
        </button>
      </PageHeader>

      {error && <LoadError message={error} onRetry={loadData} />}

      {adding && (
        <Panel title="New time entry">
          <form onSubmit={handleSubmit} className="form-row">
            <div className="form-group form-group-wide">
              <label htmlFor="wk-task">Task</label>
              <input id="wk-task" type="text" value={form.task} onChange={(e) => setForm({ ...form, task: e.target.value })} required autoFocus placeholder="Design review" />
            </div>
            <div className="form-group">
              <label htmlFor="wk-project">Project</label>
              <input id="wk-project" type="text" list="wk-projects" value={form.project} onChange={(e) => setForm({ ...form, project: e.target.value })} placeholder="Client site" />
              <datalist id="wk-projects">
                {byProject.filter((p) => p.name !== 'No project').map((p) => <option key={p.name} value={p.name} />)}
              </datalist>
            </div>
            <div className="form-group">
              <label htmlFor="wk-hours">Hours</label>
              <input id="wk-hours" type="number" step="0.25" min="0" max="24" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} required placeholder="2.5" />
            </div>
            <div className="form-group">
              <label htmlFor="wk-date">Date</label>
              <input id="wk-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            </div>
            <div className="form-group form-group-full">
              <label htmlFor="wk-notes">Notes</label>
              <input id="wk-notes" type="text" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
            <button type="submit" className="btn btn-primary">Save entry</button>
          </form>
        </Panel>
      )}

      <Stats
        label="Work summary"
        items={[
          { label: 'Total logged', value: hours(totalHours), detail: logs.length === 1 ? '1 entry' : `${logs.length} entries` },
          { label: 'Average per working day', value: hours(byDate.length ? totalHours / byDate.length : 0), detail: plural(byDate.length, 'day') },
          { label: 'Projects', value: byProject.filter((p) => p.name !== 'No project').length },
        ]}
      />

      <div className="grid-2">
        <Panel title="Hours over time">
          <DailyChart data={byDate} format={hours} series="Worked" tone={2} empty="No hours logged yet." />
        </Panel>
        <Panel title="Hours trend">
          <DailyChart kind="line" data={byDate} format={hours} series="Worked" tone={2} empty="No hours logged yet." />
        </Panel>
        <Panel title="Share by project">
          <DonutChart data={byProject} format={hours} center={hours(totalHours)} centerLabel="logged" empty="No hours logged yet." />
        </Panel>
        <Panel title="Hours by project">
          <RankedBars data={byProject} format={hours} empty="No hours logged yet." />
        </Panel>
      </div>

      <Panel title="Time entries" flush>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th><th>Task</th><th>Project</th><th>Notes</th><th className="num">Hours</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr><td colSpan="6" className="table-empty">{loading ? 'Loading' : 'No time logged yet. Add your first entry above.'}</td></tr>
              ) : logs.map((l) => (
                <tr key={l.id}>
                  <td className="nowrap">{tableDay(l.date)}</td>
                  <td>{l.task}</td>
                  <td>{l.project || <span className="muted">None</span>}</td>
                  <td>{l.notes || <span className="muted">None</span>}</td>
                  <td className="num strong">{hours(l.hours)}</td>
                  <td className="row-action"><DeleteButton label={`${l.task}, ${hours(l.hours)}`} onClick={() => handleDelete(l)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  )
}
