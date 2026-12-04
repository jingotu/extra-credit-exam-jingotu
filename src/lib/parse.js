import { addDays, addMonths, fromKey, isValidKey, nextMonday, onOrAfterWeekday, toKey } from './dates.js'

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const ABBR = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 }
const DAY_RE = DAYS.join('|')
const PRIORITY = { high: 3, h: 3, 1: 3, medium: 2, med: 2, m: 2, 2: 2, low: 1, l: 1, 3: 1 }
const EVERY = { day: 'daily', weekday: 'weekdays', week: 'weekly', month: 'monthly', year: 'yearly' }

// Turns "Send invoice fri @Dana !high every month #billing" into structured
// fields. Every recognised token is removed from the title; anything not
// recognised stays in the title untouched.
export function parseQuickAdd(raw, today) {
  let text = ` ${raw} `
  const out = { due: null, priority: 0, assignee: '', recurrence: 'none', tags: [] }

  // Replace each match with a space unless the handler returns false.
  const take = (re, handler) => {
    text = text.replace(re, (...args) => (handler(...args) === false ? args[0] : ' '))
  }
  const setDue = (key) => {
    if (out.due || !key) return false
    out.due = key
  }

  take(new RegExp(`\\severy\\s+(other\\s+week|day|weekday|week|month|year|${DAY_RE})(?=\\s)`, 'gi'), (_m, unit) => {
    if (out.recurrence !== 'none') return false
    const u = unit.toLowerCase().replace(/\s+/g, ' ')
    if (u === 'other week') out.recurrence = 'biweekly'
    else if (EVERY[u]) out.recurrence = EVERY[u]
    else {
      out.recurrence = 'weekly'
      out.due = onOrAfterWeekday(today, DAYS.indexOf(u))
    }
  })

  take(/\s!(high|medium|med|low|h|m|l|1|2|3)(?=\s)/gi, (_m, p) => {
    if (out.priority) return false
    out.priority = PRIORITY[p.toLowerCase()]
  })

  take(/\s@([^\s@]\S*)(?=\s)/g, (_m, name) => {
    if (out.assignee) return false
    const cleaned = name.replace(/[.,;:!?)]+$/, '')
    if (!cleaned) return false
    out.assignee = cleaned
  })

  take(/\s#([\p{L}\p{N}_-]+)(?=\s)/gu, (_m, tag) => {
    const t = tag.toLowerCase()
    if (!out.tags.includes(t)) out.tags.push(t)
  })

  const prep = '(?:(?:on|due|by)\\s+)?'
  take(new RegExp(`\\s${prep}(today|tonight)(?=\\s)`, 'gi'), () => setDue(today))
  take(new RegExp(`\\s${prep}(tomorrow|tmrw|tmr)(?=\\s)`, 'gi'), () => setDue(addDays(today, 1)))
  take(/\s(next\s+week)(?=\s)/gi, () => setDue(nextMonday(today)))
  take(/\s(next\s+month)(?=\s)/gi, () => setDue(addMonths(today, 1, 1)))
  take(/\sin\s+(\d{1,3})\s+(days?|weeks?|months?)(?=\s)/gi, (_m, n, unit) => {
    const num = Number(n)
    const u = unit.toLowerCase()
    if (u.startsWith('day')) return setDue(addDays(today, num))
    if (u.startsWith('week')) return setDue(addDays(today, num * 7))
    return setDue(addMonths(today, num))
  })
  take(new RegExp(`\\snext\\s+(${DAY_RE})(?=\\s)`, 'gi'), (_m, day) =>
    setDue(onOrAfterWeekday(nextMonday(today), DAYS.indexOf(day.toLowerCase()))),
  )
  take(new RegExp(`\\s${prep}(${DAY_RE})(?=\\s)`, 'gi'), (_m, day) =>
    setDue(onOrAfterWeekday(today, DAYS.indexOf(day.toLowerCase()))),
  )
  // "sat"/"sun" are ordinary English words, so those two need "on/due/by".
  take(/\s(?:(?:on|due|by)\s+(sun|sat)|(?:(?:on|due|by)\s+)?(mon|tues?|wed|thu|thurs?|fri))(?=\s)/gi, (_m, a, b) =>
    setDue(onOrAfterWeekday(today, ABBR[(a || b).toLowerCase()])),
  )
  take(/\s(?:(?:on|due|by)\s+)?(\d{4}-\d{2}-\d{2})(?=\s)/g, (_m, iso) => (isValidKey(iso) ? setDue(iso) : false))
  take(/\s(?:(?:on|due|by)\s+)?(\d{1,2})\/(\d{1,2})(?=\s)/g, (_m, mo, d) => {
    const year = fromKey(today).getFullYear()
    const candidate = toKey(new Date(year, Number(mo) - 1, Number(d)))
    const exact = `${year}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    if (candidate !== exact) return false
    return setDue(candidate < today ? toKey(new Date(year + 1, Number(mo) - 1, Number(d))) : candidate)
  })

  if (out.recurrence !== 'none' && !out.due) out.due = today
  return { ...out, title: text.replace(/\s+/g, ' ').trim() }
}
