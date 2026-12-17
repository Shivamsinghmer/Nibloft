import { invalidTask } from '../../supabase/functions/_shared/guardrails.ts'
import type { Tool } from './chatTools'
import type { Task } from '../model'
export type Step = { title: string; due?: number; daily?: boolean }
export type Plan = {
  type: 'plan'
  id: string
  steps: Step[]
  voiceReminder?: boolean
  savedAt?: number
  status?: 'saved' | 'dismissed' | 'removed'
}
export type Action = Plan | Tool | { type: 'day' | 'game' | 'study' | 'moods' | 'memory' }
export const activityNames = {
  day: 'My day',
  game: 'Play a game',
  study: 'Study',
  moods: 'Pick a mood',
  memory: 'My memory book',
}
export function localTime(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    d.getFullYear() +
    '-' +
    pad(d.getMonth() + 1) +
    '-' +
    pad(d.getDate()) +
    'T' +
    pad(d.getHours()) +
    ':' +
    pad(d.getMinutes())
  )
}
export function nextClock(now: number, clock: string, tomorrow = false) {
  const match = /^(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?$/i.exec(clock.trim())
  if (!match) return
  const h = Number(match[1]),
    m = Number(match[2] || 0),
    period = match[3]?.toLowerCase()
  if (h > 23 || (period && (h < 1 || h > 12))) return
  const target = new Date(now)
  if (tomorrow) target.setDate(target.getDate() + 1)
  const hour = period ? (h % 12) + (period === 'pm' ? 12 : 0) : h
  target.setHours(hour, m, 0, 0)
  if (+target <= now) target.setDate(target.getDate() + 1)
  if (target.getHours() === hour && target.getMinutes() === m) return +target
}
function step(title: string, when: string, now: number): Step {
  if (!title || title.length > 110 || invalidTask(title)) throw Error('title')
  if (when === 'none') return { title }
  const daily = when.startsWith('daily ')
  const due = daily
    ? nextClock(now, when.slice(6))
    : /^in [1-9]\d{0,4}$/.test(when)
      ? now + Number(when.slice(3)) * 60000
      : Date.parse(when)
  if (
    !due ||
    due <= now ||
    due > now + 366 * 86400000 ||
    (!daily && !when.startsWith('in ') && localTime(new Date(due)) !== when)
  )
    throw Error('time')
  return { title, due, daily }
}
export function parseAction(input: unknown, now: number): Action | undefined {
  if (!input || typeof input !== 'object' || !('type' in input)) return
  const { type } = input
  if (type === 'day' || type === 'game' || type === 'study' || type === 'moods' || type === 'memory')
    return { type }
  if (
    type !== 'plan' ||
    !('steps' in input) ||
    !Array.isArray(input.steps) ||
    input.steps.length < 1 ||
    input.steps.length > 6
  )
    throw Error('action')
  const steps = input.steps.map((item) => {
    if (typeof item?.title !== 'string' || typeof item?.when !== 'string') throw Error('step')
    return step(item.title.trim(), item.when, now)
  })
  return { type, id: 'run-' + now, steps }
}
// Simple commands never leave the device, even with live chat connected.
export function localAction(text: string, now: number): Action | undefined {
  if (
    /^(?:what(?:'s| is) (?:on )?my (?:day|agenda|schedule|task list)(?: today)?|what(?:'s| is) next|show (?:me )?my (?:day|tasks|reminders)|my tasks|आज के काम)[?.!]*$/iu.test(
      text,
    )
  )
    return { type: 'day' }
  if (/^(?:let's )?(?:play a game|play with me|start a game)[.!]?$/i.test(text)) return { type: 'game' }
  if (/^(?:open (?:my )?memory book|show my notes)$/i.test(text)) return { type: 'memory' }
  const request = text.replace(/^(?:please |can you |could you )/i, '').replace(/[?.!]$/, '')
  const relative =
    /^(?:remind me (?:to )?(.+?) in|(?:set (?:a )?timer for|remind me in)) (\d{1,4}) (minutes?|mins?|hours?|hrs?)(?: to (.+))?$/i.exec(
      request,
    )
  const hindi = /^(\d{1,4}) (मिनट|घंटे?) बाद (.+?) (?:की )?याद दिला(?:ना|ओ)$/u.exec(request)
  const plan = (title: string, due?: number, daily = false): Plan => ({
    type: 'plan',
    id: 'run-' + now,
    steps: [{ title: title.trim(), due, daily }],
  })
  if (relative || hindi) {
    const minutes =
      Number(relative?.[2] ?? hindi?.[1]) * (/^h|घं/i.test(relative?.[3] ?? hindi?.[2] ?? '') ? 60 : 1)
    const title = relative?.[1] || relative?.[4] || hindi?.[3] || request
    if (minutes >= 1 && title.length <= 110) return plan(title, now + minutes * 60000)
  }
  const absolute =
    /^remind me (?:to )?(.+?) (?:(tomorrow|daily|every day) )?at (\d{1,2}(?::\d{2})?\s*(?:am|pm)?)(?: (tomorrow|daily|every day))?$/i.exec(
      request,
    )
  if (absolute) {
    const day = (absolute[2] || absolute[4] || '').toLowerCase()
    const due = nextClock(now, absolute[3], day === 'tomorrow')
    if (due && absolute[1].length <= 110)
      return plan(absolute[1], due, day === 'daily' || day === 'every day')
  }
  const add = /^(?:add (?:a )?task[: ]+(.+)|add (.+?) to (?:my day|my tasks))$/i.exec(request)
  if (add && (add[1] || add[2]).trim().length <= 110) return plan(add[1] || add[2])
}
export async function runPlan(
  plan: Plan,
  items: Step[],
  schedule: (step: Step, id: string) => Promise<string>,
  cancel: (id: string) => Promise<void>,
  save: (tasks: Task[]) => Promise<void>,
) {
  const tasks: Task[] = []
  if (!items.length || items.length > 6 || plan.status) throw Error('invalid')
  try {
    for (const [index, item] of items.entries()) {
      const name = item.title.trim()
      if (!name || name.length > 110 || invalidTask(name)) throw Error('title')
      if (item.due && item.due <= Date.now()) throw Error('expired')
      const task: Task = { id: plan.id + '-' + index, name, done: false, run: plan.id }
      if (item.due) {
        task.due = item.due
        task.daily = !!item.daily
        task.alarm = await schedule(item, task.id)
      }
      tasks.push(task)
    }
    await save(tasks)
  } catch (e) {
    await Promise.allSettled(tasks.map((task) => (task.alarm ? cancel(task.alarm) : Promise.resolve())))
    throw e
  }
}
