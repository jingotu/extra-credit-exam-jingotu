import { memo } from 'react'
import { addDays, nextMonday, relativeDate, toKey } from '../lib/dates.js'
import { RECURRENCE_SHORT } from '../lib/recur.js'
import { PRIORITY_LABEL, agoLabel } from '../lib/tasks.js'
import { mailtoHref, taskText } from '../lib/share.js'
import { Menu } from './ui.jsx'

function TaskRow({ task, today, actions, showDue = true }) {
  const overdue = !task.done && task.due && task.due < today
  const dueToday = !task.done && task.due === today
  const firstNote = task.notes.trim().split('\n')[0]

  const snoozeItems = [
    overdue && { label: 'Today', onSelect: () => actions.snooze(task.id, today) },
    { label: 'Tomorrow', hint: 's', onSelect: () => actions.snooze(task.id, addDays(today, 1)) },
    { label: 'Next week (Mon)', hint: 'w', onSelect: () => actions.snooze(task.id, nextMonday(today)) },
    { label: 'In a month', onSelect: () => actions.snooze(task.id, addDays(today, 30)) },
    { label: 'Pick a date…', onSelect: () => actions.edit(task.id, 'due') },
    task.due && task.recurrence === 'none' && { label: 'Remove date', onSelect: () => actions.snooze(task.id, null) },
  ]

  const moreItems = [
    { label: 'Edit', hint: 'e', onSelect: () => actions.edit(task.id) },
    { label: 'Copy as text', hint: 'c', onSelect: () => actions.copy(taskText(task, today), 'Task copied') },
    {
      label: task.assignee ? `Email ${task.assignee}` : 'Email this task',
      href: mailtoHref(task.assignee, task.title, taskText(task, today)),
      onSelect: task.assignee ? () => actions.followedUp([task.id], task.assignee) : undefined,
    },
    { label: 'Duplicate', onSelect: () => actions.duplicate(task.id) },
    { label: 'Delete', hint: 'Del', danger: true, onSelect: () => actions.remove(task.id) },
  ]

  return (
    <li
      className={`task${task.done ? ' is-done' : ''}${overdue ? ' is-overdue' : ''} prio-${task.priority}`}
      data-task-id={task.id}
      tabIndex={-1}
    >
      <label className="check-wrap">
        <input
          type="checkbox"
          className="check"
          checked={task.done}
          onChange={() => actions.toggle(task.id)}
          aria-label={task.done ? `Mark “${task.title}” as not done` : `Complete “${task.title}”`}
        />
      </label>
      <button type="button" className="task-main" onClick={() => actions.edit(task.id)} aria-label={`Edit “${task.title}”`}>
        <span className="task-title">{task.title}</span>
        <span className="task-meta">
          {task.done && task.doneAt && <span className="chip">Done {relativeDate(toKey(new Date(task.doneAt)), today).toLowerCase()}</span>}
          {showDue && task.due && !task.done && (
            <span className={`chip${overdue ? ' chip-danger' : dueToday ? ' chip-today' : ''}`}>
              {relativeDate(task.due, today)}
            </span>
          )}
          {task.recurrence !== 'none' && <span className="chip">↻ {RECURRENCE_SHORT[task.recurrence]}</span>}
          {task.priority > 0 && <span className={`chip chip-prio-${task.priority}`}>{PRIORITY_LABEL[task.priority]}</span>}
          {task.assignee && <span className="chip chip-person">⇄ {task.assignee}</span>}
          {task.assignee && task.followedUpAt && !task.done && <span className="chip">asked {agoLabel(task.followedUpAt, today)}</span>}
          {task.tags.map((t) => (
            <span key={t} className="chip chip-tag">
              #{t}
            </span>
          ))}
          {!task.done && task.snoozed >= 2 && (
            <span className="chip chip-warn" title="This task keeps getting pushed back">
              pushed back {task.snoozed}×
            </span>
          )}
          {firstNote && <span className="task-note">{firstNote}</span>}
        </span>
      </button>
      <div className="task-actions">
        {!task.done && (
          <Menu label={`Reschedule “${task.title}”`} items={snoozeItems}>
            <span aria-hidden="true">⏱</span>
          </Menu>
        )}
        <Menu label={`More actions for “${task.title}”`} items={moreItems}>
          <span aria-hidden="true">⋯</span>
        </Menu>
      </div>
    </li>
  )
}

export default memo(TaskRow)
