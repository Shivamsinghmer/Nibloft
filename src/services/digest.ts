import type { AppKey, Draft } from './connected'
import type { Entry } from './lookups'
import type { Routine, Sources } from './day'
import { searchApp, driveLink } from './googleReads.ts'
import { localTime } from './actions.ts'
import {
  containsSecret,
  unsafeInstruction,
  underageDisclosure,
  urgent,
} from '../../supabase/functions/_shared/guardrails.ts'

export const sources: AppKey[] = ['calendar', 'tasks', 'slack', 'gmail', 'drive']
export type Highlight = {
  ref?: Pick<Entry, 'id' | 'version' | 'format' | 'canReadNative' | 'canEditText'>
  text: string
  day: string
  clock?: string
}
export type Digest = {
  app: AppKey
  accountId: string
  day: string
  at: number
  count: number
  rows: Highlight[]
  busy?: number[][]
  full?: boolean
  failed?: boolean
}
export type Report = Partial<Record<AppKey, Digest>>
export const dateKey = (now: number) => localTime(new Date(now)).slice(0, 10)
export const scheduled = (routine: Routine | undefined, now: number) => {
  if (!routine?.sources) return
  const d = new Date(now)
  const minute = d.getHours() * 60 + d.getMinutes()
  // Give the scheduler one opportunity before each existing local alert.
  if (routine.afternoon && minute >= 885) return 885
  if (minute >= routine.minute - 15) return routine.minute - 15
}
export function needsCheck(r: Routine, now: number, previous?: Digest) {
  const window = scheduled(r, now)
  if (window === undefined) return false
  if (!previous || previous.day !== dateKey(now)) return true
  const at = new Date(previous.at)
  const priorMinute = at.getHours() * 60 + at.getMinutes()
  const clock = new Date(now)
  const minute = clock.getHours() * 60 + clock.getMinutes()
  // Retry once at the alert if the pre-check failed, then wait for manual refresh or the next window.
  return priorMinute < window || (!!previous.failed && priorMinute < window + 15 && minute >= window + 15)
}
export function sameSources(a: Sources = {}, b: Sources = {}) {
  return sources.every((k) => a[k] === b[k])
}
export function permittedText(text: string) {
  return (
    !!text.trim() &&
    !containsSecret(text) &&
    !unsafeInstruction(text) &&
    !underageDisclosure(text) &&
    !urgent(text) &&
    !/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/u.test(text)
  )
}
export function summarize(
  app: AppKey,
  accountId: string,
  items: Entry[],
  now: number,
  prepare = false,
): Digest {
  const day = dateKey(now)
  const data: Digest = { app, accountId, day, at: now, count: 0, rows: [] }
  const valid = items.filter((v) => v.app === app && v.accountId === accountId)
  let list = valid
  if (app === 'calendar') {
    data.busy = []
    data.full = valid.length >= 15
    list = valid.filter((v) => {
      if (!v.clock || !v.minutes) {
        data.busy!.push([0, 1440])
        return true
      }
      const start = Date.parse(v.day + 'T' + v.clock)
      const end = start + v.minutes * 60000
      if (end <= now) return false
      const minute = (stamp: number) => new Date(stamp).getHours() * 60 + new Date(stamp).getMinutes()
      data.busy!.push([dateKey(start) < day ? 0 : minute(start), dateKey(end) > day ? 1440 : minute(end)])
      return true
    })
  } else if (app === 'tasks') {
    list = valid.filter((v) => !v.completed).sort((a, b) => (a.day || '9999').localeCompare(b.day || '9999'))
  } else if (app === 'slack') {
    list = valid.filter((v) => +v.id * 1000 >= now - 86400000 && +v.id * 1000 <= now)
  }
  data.count = list.length
  data.rows = list
    .filter((v) => permittedText(v.text))
    .slice(0, 3)
    .map((v) => ({
      ...(prepare && v.text.length <= 240
        ? {
            ref: {
              id: v.id,
              version: v.version,
              format: v.format,
              canReadNative: v.canReadNative,
              canEditText: v.canEditText,
            },
          }
        : {}),
      text:
        prepare && v.text.length <= 240 ? v.text : v.text.length > 96 ? v.text.slice(0, 95) + '…' : v.text,
      day: v.day,
      clock: v.clock,
    }))
  return data
}
export function freeSlot(calendar: Digest | undefined, now: number, reminders: number[] = []) {
  if (
    !calendar?.busy ||
    calendar.failed ||
    calendar.day !== dateKey(now) ||
    calendar.full ||
    now - calendar.at > 60 * 60000
  )
    return
  const d = new Date(now)
  const earliest = Math.max(480, Math.ceil((d.getHours() * 60 + d.getMinutes() + 10) / 15) * 15)
  const occupied = [
    ...calendar.busy,
    ...reminders
      .filter((n) => dateKey(n) === dateKey(now))
      .map((stamp) => {
        const date = new Date(stamp),
          start = date.getHours() * 60 + date.getMinutes()
        return [start, start + 30]
      }),
  ]
  for (let at = earliest; at <= 20 * 60; at += 15) {
    if (!occupied.some(([start, end]) => at < end + 5 && at + 35 > start)) {
      d.setHours(Math.floor(at / 60), at % 60, 0, 0)
      return localTime(d).slice(11)
    }
  }
}
// A transfer is a new, editable draft. No provider IDs, instructions, or destinations
// can be taken from a fetched title or message.
export function transfer(source: AppKey, row: Highlight, target: AppKey, now: number, slot?: string): Draft {
  if (source === target || !permittedText(row.text)) throw Error('review')
  if (searchApp(target)) {
    return {
      app: target,
      from: source,
      text: '',
      lookup: { query: row.text.trim().slice(0, 160) },
      clock: '',
      day: '',
      minutes: 30,
    }
  }
  const link =
    source === 'drive' && target === 'slack' && 'id' in row && typeof row.id === 'string'
      ? ' ' + driveLink(row.id)
      : ''
  const today = dateKey(now)
  const day = target === 'slack' ? '' : target === 'tasks' && row.day >= today ? row.day : today
  return {
    app: target,
    from: source,
    text: row.text.trim().slice(0, target === 'slack' ? 700 - link.length : 200) + link,
    day,
    clock: target === 'calendar' ? slot || '' : '',
    minutes: 30,
  }
}
export function transferIntent(q: string): { source: AppKey; target: AppKey } | undefined {
  if (
    !/^(?:turn|put|add|create|make|copy|share|send|post|schedule|plan|block|move|convert|save|draft)\b/i.test(
      q,
    )
  )
    return
  // A payload like "Post to Slack: read my email" is already a direct post.
  if (
    /^(?:send|post|write|share) (?:to |on )?slack\b/i.test(q) &&
    !/^share (?:a |my )?slack message/i.test(q)
  )
    return
  const mentions = Array.from(
    q.matchAll(
      /\b(?:gmail|e-?mails?|(?:google )?drive|files?|documents?|slack|(?:google |my )?calendar|google tasks?|tasks?)\b/gi,
    ),
  )
  const map = (s: string): AppKey =>
    /gmail|mail/i.test(s)
      ? 'gmail'
      : /drive|file|document/i.test(s)
        ? 'drive'
        : /slack/i.test(s)
          ? 'slack'
          : /calendar/i.test(s)
            ? 'calendar'
            : 'tasks'
  const distinct = [...new Set(mentions.map((m) => map(m[0])))]
  if (distinct.length !== 2) return
  const [first, second] = distinct
  const split = mentions.find((m) => map(m[0]) === second)!
  const between = q.slice(mentions[0].index! + mentions[0][0].length, split.index)
  if (/\bfrom\b/i.test(between) && !searchApp(first)) return { source: second, target: first }
  if (searchApp(second)) return
  if (!/\b(?:into|to|on|in|as|onto|for)\b/i.test(between)) return
  if (
    first === 'tasks' &&
    !/google task/i.test(q) &&
    !/^(?:turn|convert|share|schedule|block|copy)\b/i.test(q)
  )
    return
  return { source: first, target: second }
}
