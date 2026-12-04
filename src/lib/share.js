import { relativeDate } from './dates.js'
import { PRIORITY_LABEL } from './tasks.js'
import { RECURRENCE_SHORT } from './recur.js'

// Plain-text formats for sharing with people who never open this app.

export function taskLine(t, today, { withAssignee = true } = {}) {
  const bits = []
  if (t.due) bits.push(`due ${relativeDate(t.due, today)}`)
  if (t.priority >= 2) bits.push(`${PRIORITY_LABEL[t.priority].toLowerCase()} priority`)
  if (withAssignee && t.assignee) bits.push(`with ${t.assignee}`)
  if (t.recurrence !== 'none') bits.push(`repeats ${RECURRENCE_SHORT[t.recurrence]}`)
  return `${t.done ? '[x]' : '[ ]'} ${t.title}${bits.length ? ` (${bits.join(', ')})` : ''}`
}

export function taskText(t, today) {
  const lines = [taskLine(t, today)]
  if (t.notes.trim()) lines.push('', t.notes.trim())
  return lines.join('\n')
}

export function followUpText(person, tasks, today) {
  const lines = tasks.map((t) => `- ${taskLine(t, today, { withAssignee: false }).slice(4)}`)
  return `Hi ${person},\n\nQuick check-in on ${tasks.length === 1 ? 'this item' : `these ${tasks.length} items`}:\n\n${lines.join('\n')}\n\nCould you let me know where ${tasks.length === 1 ? 'it stands' : 'they stand'}?\n\nThanks!`
}

export function listText(title, tasks, today) {
  return `${title}\n\n${tasks.map((t) => taskLine(t, today)).join('\n')}`
}

const looksLikeEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)

export function mailtoHref(to, subject, body) {
  const addr = to && looksLikeEmail(to) ? encodeURIComponent(to).replace('%40', '@') : ''
  return `mailto:${addr}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch {
    return false
  }
}

export function downloadFile(name, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
