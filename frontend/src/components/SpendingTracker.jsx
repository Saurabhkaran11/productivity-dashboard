import React, { useState, useEffect } from 'react'
import { Plus } from 'lucide-react'
import { getSpending, addSpending, deleteSpending } from '../utils/api'
import { EXPENSE_CATEGORIES, todayIso } from '../utils/quickCapture'
import { money, moneyShort, plural, sumBy, tableDay } from '../utils/format'
import { useConfirm } from './ConfirmDialog'
import DailyChart from './DailyChart'
import DonutChart from './DonutChart'
import {
  DeleteButton, LoadError, PageHeader, Panel, RankedBars, Stats,
} from './ui'

const PERIODS = [
  { id: 'daily', label: 'Today', text: 'today' },
  { id: 'weekly', label: 'Week', text: 'this week' },
  { id: 'monthly', label: 'Month', text: 'this month' },
  { id: 'yearly', label: 'Year', text: 'this year' },
]

export default function SpendingTracker({ refreshKey = 0 }) {
  const confirm = useConfirm()
  const [entries, setEntries] = useState([])
  const [period, setPeriod] = useState('monthly')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({
    amount: '', category: 'Food', description: '', date: todayIso(),
  })

  useEffect(() => {
    let current = true
    loadData(() => current)
    return () => { current = false }
  }, [period, refreshKey])

  // Switching period quickly can return answers out of order; only the latest counts.
  async function loadData(isCurrent = () => true) {
    try {
      const res = await getSpending(period)
      if (!isCurrent()) return
      setEntries(res.data)
      setError('')
    } catch (err) {
      if (!isCurrent()) return
      console.error('Failed to load spending:', err)
      setError('Your expenses could not be loaded.')
    }
    setLoading(false)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.amount || !form.date) return
    try {
      await addSpending({
        amount: parseFloat(form.amount),
        category: form.category,
        description: form.description || null,
        date: form.date,
      })
      setForm({ ...form, amount: '', description: '' })
      loadData()
    } catch (err) {
      console.error('Failed to add spending:', err)
      setError('The expense was not saved. Try again.')
    }
  }

  async function handleDelete(entry) {
    const ok = await confirm({
      title: 'Delete this expense?',
      body: `${money(entry.amount)} for ${entry.description || entry.category}, ${tableDay(entry.date)}. This cannot be undone.`,
      action: 'Delete expense',
    })
    if (!ok) return
    try {
      await deleteSpending(entry.id)
      loadData()
    } catch (err) {
      console.error('Failed to delete:', err)
      setError('The expense was not deleted. Try again.')
    }
  }

  const periodText = PERIODS.find((p) => p.id === period).text
  const noSpending = `No spending recorded ${periodText}.`
  const total = entries.reduce((sum, e) => sum + e.amount, 0)
  const byCategory = sumBy(entries, 'category', 'amount')
  const byDate = sumBy(entries, 'date', 'amount')
  const topCategory = [...byCategory].sort((a, b) => b.value - a.value)[0]

  return (
    <>
      <PageHeader title="Spending">
        <div className="segmented" role="group" aria-label="Period">
          {PERIODS.map((p) => (
            <button type="button" key={p.id} aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-primary" aria-expanded={adding} onClick={() => setAdding((o) => !o)}>
          <Plus size={17} aria-hidden="true" /> Add expense
        </button>
      </PageHeader>

      {error && <LoadError message={error} onRetry={() => loadData()} />}

      {adding && (
        <Panel title="New expense">
          <form onSubmit={handleSubmit} className="form-row">
            <div className="form-group">
              <label htmlFor="sp-amount">Amount ($)</label>
              <input id="sp-amount" type="number" step="0.01" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required autoFocus placeholder="25.00" />
            </div>
            <div className="form-group">
              <label htmlFor="sp-category">Category</label>
              <select id="sp-category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="sp-date">Date</label>
              <input id="sp-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            </div>
            <div className="form-group form-group-wide">
              <label htmlFor="sp-description">Description</label>
              <input id="sp-description" type="text" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Lunch with client" />
            </div>
            <button type="submit" className="btn btn-primary">Save expense</button>
          </form>
        </Panel>
      )}

      <Stats
        label="Spending summary"
        items={[
          { label: `Spent ${periodText}`, value: money(total), detail: plural(entries.length, 'expense') },
          { label: 'Average per spending day', value: money(byDate.length ? total / byDate.length : 0), detail: plural(byDate.length, 'day') },
          { label: 'Largest category', value: topCategory?.name || 'None', detail: topCategory && money(topCategory.value) },
        ]}
      />

      <Panel title={period === 'yearly' ? 'Spending totals' : 'Spending per day'}>
        <DailyChart data={byDate} format={money} axisFormat={moneyShort} series="Spent" empty={noSpending} />
      </Panel>

      <div className="grid-2">
        <Panel title="Spending over time">
          <DailyChart kind="area" data={byDate} format={money} axisFormat={moneyShort} series="Spent" empty={noSpending} />
        </Panel>
        <Panel title="Spending trend">
          <DailyChart kind="line" data={byDate} format={money} axisFormat={moneyShort} series="Spent" empty={noSpending} />
        </Panel>
        <Panel title="Share by category">
          <DonutChart data={byCategory} order={EXPENSE_CATEGORIES} format={money} center={moneyShort(total)} centerLabel="spent" empty={noSpending} />
        </Panel>
        <Panel title="Spending by category">
          <RankedBars data={byCategory} format={money} empty={noSpending} />
        </Panel>
      </div>

      <Panel title="Expenses" flush>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th><th>Category</th><th>Description</th><th className="num">Amount</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 ? (
                <tr><td colSpan="5" className="table-empty">{loading ? 'Loading' : `No expenses ${periodText}. Add one above or choose a longer period.`}</td></tr>
              ) : entries.map((e) => (
                <tr key={e.id}>
                  <td className="nowrap">{tableDay(e.date)}</td>
                  <td>{e.category}</td>
                  <td>{e.description || <span className="muted">None</span>}</td>
                  <td className="num strong">{money(e.amount)}</td>
                  <td className="row-action"><DeleteButton label={`${e.description || e.category}, ${money(e.amount)}`} onClick={() => handleDelete(e)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  )
}
