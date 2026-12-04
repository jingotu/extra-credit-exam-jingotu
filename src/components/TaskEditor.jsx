import { useEffect, useRef, useState } from 'react'
import { addDays, nextMonday, formatDate } from '../lib/dates.js'
import { RECURRENCE } from '../lib/recur.js'
import { PRIORITY_LABEL } from '../lib/tasks.js'
import { Modal } from './ui.jsx'

// Edits save as you type. The whole editing session is one undo step.
export default function TaskEditor({ task, today, knownPeople, focusField, onChange, onDelete, onClose }) {
  const [title, setTitle] = useState(task.title)
  const [tagText, setTagText] = useState(task.tags.join(', '))
  const [titleError, setTitleError] = useState('')
  const startedRef = useRef(false)
  const titleRef = useRef(null)
  const dueRef = useRef(null)

  useEffect(() => {
    const el = focusField === 'due' ? dueRef.current : titleRef.current
    el?.focus()
    if (focusField === 'due') {
      try {
        el?.showPicker?.()
      } catch {
        // showPicker needs a user gesture in some browsers; focusing is enough
      }
    }
  }, [focusField])

  const save = (patch) => {
    onChange(task.id, { ...patch, today }, { undoable: !startedRef.current })
    startedRef.current = true
  }

  const onTitle = (value) => {
    setTitle(value)
    if (value.trim()) {
      setTitleError('')
      save({ title: value.replace(/\s+/g, ' ').trim() })
    } else {
      setTitleError('A task needs a name. Your last name is kept until you type a new one.')
    }
  }

  const onTags = (value) => {
    setTagText(value)
    const tags = [...new Set(value.split(/[,\s]+/).map((t) => t.replace(/^#/, '').trim().toLowerCase()).filter(Boolean))]
    save({ tags })
  }

  const headingId = `edit-${task.id}`

  return (
    <Modal onClose={onClose} labelledBy={headingId} className="editor">
      <form
        method="dialog"
        className="editor-form"
        onSubmit={(e) => {
          e.preventDefault()
          onClose()
        }}
      >
        <div className="editor-head">
          <h2 id={headingId}>Edit task</h2>
          <span className="saved-note" aria-live="polite">
            {startedRef.current ? 'Saved' : 'Changes save automatically'}
          </span>
        </div>

        <label className="field">
          <span>Task</span>
          <input
            ref={titleRef}
            value={title}
            onChange={(e) => onTitle(e.target.value)}
            onBlur={() => {
              if (!title.trim()) {
                setTitle(task.title)
                setTitleError('')
              }
            }}
            aria-invalid={Boolean(titleError)}
            aria-describedby={titleError ? `${headingId}-err` : undefined}
            maxLength={500}
          />
          {titleError && (
            <small id={`${headingId}-err`} className="field-error">
              {titleError}
            </small>
          )}
        </label>

        <div className="field-row">
          <label className="field">
            <span>Due</span>
            <input
              ref={dueRef}
              type="date"
              value={task.due || ''}
              onChange={(e) => {
                const v = e.target.value
                if (v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v)) save({ due: v || null })
              }}
            />
          </label>
          <div className="field quick-dates" role="group" aria-label="Quick due dates">
            <span>Quick pick</span>
            <div className="btn-row">
              <button type="button" className="btn btn-small" onClick={() => save({ due: today })}>
                Today
              </button>
              <button type="button" className="btn btn-small" onClick={() => save({ due: addDays(today, 1) })}>
                Tomorrow
              </button>
              <button type="button" className="btn btn-small" onClick={() => save({ due: nextMonday(today) })}>
                Next week
              </button>
              {task.due && (
                <button type="button" className="btn btn-small" onClick={() => save({ due: null })}>
                  No date
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="field-row">
          <label className="field">
            <span>Repeats</span>
            <select value={task.recurrence} onChange={(e) => save({ recurrence: e.target.value })}>
              {Object.entries(RECURRENCE).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            {task.recurrence !== 'none' && task.due && (
              <small className="hint">Completing it schedules the next one after {formatDate(task.due, today)}.</small>
            )}
          </label>
          <label className="field">
            <span>Priority</span>
            <select value={task.priority} onChange={(e) => save({ priority: Number(e.target.value) })}>
              {[3, 2, 1, 0].map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          <span>Waiting on / owned by</span>
          <input
            value={task.assignee}
            list="known-people"
            placeholder="Name or email of someone else (optional)"
            onChange={(e) => save({ assignee: e.target.value.trimStart() })}
            onBlur={(e) => {
              if (e.target.value !== e.target.value.trim()) save({ assignee: e.target.value.trim() })
            }}
          />
          <datalist id="known-people">
            {knownPeople.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
          <small className="hint">Shows up under “Waiting on”, where you can send them a follow-up.</small>
        </label>

        <label className="field">
          <span>Tags</span>
          <input value={tagText} placeholder="work, errands" onChange={(e) => onTags(e.target.value)} />
        </label>

        <label className="field">
          <span>Notes</span>
          <textarea value={task.notes} rows={4} onChange={(e) => save({ notes: e.target.value })} placeholder="Links, context, next steps…" />
        </label>

        <div className="editor-foot">
          <button type="button" className="btn btn-danger" onClick={() => onDelete(task.id)}>
            Delete
          </button>
          <button type="submit" className="btn btn-primary">
            Done
          </button>
        </div>
      </form>
    </Modal>
  )
}
