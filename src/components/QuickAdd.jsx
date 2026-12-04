import { forwardRef, useEffect, useMemo, useState } from 'react'
import { relativeDate } from '../lib/dates.js'
import { parseQuickAdd } from '../lib/parse.js'
import { RECURRENCE_SHORT } from '../lib/recur.js'
import { PRIORITY_LABEL } from '../lib/tasks.js'
import { DRAFT_KEY } from '../lib/useTaskStore.js'

function readDraft() {
  try {
    return localStorage.getItem(DRAFT_KEY) || ''
  } catch {
    return ''
  }
}

// One-line task entry that understands dates, people, priority, repeats and
// tags. Unsent text is kept as a draft in case the tab closes.
const QuickAdd = forwardRef(function QuickAdd({ today, defaultDue, onAdd }, ref) {
  const [text, setText] = useState(readDraft)
  const [error, setError] = useState('')

  useEffect(() => {
    try {
      if (text) localStorage.setItem(DRAFT_KEY, text)
      else localStorage.removeItem(DRAFT_KEY)
    } catch {
      // drafts are best-effort
    }
  }, [text])

  const parsed = useMemo(() => parseQuickAdd(text, today), [text, today])
  const due = parsed.due ?? defaultDue
  const hasText = text.trim().length > 0

  const submit = (e) => {
    e.preventDefault()
    if (!hasText) {
      setError('Type a task first.')
      return
    }
    if (!parsed.title) {
      setError('That only has settings — add a name for the task too.')
      return
    }
    onAdd({ ...parsed, due })
    setText('')
    setError('')
  }

  return (
    <form className="quick-add" onSubmit={submit} aria-label="Add a task">
      <div className="quick-add-row">
        <label htmlFor="quick-add-input" className="sr-only">
          New task
        </label>
        <input
          id="quick-add-input"
          ref={ref}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            if (error) setError('')
          }}
          placeholder="Add a task…  e.g. “Send report fri @Dana !high”"
          autoComplete="off"
          enterKeyHint="done"
          aria-describedby="quick-add-help"
          aria-invalid={Boolean(error)}
          maxLength={500}
        />
        <button type="submit" className="btn btn-primary">
          Add
        </button>
      </div>
      <div id="quick-add-help" className="quick-add-help" aria-live="polite">
        {error ? (
          <span className="field-error">{error}</span>
        ) : hasText ? (
          <span className="preview">
            <strong>{parsed.title || '…'}</strong>
            {due && <span className="chip chip-today">{relativeDate(due, today)}{!parsed.due && ' (this list)'}</span>}
            {parsed.recurrence !== 'none' && <span className="chip">↻ {RECURRENCE_SHORT[parsed.recurrence]}</span>}
            {parsed.priority > 0 && <span className={`chip chip-prio-${parsed.priority}`}>{PRIORITY_LABEL[parsed.priority]}</span>}
            {parsed.assignee && <span className="chip chip-person">⇄ {parsed.assignee}</span>}
            {parsed.tags.map((t) => (
              <span key={t} className="chip chip-tag">
                #{t}
              </span>
            ))}
          </span>
        ) : (
          <span className="muted">
            Understands <code>tomorrow</code> <code>fri</code> <code>next week</code> <code>12/15</code> <code>every monday</code>{' '}
            <code>@person</code> <code>!high</code> <code>#tag</code>
          </span>
        )}
      </div>
    </form>
  )
})

export default QuickAdd
