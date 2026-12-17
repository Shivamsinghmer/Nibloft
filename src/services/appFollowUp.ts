import { permittedText } from './digest.ts'
import { blank, type AppKey, type Draft } from './connected.ts'
import { choiceIndex, spokenDay, spokenTime, spokenAddress } from './callQuestions.ts'
import { times } from './callActions.ts'
import { localTime } from './actions.ts'
import { chooseEntry, validId, type Entry } from './lookups.ts'
import { freshWork, type GoogleWork } from './googleWrites.ts'
import { driveLink } from './googleReads.ts'
import { selectSource, type Step } from './workflows.ts'
import { workspaceIntent } from './workspace.ts'
import type { Tool } from './chatTools'

type Intent =
  | { kind: 'sendDraft' }
  | {
      kind: 'edit'
      change: { text?: string; day?: string; clock?: string; completed?: boolean }
      minutes?: number
      shiftMinutes?: number
    }
  | { kind: 'prepare'; work: GoogleWork }
  | { kind: 'transfer'; target: Step; then?: Step }
export type Continuation = { rows: Entry[]; intent: Intent; expires: number }
const minute = 60000

function eventTime(raw: string, now: number) {
  const date =
    /^(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d\d-\d\d)\b/i.exec(raw)
  const day = date && spokenDay(date[1], now)
  if (date && !day) return
  const remaining = raw
    .slice(date?.[0].length ?? 0)
    .trim()
    .replace(/^at /i, '')
  const clock = remaining && spokenTime(times('at ' + remaining))
  if (remaining && !clock) return
  return { ...(day ? { day } : {}), ...(clock ? { clock } : {}) }
}

// Only the user's current words define an operation. Titles and bodies stay data.
function intentFor(q: string, row: Entry, now: number): Intent | undefined {
  const app = row.app
  if (row.savedMail)
    return /^(?:send (?:it|that draft|the draft|this draft)|send it now)$/i.test(q)
      ? { kind: 'sendDraft' }
      : undefined
  const slack =
    /^(?:send|share|post) (?:the link to )?it (?:to|in|on) slack(?: (?:in |to )?(#[\w-]+))?$/i.exec(q)
  if (slack && app !== 'slack') return { kind: 'transfer', target: { app: 'slack', channel: slack[1] } }
  const mail = /^(?:email|mail|send|draft an email with) (?:the link to )?it to (.+)$/i.exec(q)
  if (mail && app !== 'gmail') {
    const to = spokenAddress(mail[1])
    if (to) return { kind: 'transfer', target: { app: 'gmail', to, send: !/^draft/i.test(q) } }
    return
  }
  const convert =
    /^(?:(?:convert|turn|make) it into (?:a |an )?|(?:make|create|build) (?:a |an )?)(?:google )?(presentation|slides?|deck|doc(?:ument)?s?|sheets?|spreadsheet|task|calendar event)(?: (?:from|with|using|based on) it)?(?: (?:and |then |and then )(?:share|post|send) (?:it |the link )?(?:on|to|in) slack(?: (#[\w-]+))?)?$/i.exec(
      q,
    )
  if (convert && /\bit\b/i.test(q.split(/ (?:and|then) /i)[0])) {
    const type = convert[1].toLowerCase()
    const target: Step =
      type === 'task'
        ? { app: 'tasks' }
        : type === 'calendar event'
          ? { app: 'calendar' }
          : { app: 'drive', format: /sheet/.test(type) ? 'sheets' : /doc/.test(type) ? 'docs' : 'slides' }
    const then: Step | undefined = /\bslack\b/i.test(q) ? { app: 'slack', channel: convert[2] } : undefined
    if (then && target.app !== 'drive') return
    return { kind: 'transfer', target, then }
  }
  const schedule =
    /^(?:schedule it|(?:put|add) it (?:to|on|in) (?:my )?(?:google )?calendar)(?: (?:for |on )?(.+))?$/i.exec(
      q,
    )
  if (schedule && app !== 'calendar') {
    const time = eventTime(schedule[1] || '', now)
    if (time) return { kind: 'transfer', target: { app: 'calendar', ...time } }
  }
  if (app !== 'tasks' && /^(?:add|save|put) it (?:to|in|on) (?:my )?google tasks$/i.test(q))
    return { kind: 'transfer', target: { app: 'tasks' } }
  if (app === 'gmail') {
    if (/^(?:read|open|show) it$/i.test(q)) return { kind: 'prepare', work: freshWork('read') }
    const reply =
      /^(draft a reply|reply|respond|send a reply)(?: to it)?(?:(?:,? (?:saying|with|that)|:)\s+(.+))?$/i.exec(
        q,
      )
    if (reply)
      return {
        kind: 'prepare',
        work: { ...freshWork('reply'), body: reply[2] || '', send: !/^draft/i.test(q) },
      }
  }
  if (app === 'drive') {
    const share = /^share it(?: with (.+))?$/i.exec(q)
    if (share) {
      const to = share[1] ? spokenAddress(share[1]) : ''
      if (!share[1] || to) return { kind: 'prepare', work: { ...freshWork('share'), to } }
    }
    if (/^(?:read|open|show|edit|update) it$/i.test(q))
      return { kind: 'prepare', work: freshWork(/^(edit|update)/i.test(q) ? 'edit' : 'read') }
    if (
      row.format &&
      /^(?:edit|change|update|set) (?:its |the )?(?:cell |[a-h]\d|slide |paragraph )/i.test(q)
    ) {
      const work = workspaceIntent(
        'edit Google ' + row.format + ' ' + q.replace(/^\w+ (?:its |the )?/i, ''),
      )?.google
      if (work?.target && work.body) return { kind: 'prepare', work }
    }
    const append = /^append (.+) to it$/i.exec(q)
    if (append && row.format && row.format !== 'sheets')
      return {
        kind: 'prepare',
        work: { ...freshWork('edit'), target: '+', body: append[1], format: row.format },
      }
  }
  if (app === 'calendar' || app === 'tasks') {
    if (app === 'calendar') {
      const amount =
        /^(?:push|move|shift|reschedule) it (back |forward )?(?:by )?(.*?)(?: (later|earlier))?$/i.exec(q)
      if (amount) {
        const duration = /^in (\d{1,3}) (minutes?|hours?)$/i.exec(times('in ' + amount[2]))
        if (duration && Number(duration[1]) && (amount[1] || amount[3] || /\bby\b/i.test(q))) {
          const delta = +duration[1] * (/^h/i.test(duration[2]) ? 60 : 1)
          if (!amount[1] || !amount[3])
            return {
              kind: 'edit',
              change: {},
              shiftMinutes:
                amount[3]?.toLowerCase() === 'earlier' || amount[1]?.toLowerCase() === 'forward '
                  ? -delta
                  : delta,
            }
        }
      }
    }
    if (app === 'tasks' && /^(?:mark it (?:as )?(?:done|complete|completed)|complete it|reopen it)$/i.test(q))
      return { kind: 'edit', change: { completed: !/^reopen/i.test(q) } }
    const shift = /^(?:move|reschedule|change|make) it(?: to| for)? (.+)$/i.exec(q)
    if (shift) {
      const time = eventTime(shift[1], now)
      if (time && !(app === 'tasks' && time.clock)) return { kind: 'edit', change: time }
      if (
        app === 'calendar' &&
        /^(?:at )?(?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)$/i.test(shift[1])
      )
        return { kind: 'edit', change: { clock: '' } }
    }
    const duration = /^(?:make it|change its duration to) (\d{1,3}) (minutes?|hours?)(?: long)?$/i.exec(q)
    if (duration && app === 'calendar') {
      const minutes = +duration[1] * (/^h/i.test(duration[2]) ? 60 : 1)
      if (minutes > 0 && minutes <= 720) return { kind: 'edit', change: {}, minutes }
    }
  }
  const rename = /^(?:rename|edit|update|change) it (?:to say|to read|to|with) (.+)$/i.exec(q)
  if (rename && ['tasks', 'calendar', 'slack'].includes(app) && (app === 'slack' || /^rename/i.test(q)))
    return { kind: 'edit', change: { text: rename[1] } }
}

export function appFollowUp(raw: string, rows: Entry[], now: number): Continuation | undefined {
  if (
    !rows.length ||
    raw.length > 700 ||
    !permittedText(raw) ||
    rows.some(
      (r) => !r.accountId || r.app !== rows[0].app || r.accountId !== rows[0].accountId || !(r.expires > now),
    )
  )
    return
  let q = raw
    .trim()
    .replace(
      /^(?:(?:hey )?(?:inky|folio|zippy)[, ]+)?(?:(?:please|can you|could you|now|then|also|and)[, ]+)*/i,
      '',
    )
    .trim()
  // Never reinterpret an ordinal, an app name or a pronoun in dictated content.
  const literal =
    /^(?:reply|respond|send a reply|draft a reply)\b(?: to .+?)?(?:,? (?:saying|that|with)|:)\s+|^(?:edit|update|change|rename|set)\b.*? (?:to|with|=) /i.exec(
      q,
    )
  const body = literal ? q.slice(literal[0].length) : ''
  q = literal ? literal[0] : q.replace(/[.?!]$/, '')
  const ordinal =
    /\b(?:the )?(first|second|third|fourth|fifth|last|number \d{1,2}) (one|email|message|event|file|task|document|presentation|spreadsheet)\b/i.exec(
      q,
    )
  if (ordinal) {
    const index = ordinal[1].toLowerCase() === 'last' ? rows.length - 1 : choiceIndex(ordinal[1], rows.length)
    if (!rows[index]) return
    rows = [rows[index]]
    q = q.replace(ordinal[0], 'it')
  }
  const row = rows[0]
  const aliases: Record<AppKey, string> = {
    gmail: 'email|mail|message',
    slack: 'slack message|message|post',
    tasks: 'task',
    calendar: 'calendar event|event|meeting',
    drive:
      'file|link' +
      (row.format === 'slides'
        ? '|slides|presentation|deck'
        : row.format === 'docs'
          ? '|document|doc'
          : row.format === 'sheets'
            ? '|spreadsheet|sheet'
            : ''),
  }
  if (ordinal && !new RegExp('^(?:one|' + aliases[row.app] + ')$', 'i').test(ordinal[2])) return
  q = q
    .replace(new RegExp('\\b(?:that|this|the same|the) (?:' + aliases[row.app] + ')\\b(?! to it)', 'i'), 'it')
    .replace(/\b(?:that|this)(?= (?:to|into|on|with|for|saying|as|in)\b|$)/i, 'it')
  const intent = intentFor(q + body, row, now)
  if (!intent) return
  return { rows, intent, expires: Math.min(...rows.map((r) => r.expires)) }
}

export function needsRead(row: Entry, intent: Intent) {
  return (
    intent.kind === 'prepare' ||
    (intent.kind === 'transfer' &&
      ((row.app === 'gmail' && intent.target.app === 'drive') ||
        (row.app === 'drive' && intent.target.app === 'drive')))
  )
}

export function followDraft(plan: Continuation, row: Entry, now: number, prepared?: GoogleWork): Draft {
  if (!plan.rows.includes(row) || now >= plan.expires || !permittedText(row.text)) throw Error('stale')
  const { intent } = plan
  const source: Step = { app: row.app, format: row.format, read: true }
  const base: Draft = {
    ...blank(row.app),
    lookup: {},
    workflow: {
      guided: true,
      steps: [source],
      index: 0,
      expires: plan.expires,
      bindings: { [row.app]: row.accountId },
    },
  }
  if (intent.kind === 'sendDraft') {
    const work = row.savedMail
    if (
      !work?.savedDraft ||
      work.savedDraft.id !== row.id ||
      work.savedDraft.accountId !== row.accountId ||
      work.savedDraft.messageId !== row.version ||
      work.savedDraft.expires <= now
    )
      throw Error('stale')
    return {
      ...base,
      lookup: undefined,
      google: work,
      workflow: { ...base.workflow!, steps: [{ app: 'gmail', send: true }] },
    }
  }
  if (intent.kind === 'edit') {
    const d = chooseEntry({ ...base, lookup: { change: intent.change } }, row, row.accountId, now)
    if (intent.shiftMinutes) {
      const target = Date.parse(d.day + 'T' + d.clock) + intent.shiftMinutes * minute
      if (!Number.isFinite(target) || target <= now) throw Error('stale')
      const shifted = localTime(new Date(target))
      d.day = shifted.slice(0, 10)
      d.clock = shifted.slice(11, 16)
    }
    return {
      ...d,
      minutes: intent.minutes ?? d.minutes,
      workflow: { ...base.workflow!, steps: [{ app: row.app }] },
    }
  }
  if (intent.kind === 'prepare') {
    if (
      !prepared?.source ||
      prepared.kind !== intent.work.kind ||
      prepared.source.id !== row.id ||
      prepared.source.accountId !== row.accountId ||
      prepared.source.version !== row.version
    )
      throw Error('stale')
    return {
      ...base,
      lookup: undefined,
      google: prepared,
      workflow: { ...base.workflow!, steps: [{ ...source, read: prepared.kind === 'read' }] },
    }
  }
  const { target, then } = intent
  base.workflow!.steps.push(target)
  if (then) base.workflow!.steps.push(then)
  if (row.app === 'drive' && target.app !== 'drive') {
    const link = driveLink(row.id)
    const dest: Draft = {
      ...blank(target.app),
      lookup: undefined,
      text: target.app === 'slack' ? link : row.text,
      from: row.app,
      sourceId: row.accountId,
      channel: target.channel,
      day: target.day || '',
      clock: target.clock || '',
      workflow: { ...base.workflow!, index: 1, link },
    }
    if (target.app === 'gmail')
      dest.google = {
        ...freshWork('mail'),
        title: row.text,
        body: link,
        to: target.to || '',
        send: target.send,
      }
    return dest
  }
  const material =
    row.app === 'gmail' ? { ...row, body: target.app === 'drive' ? prepared?.body : row.text } : row
  if (
    row.app === 'gmail' &&
    target.app === 'drive' &&
    (prepared?.source?.id !== row.id ||
      prepared.source.accountId !== row.accountId ||
      prepared.kind !== 'read')
  )
    throw Error('stale')
  const draft = selectSource(base, material, row.accountId, now, prepared)
  draft.workflow!.expires = plan.expires
  return draft
}

// Keep provider data out of messages, persistent memory and model prompts.
export function appThread() {
  let rows: Entry[] = []
  let linkedFile: Entry | undefined
  let pending: { tool: Tool; plan: Continuation } | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  function clear() {
    clearTimeout(timer)
    rows = []
    linkedFile = undefined
    pending = undefined
  }
  function remember(items: Entry[], now = Date.now(), created?: Entry) {
    const file = created ?? (pending?.plan.rows.length === 1 ? pending.plan.rows[0] : undefined)
    clear()
    // Dropping one row could silently renumber the result the user chose.
    if (
      items.length > 50 ||
      items.some(
        (r) =>
          !r.accountId ||
          !(r.expires > now) ||
          !(r.app === 'slack' ? /^\d{10,12}\.\d{6}$/.test(r.id) : validId(r.id)),
      )
    )
      return
    rows = items.map(({ body, ...r }) => ({ ...r, expires: Math.min(r.expires, now + 5 * minute) }))
    // A link post and the file it points to are different objects. Retain
    // both only when the verified post is exactly the link we just used.
    if (
      file?.app === 'drive' &&
      file.expires > now &&
      /^[\w-]{1,200}$/.test(file.id) &&
      rows.length === 1 &&
      rows[0].app === 'slack' &&
      rows[0].text === driveLink(file.id)
    ) {
      linkedFile = { ...file, body: undefined }
      rows[0].expires = Math.min(rows[0].expires, file.expires)
    }
    if (rows.length) timer = setTimeout(clear, Math.min(...rows.map((r) => r.expires)) - now)
  }
  function ask(text: string, now = Date.now()): Tool | undefined {
    const file =
      linkedFile &&
      /\b(?:this|that|the|the same) (?:file|deck|presentation|slides|spreadsheet|sheet|doc|document)\b/i.test(
        text,
      )
    const plan = appFollowUp(text, file && linkedFile ? [linkedFile] : rows, now)
    if (!plan) {
      clear()
      return
    }
    const first = plan.rows[0]
    const target = plan.intent.kind === 'transfer' ? plan.intent.target : undefined
    const tool: Tool = {
      type: 'tool',
      key: 'connected',
      continuation: true,
      services: [first.format || first.app],
    }
    if (target) tool.services!.push(target.format || target.app)
    if (plan.intent.kind === 'transfer' && plan.intent.then) tool.services!.push(plan.intent.then.app)
    pending = { tool, plan }
    return tool
  }
  return {
    remember,
    ask,
    clear,
    get: (tool: Tool) =>
      pending?.tool === tool && pending.plan.expires > Date.now() ? pending.plan : undefined,
  }
}
