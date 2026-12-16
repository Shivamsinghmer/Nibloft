import type { Draft } from './connected'
import type { Tool } from './chatTools'
import { localTime } from './actions.ts'
import { permittedText } from './digest.ts'
import { dayFor, parseClock, validDay } from './lookups.ts'

export const channels = ['gmail', 'slack'] as const
export type Channel = (typeof channels)[number]
export type Target = 'tasks' | 'calendar'
export type Preference = Target | 'both'
export type AlertRequest = { channels: Channel[]; preferred: Preference; disable: boolean }
export type Incoming = { id: string; at: number; subject?: string; text: string; flagged?: boolean }
export type Suggestion = {
  key: string
  source: Channel
  at: number
  title: string
  summary: string
  day: string
  clock: string
}
export type Watch = {
  accountId: string
  since: number
  checked: number
  attempt: number
  failed?: boolean
  failureCode?: string
  lastSignal?: number
  limited?: boolean
  seen: string[]
  items: Suggestion[]
  notify?: boolean
}
export type Monitor = { rules: Partial<Record<Channel, Watch>>; preferred: Preference }
export const lifetime = 86400000
export const emptyWatch = (accountId: string, now: number): Watch => ({
  accountId,
  since: now,
  checked: 0,
  attempt: 0,
  items: [],
  seen: [],
})
export function alertProposal(q: string): Tool | undefined {
  if (
    /^(?:show|open|review|check)(?: my)? (?:important messages|message alerts|pending alerts)[.!?]?$/i.test(q)
  )
    return { type: 'tool', key: 'alerts' }
  if (
    !/^(?:whenever|every time|when|if|watch|notify|alert|monitor|set up|enable|disable|turn on|turn off|stop|summari[sz]e|create|make|add|on new)\b/i.test(
      q,
    )
  )
    return
  if (
    !/\b(?:whenever|every time|when(?:ever)? (?:i|an?|new|my|important|urgent)|if (?:i|an?|new|my|important|urgent)|important messages|triggers?|message alerts?|monitor|watch|alert me|notify me|on new)\b/i.test(
      q,
    )
  )
    return
  const selected = channels.filter((k) =>
    k === 'gmail' ? /\b(?:gmail|e-?mails?|inbox)\b/i.test(q) : /\bslack\b/i.test(q),
  )
  if (!selected.length && !/\b(?:important messages|message alerts)\b/i.test(q)) return
  const task = /\btasks?\b/i.test(q),
    event = /\b(?:events?|calendar)\b/i.test(q)
  return {
    type: 'tool',
    key: 'alerts',
    alertRequest: {
      channels: selected.length ? selected : [...channels],
      preferred: task === event ? 'both' : task ? 'tasks' : 'calendar',
      disable: /^(?:turn off|stop|disable)\b/i.test(q),
    },
  }
}
const priority =
  /\b(?:urgent(?:ly)?|important|asap|deadline|time[- ]sensitive|action (?:required|needed)|due (?:by|today|tomorrow)|please (?:submit|review|confirm)|high priority|urgent[e]?|dringend|urgente|importante|échéance|plazo|wichtig|urgensi|penting|pilne)\b|ज़रूरी|जरूरी|तत्काल|अंतिम तिथि|緊急|重要|紧急|마감|긴급|عاجل|срочно/iu
const action =
  /\b(?:please|need to|must|review|confirm|submit|reply|attend|meeting|send|join|due|by|tomorrow|today)\b/i
const clean = (text: string) => text.replace(/\s+/g, ' ').trim()
function short(text: string, max: number) {
  const visible = Array.from(text)
  return visible.length <= max ? text : visible.slice(0, max - 1).join('') + '…'
}
function timing(text: string, received: number) {
  const dates = Array.from(
    text.matchAll(
      /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2})\b/gi,
    ),
  )
  const times = Array.from(text.matchAll(/\b(\d{1,2})(?::(\d\d)\s*(am|pm)?|\s*(am|pm))\b/gi))
  const day = dates.length === 1 ? dayFor(received, dates[0][0]) : ''
  const time = times[0]
  const clock =
    day && times.length === 1 && !/\b(?:UTC|GMT|[EPCMI][SD]T|CET|BST)\b/i.test(text)
      ? parseClock(time[1], time[2], time[3] || time[4]) || ''
      : ''
  return validDay(day) ? { day, clock } : { day: '', clock: '' }
}
// Select action-bearing sentences locally. Fetched text never enters a command parser or the model.
export function summarizeMessage(source: Channel, msg: Incoming): Suggestion | undefined {
  if (!/^[a-zA-Z0-9_.-]{1,200}$/.test(msg.id) || !Number.isFinite(msg.at)) return
  const subject = clean((msg.subject || '').replace(/https?:\/\/\S+/gi, ' '))
  const raw = clean(msg.text)
  const text = clean(subject + ' ' + raw)
  if (
    !permittedText(clean((msg.subject || '') + ' ' + raw)) ||
    (!msg.flagged &&
      (!priority.test(text) || /\b(?:not (?:urgent|important)|no action (?:required|needed))\b/i.test(text)))
  )
    return
  const plain = raw
    .replace(/https?:\/\/\S+|<[@#!][^>]*>/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/gi, '"')
  const sentences = plain
    .replace(/([.?!。！？।])\s+/gu, '$1\n')
    .split('\n')
    .map(clean)
    .filter(Boolean)
  const chosen = sentences.filter((line) => action.test(line) || priority.test(line))
  const summary = short((chosen.length ? chosen : sentences).slice(0, 2).join(' ') || subject, 260)
  const title = short(subject || chosen.find((line) => action.test(line)) || sentences[0] || summary, 108)
  if (!title || !permittedText(summary) || !permittedText(title)) return
  return { source, key: source + '.' + msg.id, at: msg.at, title, summary, ...timing(text, msg.at) }
}
export function mergeMessages(
  source: Channel,
  watch: Watch,
  rows: Incoming[],
  now: number,
  limited = false,
): Watch {
  const seen = new Set(watch.seen)
  const items = watch.items.filter((item) => item.at <= now && now - item.at < lifetime)
  let added = false
  for (const row of rows) {
    if (
      row.at <= watch.since ||
      row.at < watch.checked - 120000 ||
      row.at > now ||
      now - row.at >= lifetime ||
      seen.has(row.id)
    )
      continue
    const next = summarizeMessage(source, row)
    if (!next) continue
    seen.add(row.id)
    if (!items.some((item) => item.key === next.key)) {
      items.push(next)
      added = true
    }
  }
  items.sort((a, b) => b.at - a.at)
  return {
    ...watch,
    seen: Array.from(seen).slice(-160),
    items: items.slice(0, 6),
    checked: now,
    attempt: now,
    limited: limited || items.length > 6,
    failed: false,
    failureCode: undefined,
    notify: added || watch.notify,
  }
}
export function messageDraft(item: Suggestion, target: Target, sourceId: string, now: number): Draft {
  if (!sourceId || item.at > now || now - item.at >= lifetime || !permittedText(item.title))
    throw Error('stale')
  const today = localTime(new Date(now)).slice(0, 10)
  const day = item.day >= today ? item.day : ''
  const clock = target === 'calendar' && day && Date.parse(day + 'T' + item.clock) > now ? item.clock : ''
  return {
    app: target,
    from: item.source,
    sourceId,
    text: item.title,
    day,
    clock,
    minutes: 30,
    alert: { key: item.key, expires: Math.min(now + 300000, item.at + lifetime), summary: item.summary },
  }
}

// Only fixed diagnostic categories can reach secure storage or the settings UI.
// Never retain response bodies, headers, URLs or provider error messages.
export function failureCode(error: unknown) {
  const value = error instanceof Error ? error.message : ''
  if (value === 'membership' || value === 'limited') return value
  return /^(list|preview)-(network|empty|html|json|[45]\d\d(?:-disabled|-scope|-limit)?)$/.test(value)
    ? value
    : value === 'connection' || value === 'access' || value === 'stale'
      ? 'account'
      : 'check'
}

// A fixed query and partial field mask avoid requesting bodies, MIME parts or attachments.
export async function importantMail(since: number, access: string, signal: AbortSignal, request = fetch) {
  if (!Number.isFinite(since) || !access || signal.aborted) throw Error('cancelled')
  const base = 'https://gmail.googleapis.com/gmail/v1/users/me/messages'
  const get = async (path: string) => {
    if (signal.aborted) throw Error('cancelled')
    const step = path.startsWith('?') ? 'list' : 'preview'
    const res = await request(base + path, {
      signal,
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + access, Accept: 'application/json' },
    }).catch(() => {
      throw Error(step + '-network')
    })
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      const reason = body?.error?.details?.[0]?.reason ?? body?.error?.errors?.[0]?.reason
      const detail = ['SERVICE_DISABLED', 'accessNotConfigured'].includes(reason)
        ? '-disabled'
        : ['ACCESS_TOKEN_SCOPE_INSUFFICIENT', 'insufficientPermissions'].includes(reason)
          ? '-scope'
          : ['RATE_LIMIT_EXCEEDED', 'rateLimitExceeded', 'userRateLimitExceeded'].includes(reason)
            ? '-limit'
            : ''
      throw Error(step + '-' + res.status + detail)
    }
    const text = (await res.text()).trim()
    if (!text) throw Error(step + '-empty')
    if (text.startsWith('<')) throw Error(step + '-html')
    try {
      const result = JSON.parse(text)
      if (!result || typeof result !== 'object' || Array.isArray(result) || result.error) throw Error()
      return result
    } catch {
      throw Error(step + '-json')
    }
  }
  const query =
    'in:inbox {is:important is:starred subject:urgent subject:deadline subject:"action required"} after:' +
    Math.floor(since / 1000)
  // Without a count, an empty inbox may have no selected fields in the response.
  const list = await get(
    '?alt=json&maxResults=10&fields=resultSizeEstimate,nextPageToken,messages(id)&q=' +
      encodeURIComponent(query),
  )
  const ids: { id: string }[] = list.messages ?? []
  const rows: Incoming[] = []
  for (const { id } of ids.slice(0, 10)) {
    if (!/^[\w-]{1,200}$/.test(id)) throw Error('message')
    const data = await get('/' + id + '?format=full&fields=id,internalDate,labelIds,snippet,payload(headers)')
    if (
      data.id !== id ||
      !data.labelIds?.includes('INBOX') ||
      data.labelIds.includes('DRAFT') ||
      data.labelIds.includes('SENT') ||
      Number(data.internalDate) <= since
    )
      continue
    const subject = data.payload?.headers?.find(
      (h: { name: string }) => h.name?.toLowerCase() === 'subject',
    )?.value
    rows.push({
      id,
      at: Number(data.internalDate),
      subject,
      text: data.snippet || '',
      flagged: data.labelIds.includes('IMPORTANT') || data.labelIds.includes('STARRED'),
    })
  }
  return { rows, limited: !!list.nextPageToken }
}
