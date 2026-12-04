import { useCallback, useEffect, useRef, useState } from 'react'
import { normalizeList } from './tasks.js'

export const STORAGE_KEY = 'taskmanager:data'
export const DRAFT_KEY = 'taskmanager:draft'
export const META_KEY = 'taskmanager:meta'

const serialize = (tasks) => JSON.stringify({ version: 1, tasks })

export function parseSaved(raw) {
  const data = JSON.parse(raw)
  const list = Array.isArray(data) ? data : data?.tasks
  if (!Array.isArray(list)) throw new Error('No task list found')
  return normalizeList(list)
}

// Cached so React StrictMode's double-invoked initializer reads storage once.
let initialCache = null
function readInitial() {
  if (!initialCache) initialCache = readFromStorage()
  return initialCache
}

function readFromStorage() {
  let raw
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    return { tasks: [], raw: null, status: 'unavailable', recovered: null }
  }
  if (raw == null) return { tasks: [], raw: null, status: 'ok', recovered: null }
  try {
    return { tasks: parseSaved(raw), raw, status: 'ok', recovered: null }
  } catch {
    // Never throw away data we can't read: park it under a separate key first.
    const backupKey = `${STORAGE_KEY}:unreadable:${Date.now()}`
    let fresh = null
    try {
      localStorage.setItem(backupKey, raw)
      // Only once the copy is safe, reset the main slot so the next load is clean.
      fresh = serialize([])
      localStorage.setItem(STORAGE_KEY, fresh)
    } catch {
      fresh = null // keep the original untouched; it's also offered for download
    }
    return { tasks: [], raw: fresh, status: 'ok', recovered: { key: backupKey, raw } }
  }
}

export function readJSON(key, fallback) {
  try {
    const v = localStorage.getItem(key)
    return v == null ? fallback : JSON.parse(v)
  } catch {
    return fallback
  }
}

export function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

// Owns the task list. Every change is written to localStorage synchronously
// (so closing the tab a millisecond later loses nothing), mirrored across tabs,
// and recorded on an undo stack.
export function useTaskStore() {
  const [initial] = useState(readInitial)
  const [tasks, setTasks] = useState(initial.tasks)
  const [status, setStatus] = useState(initial.status)
  const [recovered, setRecovered] = useState(initial.recovered)
  const [lastSavedAt, setLastSavedAt] = useState(null)
  const [syncCount, setSyncCount] = useState(0)
  const [canUndo, setCanUndo] = useState(false)
  const tasksRef = useRef(initial.tasks)
  const lastRawRef = useRef(initial.raw)
  const undoRef = useRef([])

  const persist = useCallback((next) => {
    const raw = serialize(next)
    if (raw === lastRawRef.current) return
    try {
      localStorage.setItem(STORAGE_KEY, raw)
      lastRawRef.current = raw
      setLastSavedAt(Date.now())
      setStatus('ok')
    } catch {
      setStatus((s) => (s === 'unavailable' ? s : 'failed'))
    }
  }, [])

  const commit = useCallback(
    (updater, { undoable = true } = {}) => {
      const prev = tasksRef.current
      const next = typeof updater === 'function' ? updater(prev) : updater
      if (next === prev) return false
      if (undoable) {
        undoRef.current.push(prev)
        if (undoRef.current.length > 100) undoRef.current.shift()
        setCanUndo(true)
      }
      tasksRef.current = next
      setTasks(next)
      persist(next)
      return true
    },
    [persist],
  )

  const undo = useCallback(() => {
    const prev = undoRef.current.pop()
    if (!prev) return false
    tasksRef.current = prev
    setTasks(prev)
    persist(prev)
    setCanUndo(undoRef.current.length > 0)
    return true
  }, [persist])

  // Another tab saved: adopt its copy. Our undo history no longer applies.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== STORAGE_KEY || e.newValue == null || e.newValue === lastRawRef.current) return
      let next
      try {
        next = parseSaved(e.newValue)
      } catch {
        return
      }
      lastRawRef.current = e.newValue
      tasksRef.current = next
      undoRef.current = []
      setCanUndo(false)
      setTasks(next)
      setSyncCount((n) => n + 1)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // If saving failed earlier (e.g. storage full), retry once storage frees up.
  useEffect(() => {
    if (status !== 'failed') return undefined
    const id = setInterval(() => persist(tasksRef.current), 5000)
    return () => clearInterval(id)
  }, [status, persist])

  return {
    tasks,
    commit,
    undo,
    canUndo,
    status,
    recovered,
    dismissRecovered: () => setRecovered(null),
    lastSavedAt,
    syncCount,
    getTasks: () => tasksRef.current,
  }
}
