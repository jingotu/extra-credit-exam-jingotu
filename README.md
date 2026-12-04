# Tasks — a task manager worth keeping

```bash
npm install
npm run dev      # or: npm run build && npm run preview
```

Runs entirely in the browser (React + React Router, no other packages, no backend).

## What it does, and why

**It never loses your work**
- Every change is written to `localStorage` the moment it happens, not on a timer, so closing the tab can't drop the last edit.
- Delete, complete, reschedule, bulk actions, import and "delete everything" can all be undone (toast button or ⌘Z / Ctrl+Z).
- Several open tabs stay in sync. An edit in one tab shows up in the others right away.
- Half-typed new tasks are kept as a draft if the tab closes.
- If saved data is ever unreadable, it is set aside under its own key and offered for download, never silently wiped.
- If storage is full or blocked (private mode), a red banner says so and points to export.
- **Backup & data** (`/backup`): download a JSON backup and restore or merge one. Importing never deletes; when an id exists on both sides, the newer copy wins. You get a gentle reminder if you've never backed up.

**Other people are part of the work**
- Any task can be "waiting on" someone (`@Dana` in quick add, or a name or email in the editor).
- The **Waiting on** list groups tasks by person, with *Copy follow-up* and *Email* buttons. They produce a ready-to-send plain-text check-in for people who never open this app.
- After you send a follow-up, the app remembers it. Each person shows "Last followed up 5 days ago" (highlighted once it's been a few days, or if you haven't followed up yet), and each task shows "asked today", so you know when it's time to chase again without nagging.
- Any task, or the whole open list, can be copied as plain text or emailed.

**Work repeats, slips and piles up**
- Repeating tasks: daily, weekdays, weekly, every 2 weeks, monthly (Jan 31 → Feb 28 → Mar 31) and yearly. Completing one logs it in Done and schedules the next occurrence. If it slipped, the next date lands in the future instead of creating a backlog of overdue repeats.
- **Today** shows overdue tasks first, with *Move all to today*. One-click reschedule: today, tomorrow, next Monday, in a month, or pick a date.
- Tasks that keep getting pushed back are flagged ("pushed back 3×").
- Lists: Today, Upcoming (grouped by day), All open, Waiting on, Done. Each has a URL, so reload and the back button work.
- Search covers titles, notes, people and `#tags`, across open and done tasks.
- The date rolls over at midnight, even in a tab left open overnight.

**Fast on the keyboard**
- Quick add understands `tomorrow`, `fri`, `next week`, `in 3 days`, `12/15`, `2027-01-10`, `every monday`, `every weekday`, `@person`, `!high`, `#tag`, and shows exactly what it understood before you press Enter.
- `n` new · `/` or ⌘K search · `j`/`k` move · `x` complete · `e`/Enter edit · `t`/`s`/`w` today, tomorrow or next week · `c` copy · Delete remove · `1`–`5` switch list · `?` all shortcuts.

**Comfortable on a phone**
- On a phone, the list switcher becomes a bottom tab bar and the editor becomes a bottom sheet.
- Tap targets are 40px+, inputs are 16px so iOS doesn't zoom in, and the layout respects safe areas.
- Follows the system light or dark theme. Works with screen readers and the keyboard alone (labels, focus management, native dialogs).

---

## Original assignment: INFO 153A/253A Extra Credit Exam
### A task manager worth keeping

**Date:** Friday, December 4, 2026 (Week 14 lab)
**Duration:** 50 minutes in class; Canvas submission by 11:30 PM
**Points:** 10 bonus points, all or nothing
**AI Tools:** ENCOURAGED. Use ChatGPT, Claude, Gemini, Copilot, anything.

---

Build a task manager that a busy person would actually keep using.

You have built one before in this course. This one has to be far better. We are not giving you a feature list. A basic add, complete and delete app will not pass, and neither will a merely good one.

Picture the person using it. They do not work alone: some of what they track belongs to other people, and some of those people will never open this app. Their work repeats, slips and piles up. They live on the keyboard some days and on their phone on others. They have lost work to a browser tab before and do not forgive it.

Think about what that person needs that they would never think to ask for. Decide what matters most, and build that well.

**Everything you ship must work.** A feature that is present and broken counts against you, so a short list done properly beats a long list done badly.

You pass if your app clears a quality bar we set before the exam. The bar is high on purpose: this is extra credit, and most submissions are not expected to clear it. We will publish the bar and the checklist behind it after grading.

## The only fixed rules

- React, in this starter (`npm install`, `npm run dev`). No backend: the app runs entirely in the browser.
- Use only the packages already in `package.json`.
- It must build with `npm run build` and open at `/`.
- Create your repo from this template, push your work, and submit the repo URL on bCourses by 11:30 PM. If the repo is private, add `kayashaolu` as a collaborator and make sure the invite is sent before you submit.
