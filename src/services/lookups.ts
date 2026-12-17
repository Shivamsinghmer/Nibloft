import { containsSecret } from '../../supabase/functions/_shared/guardrails.ts'
import { localTime } from './actions.ts'
import type { AppKey, Draft } from './connected'

export type Lookup = {
  format?: import('./workspace').Format
  query?: string
  message?: Pick<Entry, 'id' | 'accountId' | 'expires' | 'app'>
  anchor?: number
  day?: string
  change?: { text?: string; day?: string; clock?: string; completed?: boolean }
}
export type Entry = {
  // Only populated from a verified draft in the active chat.
  savedMail?: import('./googleWrites').GoogleWork
  format?: import('./workspace').Format
  canReadNative?: boolean
  canEditText?: boolean
  canInvite?: boolean
  sender?: string
  body?: string
  kind?: string
  app: AppKey
  id: string
  version: string
  text: string
  day: string
  clock?: string
  minutes?: number
  completed?: boolean
  editable: boolean
  accountId: string
  expires: number
}
export function dayFor(now: number, day: string) {
  if (!day) return ''
  if (day.includes('-')) return day
  const d = new Date(now)
  const weekday = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(
    day.toLowerCase(),
  )
  d.setDate(
    d.getDate() + (weekday >= 0 ? (weekday - d.getDay() + 7) % 7 || 7 : /^tomorrow$/i.test(day) ? 1 : 0),
  )
  return localTime(d).slice(0, 10)
}
export function parseClock(h: string, m: string, p: string) {
  if ((p && (+h < 1 || +h > 12)) || +h > 23 || +m > 59) return ''
  const hour = p ? (+h % 12) + (/^pm$/i.test(p) ? 12 : 0) : +h
  return String(hour).padStart(2, '0') + ':' + (m || '00')
}

// Never infer a provider ID from text. An edit always starts with an approved lookup.
export function lookupFor(q: string, now: number): Draft | undefined {
  const intent =
    /^(read(?: out)?|show|view|check|list|find|search|fetch|get|what(?:'s| is| are| do i have)|do i have|when is|update|change|edit|rename|move|reschedule|complete|finish|mark|reopen|uncheck)\b/i
      .exec(q)?.[1]
      ?.toLowerCase()
  if (!intent) return
  const services = q.match(/\b(?:google tasks?|(?:google |my )calendar|slack)\b/gi)
  if (!services || services.length !== 1) return
  const app: AppKey = /slack/i.test(services[0])
    ? 'slack'
    : /calendar/i.test(services[0])
      ? 'calendar'
      : 'tasks'
  const editing = /^(?:update|change|edit|rename|move|reschedule|complete|finish|mark|reopen|uncheck)$/.test(
    intent,
  )
  const date = (editing ? q.split(/\s+to\s+/i).at(-1)! : q).match(
    /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d\d-\d\d)\b/i,
  )
  const day = date ? dayFor(now, date[1]) : ''
  const lookup: Lookup = {}
  if (app === 'calendar' && !editing && day) lookup.day = day
  const channel = app === 'slack' ? q.match(/(?:^|\s)(#[\w-]+)/)?.[1] : undefined
  if (editing) {
    const change: NonNullable<Lookup['change']> = {}
    const replacement = q
      .replace(/\s+(?:on|in) (?:my )?(?:slack|google calendar|google tasks?)\b[.!?]?$/i, '')
      .match(/\s+to(?: say| read)?[: ]+\s*(.+)$/i)?.[1]
      ?.trim()
    if (app === 'tasks') {
      if (/^(?:reopen|uncheck)$/.test(intent) || /\b(?:incomplete|not done|needs action)\b/i.test(q))
        change.completed = false
      else if (/^(?:complete|finish)$/.test(intent) || /\b(?:done|completed?)\b/i.test(q))
        change.completed = true
    }
    if (replacement && (intent === 'rename' || app === 'slack')) change.text = replacement
    else if (app !== 'slack') {
      if (day) change.day = day
      const time = q
        .split(/\s+to\s+/i)
        .at(-1)!
        .match(/\b(\d{1,2})(?::(\d\d)\s*(am|pm)?|\s*(am|pm))\b/i)
      if (time && app === 'calendar') {
        const value = parseClock(time[1], time[2], time[3] || time[4])
        if (value) change.clock = value
      }
      if (
        replacement &&
        !time &&
        !day &&
        change.completed === undefined &&
        /^(?:edit|update|change)$/.test(intent)
      )
        change.text = replacement
    }
    lookup.change = change
  }
  return { app, lookup, text: '', day: '', clock: '', minutes: 30, ...(channel ? { channel } : {}) }
}
export function chooseEntry(request: Draft, item: Entry, accountId: string, now: number): Draft {
  if (
    !request.lookup ||
    !item.editable ||
    request.app !== item.app ||
    item.accountId !== accountId ||
    item.expires <= now
  )
    throw Error('stale')
  const change = request.lookup.change
  return {
    app: item.app,
    channel: request.channel,
    item,
    text: change?.text ?? item.text,
    day: change?.day ?? item.day,
    clock: change?.clock ?? item.clock ?? '',
    minutes: item.minutes ?? 30,
    completed: change?.completed ?? item.completed,
  }
}

export const googleBase = {
  calendar: 'https://www.googleapis.com/calendar/v3/calendars/primary/events',
  tasks: 'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks',
}
export function validDay(day: string) {
  return /^\d{4}-\d\d-\d\d$/.test(day) && localTime(new Date(day + 'T12:00')).slice(0, 10) === day
}
export function eventWindow(day: string, now: number) {
  if (day && !validDay(day)) throw Error('day')
  const start = day ? new Date(day + 'T00:00') : new Date(now)
  const end = new Date(+start)
  end.setDate(end.getDate() + (day ? 1 : 7))
  return [start, end]
}
export function listURL(app: 'calendar' | 'tasks', lookup: Lookup, now: number) {
  if (app === 'tasks')
    return (
      googleBase.tasks +
      '?maxResults=50&showCompleted=true&showHidden=true&showDeleted=false&fields=items(id,etag,title,due,status,deleted)'
    )
  const [start, end] = eventWindow(lookup.day || '', lookup.anchor ?? now)
  return (
    googleBase.calendar +
    '?singleEvents=true&orderBy=startTime&maxResults=15&showDeleted=false&timeMin=' +
    encodeURIComponent(start.toISOString()) +
    '&timeMax=' +
    encodeURIComponent(end.toISOString()) +
    '&fields=nextPageToken,items(id,etag,status,summary,start,end,recurringEventId,eventType,organizer(self),attendees(self),attendeesOmitted,locked)'
  )
}
export function validId(id: string) {
  return typeof id === 'string' && /^[\w=-]{1,256}$/.test(id)
}
export function entries(app: AppKey, items: unknown, accountId: string, now: number): Entry[] {
  if (!Array.isArray(items)) throw Error('list')
  const rows: Entry[] = []
  for (const v of items.slice(0, app === 'tasks' ? 50 : 15)) {
    if (!v || typeof v !== 'object' || v.deleted || v.status === 'cancelled') continue
    const common = { app, accountId, expires: now + 5 * 60000 }
    if (app === 'slack') {
      if (
        typeof v.id !== 'string' ||
        !/^\d{10,12}\.\d{6}$/.test(v.id) ||
        typeof v.text !== 'string' ||
        typeof v.version !== 'string'
      )
        continue
      const sent = localTime(new Date(Number(v.id) * 1000))
      rows.push({
        ...common,
        id: v.id,
        text: v.text.slice(0, 1200),
        version: v.version,
        day: sent.slice(0, 10),
        clock: sent.slice(11),
        editable: v.editable === true && v.text.length <= 700,
      })
      continue
    }
    if (!validId(v.id)) continue
    const title = app === 'calendar' ? v.summary : v.title
    const text = typeof title === 'string' ? title : ''
    if (containsSecret(text)) continue
    const version = typeof v.etag === 'string' ? v.etag : ''
    const base = { ...common, id: v.id, version, text: text.slice(0, 500) }
    const editable = !!version && !/[\r\n]/.test(version) && text.length <= 200
    if (app === 'tasks') {
      rows.push({
        ...base,
        day: typeof v.due === 'string' ? v.due.slice(0, 10) : '',
        completed: v.status === 'completed',
        editable: editable && ['needsAction', 'completed'].includes(v.status),
      })
      continue
    }
    if (v.start?.date && validDay(v.start.date)) {
      rows.push({ ...base, day: v.start.date, editable: false })
      continue
    }
    const start = Date.parse(v.start?.dateTime)
    const minutes = (Date.parse(v.end?.dateTime) - start) / 60000
    if (!Number.isFinite(start) || !Number.isFinite(minutes)) continue
    const when = localTime(new Date(start))
    const personal =
      v.organizer?.self === true &&
      !v.attendeesOmitted &&
      !v.attendees?.some((a: { self?: boolean }) => !a.self)
    rows.push({
      ...base,
      day: when.slice(0, 10),
      clock: when.slice(11),
      minutes,
      editable:
        editable &&
        personal &&
        !v.locked &&
        !v.recurringEventId &&
        (!v.eventType || v.eventType === 'default') &&
        minutes > 0 &&
        minutes <= 720 &&
        Number.isInteger(minutes) &&
        start > now &&
        start % 60000 === 0,
    })
  }
  return rows
}
