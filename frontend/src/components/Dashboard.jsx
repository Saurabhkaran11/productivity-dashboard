import React, { useState, useEffect } from 'react'
import { getSpending, getSummary, getTodos, getWorkLog } from '../utils/api'
import {
  byDueDate, eventHours, hours, money, moneyShort, plural, shortDay, sumBy,
} from '../utils/format'
import { EXPENSE_CATEGORIES } from '../utils/quickCapture'
import DailyChart from './DailyChart'
import DonutChart from './DonutChart'
import {
  DayStrip, Empty, LoadError, PageHeader, Panel, RankedBars, Stats,
} from './ui'

const localIso = (date) => [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0'),
].join('-')

function daySentence(events) {
  if (!events.length) return 'Nothing is scheduled today.'
  const booked = events.reduce((sum, event) => sum + eventHours(event), 0)
  const now = new Date().toTimeString().slice(0, 5)
  const next = events.find((event) => event.start_time > now)
  const base = `${plural(events.length, 'event')}, ${hours(booked)} booked.`
  return next ? `${base} Next is ${next.title} at ${next.start_time}.` : `${base} No more events today.`
}

export default function Dashboard({ refreshKey = 0, onNavigate }) {
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    loadData()
  }, [refreshKey])

  async function loadData() {
    setFailed(false)
    try {
      const [summary, spending, work, todos] = await Promise.all([
        getSummary(), getSpending('monthly'), getWorkLog(), getTodos(),
      ])
      setData({ summary: summary.data, spending: spending.data, work: work.data, todos: todos.data })
    } catch (err) {
      console.error('Failed to load dashboard:', err)
      setFailed(true)
    }
  }

  const today = new Date()
  const title = today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

  if (!data) {
    return (
      <>
        <PageHeader title={title} />
        {failed
          ? <LoadError message="Your dashboard could not be loaded. Check your connection, then try again." onRetry={loadData} />
          : <Empty>Loading</Empty>}
      </>
    )
  }

  const { summary, spending, work, todos } = data
  const events = summary.today_schedule || []
  const todayIso = localIso(today)
  const weekAgo = localIso(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6))
  const twoWeeksAgo = localIso(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 13))

  const monthTotal = spending.reduce((sum, row) => sum + row.amount, 0)
  const weekHours = work.filter((row) => row.date >= weekAgo && row.date <= todayIso)
    .reduce((sum, row) => sum + row.hours, 0)
  const recentWork = work.filter((row) => row.date >= twoWeeksAgo)

  const open = todos.filter((todo) => !todo.completed)
  const overdue = open.filter((todo) => todo.due_date && todo.due_date < todayIso)
  const byCategory = sumBy(spending, 'category', 'amount')
  const byDay = sumBy(spending, 'date', 'amount')
  const hoursByDay = sumBy(recentWork, 'date', 'hours')
  const byActivity = sumBy(events.map((event) => ({ ...event, hours: eventHours(event) })), 'title', 'hours')
  const booked = byActivity.reduce((sum, activity) => sum + activity.value, 0)
  const nextTasks = [...open].sort(byDueDate).slice(0, 5)

  return (
    <>
      <PageHeader title={title} description={daySentence(events)} />
      {failed && <LoadError message="These figures may be out of date. The last refresh failed." onRetry={loadData} />}

      <Panel className="panel-day">
        <DayStrip events={events} showNow />
      </Panel>

      <Stats
        label="Key figures"
        items={[
          { label: 'Spent today', value: money(summary.today_spending), detail: `${money(summary.total_spending)} all time` },
          { label: 'Spent this month', value: money(monthTotal), detail: plural(spending.length, 'expense') },
          { label: 'Hours, last 7 days', value: hours(weekHours), detail: `${hours(summary.today_work_hours)} today` },
          {
            label: 'Open tasks',
            value: open.length,
            detail: overdue.length ? `${overdue.length} overdue` : `${summary.completed_todos} completed`,
            alert: overdue.length > 0,
          },
        ]}
      />

      <div className="grid-2">
        <Panel
          title="Next tasks"
          action={<button type="button" className="link-btn" onClick={() => onNavigate('todos')}>View all tasks</button>}
        >
          {nextTasks.length === 0 ? <Empty>No open tasks. Add one from the bar at the top.</Empty> : (
            <ul className="rows">
              {nextTasks.map((todo) => (
                <li key={todo.id}>
                  <span className="rows-main">{todo.title}</span>
                  <span className={`priority priority-${todo.priority}`}>{todo.priority}</span>
                  <span className={`rows-end ${todo.due_date && todo.due_date < todayIso ? 'is-alert' : ''}`}>
                    {todo.due_date ? shortDay(todo.due_date) : 'No date'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Spending by category"
          note="This month"
          action={<button type="button" className="link-btn" onClick={() => onNavigate('spending')}>View spending</button>}
        >
          <RankedBars
            data={byCategory}
            format={money}
            limit={5}
            empty="No spending recorded this month."
          />
        </Panel>

      </div>

      <div className="grid-3">
        <Panel title="Task progress" note="All tasks">
          <DonutChart
            data={[{ name: 'Completed', value: todos.length - open.length }, { name: 'Open', value: open.length }]}
            colors={{ Completed: 'var(--data-1)', Open: 'var(--mute)' }}
            order={['Completed', 'Open']}
            format={(value) => plural(value, 'task')}
            center={`${todos.length ? Math.round(((todos.length - open.length) / todos.length) * 100) : 0}%`}
            centerLabel="done"
            empty="No tasks yet."
          />
        </Panel>
        <Panel title="Time booked" note="Today">
          <DonutChart
            data={byActivity}
            format={hours}
            center={hours(booked)}
            centerLabel={`${Math.round((booked / 24) * 100)}% of day`}
            empty="Nothing is scheduled today."
          />
        </Panel>
        <Panel title="Spending share" note="This month">
          <DonutChart
            data={byCategory}
            order={EXPENSE_CATEGORIES}
            format={money}
            center={moneyShort(monthTotal)}
            centerLabel="spent"
            empty="No spending recorded this month."
          />
        </Panel>
      </div>

      <div className="grid-2">
        <Panel title="Spending trend" note="This month">
          <DailyChart
            kind="area"
            data={byDay}
            format={money}
            axisFormat={moneyShort}
            series="Spent"
            empty="No spending recorded this month."
          />
        </Panel>

        <Panel title="Daily spending" note="This month">
          <DailyChart
            data={byDay}
            format={money}
            axisFormat={moneyShort}
            series="Spent"
            empty="No spending recorded this month."
          />
        </Panel>

        <Panel title="Hours worked" note="Last 14 days">
          <DailyChart
            data={hoursByDay}
            format={hours}
            series="Worked"
            tone={2}
            empty="No hours logged in the last 14 days."
          />
        </Panel>

        <Panel title="Hours trend" note="Last 14 days">
          <DailyChart
            kind="line"
            data={hoursByDay}
            format={hours}
            series="Worked"
            tone={2}
            empty="No hours logged in the last 14 days."
          />
        </Panel>
      </div>
    </>
  )
}
