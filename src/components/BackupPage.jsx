import { useRef, useState } from 'react'
import { formatTimestamp, todayKey } from '../lib/dates.js'
import { compareOpen, mergeTasks, normalizeList } from '../lib/tasks.js'
import { downloadFile, listText } from '../lib/share.js'
import { META_KEY, readJSON, writeJSON } from '../lib/useTaskStore.js'

export default function BackupPage({ store, today, notify, copy }) {
  const { tasks, commit, status, lastSavedAt } = store
  const fileRef = useRef(null)
  const [meta, setMeta] = useState(() => readJSON(META_KEY, {}))
  const open = tasks.filter((t) => !t.done)

  const exportJSON = () => {
    downloadFile(`tasks-backup-${todayKey()}.json`, JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), tasks }, null, 2))
    const next = { ...meta, lastExport: Date.now() }
    writeJSON(META_KEY, next)
    setMeta(next)
    notify(`Exported ${tasks.length} tasks`)
  }

  const importFile = async (file) => {
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      const list = Array.isArray(data) ? data : data?.tasks
      if (!Array.isArray(list)) throw new Error('no tasks')
      const incoming = normalizeList(list)
      if (!incoming.length) throw new Error('empty')
      let result
      commit((prev) => {
        result = mergeTasks(prev, incoming)
        return result.tasks
      })
      const skipped = incoming.length - result.added - result.updated
      notify(
        `Imported: ${result.added} new, ${result.updated} updated${skipped ? `, ${skipped} already up to date` : ''}`,
        { undo: result.added + result.updated > 0 },
      )
    } catch {
      notify('That file isn’t a task backup. Nothing was changed.', { tone: 'danger' })
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const eraseAll = () => {
    if (!tasks.length) return
    if (!window.confirm(`Delete all ${tasks.length} tasks from this browser? You can undo right after.`)) return
    commit([])
    notify('Deleted everything', { undo: true })
  }

  const statusText = {
    ok: 'Saving automatically in this browser.',
    failed: 'Saving is failing (storage may be full). Export a backup now.',
    unavailable: 'This browser is blocking storage (private mode?). Nothing will survive a reload — export a backup.',
  }[status]

  return (
    <section className="page" aria-labelledby="backup-title">
      <h1 id="backup-title">Backup &amp; data</h1>

      <div className={`card status-card status-${status}`}>
        <p>
          <strong>{statusText}</strong>
        </p>
        <p className="muted">
          {open.length} open · {tasks.length - open.length} done · last saved {formatTimestamp(lastSavedAt)} · open tabs stay in sync
        </p>
      </div>

      <div className="card">
        <h2>Export a backup</h2>
        <p className="muted">
          Your tasks live only in this browser. Clearing site data or switching devices loses them, so keep a copy. Last export:{' '}
          {formatTimestamp(meta.lastExport)}.
        </p>
        <button type="button" className="btn btn-primary" onClick={exportJSON} disabled={!tasks.length}>
          Download backup (.json)
        </button>
      </div>

      <div className="card">
        <h2>Restore or merge a backup</h2>
        <p className="muted">
          Importing never deletes anything: new tasks are added and tasks you already have keep whichever copy was edited last. You can undo it.
        </p>
        <label className="btn">
          Choose backup file…
          <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => importFile(e.target.files?.[0])} />
        </label>
      </div>

      <div className="card">
        <h2>Share as plain text</h2>
        <p className="muted">For people who don’t use this app: paste your open tasks into an email, chat or doc.</p>
        <button
          type="button"
          className="btn"
          disabled={!open.length}
          onClick={() => copy(listText(`Open tasks (${open.length})`, [...open].sort(compareOpen), today), `Copied ${open.length} tasks`)}
        >
          Copy all open tasks
        </button>
      </div>

      <div className="card danger-zone">
        <h2>Start over</h2>
        <button type="button" className="btn btn-danger" onClick={eraseAll} disabled={!tasks.length}>
          Delete all tasks…
        </button>
      </div>
    </section>
  )
}
