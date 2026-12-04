import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import QuickAdd from './components/QuickAdd.jsx'
import TaskRow from './components/TaskRow.jsx'
import TaskEditor from './components/TaskEditor.jsx'
import BackupPage from './components/BackupPage.jsx'
import { Modal, Toast } from './components/ui.jsx'
import { addDays, nextMonday, relativeDate, formatDate, todayKey } from './lib/dates.js'
import {
  compareOpen,
  createTask,
  duplicateTask,
  agoLabel,
  homeView,
  markFollowedUp,
  matchesQuery,
  people,
  removeTask,
  snoozeTask,
  toggleComplete,
  updateTask,
} from './lib/tasks.js'
import { copyText, downloadFile, followUpText, mailtoHref, taskText } from './lib/share.js'
import { META_KEY, readJSON, useTaskStore, writeJSON } from './lib/useTaskStore.js'

const NAV = [
  { path: '/', view: 'today', label: 'Today', icon: '◉' },
  { path: '/upcoming', view: 'upcoming', label: 'Upcoming', icon: '▦' },
  { path: '/all', view: 'all', label: 'All open', icon: '☰' },
  { path: '/waiting', view: 'waiting', label: 'Waiting on', icon: '⇄' },
  { path: '/done', view: 'done', label: 'Done', icon: '✓' },
]

const SHORTCUTS = [
  ['n', 'New task'],
  ['/  or  ⌘K', 'Search'],
  ['j / k  or  ↓ / ↑', 'Move between tasks'],
  ['x', 'Complete / reopen'],
  ['Enter  or  e', 'Edit'],
  ['t / s / w', 'Due today / tomorrow / next week'],
  ['c', 'Copy task as text'],
  ['Delete  or  #', 'Delete'],
  ['⌘Z  /  Ctrl+Z', 'Undo'],
  ['1 – 5', 'Switch list'],
  ['b', 'Backup & data'],
  ['Esc', 'Close / clear search'],
  ['?', 'This help'],
]

// Re-checks the date so lists roll over at midnight and when you come back to
// a tab that was left open overnight.
function useToday() {
  const [today, setToday] = useState(todayKey)
  useEffect(() => {
    const tick = () => setToday(todayKey())
    const id = setInterval(tick, 30000)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('focus', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('focus', tick)
    }
  }, [])
  return today
}

function buildSections(view, tasks, today) {
  const open = tasks.filter((t) => !t.done).sort(compareOpen)
  const overdue = open.filter((t) => t.due && t.due < today)
  const dueToday = open.filter((t) => t.due === today)
  const later = open.filter((t) => t.due && t.due > today)
  const someday = open.filter((t) => !t.due)

  switch (view) {
    case 'today':
      return [
        { id: 'overdue', title: 'Overdue', tasks: overdue, kind: 'overdue' },
        { id: 'today', title: `Today · ${formatDate(today, today)}`, tasks: dueToday, showDue: false },
      ]
    case 'upcoming': {
      const groups = new Map()
      for (const t of later) {
        if (!groups.has(t.due)) groups.set(t.due, [])
        groups.get(t.due).push(t)
      }
      return [...groups].map(([due, list]) => {
        const full = formatDate(due, today)
        return { id: `d-${due}`, title: due === addDays(today, 1) ? `Tomorrow · ${full}` : full, tasks: list, showDue: false }
      })
    }
    case 'all':
      return [
        { id: 'overdue', title: 'Overdue', tasks: overdue, kind: 'overdue' },
        { id: 'today', title: 'Today', tasks: dueToday },
        { id: 'later', title: 'Scheduled', tasks: later },
        { id: 'someday', title: 'No date', tasks: someday },
      ]
    case 'waiting': {
      const groups = new Map()
      for (const t of open.filter((x) => x.assignee)) {
        const k = t.assignee.toLowerCase()
        if (!groups.has(k)) groups.set(k, { name: t.assignee, tasks: [] })
        groups.get(k).tasks.push(t)
      }
      return [...groups.values()]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((g) => ({ id: `p-${g.name.toLowerCase()}`, title: g.name, tasks: g.tasks, kind: 'person', person: g.name }))
    }
    case 'done':
      return [
        {
          id: 'done',
          title: 'Completed',
          tasks: tasks.filter((t) => t.done).sort((a, b) => b.doneAt - a.doneAt),
          kind: 'done',
        },
      ]
    default:
      return []
  }
}

function inView(t, view, today) {
  if (view === 'today') return !t.done && Boolean(t.due) && t.due <= today
  if (view === 'upcoming') return !t.done && Boolean(t.due) && t.due > today
  if (view === 'all') return !t.done
  if (view === 'waiting') return !t.done && Boolean(t.assignee)
  return false
}

function exampleTasks(today) {
  return [
    { title: 'Send Q4 budget to finance', due: today, priority: 3, tags: ['work'] },
    { title: 'Signed contract from Dana', due: addDays(today, -2), assignee: 'Dana', notes: 'She said she would send it Monday.' },
    { title: 'Weekly team update', due: nextMonday(today), recurrence: 'weekly', tags: ['work'] },
    { title: 'Pay rent', due: addDays(today, 3), recurrence: 'monthly', priority: 2 },
    { title: 'Book dentist appointment', tags: ['personal'] },
  ].map(createTask)
}

// When you last chased this person about any of the listed tasks.
function FollowUpNote({ tasks, today }) {
  const last = Math.max(0, ...tasks.map((t) => t.followedUpAt || 0))
  if (!last) return <span className="follow-note follow-stale">Not followed up yet</span>
  const label = agoLabel(last, today)
  const stale = label !== 'today' && label !== 'yesterday' && label !== '2 days ago'
  return <span className={`follow-note${stale ? ' follow-stale' : ''}`}>Last followed up {label}</span>
}

const isTextField = (el) =>
  Boolean(el) &&
  (el.isContentEditable ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'reset', 'file'].includes(el.type)))

const rowSelector = (id) => `[data-task-id="${CSS.escape(id)}"]`

export default function App() {
  const store = useTaskStore()
  const { tasks, commit, undo, getTasks } = store
  const today = useToday()
  const location = useLocation()
  const navigate = useNavigate()
  const view = NAV.find((n) => n.path === location.pathname)?.view ?? 'backup'

  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const [meta, setMeta] = useState(() => readJSON(META_KEY, {}))
  const addRef = useRef(null)
  const searchRef = useRef(null)
  const returnFocusRef = useRef(null)

  const notify = useCallback((message, opts = {}) => setToast({ id: Math.random(), message, ...opts }), [])
  const dismissToast = useCallback(() => setToast(null), [])
  const doUndo = useCallback(() => notify(undo() ? 'Undone' : 'Nothing left to undo'), [undo, notify])

  useEffect(() => {
    if (store.syncCount) notify('Updated with changes from another tab')
  }, [store.syncCount, notify])

  // Keep keyboard focus in the list when the focused task moves or disappears.
  const keepFocus = useCallback((id) => {
    const active = document.activeElement?.closest?.('[data-task-id]')
    if (!active || active.dataset.taskId !== id) return
    const rows = [...document.querySelectorAll('[data-task-id]')]
    const i = rows.indexOf(active)
    const neighbor = (rows[i + 1] || rows[i - 1])?.dataset.taskId
    setTimeout(() => {
      const el = document.querySelector(rowSelector(id)) || (neighbor && document.querySelector(rowSelector(neighbor)))
      el?.focus()
    }, 0)
  }, [])

  const actions = useMemo(
    () => ({
      toggle(id) {
        keepFocus(id)
        let message = null
        commit((prev) => {
          const r = toggleComplete(prev, id, today)
          message = r.message
          return r.tasks
        })
        if (message) notify(message, { undo: true })
      },
      snooze(id, due) {
        const t = getTasks().find((x) => x.id === id)
        if (!t || t.done) return
        if (t.due === due) {
          notify(`“${t.title}” is already due ${relativeDate(due, today)}`)
          return
        }
        keepFocus(id)
        commit((prev) => snoozeTask(prev, id, due))
        notify(due ? `“${t.title}” moved to ${relativeDate(due, today)}` : `Removed the date from “${t.title}”`, { undo: true })
      },
      remove(id) {
        const t = getTasks().find((x) => x.id === id)
        if (!t) return
        keepFocus(id)
        commit((prev) => removeTask(prev, id))
        setEditing((e) => (e?.id === id ? null : e))
        notify(`Deleted “${t.title}”`, { undo: true })
      },
      duplicate(id) {
        commit((prev) => duplicateTask(prev, id))
        notify('Duplicated', { undo: true })
      },
      edit(id, field) {
        returnFocusRef.current = id
        setEditing({ id, field })
      },
      async copy(text, message) {
        const ok = await copyText(text)
        notify(ok ? message : 'Your browser blocked copying. Try again from a normal tab.', ok ? {} : { tone: 'danger' })
        return ok
      },
      // Remember when you last chased someone, so you know when to ask again.
      followedUp(ids, person, message) {
        commit((prev) => markFollowedUp(prev, ids), { undoable: false })
        notify(message || `Noted: you followed up with ${person} today`)
      },
    }),
    [commit, getTasks, keepFocus, notify, today],
  )

  const addTask = useCallback(
    (fields) => {
      const t = createTask(fields)
      if (!t) return
      commit((prev) => [...prev, t])
      const here = !query.trim() && inView(t, view, today)
      notify(`Added “${t.title}”${here ? '' : ` to ${homeView(t, today)}`}`, { undo: true })
    },
    [commit, notify, query, today, view],
  )

  const sections = useMemo(() => {
    const q = query.trim()
    if (q) {
      const hits = tasks.filter((t) => matchesQuery(t, q))
      return [
        { id: 's-open', title: 'Open', tasks: hits.filter((t) => !t.done).sort(compareOpen) },
        { id: 's-done', title: 'Done', tasks: hits.filter((t) => t.done).sort((a, b) => b.doneAt - a.doneAt) },
      ]
    }
    return buildSections(view, tasks, today)
  }, [query, tasks, today, view])

  const visibleSections = sections.filter((s) => s.tasks.length)

  const counts = useMemo(() => {
    const open = tasks.filter((t) => !t.done)
    return {
      today: open.filter((t) => t.due && t.due <= today).length,
      overdue: open.filter((t) => t.due && t.due < today).length,
      upcoming: open.filter((t) => t.due && t.due > today).length,
      all: open.length,
      waiting: open.filter((t) => t.assignee).length,
    }
  }, [tasks, today])

  useEffect(() => {
    document.title = counts.today ? `(${counts.today}) Tasks` : 'Tasks'
  }, [counts.today])

  const knownPeople = useMemo(() => people(tasks), [tasks])

  // Global keyboard shortcuts. Ignored while typing, in menus, or in dialogs.
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || document.querySelector('dialog[open]')) return
      const target = e.target
      if (target.closest?.('[role="menu"]')) return
      const typing = isTextField(target)
      const mod = e.metaKey || e.ctrlKey
      const key = e.key

      if (mod && !e.shiftKey && !e.altKey && key.toLowerCase() === 'z' && !typing) {
        e.preventDefault()
        doUndo()
        return
      }
      if (mod && key.toLowerCase() === 'k') {
        e.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
        return
      }
      if (key === 'Escape' && typing) {
        if (target === searchRef.current && query) setQuery('')
        else target.blur()
        return
      }
      if (typing || mod || e.altKey) return

      const row = target.closest?.('[data-task-id]')
      const rows = [...document.querySelectorAll('[data-task-id]')]
      const idx = row ? rows.indexOf(row) : -1
      const go = (i) => {
        const r = rows[Math.max(0, Math.min(rows.length - 1, i))]
        if (!r) return
        e.preventDefault()
        r.focus()
        r.scrollIntoView({ block: 'nearest' })
      }

      if (key === 'j' || (key === 'ArrowDown' && row)) return go(idx + 1)
      if (key === 'k' || (key === 'ArrowUp' && row)) return go(idx < 0 ? 0 : idx - 1)
      if (key === 'n') {
        e.preventDefault()
        return addRef.current?.focus()
      }
      if (key === '/') {
        e.preventDefault()
        return searchRef.current?.focus()
      }
      if (key === '?') {
        e.preventDefault()
        return setHelpOpen(true)
      }
      if (/^[1-5]$/.test(key)) {
        setQuery('')
        return navigate(NAV[Number(key) - 1].path)
      }
      if (key === 'b') return navigate('/backup')
      if (key === 'Escape' && query) return setQuery('')

      const id = row?.dataset.taskId
      if (!id) return
      const task = getTasks().find((t) => t.id === id)
      if (!task) return
      if (key === 'Enter' && target !== row) return
      const handler = {
        x: () => actions.toggle(id),
        e: () => actions.edit(id),
        Enter: () => actions.edit(id),
        t: () => actions.snooze(id, today),
        s: () => actions.snooze(id, addDays(today, 1)),
        w: () => actions.snooze(id, nextMonday(today)),
        c: () => actions.copy(taskText(task, today), 'Task copied'),
        Delete: () => actions.remove(id),
        Backspace: () => actions.remove(id),
        '#': () => actions.remove(id),
      }[key]
      if (handler) {
        e.preventDefault()
        handler()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [actions, doUndo, getTasks, navigate, query, today])

  const closeEditor = useCallback(() => {
    setEditing(null)
    const id = returnFocusRef.current
    setTimeout(() => {
      const el = id && document.querySelector(rowSelector(id))
      if (el) el.focus()
    }, 0)
  }, [])

  const editingTask = editing && tasks.find((t) => t.id === editing.id)

  const showNudge =
    tasks.length >= 8 &&
    (!meta.lastExport || Date.now() - meta.lastExport > 7 * 864e5) &&
    (!meta.nudgeDismissed || Date.now() - meta.nudgeDismissed > 7 * 864e5)

  const dismissNudge = () => {
    const next = { ...meta, nudgeDismissed: Date.now() }
    writeJSON(META_KEY, next)
    setMeta(next)
  }

  const renderSectionAction = (s) => {
    if (s.kind === 'overdue') {
      return (
        <button
          type="button"
          className="btn btn-small"
          onClick={() => {
            const ids = new Set(s.tasks.map((t) => t.id))
            commit((prev) => prev.map((t) => (ids.has(t.id) ? snoozeTask([t], t.id, today)[0] : t)))
            notify(`Moved ${ids.size} overdue ${ids.size === 1 ? 'task' : 'tasks'} to today`, { undo: true })
          }}
        >
          Move all to today
        </button>
      )
    }
    if (s.kind === 'person') {
      const body = followUpText(s.person, s.tasks, today)
      const ids = s.tasks.map((t) => t.id)
      const subject = `Checking in: ${s.tasks.length === 1 ? s.tasks[0].title : `${s.tasks.length} open items`}`
      return (
        <div className="btn-row">
          <button
            type="button"
            className="btn btn-small"
            onClick={async () => {
              if (await copyText(body)) actions.followedUp(ids, s.person, `Follow-up for ${s.person} copied · marked as followed up today`)
              else notify('Your browser blocked copying. Try again from a normal tab.', { tone: 'danger' })
            }}
          >
            Copy follow-up
          </button>
          <a className="btn btn-small" href={mailtoHref(s.person, subject, body)} onClick={() => actions.followedUp(ids, s.person)}>
            Email
          </a>
        </div>
      )
    }
    if (s.kind === 'done' && s.tasks.length) {
      return (
        <button
          type="button"
          className="btn btn-small"
          onClick={() => {
            commit((prev) => prev.filter((t) => !t.done))
            notify(`Cleared ${s.tasks.length} completed ${s.tasks.length === 1 ? 'task' : 'tasks'}`, { undo: true })
          }}
        >
          Clear all
        </button>
      )
    }
    return null
  }

  const emptyState = () => {
    if (query.trim()) return <p>No tasks match “{query.trim()}”.</p>
    if (!tasks.length) {
      return (
        <>
          <p className="empty-title">Nothing here yet.</p>
          <p>Type a task above and press Enter. Everything saves automatically in this browser.</p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              commit((prev) => [...prev, ...exampleTasks(today)])
              notify('Added 5 example tasks', { undo: true })
            }}
          >
            Add example tasks to explore
          </button>
        </>
      )
    }
    const nextUp = tasks.filter((t) => !t.done && t.due && t.due > today).sort(compareOpen)[0]
    switch (view) {
      case 'today':
        return (
          <>
            <p className="empty-title">You’re clear for today.</p>
            {nextUp && (
              <p>
                Next up: “{nextUp.title}”, {relativeDate(nextUp.due, today)}. <Link to="/upcoming">See upcoming</Link>
              </p>
            )}
          </>
        )
      case 'upcoming':
        return <p>Nothing scheduled. Add a date by typing “tomorrow”, “fri” or “12/15” in a new task.</p>
      case 'all':
        return <p className="empty-title">No open tasks. Nice.</p>
      case 'waiting':
        return (
          <p>
            Nothing you’re waiting on. Add <code>@name</code> to a task (or fill in “Waiting on” when editing) to track work other people are handling,
            then send them a follow-up from here.
          </p>
        )
      case 'done':
        return <p>Completed tasks show up here. You can reopen them any time.</p>
      default:
        return null
    }
  }

  const currentNav = NAV.find((n) => n.view === view)
  const heading = query.trim() ? 'Search results' : currentNav?.label

  const listPage = (
    <>
      <QuickAdd ref={addRef} today={today} defaultDue={view === 'today' && !query.trim() ? today : null} onAdd={addTask} />
      <section className="page" aria-labelledby="page-title">
        <h1 id="page-title" className="page-title">
          {heading}
        </h1>
        {visibleSections.length ? (
          visibleSections.map((s) => (
            <section key={s.id} className={`section section-${s.kind || 'plain'}`} aria-labelledby={`h-${s.id}`}>
              <div className="section-head">
                <h2 id={`h-${s.id}`}>
                  {s.kind === 'person' ? `Waiting on ${s.title}` : s.title} <span className="count">{s.tasks.length}</span>
                </h2>
                {s.kind === 'person' && <FollowUpNote tasks={s.tasks} today={today} />}
                {renderSectionAction(s)}
              </div>
              <ul className="task-list">
                {s.tasks.map((t) => (
                  <TaskRow key={t.id} task={t} today={today} actions={actions} showDue={s.showDue !== false} />
                ))}
              </ul>
            </section>
          ))
        ) : (
          <div className="empty">{emptyState()}</div>
        )}
      </section>
    </>
  )

  return (
    <div className="app">
      <a href="#main" className="skip-link">
        Skip to tasks
      </a>
      <header className="topbar">
        <Link to="/" className="brand" onClick={() => setQuery('')}>
          <span className="brand-mark" aria-hidden="true">
            ✓
          </span>
          Tasks
        </Link>
        <div className="search">
          <label htmlFor="search" className="sr-only">
            Search all tasks
          </label>
          <input
            id="search"
            ref={searchRef}
            type="search"
            value={query}
            placeholder="Search tasks, people, #tags"
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
        </div>
        <div className="topbar-actions">
          <Link to="/backup" className={`icon-btn${view === 'backup' ? ' is-active' : ''}`} title="Backup & data (b)" aria-label="Backup and data">
            ⤓
          </Link>
          <button type="button" className="icon-btn" onClick={() => setHelpOpen(true)} title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">
            ?
          </button>
        </div>
      </header>

      <nav className="sidenav" aria-label="Lists">
        {NAV.map((n, i) => {
          const count = counts[n.view]
          return (
            <NavLink key={n.path} to={n.path} end onClick={() => setQuery('')} className="nav-link">
              <span className="nav-icon" aria-hidden="true">
                {n.icon}
              </span>
              <span className="nav-label">{n.label}</span>
              {count > 0 && (
                <span className={`nav-count${n.view === 'today' && counts.overdue ? ' is-danger' : ''}`}>
                  <span className="sr-only">, </span>
                  {count}
                </span>
              )}
              <kbd className="nav-kbd" aria-hidden="true">
                {i + 1}
              </kbd>
            </NavLink>
          )
        })}
      </nav>

      <main id="main" className="main">
        {(store.status === 'failed' || store.status === 'unavailable') && (
          <div className="banner banner-danger" role="alert">
            <span>
              <strong>Your changes aren’t being saved.</strong>{' '}
              {store.status === 'unavailable' ? 'This browser is blocking storage (private mode?).' : 'Browser storage is full or blocked.'}{' '}
              <Link to="/backup">Export a backup now</Link> so nothing is lost.
            </span>
          </div>
        )}
        {store.recovered && (
          <div className="banner banner-warn" role="alert">
            <span>Your saved tasks couldn’t be read, so we started fresh and set the old data aside instead of deleting it.</span>
            <span className="btn-row">
              <button type="button" className="btn btn-small" onClick={() => downloadFile('unreadable-tasks.txt', store.recovered.raw, 'text/plain')}>
                Download old data
              </button>
              <button type="button" className="btn btn-small" onClick={store.dismissRecovered}>
                Dismiss
              </button>
            </span>
          </div>
        )}
        {showNudge && view !== 'backup' && (
          <div className="banner">
            <span>
              You have {tasks.length} tasks and {meta.lastExport ? 'haven’t backed up in over a week' : 'no backup yet'}.{' '}
              <Link to="/backup">Download a backup</Link>
            </span>
            <button type="button" className="btn btn-small" onClick={dismissNudge}>
              Later
            </button>
          </div>
        )}

        <Routes>
          <Route path="/" element={listPage} />
          <Route path="/upcoming" element={listPage} />
          <Route path="/all" element={listPage} />
          <Route path="/waiting" element={listPage} />
          <Route path="/done" element={listPage} />
          <Route path="/backup" element={<BackupPage store={store} today={today} notify={notify} copy={actions.copy} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {editingTask && (
        <TaskEditor
          key={editingTask.id}
          task={editingTask}
          today={today}
          knownPeople={knownPeople}
          focusField={editing.field}
          onChange={(id, patch, opts) => commit((prev) => updateTask(prev, id, patch), opts)}
          onDelete={(id) => {
            actions.remove(id)
            closeEditor()
          }}
          onClose={closeEditor}
        />
      )}

      {helpOpen && (
        <Modal onClose={() => setHelpOpen(false)} labelledBy="help-title" className="help">
          <h2 id="help-title">Keyboard shortcuts</h2>
          <table className="shortcuts">
            <tbody>
              {SHORTCUTS.map(([k, v]) => (
                <tr key={k}>
                  <th scope="row">
                    <kbd>{k}</kbd>
                  </th>
                  <td>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3>Quick add</h3>
          <p className="muted">
            Type naturally: <code>Send deck to @Sam fri !high #work</code>, <code>Pay rent every month</code>, <code>Standup every weekday</code>,{' '}
            <code>Dentist 12/15</code>, <code>Call mom in 3 days</code>.
          </p>
          <form method="dialog">
            <button className="btn btn-primary">Got it</button>
          </form>
        </Modal>
      )}

      <Toast toast={toast} onUndo={doUndo} onDismiss={dismissToast} />
    </div>
  )
}
