import React, { useEffect, useRef, useState } from 'react'
import { Plus, Undo2 } from 'lucide-react'
import {
  addSchedule, addSpending, addTodo, addWorkLog,
  deleteSchedule, deleteSpending, deleteTodo, deleteWorkLog,
} from '../utils/api'
import {
  classifyQuickCapture, parseQuickSchedule, parseQuickSpending, parseQuickTodo, parseQuickWork,
} from '../utils/quickCapture'

const actionConfig = {
  spending: { create: addSpending, remove: deleteSpending, parse: parseQuickSpending, label: 'Expense saved' },
  todo: { create: addTodo, remove: deleteTodo, parse: parseQuickTodo, label: 'Task saved' },
  work: { create: addWorkLog, remove: deleteWorkLog, parse: parseQuickWork, label: 'Work log saved' },
  schedule: { create: addSchedule, remove: deleteSchedule, parse: parseQuickSchedule, label: 'Event saved' },
}

function canFocusCapture(target) {
  const tag = target?.tagName?.toLowerCase()
  return !['input', 'textarea', 'select', 'button'].includes(tag) && !target?.isContentEditable
}

const PLACEHOLDERS = {
  spending: 'Add an expense, like $24 lunch food',
  todos: 'Add a task, like Finish report tomorrow #high',
  work: 'Log time, like 1.5h design review',
  schedule: 'Add an event, like Team sync at 2pm tomorrow',
}

export default function QuickCapture({ onCreated, page }) {
  const inputRef = useRef(null)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [lastAction, setLastAction] = useState(null)

  useEffect(() => {
    const handleShortcut = (event) => {
      if (!canFocusCapture(event.target) || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === '/' || event.key.toLowerCase() === 'c') {
        event.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  // Keep the confirmation (and Undo) on screen long enough to act on, then clear it.
  useEffect(() => {
    if (!notice) return undefined
    const timer = setTimeout(() => { setNotice(''); setLastAction(null) }, 8000)
    return () => clearTimeout(timer)
  }, [notice])

  async function handleSubmit(event) {
    event.preventDefault()
    const text = value.trim()
    if (!text || busy) return

    setBusy(true)
    setNotice('')
    setLastAction(null)
    try {
      const type = classifyQuickCapture(text, page)
      const config = actionConfig[type]
      const response = await config.create(config.parse(text))
      setValue('')
      setNotice(config.label)
      setLastAction({ type, id: response.data.id })
      onCreated?.()
    } catch (error) {
      setNotice(error?.message || error?.response?.data?.detail || 'Could not understand that entry yet.')
    }
    setBusy(false)
  }

  async function undo() {
    if (!lastAction) return
    try {
      await actionConfig[lastAction.type].remove(lastAction.id)
      setNotice('Undone')
      setLastAction(null)
      onCreated?.()
    } catch {
      setNotice('Could not undo that entry.')
    }
  }

  return (
    <div className="quick-capture-wrap">
      <form className="quick-capture" onSubmit={handleSubmit} aria-label="Quick capture">
        <Plus size={18} aria-hidden="true" />
        <input
          ref={inputRef}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }
          }}
          placeholder={PLACEHOLDERS[page] || 'Add anything, like $24 lunch or 1.5h design review'}
          aria-label="Quick capture: log spending, tasks, work, or events"
          disabled={busy}
        />
        <kbd aria-hidden="true">{value ? 'Enter' : '/'}</kbd>
      </form>
      <div className={`quick-capture-feedback ${notice ? 'has-notice' : ''}`} aria-live="polite">
        <span>{notice}</span>
        {lastAction && <button type="button" onClick={undo}><Undo2 size={13} /> Undo</button>}
      </div>
    </div>
  )
}
