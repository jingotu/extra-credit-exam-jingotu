import { addDays, addMonths, weekdayOf } from './dates.js'

export const RECURRENCE = {
  none: 'Does not repeat',
  daily: 'Every day',
  weekdays: 'Every weekday (Mon–Fri)',
  weekly: 'Every week',
  biweekly: 'Every 2 weeks',
  monthly: 'Every month',
  yearly: 'Every year',
}

export const RECURRENCE_SHORT = {
  daily: 'daily',
  weekdays: 'weekdays',
  weekly: 'weekly',
  biweekly: 'every 2 weeks',
  monthly: 'monthly',
  yearly: 'yearly',
}

function step(key, rule, anchorDay) {
  switch (rule) {
    case 'daily':
      return addDays(key, 1)
    case 'weekdays': {
      let next = addDays(key, 1)
      while (weekdayOf(next) === 0 || weekdayOf(next) === 6) next = addDays(next, 1)
      return next
    }
    case 'weekly':
      return addDays(key, 7)
    case 'biweekly':
      return addDays(key, 14)
    case 'monthly':
      return addMonths(key, 1, anchorDay)
    case 'yearly':
      return addMonths(key, 12, anchorDay)
    default:
      return null
  }
}

// Next due date after completing a repeating task. Keeps the schedule's rhythm
// (a Monday task stays on Mondays) but never lands in the past, so finishing a
// task that slipped a week doesn't leave a backlog of already-overdue repeats.
export function nextDue(task, today) {
  const start = task.due || today
  let next = step(start, task.recurrence, task.anchorDay)
  let guard = 0
  while (next && next <= today && guard < 5000) {
    next = step(next, task.recurrence, task.anchorDay)
    guard += 1
  }
  return next
}
