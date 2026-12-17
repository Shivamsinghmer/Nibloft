import type { Task } from '../model'

export type Sources = Partial<Record<import('./connected').AppKey, string>>
export type Routine = {
  minute: number
  afternoon: boolean
  sources?: Sources
  automation?: import('./routineSpec').Automation
}
export type Slot = { task: Task; time: number; suggested: boolean }
export function atMinute(date: number, minute: number) {
  const d = new Date(date)
  d.setHours(0, minute, 0, 0)
  return +d
}
// A typed clock time means its next local occurrence. Reject nonexistent DST times.
export function nextClockTime(value: string, now: number) {
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(value.trim())
  if (!match || Number(match[1]) > 23) return
  const h = Number(match[1]),
    m = Number(match[2])
  const date = new Date(now)
  if (h * 60 + m <= date.getHours() * 60 + date.getMinutes()) date.setDate(date.getDate() + 1)
  date.setHours(h, m, 0, 0)
  if (date.getHours() === h && date.getMinutes() === m && +date > now) return +date
}

// Fixed reminders are anchors. Reserve one focus block and a 5 minute break
// around each one. Daily tasks recur at their local time, even across DST.
export function dayPlan(tasks: Task[], now: number, start: number, duration: number, skip: string[] = []) {
  const end = atMinute(now, 1440)
  const open = tasks.filter((t) => !t.done)
  const fixed: Slot[] = []
  const flexible: Task[] = []
  for (const task of open) {
    if (!task.due) {
      flexible.push(task)
      continue
    }
    const date = new Date(task.due)
    const time = task.daily ? atMinute(now, date.getHours() * 60 + date.getMinutes()) : task.due
    if (time < end) fixed.push({ task, time, suggested: false })
  }
  fixed.sort((a, b) => a.time - b.time)
  const gap = (duration + 5) * 60000
  let cursor = Math.max(atMinute(now, start), Math.ceil((now + 300000) / 300000) * 300000)
  const suggested: Slot[] = []
  for (const task of flexible) {
    if (skip.includes(task.id)) continue
    for (const slot of fixed) {
      if (slot.time >= cursor + gap) break
      cursor = Math.max(cursor, slot.time + gap)
    }
    if (cursor + duration * 60000 > atMinute(now, 21 * 60) || suggested.length >= 5) break
    suggested.push({ task, time: cursor, suggested: true })
    cursor += gap
  }
  const slots = [...fixed, ...suggested].sort((a, b) => a.time - b.time)
  const overdue = fixed.filter((s) => s.time < now)
  const remaining = flexible.length - suggested.length
  return {
    slots,
    overdue,
    suggested,
    remaining,
    total: fixed.length + flexible.length,
    first: slots[0]?.task ?? flexible[0],
    flexible,
  }
}
export function counts(tasks: Task[]) {
  const incomplete = tasks.filter((task) => !task.done)
  const due = incomplete.flatMap((t) => (t.due && !t.daily ? [t.due] : []))
  return { open: incomplete.length - due.length, due }
}
export function salutation(now: number, t: (s: string) => string) {
  const hour = new Date(now).getHours()
  return t(hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening')
}
export function message(
  who: number,
  lang: number,
  t: (s: string) => string,
  plan: ReturnType<typeof dayPlan>,
  now: number,
) {
  const greeting = salutation(now, t)
  if (!plan.first) return greeting + '! ' + t('Nothing planned yet') + '. ' + t('What would help?')
  const name = plan.first.name
  if (lang === 1) {
    const line = plan.total === 1 ? 'One thing on your list.' : plan.total + ' things on your list.'
    return (
      greeting +
      '! ' +
      line +
      ' ' +
      (plan.overdue.length
        ? 'A reminder has passed. Want to revisit “' + name + '”?'
        : [
            'First up, ' + name + '. Let’s get a quick win!',
            'Shall we start with “' + name + '”?',
            'One thing at a time. How about “' + name + '”?',
          ][who])
    )
  }
  return greeting + '! ' + t('My tasks') + ' · ' + plan.total + '. ' + t('Next') + ' · ' + name + '.'
}
export async function applySlots(
  slots: Slot[],
  schedule: (time: number, id: string) => Promise<string>,
  cancel: (id: string) => Promise<void>,
  commit: (updates: Task[]) => Promise<void>,
) {
  const updates: Task[] = []
  try {
    for (const { task, time, suggested } of slots) {
      if (
        !suggested ||
        task.done ||
        task.alarm ||
        task.due ||
        time <= Date.now() ||
        updates.some((t) => t.id === task.id)
      )
        throw Error('changed')
      const alarm = await schedule(time, task.id)
      updates.push({ ...task, due: time, alarm })
    }
    await commit(updates)
  } catch (e) {
    await Promise.allSettled(updates.map((t) => cancel(t.alarm!)))
    throw e
  }
}
