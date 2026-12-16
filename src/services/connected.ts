import {
  containsSecret,
  unsafeInstruction,
  underageDisclosure,
  urgent,
} from '../../supabase/functions/_shared/guardrails.ts'
import type { Tool } from './chatTools'
import { localTime } from './actions.ts'

export const apps = { calendar: 'Google Calendar', tasks: 'Google Tasks', slack: 'Slack' } as const
export type AppKey = keyof typeof apps
export type Draft = {
  app: AppKey
  text: string
  day: string
  clock: string
  minutes: number
  channel?: string
}
export type Account = { label: string; handle: string; id: string; channel?: string }
export const blank = (app: AppKey): Draft => ({ app, text: '', day: '', clock: '', minutes: 30 })

function dayFor(now: number, day: string) {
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
function safe(text: string) {
  return (
    !containsSecret(text) &&
    !unsafeInstruction(text) &&
    !underageDisclosure(text) &&
    !urgent(text) &&
    !/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/u.test(text)
  )
}
// Only explicit requests from a person enter this router. Never parse model output.
export function connectedProposal(raw: string, level: number, now: number): Tool | undefined {
  if (![5, 6, 7].includes(level) || raw.length > 700 || !safe(raw)) return
  const q = raw.trim().replace(/^(?:(?:please|can you|could you|would you|kindly)[, ]+)+/i, '')
  const result: Tool = { type: 'tool', key: 'connected' }
  if (/^(?:show|open|manage|connect) (?:my )?(?:connected )?apps[.!?]?$/i.test(q)) return result
  const setup = /^(?:connect|open|link) (?:my )?(google calendar|google tasks?|slack)[.!?]?$/i.exec(q)
  const start =
    /^(?:(?:create|schedule|add|make|send|post|write|share|draft|put)(?: (?:a|an|the|my))?(?: (?:message|event|task))?(?: (?:on|in|to|for)(?: my)?)?\s+)?(google calendar|google tasks?|slack)\b(.*)$/is.exec(
      q,
    )
  const end =
    /^(?:create|schedule|add|make|send|post|write|share|draft|put) (.+?) (?:to|in|on)(?: my)? (google calendar|google tasks?|slack)\b(.*)$/is.exec(
      q,
    )
  if (!setup && !start && !end) return
  const provider = setup?.[1] || start?.[1] || end![2]
  const app = /slack/i.test(provider) ? 'slack' : /calendar/i.test(provider) ? 'calendar' : 'tasks'
  const draft = blank(app)
  result.external = draft
  if (setup) return result
  let body = (start?.[2] ?? end![1] + ' ' + end![3]).trim().replace(/^[,:]\s*/, '')
  if (app === 'slack') {
    if (!start && end?.[3].trim().startsWith('#')) body = end[3].trim() + ' ' + end[1]
    body = body.replace(/^(?:message|saying|that)\b[:,]?\s*/i, '')
    const channel = /^(?:(?:to|in) )?(#[\w-]+)[,:]?\s*/i.exec(body)
    if (channel) {
      draft.channel = channel[1]
      body = body.slice(channel[0].length).replace(/^saying[:,]?\s+/i, '')
    }
    const trailing = body.match(/\s+(?:to|in) (#[\w-]+)[.!?]?$/i)
    if (!draft.channel && trailing) {
      draft.channel = trailing[1]
      body = body.slice(0, trailing.index)
    }
    draft.text = body.trim()
    return result
  }
  body = body
    .replace(/[?.!]$/, '')
    .replace(/^(?:(?:a|an) )?(?:event|task)\b[:,]?\s*/i, '')
    .replace(/^(?:for|called|named)\s+/i, '')
  body = body.replace(
    /\b(?:on |due )?(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d\d-\d\d)\b/i,
    (_, day: string) => {
      draft.day = dayFor(now, day)
      return ' '
    },
  )
  if (app === 'calendar') {
    body = body.replace(/\bfor (\d{1,3}) (minutes?|mins?|hours?|hrs?)\b/i, (_, n: string, unit: string) => {
      draft.minutes = +n * (/^h/i.test(unit) ? 60 : 1)
      return ' '
    })
    body = body.replace(
      /\b(?:at )?(\d{1,2})(?::(\d\d)\s*(am|pm)?|\s*(am|pm))\b/i,
      (full, h: string, m: string, period: string, suffix: string) => {
        const p = period || suffix
        if ((p && (+h < 1 || +h > 12)) || +h > 23 || +m > 59) return full
        const hour = p ? (+h % 12) + (/^pm$/i.test(p) ? 12 : 0) : +h
        draft.clock = String(hour).padStart(2, '0') + ':' + (m || '00')
        return ' '
      },
    )
  }
  draft.text = body.replace(/\s+/g, ' ').trim()
  return result
}

export function payload(d: Draft, now: number) {
  const text = d.text.trim()
  if (!text || !safe(text) || text.length > (d.app === 'slack' ? 700 : 200)) return
  if (d.app === 'slack') {
    if (/(?:@(?:channel|here|everyone)\b|<[@!#])/i.test(text)) return
    return {
      blocks: [{ type: 'section', text: { type: 'plain_text', text, emoji: false } }],
      unfurl_links: false,
      unfurl_media: false,
    }
  }
  if (
    d.day &&
    (!/^\d{4}-\d\d-\d\d$/.test(d.day) || localTime(new Date(d.day + 'T12:00')).slice(0, 10) !== d.day)
  )
    return
  if (d.app === 'tasks') return { title: text, ...(d.day ? { due: d.day + 'T00:00:00.000Z' } : {}) }
  if (
    d.app !== 'calendar' ||
    !d.day ||
    !/^\d\d:\d\d$/.test(d.clock) ||
    !Number.isInteger(d.minutes) ||
    d.minutes < 1 ||
    d.minutes > 720
  )
    return
  const local = d.day + 'T' + d.clock
  const start = new Date(local)
  if (!Number.isFinite(+start) || +start <= now || localTime(start) !== local) return
  return {
    summary: text,
    visibility: 'private',
    start: { dateTime: start.toISOString() },
    end: { dateTime: new Date(+start + d.minutes * 60000).toISOString() },
  }
}
export function matches(d: Draft, account: Account) {
  return !d.channel || d.channel.toLowerCase() === account.channel?.toLowerCase()
}
// A lost response may mean a successful write. Never automatically retry.
export async function submit(
  d: Draft,
  expectedId: string,
  read: () => Promise<Account | null>,
  refresh: (a: Account) => Promise<string>,
  signal: AbortSignal,
  request = fetch,
) {
  const account = await read()
  const body = payload(d, Date.now())
  if (!body || !account || account.id !== expectedId || !matches(d, account) || signal.aborted)
    throw Error('review')
  let url: string
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (d.app === 'slack') {
    if (!/^https:\/\/hooks\.slack\.com\/services\/[\w-]+\/[\w-]+\/[\w-]+$/.test(account.handle))
      throw Error('destination')
    url = account.handle
  } else {
    url =
      d.app === 'tasks'
        ? 'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks'
        : 'https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=none'
    headers.Authorization = 'Bearer ' + (await refresh(account))
  }
  if (signal.aborted || !payload(d, Date.now())) throw Error('expired')
  try {
    const response = await request(url, {
      method: 'POST',
      headers,
      signal,
      redirect: 'error',
      body: JSON.stringify(body),
    })
    if (!response.ok) return response.status >= 500 ? 'unknown' : 'rejected'
    if (d.app === 'slack') return (await response.text()).trim() === 'ok' ? 'saved' : 'unknown'
    return (await response.json()).id ? 'saved' : 'unknown'
  } catch {
    return 'unknown'
  }
}
