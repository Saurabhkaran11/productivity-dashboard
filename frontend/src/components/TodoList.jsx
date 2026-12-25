import React, { useState, useEffect } from 'react'
import { Plus } from 'lucide-react'
import { getTodos, addTodo, updateTodo, deleteTodo } from '../utils/api'
import { byDueDate, plural, shortDay } from '../utils/format'
import { todayIso } from '../utils/quickCapture'
import { useConfirm } from './ConfirmDialog'
import DonutChart from './DonutChart'
import SeriesBars from './SeriesBars'
import {
  DeleteButton, Empty, LoadError, PageHeader, Panel, Stats,
} from './ui'

const PRIORITIES = ['high', 'medium', 'low']
const FILTERS = [
  { id: 'open', label: 'Open' },
  { id: 'done', label: 'Completed' },
  { id: 'all', label: 'All' },
]
const EMPTY_FORM = { title: '', description: '', priority: 'medium', due_date: '' }

export default function TodoList({ refreshKey = 0 }) {
  const confirm = useConfirm()
  const [todos, setTodos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [filter, setFilter] = useState('open')
  const [form, setForm] = useState(EMPTY_FORM)

  useEffect(() => {
    loadData()
  }, [refreshKey])

  async function loadData() {
    try {
      const res = await getTodos()
      setTodos(res.data)
      setError('')
    } catch (err) {
      console.error('Failed to load todos:', err)
      setError('Your tasks could not be loaded.')
    }
    setLoading(false)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.title) return
    try {
      await addTodo({
        title: form.title,
        description: form.description || null,
        priority: form.priority,
        due_date: form.due_date || null,
      })
      setForm(EMPTY_FORM)
      loadData()
    } catch (err) {
      console.error('Failed to add todo:', err)
      setError('The task was not saved. Try again.')
    }
  }

  async function toggleComplete(todo) {
    try {
      await updateTodo(todo.id, { completed: !todo.completed })
      loadData()
    } catch (err) {
      console.error('Failed to update todo:', err)
      setError('The task was not updated. Try again.')
    }
  }

  async function handleDelete(todo) {
    const ok = await confirm({
      title: 'Delete this task?',
      body: `“${todo.title}” will be removed. This cannot be undone.`,
      action: 'Delete task',
    })
    if (!ok) return
    try {
      await deleteTodo(todo.id)
      loadData()
    } catch (err) {
      console.error('Failed to delete:', err)
      setError('The task was not deleted. Try again.')
    }
  }

  const today = todayIso()
  const isOverdue = (todo) => !todo.completed && todo.due_date && todo.due_date < today
  const open = todos.filter((t) => !t.completed)
  const done = todos.filter((t) => t.completed)
  const overdueCount = open.filter(isOverdue).length
  const completionPct = todos.length ? Math.round((done.length / todos.length) * 100) : 0
  const priorityRows = PRIORITIES.map((priority) => {
    const all = todos.filter((t) => t.priority === priority)
    return {
      name: priority[0].toUpperCase() + priority.slice(1),
      total: all.length,
      completed: all.filter((t) => t.completed).length,
    }
  })
  const visible = [...{ open, done, all: todos }[filter]]
    .sort((a, b) => Number(a.completed) - Number(b.completed) || byDueDate(a, b))

  return (
    <>
      <PageHeader title="To-do list">
        <button type="button" className="btn btn-primary" aria-expanded={adding} onClick={() => setAdding((o) => !o)}>
          <Plus size={17} aria-hidden="true" /> Add task
        </button>
      </PageHeader>

      {error && <LoadError message={error} onRetry={loadData} />}

      {adding && (
        <Panel title="New task">
          <form onSubmit={handleSubmit} className="form-row">
            <div className="form-group form-group-wide">
              <label htmlFor="td-title">Title</label>
              <input id="td-title" type="text" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required autoFocus placeholder="Finish project report" />
            </div>
            <div className="form-group">
              <label htmlFor="td-priority">Priority</label>
              <select id="td-priority" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                <option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="td-due">Due date</label>
              <input id="td-due" type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
            </div>
            <div className="form-group form-group-full">
              <label htmlFor="td-description">Description</label>
              <textarea id="td-description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
            </div>
            <button type="submit" className="btn btn-primary">Save task</button>
          </form>
        </Panel>
      )}

      <Stats
        label="Task summary"
        items={[
          { label: 'Open', value: open.length, detail: overdueCount ? `${overdueCount} overdue` : 'None overdue', alert: overdueCount > 0 },
          { label: 'High priority', value: open.filter((t) => t.priority === 'high').length, detail: 'Open tasks' },
          { label: 'Completed', value: `${completionPct}%`, detail: `${done.length} of ${todos.length}` },
        ]}
      />

      <div className="grid-main">
        <Panel
          title="Tasks"
          flush
          action={(
            <div className="segmented" role="group" aria-label="Show tasks">
              {FILTERS.map((f) => (
                <button type="button" key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
              ))}
            </div>
          )}
        >
          {visible.length === 0 ? (
            <Empty>{loading ? 'Loading' : filter === 'done' ? 'No completed tasks yet.' : 'No open tasks. Add one to get started.'}</Empty>
          ) : (
            <ul className="tasks">
              {visible.map((todo) => (
                <li key={todo.id} className={todo.completed ? 'is-done' : ''}>
                  <input
                    type="checkbox"
                    checked={!!todo.completed}
                    onChange={() => toggleComplete(todo)}
                    aria-label={`Mark “${todo.title}” ${todo.completed ? 'open' : 'complete'}`}
                  />
                  <div className="tasks-text">
                    <strong>{todo.title}</strong>
                    {todo.description && <span>{todo.description}</span>}
                  </div>
                  <span className={`priority priority-${todo.priority}`}>{todo.priority}</span>
                  <span className={`tasks-due ${isOverdue(todo) ? 'is-alert' : ''}`}>
                    {todo.due_date ? `${isOverdue(todo) ? 'Overdue ' : ''}${shortDay(todo.due_date)}` : ''}
                  </span>
                  <DeleteButton label={todo.title} onClick={() => handleDelete(todo)} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div>
          <Panel title="Completion">
            <DonutChart
              data={[{ name: 'Completed', value: done.length }, { name: 'Open', value: open.length }]}
              colors={{ Completed: 'var(--data-1)', Open: 'var(--mute)' }}
              order={['Completed', 'Open']}
              format={(value) => plural(value, 'task')}
              center={`${completionPct}%`}
              centerLabel="done"
              empty="No tasks yet."
            />
          </Panel>
          <Panel title="Tasks by priority">
            <DonutChart
              data={priorityRows.map((row) => ({ name: row.name, value: row.total }))}
              colors={{ High: 'var(--danger-fill)', Medium: 'var(--warn-fill)', Low: 'var(--mute)' }}
              order={['High', 'Medium', 'Low']}
              format={(value) => plural(value, 'task')}
              center={todos.length}
              centerLabel={todos.length === 1 ? 'task' : 'tasks'}
              empty="No tasks yet."
            />
          </Panel>
          <Panel title="Total and completed">
            {todos.length === 0 ? <Empty>No tasks yet.</Empty> : (
              <SeriesBars
                data={priorityRows}
                series={[
                  { key: 'total', label: 'Total', color: 'var(--mute)' },
                  { key: 'completed', label: 'Completed', color: 'var(--data-1)' },
                ]}
                height={200}
              />
            )}
          </Panel>
          <Panel title="Progress by priority">
            <ul className="progress-list">
              {PRIORITIES.map((priority) => {
                const all = todos.filter((t) => t.priority === priority)
                const finished = all.filter((t) => t.completed).length
                return (
                  <li key={priority}>
                    <span className={`priority priority-${priority}`}>{priority}</span>
                    <span>{all.length ? `${finished} of ${all.length} done` : 'No tasks'}</span>
                    <span className="ranked-track" aria-hidden="true">
                      <span style={{ width: `${all.length ? (finished / all.length) * 100 : 0}%` }} />
                    </span>
                  </li>
                )
              })}
            </ul>
          </Panel>
        </div>
      </div>
    </>
  )
}
