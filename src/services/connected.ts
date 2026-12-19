import {
  containsSecret,
  unsafeInstruction,
  underageDisclosure,
  urgent,
} from '../../supabase/functions/_shared/guardrails.ts'
import {
  dayFor,
  parseClock,
  validDay,
  lookupFor,
  entries,
  googleBase,
  validId,
  listURL,
  type Lookup,
  type Entry,
} from './lookups.ts'
import { googleRead, googleSearch, searchApp, sourceLookup } from './googleReads.ts'
import { alertProposal } from './importantMessages.ts'
import { routineProposal } from './scheduledPlans.ts'
import { workflowProposal, type Workflow } from './workflows.ts'
import { formats, workspaceIntent } from './workspace.ts'
import { googleIntent, type GoogleWork } from './googleWrites.ts'
import { transferIntent } from './digest.ts'
import type { Tool } from './chatTools'
import { checkCreated } from './checkResult.ts'
import { offerPlan } from './agentPlans.ts'
import { localTime } from './actions.ts'

export const apps = {
  calendar: 'Google Calendar',
  tasks: 'Google Tasks',
  slack: 'Slack',
  gmail: 'Gmail',
  drive: 'Google Drive',
} as const
export type AppKey = keyof typeof apps
export type Draft = {
  alert?: { key: string; expires: number; summary: string }
  workflow?: Workflow
  selections?: Entry[]
  google?: GoogleWork
  app: AppKey
  sourceId?: string
  from?: AppKey
  transferTo?: AppKey
  text: string
  day: string
  clock: string
  minutes: number
  lookup?: Lookup
  item?: Entry
  completed?: boolean
  channel?: string
}
export function proposalName(d: Draft) {
  return d.workflow
    ? d.workflow.steps.map((s) => (s.format ? formats[s.format].name : apps[s.app])).join(' → ')
    : connectedName(d)
}
export function connectedName(d: Draft) {
  const format = d.google?.format ?? d.lookup?.format
  return format ? formats[format].name : apps[d.app]
}
export type Account = { label: string; handle: string; id: string; channel?: string; twoWay?: boolean }
export const blank = (app: AppKey): Draft => ({
  app,
  text: '',
  day: '',
  clock: '',
  minutes: 30,
  ...(searchApp(app) ? { lookup: {} } : {}),
})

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
  const q = raw
    .trim()
    .replace(/^(?:(?:please|can you|could you|would you|kindly)[, ]+)+/i, '')
    .replace(/^look up (?=(?:my |the )?(?:google |gmail|drive|slack|emails?\b|files?\b))/i, 'find ')
    .replace(/^what (?:did i miss|is new) (?:on|in) slack( #[\w-]+)?[?.!]?$/i, 'show my Slack messages$1')
    .replace(/^(?:what(?:'s|’s| is) new in my inbox|any new emails?)[?.!]?$/i, 'show unread emails in Gmail')
    .replace(/^(?:मेरा |मेरे )?(?:गूगल |Google )?(?:कैलेंडर|calendar) दिखाओ[।!?]?$/i, 'show my calendar')
    .replace(/^(?:मेरे )?(?:जीमेल|gmail) (?:के )?(?:ईमेल|मेल) दिखाओ[।!?]?$/i, 'show my Gmail emails')
    .replace(/^(?:मेरे )?(?:स्लैक|slack) (?:के )?(?:मैसेज|संदेश) दिखाओ[।!?]?$/i, 'show my Slack messages')
    .replace(/^(?:मेरे )?(?:गूगल टास्क|google tasks) दिखाओ[।!?]?$/i, 'show my Google Tasks')
  const tool = offerPlan(q, directProposal(q, now))
  if (tool?.external?.lookup && /^(?:connect|link)\b/i.test(q)) tool.setupOnly = true
  return tool
}

function directProposal(q: string, now: number): Tool | undefined {
  const result: Tool = { type: 'tool', key: 'connected' }
  const alert = alertProposal(q)
  if (alert) return alert
  const scheduled = routineProposal(q, now)
  if (scheduled) return scheduled
  const workflow = workflowProposal(q, now)
  if (workflow) return { ...result, external: workflow }
  if (/^(?:show|open|manage|connect) (?:my )?(?:connected )?apps[.!?]?$/i.test(q)) return result
  if (
    /^(?:give|show|read|check|prepare|make|summarize|brief)\b.*\b(?:daily briefings?|morning briefings?|calendar.*tasks.*slack|(?:gmail|emails?|inbox|drive)(?:,? (?:and )?(?:my )?(?:google )?(?:tasks|calendar|slack|drive|gmail)\b)|connected apps briefing)\b/i.test(
      q,
    )
  )
    return { type: 'tool', key: 'brief' }
  if (
    /^(?:enable|schedule|set up|turn on|configure)\b.*\b(?:daily checks|daily briefings?|connected app briefings?|app checks)\b/i.test(
      q,
    )
  )
    return { type: 'tool', key: 'routine' }
  const google = workspaceIntent(q) ?? googleIntent(q)
  if (google) return { ...result, external: google }
  const chain = q.match(
    /^(.+?)\s+(?:and|then|and then)\s+((?:share|send|post|turn|convert|create|add|schedule|make|put|save|copy)\b.+)$/i,
  )
  if (chain) {
    const search = googleSearch(chain[1])
    const flow = search && transferIntent('turn ' + search.app + ' into ' + chain[2])
    if (search && flow && flow.source === search.app && !searchApp(flow.target)) {
      const channel = flow.target === 'slack' ? chain[2].match(/(?:^|\s)(#[\w-]+)/)?.[1] : undefined
      return { ...result, external: { ...search, transferTo: flow.target, ...(channel ? { channel } : {}) } }
    }
  }
  const flow = transferIntent(q)
  if (flow) {
    const channel = q.match(/(?:^|\s)(#[\w-]+)/)?.[1]
    return {
      ...result,
      external: {
        ...blank(flow.source),
        lookup: searchApp(flow.source) ? sourceLookup(q) : {},
        transferTo: flow.target,
        ...(channel ? { channel } : {}),
      },
    }
  }
  const search = googleSearch(q)
  if (search) return { ...result, external: search }
  const lookup = lookupFor(
    q
      .replace(/^what’s /i, "what's ")
      .replace(/^(?=(?:slack messages|google calendar events|google tasks list)\b)/i, 'show '),
    now,
  )
  if (lookup) return { ...result, external: lookup }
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
  if (app === 'tasks' && end && /^(?:a |the |my )?task$/i.test(end[1])) body = body.replace(/^to +/i, '')
  if (app === 'calendar') {
    body = body.replace(/\bfor (\d{1,3}) (minutes?|mins?|hours?|hrs?)\b/i, (_, n: string, unit: string) => {
      draft.minutes = +n * (/^h/i.test(unit) ? 60 : 1)
      return ' '
    })
    body = body.replace(
      /\b(?:at )?(\d{1,2})(?::(\d\d)\s*(am|pm)?|\s*(am|pm))\b/i,
      (full, h: string, m: string, period: string, suffix: string) => {
        const clock = parseClock(h, m, period || suffix)
        if (!clock) return full
        draft.clock = clock
        return ' '
      },
    )
  }
  draft.text = body.replace(/\s+/g, ' ').trim()
  return result
}

export function payload(d: Draft, now: number) {
  const item = d.item
  if (
    searchApp(d.app) ||
    d.lookup ||
    (item &&
      (!item.editable ||
        item.app !== d.app ||
        item.expires <= now ||
        !item.version ||
        !item.accountId ||
        (d.app !== 'slack' && !validId(item.id))))
  )
    return
  const text = d.text.trim()
  if (!text || !safe(text) || text.length > (d.app === 'slack' ? 700 : 200)) return
  if (d.app === 'slack') {
    if (item && text === item.text) return
    if (/(?:@(?:channel|here|everyone)\b|<[@!#])/i.test(text)) return
    return {
      blocks: [{ type: 'section', text: { type: 'plain_text', text, emoji: false } }],
      unfurl_links: false,
      unfurl_media: false,
    }
  }
  if (d.day && !validDay(d.day)) return
  if (d.app === 'tasks') {
    if (!item) return { title: text, ...(d.day ? { due: d.day + 'T00:00:00.000Z' } : {}) }
    const patch = {
      ...(text !== item.text ? { title: text } : {}),
      ...(d.day !== item.day ? { due: d.day ? d.day + 'T00:00:00.000Z' : null } : {}),
      ...(d.completed !== item.completed && typeof d.completed === 'boolean'
        ? d.completed
          ? { status: 'completed' }
          : { status: 'needsAction', completed: null }
        : {}),
    }
    return Object.keys(patch).length ? patch : undefined
  }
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
  if (item) {
    const changedTime = d.day !== item.day || d.clock !== item.clock || d.minutes !== item.minutes
    if (!changedTime && text === item.text) return
    return {
      ...(text !== item.text ? { summary: text } : {}),
      ...(changedTime
        ? {
            start: { dateTime: start.toISOString() },
            end: { dateTime: new Date(+start + d.minutes * 60000).toISOString() },
          }
        : {}),
    }
  }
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
type Bridge = (input: object, signal: AbortSignal) => Promise<{ items?: unknown; status?: string }>
type AccountReader = () => Promise<Account | null>
type Refresh = (account: Account) => Promise<string>
async function current(d: Draft, id: string, read: AccountReader, signal: AbortSignal) {
  const account = await read()
  if (!account || account.id !== id || !matches(d, account) || signal.aborted) throw Error('review')
  return account
}
function slackInput(account: Account) {
  if (!account.twoWay) throw Error('reconnect')
  return { app: 'slack', label: account.label, handle: account.handle }
}
export async function readApproved(
  d: Draft,
  id: string,
  read: AccountReader,
  refresh: Refresh,
  signal: AbortSignal,
  bridge: Bridge,
  request = fetch,
  onPartial?: () => void,
) {
  if (!d.lookup || d.item) throw Error('review')
  const account = await current(d, id, read, signal)
  if (searchApp(d.app)) {
    const access = await refresh(account)
    await current(d, id, read, signal)
    const rows = await googleRead(d.app, d.lookup, id, access, signal, request, onPartial)
    await current(d, id, read, signal)
    return rows
  }
  let items: unknown
  if (d.app === 'slack') {
    const result = await bridge({ ...slackInput(account), op: 'history' }, signal)
    if (result.status === 'membership') throw Error('membership')
    if (result.status === 'limited') throw Error('limited')
    if (result.status === 'rejected') throw Error('connection')
    items = result.items
  } else {
    const url = listURL(d.app, d.lookup, Date.now())
    const access = await refresh(account)
    if (signal.aborted) throw Error('cancelled')
    const response = await request(url, {
      signal,
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + access },
    })
    if (!response.ok) throw Error('connection')
    const data = await response.json()
    if (data.nextPageToken) onPartial?.()
    items = data.items ?? []
  }
  await current(d, id, read, signal)
  const results = entries(d.app, items, id, Date.now())
  if (Array.isArray(items) && results.length !== items.length) onPartial?.()
  return results
}

// A lost response may mean a successful write. Never automatically retry.
export async function submit(
  d: Draft,
  expectedId: string,
  read: AccountReader,
  refresh: Refresh,
  signal: AbortSignal,
  request = fetch,
  bridge?: Bridge,
  verify = false,
  capture?: (entry: Entry) => void,
) {
  if (searchApp(d.app)) throw Error('readonly')
  const account = await current(d, expectedId, read, signal)
  const body = payload(d, Date.now())
  if (!body || (d.item && d.item.accountId !== expectedId)) throw Error('review')
  const item = d.item
  let url: string
  let access = ''
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (d.app === 'slack') {
    if (account.twoWay) {
      if (!bridge) throw Error('connection')
      const command = {
        ...slackInput(account),
        op: item ? 'update' : 'post',
        ...(verify && !item ? { verify: true } : {}),
        ...(capture ? { reference: true } : {}),
        text: d.text.trim(),
        ...(item ? { ts: item.id, version: item.version } : {}),
      }
      try {
        const { status, items } = await bridge(command, signal)
        if (status === 'saved' && capture && Array.isArray(items) && items.length === 1) {
          const [row] = entries('slack', items, expectedId, Date.now())
          if (row?.editable && row.text === d.text.trim() && (!item || row.id === item.id)) capture(row)
        }
        if (status === 'stale' || status === 'membership' || status === 'rejected' || status === 'saved')
          return status
        return 'unknown'
      } catch {
        return 'unknown'
      }
    }
    if (item || !/^https:\/\/hooks\.slack\.com\/services\/[\w-]+\/[\w-]+\/[\w-]+$/.test(account.handle))
      throw Error('destination')
    url = account.handle
  } else {
    url = googleBase[d.app] + (item ? '/' + encodeURIComponent(item.id) : '')
    access = await refresh(account)
    headers.Authorization = 'Bearer ' + access
    if (item) {
      if (d.app === 'tasks') {
        const check = await request(url + '?fields=etag', {
          signal,
          redirect: 'error',
          headers: { Authorization: headers.Authorization },
        })
        if (!check.ok || (await check.json()).etag !== item.version) return 'stale'
      }
      headers['If-Match'] = item.version.startsWith('"') ? item.version : JSON.stringify(item.version)
    }
    if (d.app === 'calendar') url += '?sendUpdates=none'
  }
  await current(d, expectedId, read, signal)
  if (signal.aborted || JSON.stringify(body) !== JSON.stringify(payload(d, Date.now())))
    throw Error('expired')
  try {
    const response = await request(url, {
      method: item ? 'PATCH' : 'POST',
      headers,
      signal,
      redirect: 'error',
      body: JSON.stringify(body),
    })
    if (item && [404, 409, 410, 412].includes(response.status)) return 'stale'
    if (!response.ok) return response.status >= 500 ? 'unknown' : 'rejected'
    if (d.app === 'slack') return (await response.text()).trim() === 'ok' ? 'saved' : 'unknown'
    const result = await response.json()
    if (!result.id || (item && item.id !== result.id)) return 'unknown'
    const receive = (data: unknown) => {
      const [row] = entries(d.app, [data], expectedId, Date.now())
      if (row && row.id === result.id && row.text === d.text.trim()) capture?.(row)
    }
    if (verify && !item) {
      await current(d, expectedId, read, signal)
      if (!(await checkCreated(d, result.id, { access, request, signal }, receive))) return 'unknown'
    } else if (item && capture) receive(result)
    return 'saved'
  } catch {
    return 'unknown'
  }
}
