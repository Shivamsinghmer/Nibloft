import type { Account, AppKey, Draft } from './connected'
import { permittedText, transfer } from './digest.ts'
import { driveLink, googleSearch } from './googleReads.ts'
import { freshWork, validRecipient, type GoogleWork } from './googleWrites.ts'
import { lookupFor, dayFor, parseClock, type Entry } from './lookups.ts'
import { workspaceIntent, type Format } from './workspace.ts'
import { times } from './spokenTimes.ts'

export type Step = {
  read?: boolean
  app: AppKey
  format?: Format
  channel?: string
  to?: string
  send?: boolean
  day?: string
  clock?: string
}
export type Workflow = {
  metadataOnly?: true
  guided?: boolean
  goal?: string
  occurrence?: string
  steps: Step[]
  index: number
  bindings: Partial<Record<AppKey, string>>
  expires?: number
  link?: string
}
const empty = (app: AppKey): Draft => ({ app, text: '', clock: '', day: '', minutes: 30 })
const channel = (q: string) => q.match(/(?:^|\s)(#[\w-]+)/)?.[1]
const native = (s: string): Format | undefined =>
  /\b(slides?|presentations?|deck)\b/i.test(s)
    ? 'slides'
    : /\b(sheets?|spreadsheets?)\b/i.test(s)
      ? 'sheets'
      : /\b(docs?|documents?)\b/i.test(s)
        ? 'docs'
        : undefined

// Only the user's own command defines the graph. No fetched text enters this parser.
function destination(q: string, now: number): Step | undefined {
  q = q.replace(/\s+(?:from|based on|using)\s+(?:it|that|this|the|my|these|those)\b.*$/i, '')
  if (/\bslack\b/i.test(q)) return { app: 'slack', channel: channel(q) }
  if (/\b(?:gmail|e-?mail)\b/i.test(q)) {
    const addresses = q.match(/[^\s,;]+@[^\s,;]+/g)
    const recipient = addresses?.length === 1 ? addresses[0].replace(/[.?!]$/, '') : ''
    return {
      app: 'gmail',
      to: validRecipient(recipient) ? recipient : '',
      send: /^(?:email|send|share)\b/i.test(q),
    }
  }
  if (/\b(?:calendar|event|tasks?)\b/i.test(q)) {
    const day = q.match(
      /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d\d-\d\d)\b/i,
    )?.[1]
    const time = times(q).match(/\bat\s+(\d{1,2})(?::(\d\d))?\s*(am|pm)?\b/i)
    return {
      app: /\b(?:calendar|event)\b/i.test(q) ? 'calendar' : 'tasks',
      day: day ? dayFor(now, day) : '',
      clock: time ? parseClock(time[1], time[2], time[3]) || '' : '',
    }
  }
  const format = native(q)
  if (format || /\b(?:drive|file)\b/i.test(q)) return { app: 'drive', format }
}
function sourceDraft(q: string, now: number): Draft | undefined {
  const term = q.replace(
    /^(?:read|find|search|open|show|check|get|take|use|turn|convert|summarize|summarise)\s+/i,
    '',
  )
  if (/\b(?:e-?mails?|gmail|inbox)\b/i.test(term)) return googleSearch('find ' + term)
  if (/\bslack\b/i.test(term)) return { ...empty('slack'), lookup: {}, channel: channel(term) }
  if (/\b(?:calendar|tasks?)\b/i.test(term)) {
    const app = /\bcalendar\b/i.test(term) ? 'calendar' : 'tasks'
    return { ...empty(app), lookup: lookupFor('read ' + term, now)?.lookup ?? {} }
  }
  if (native(term)) {
    const w = workspaceIntent('read ' + term)
    if (w?.lookup) return { ...empty('drive'), lookup: w.lookup }
  }
  return googleSearch('find ' + term)
}
export function workflowProposal(q: string, now: number, recurring = false): Draft | undefined {
  if (
    !/^(?:read|find|search|open|check|show|get|take|use|turn|convert|summari[sz]e|make|create|prepare|build|draft|write)\b/i.test(
      q,
    )
  )
    return
  const parts = q
    .trim()
    .replace(
      /(\b(?:e-?mails?|inbox|gmail|messages?|tasks?|calendar|events?|docs?|slides?|sheets?|files?|it))\s+(?=(?:create|make|build|prepare|share|send|post|draft|schedule|add)\b)/gi,
      '$1 then ',
    )
    .replace(/[.!?]+$/, '')
    .split(
      /(?:\s*[,;]\s*(?:(?:and )?then |and )?|[.!?]\s+(?:then )?|\s+(?:and then|then|and|after that)\s+)(?=(?:create|make|build|prepare|put|write|draft|turn|convert|add|schedule|save|share|send|post|email|copy|publish)\b)/i,
    )
  let first = parts.shift()!
  const forward = first.match(/^(?:turn|convert|summari[sz]e)\s+(.+?)\s+(?:into|as)\s+(.+)$/i)
  const reverse = first.match(
    /^(?:create|make|prepare|build|draft|write)\s+(.+?)\s+(?:from|based on|using)\s+(.+)$/i,
  )
  if (forward || reverse) {
    parts.unshift('create ' + (forward?.[2] ?? reverse![1]))
    first = 'read ' + (forward?.[1] ?? reverse![2])
  }
  if (!parts.length || parts.length > 4) return
  const create = /^(?:create|make|prepare|build|draft|write)\b/i.test(first)
  const start = create
    ? workspaceIntent(first.replace(/^(prepare|build)/i, 'create'))
    : sourceDraft(first, now)
  if (!start || (create && start.google?.kind !== 'create')) return
  const steps: Step[] = [
    { app: start.app, format: start.lookup?.format ?? start.google?.format, channel: start.channel },
  ]
  for (const phrase of parts) {
    const step = destination(phrase, now)
    if (!step) return
    steps.push(step)
  }
  // An explicit read followed by a task, event or Slack post needs both
  // steps. Keep short transfer commands on their metadata-only route.
  if (
    !recurring &&
    steps.length === 2 &&
    !steps.some((s) => s.format) &&
    !['drive', 'gmail'].includes(steps[1].app)
  ) {
    if (
      !/^(?:read|find|search|open|check|show|get)\b/i.test(q) ||
      !['calendar', 'tasks', 'slack'].includes(start.app) ||
      start.app === steps[1].app
    )
      return
  }
  return { ...start, workflow: { steps, index: 0, bindings: {} } }
}

type Material = { title: string; body: string; link?: string }
const clip = (text: string, n: number) => Array.from(text).slice(0, n).join('')
// Extractive drafts keep mail and file content on the phone. Never run source instructions.
function compose(format: Format | undefined, { title, body }: Material) {
  if (!format || format === 'docs') return clip(body, 7500)
  const sentences = body
    .replace(/\s+(?:On [^\n]{1,140} wrote:|[- ]{3,}Original Message[- ]{3,})[\s\S]*$/i, '')
    .replace(/([.!?。！？।])\s+/gu, '$1\n')
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (format === 'sheets')
    return [title, ...sentences.slice(0, 19)]
      .map((s, i) => (i ? String(i) : '#') + '\t' + clip(s.replace(/\t/g, ' '), 480))
      .join('\n')
  const chunks: string[] = []
  for (const line of sentences) {
    let text = line
    while (text && chunks.length < 8) {
      const cut =
        text.length <= 380
          ? text.length
          : text.lastIndexOf(' ', 380) > 180
            ? text.lastIndexOf(' ', 380)
            : clip(text, 380).length
      chunks.push(text.slice(0, cut).trim())
      text = text.slice(cut).trim()
    }
    if (chunks.length >= 8) break
  }
  return chunks
    .map((s, i) => {
      const heading = s.match(/^([^:]{2,70}):\s+(.+)/)
      if (i && heading) return heading[1] + '\n' + heading[2]
      const summary = clip(title, 92)
      return (i ? summary + ' · ' + (i + 1) : summary) + '\n' + s
    })
    .join('\n\n')
}
function advance(d: Draft, id: string, data: Material, now: number): Draft {
  const prior = d.workflow!
  const index = prior.index + 1
  const step = prior.steps[index]
  if (
    !step ||
    !id ||
    prior.steps[prior.index].app !== d.app ||
    (prior.bindings[d.app] && prior.bindings[d.app] !== id)
  )
    throw Error('stale')
  const workflow: Workflow = {
    ...prior,
    steps:
      d.lookup && prior.index === 0
        ? prior.steps.map((s, i) => (i === 0 ? { ...s, read: true } : s))
        : prior.steps,
    index,
    bindings: { ...prior.bindings, [d.app]: id },
    expires: Math.min(prior.expires ?? Infinity, now + 300000),
    link: data.link,
  }
  const next: Draft = { ...empty(step.app), workflow, from: d.app, sourceId: id }
  const title = clip(data.title.replace(/\s+/g, ' ').trim(), 200)
  if (step.app === 'drive')
    next.google = { ...freshWork('create'), format: step.format, title, body: compose(step.format, data) }
  else if (step.app === 'gmail')
    next.google = {
      ...freshWork('mail'),
      send: step.send,
      to: step.to || '',
      title,
      body: data.link || clip(data.body, 6000),
    }
  else if (step.app === 'slack') {
    next.channel = step.channel
    // Never forward a private message body or mailbox address to a channel by default.
    next.text = data.link || title
  } else {
    next.text = title
    next.day = step.day || ''
    next.clock = step.clock || ''
  }
  return next
}
export function selectSource(d: Draft, row: Entry, id: string, now: number, preview?: GoogleWork): Draft {
  if (
    !d.workflow ||
    d.workflow.index !== 0 ||
    d.app !== row.app ||
    !id ||
    row.accountId !== id ||
    !(row.expires > now)
  )
    throw Error('stale')
  if (d.workflow.metadataOnly) {
    const target = d.workflow.steps[1]
    if (!target || d.workflow.steps.length !== 2 || !['calendar', 'tasks', 'slack'].includes(target.app))
      throw Error('stale')
    const next = advance(d, id, { title: row.text, body: '' }, now)
    const meta = transfer(row.app, row, target.app, now)
    next.text = meta.text
    next.day ||= meta.day
    next.workflow!.expires = Math.min(row.expires, next.workflow!.expires!)
    return next
  }
  let body = row.text
  if (row.app === 'gmail') {
    if (!row.body) throw Error('unavailable')
    body = row.body
  } else if (row.app === 'drive') {
    if (
      preview?.kind !== 'read' ||
      preview.source?.id !== row.id ||
      preview.source.accountId !== id ||
      preview.source.version !== row.version
    )
      throw Error('stale')
    body =
      preview.preview?.blocks
        .filter((b) => b.text && !b.add)
        .map((b) => (preview.format === 'sheets' ? b.label + ' ' : '') + b.text)
        .join('\n') ??
      preview.file?.before ??
      ''
  } else body = [row.text, row.day, row.clock].filter(Boolean).join(' ')
  const title = row.text || clip(body, 90)
  if (!permittedText(title) || !permittedText(body.replace(/[\n\t]/g, ' '))) throw Error('unavailable')
  const next = advance(d, id, { title, body, link: row.app === 'drive' ? driveLink(row.id) : undefined }, now)
  next.workflow!.expires = Math.min(row.expires, now + 300000)
  return next
}
export function afterSave(d: Draft, id: string, now: number, fileId?: string): Draft | undefined {
  const plan = d.workflow
  if (!plan || plan.index + 1 >= plan.steps.length) return
  if (
    d.lookup ||
    d.google?.kind === 'read' ||
    (d.app === 'drive' && (!fileId || d.google?.kind !== 'create'))
  )
    throw Error('stale')
  const link = d.app === 'drive' ? driveLink(fileId!) : plan.link
  const title = d.google?.title ?? d.text
  const body = d.google?.body ?? d.text
  return advance(d, id, { title, body, link }, now)
}
export async function verifyFlow(d: Draft, read: (key: AppKey) => Promise<Account | null>, now: number) {
  const plan = d.workflow
  if (!plan) return
  const step = plan.steps[plan.index]
  if (
    plan.index > 0 &&
    (!plan.expires || !d.from || !d.sourceId || plan.bindings[d.from] !== d.sourceId || d.lookup)
  )
    throw Error('stale')
  if (
    !step ||
    step.app !== d.app ||
    (plan.goal &&
      ((step.read !== !!d.lookup && d.google?.kind !== 'read') ||
        (!step.read && d.google?.kind === 'mail' && !!step.send !== !!d.google.send))) ||
    step.channel !== d.channel ||
    step.format !== (d.google?.format ?? d.lookup?.format) ||
    (plan.expires !== undefined && now >= plan.expires)
  )
    throw Error('stale')
  for (const [key, id] of Object.entries(plan.bindings)) {
    if (!id || (await read(key as AppKey))?.id !== id) throw Error('stale')
  }
}
