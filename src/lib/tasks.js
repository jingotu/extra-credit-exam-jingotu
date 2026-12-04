import { dayOfMonth, diffDays, isValidKey, relativeDate, toKey } from './dates.js'
import { RECURRENCE, nextDue } from './recur.js'

export const PRIORITY_LABEL = { 0: 'None', 1: 'Low', 2: 'Medium', 3: 'High' }

export function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

const anchorFor = (due, recurrence) =>
  due && (recurrence === 'monthly' || recurrence === 'yearly') ? dayOfMonth(due) : null

// Coerces anything (old saves, imported files, hand-edited JSON) into a valid
// task, or null if it can't be salvaged.
export function normalizeTask(t) {
  if (!t || typeof t !== 'object') return null
  const title = typeof t.title === 'string' ? t.title.replace(/\s+/g, ' ').trim() : ''
  if (!title) return null
  const now = Date.now()
  const due = isValidKey(t.due) ? t.due : null
  const recurrence = Object.hasOwn(RECURRENCE, t.recurrence) ? t.recurrence : 'none'
  const done = Boolean(t.done)
  return {
    id: typeof t.id === 'string' && t.id ? t.id : newId(),
    title: title.slice(0, 500),
    notes: typeof t.notes === 'string' ? t.notes.slice(0, 20000) : '',
    due,
    priority: [0, 1, 2, 3].includes(t.priority) ? t.priority : 0,
    assignee: typeof t.assignee === 'string' ? t.assignee.trim().slice(0, 120) : '',
    recurrence: recurrence !== 'none' && !due ? 'none' : recurrence,
    anchorDay: Number.isInteger(t.anchorDay) && t.anchorDay >= 1 && t.anchorDay <= 31 ? t.anchorDay : anchorFor(due, recurrence),
    tags: Array.isArray(t.tags)
      ? [...new Set(t.tags.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().toLowerCase()))].slice(0, 20)
      : [],
    done,
    doneAt: done ? (Number.isFinite(t.doneAt) ? t.doneAt : now) : null,
    snoozed: Number.isInteger(t.snoozed) && t.snoozed > 0 ? t.snoozed : 0,
    followedUpAt: Number.isFinite(t.followedUpAt) ? t.followedUpAt : null,
    createdAt: Number.isFinite(t.createdAt) ? t.createdAt : now,
    updatedAt: Number.isFinite(t.updatedAt) ? t.updatedAt : now,
  }
}

export function normalizeList(list) {
  const seen = new Set()
  const out = []
  for (const raw of list) {
    const t = normalizeTask(raw)
    if (!t) continue
    if (seen.has(t.id)) t.id = newId()
    seen.add(t.id)
    out.push(t)
  }
  return out
}

export function createTask(fields) {
  const now = Date.now()
  return normalizeTask({ ...fields, id: newId(), done: false, createdAt: now, updatedAt: now })
}

export function updateTask(tasks, id, patch) {
  return tasks.map((t) => {
    if (t.id !== id) return t
    const next = { ...t, ...patch, updatedAt: Date.now() }
    if ('due' in patch || 'recurrence' in patch) {
      if (next.recurrence !== 'none' && !next.due && !('due' in patch)) next.due = patch.today
      if (!next.due) next.recurrence = 'none'
      next.anchorDay = anchorFor(next.due, next.recurrence)
    }
    delete next.today
    return next
  })
}

// Completing a repeating task logs the finished occurrence in Done and rolls
// the task forward to its next date.
export function toggleComplete(tasks, id, today) {
  const t = tasks.find((x) => x.id === id)
  if (!t) return { tasks, message: null }
  const now = Date.now()
  if (t.done) {
    return {
      tasks: tasks.map((x) => (x.id === id ? { ...x, done: false, doneAt: null, updatedAt: now } : x)),
      message: `Reopened “${t.title}”`,
    }
  }
  if (t.recurrence !== 'none') {
    const next = nextDue(t, today)
    const record = { ...t, id: newId(), recurrence: 'none', anchorDay: null, done: true, doneAt: now, updatedAt: now }
    return {
      tasks: [...tasks.map((x) => (x.id === id ? { ...x, due: next, snoozed: 0, followedUpAt: null, updatedAt: now } : x)), record],
      message: `Done. Next “${t.title}”: ${relativeDate(next, today)}`,
    }
  }
  return {
    tasks: tasks.map((x) => (x.id === id ? { ...x, done: true, doneAt: now, updatedAt: now } : x)),
    message: `Completed “${t.title}”`,
  }
}

export function snoozeTask(tasks, id, due) {
  return tasks.map((t) =>
    t.id === id
      ? { ...t, due, snoozed: t.due && due > t.due ? t.snoozed + 1 : t.snoozed, anchorDay: anchorFor(due, t.recurrence), updatedAt: Date.now() }
      : t,
  )
}

// Records that you just chased someone about these tasks.
export function markFollowedUp(tasks, ids) {
  const set = new Set(ids)
  const now = Date.now()
  return tasks.map((t) => (set.has(t.id) ? { ...t, followedUpAt: now, updatedAt: now } : t))
}

// "today", "yesterday", "5 days ago" for a past timestamp.
export function agoLabel(ms, today) {
  const days = diffDays(today, toKey(new Date(ms)))
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  return `${days} days ago`
}

export const removeTask =(tasks, id) => tasks.filter((t) => t.id !== id)

export function duplicateTask(tasks, id) {
  const t = tasks.find((x) => x.id === id)
  if (!t) return tasks
  return [...tasks, createTask({ ...t, title: `${t.title} (copy)`, snoozed: 0, followedUpAt: null })]
}

// Merge imported tasks: unknown ids are added, known ids keep the newer copy.
export function mergeTasks(current, incoming) {
  const byId = new Map(current.map((t) => [t.id, t]))
  let added = 0
  let updated = 0
  for (const t of incoming) {
    const existing = byId.get(t.id)
    if (!existing) {
      byId.set(t.id, t)
      added += 1
    } else if (t.updatedAt > existing.updatedAt) {
      byId.set(t.id, t)
      updated += 1
    }
  }
  return { tasks: [...byId.values()], added, updated }
}

export function compareOpen(a, b) {
  if (a.due !== b.due) {
    if (!a.due) return 1
    if (!b.due) return -1
    return a.due < b.due ? -1 : 1
  }
  if (a.priority !== b.priority) return b.priority - a.priority
  return a.createdAt - b.createdAt
}

export function matchesQuery(t, query) {
  const hay = [t.title, t.notes, t.assignee, ...t.tags.map((x) => `#${x}`)].join(' ').toLowerCase()
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word))
}

export const people = (tasks) => {
  const map = new Map()
  for (const t of tasks) if (t.assignee && !map.has(t.assignee.toLowerCase())) map.set(t.assignee.toLowerCase(), t.assignee)
  return [...map.values()].sort((a, b) => a.localeCompare(b))
}

// Which list a task lives in, so we can tell the user where a new task went.
export function homeView(t, today) {
  if (t.done) return 'Done'
  if (t.due && t.due <= today) return 'Today'
  if (t.due) return 'Upcoming'
  return 'All open'
}
