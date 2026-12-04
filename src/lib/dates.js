// All dates are stored as local calendar keys ("YYYY-MM-DD") so a task due
// "Friday" stays due Friday regardless of time zone or daylight saving shifts.

const pad = (n) => String(n).padStart(2, '0')
const WD_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WD_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const todayKey = () => toKey(new Date())

export function isValidKey(key) {
  return typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && toKey(fromKey(key)) === key
}

export function addDays(key, n) {
  const d = fromKey(key)
  d.setDate(d.getDate() + n)
  return toKey(d)
}

// Adds months while keeping the intended day of month (Jan 31 -> Feb 28 -> Mar 31).
export function addMonths(key, n, anchorDay) {
  const d = fromKey(key)
  const day = anchorDay || d.getDate()
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1)
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  target.setDate(Math.min(day, last))
  return toKey(target)
}

export const diffDays = (a, b) => Math.round((fromKey(a) - fromKey(b)) / 86400000)
export const weekdayOf = (key) => fromKey(key).getDay()
export const dayOfMonth = (key) => fromKey(key).getDate()

// The next Monday strictly after `key`.
export function nextMonday(key) {
  const wd = weekdayOf(key)
  return addDays(key, wd === 0 ? 1 : 8 - wd)
}

// The first date on or after `key` that falls on weekday `target` (0 = Sunday).
export function onOrAfterWeekday(key, target) {
  return addDays(key, (target - weekdayOf(key) + 7) % 7)
}

export function formatDate(key, today) {
  const d = fromKey(key)
  const base = `${WD_SHORT[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`
  return today && d.getFullYear() === fromKey(today).getFullYear() ? base : `${base}, ${d.getFullYear()}`
}

// Human label for a due date relative to today.
export function relativeDate(key, today) {
  const diff = diffDays(key, today)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  if (diff < 0) return `${formatDate(key, today)} · ${-diff}d late`
  if (diff < 7) return WD_LONG[weekdayOf(key)]
  return formatDate(key, today)
}

export function formatTimestamp(ms) {
  if (!ms) return 'never'
  const d = new Date(ms)
  return `${formatDate(toKey(d), todayKey())} at ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
}
