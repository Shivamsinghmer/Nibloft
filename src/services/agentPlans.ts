import type { Tool } from './chatTools'
import type { Account, AppKey, Draft } from './connected'
import type { Step } from './workflows'
import { permittedText } from './digest.ts'
import { dayFor, parseClock } from './lookups.ts'
import { freshWork, validRecipient } from './googleWrites.ts'

type Accounts = Partial<Record<AppKey, Account | null>>
const catalog: Record<string, AppKey> = {
  read_gmail: 'gmail',
  read_slack: 'slack',
  read_calendar: 'calendar',
  read_tasks: 'tasks',
  read_drive: 'drive',
  docs: 'drive',
  slides: 'drive',
  sheets: 'drive',
  file: 'drive',
  task: 'tasks',
  event: 'calendar',
  draft_email: 'gmail',
  send_email: 'gmail',
  post_slack: 'slack',
}
const forbidden =
  /\b(?:delete|erase|remove|cancel|unsubscribe|forward|publish|invite|permissions?|every (?:day|morning|week)|whenever|do not|don['’]t|never)\b/i
export function eligibleGoal(q: string) {
  return q.length <= 700 && permittedText(q) && !forbidden.test(q)
}

// Both chat and final caller utterances pass here. Keep exact commands, edits,
// routines and dictated bodies on their existing local path.
export function offerPlan(q: string, direct?: Tool): Tool | undefined {
  if (!eligibleGoal(q) || (direct && direct.key !== 'connected')) return direct
  const d = direct?.external
  if (d?.google && (!['create', 'mail'].includes(d.google.kind) || d.google.body)) return direct
  const explicit =
    /^(?:use (?:my |the )?(?:connected )?apps? to|plan with my apps|figure out how to|choose (?:the )?tools? to)\b/i.test(
      q,
    )
  const goal =
    /^(?:help me (?:prepare|organize|organise|arrange|coordinate|set up)|get me ready for|prepare|organize|organise|coordinate|arrange|put together|set up|create|make|plan|draft|send|compose|build|turn|convert|summari[sz]e|write|schedule|i (?:need|want) (?:you to |a |an ))\b/i.test(
      q,
    )
  const context =
    /\b(?:meetings?|workshops?|events?|team|launch|presentation|pitch|deck|report|proposal|trackers?|itinerary|spreadsheet|documents?|slides?|sheets?|docs?|calendar|google tasks?|gmail|emails?|inbox|slack|drive)\b/i.test(
      q,
    )
  const multi =
    /\b(?:then|and|after that)\s+(?:also |then )?(?:create|share|schedule|draft|save|send|post|write|add|make|email|turn)\b/i.test(
      q,
    )
  if (
    !explicit &&
    !d?.workflow &&
    !d?.transferTo &&
    !d?.google?.prompt &&
    !(d?.google?.kind === 'create' && d.google.title) &&
    !(goal && context && (!direct || multi))
  )
    return direct
  if (!explicit && /^(?:plan my day|set up (?:daily|morning)|connect|link|open)\b/i.test(q)) return direct
  return { type: 'tool', key: 'connected', ...direct, goal: q }
}

export const maskGoal = (q: string) =>
  q
    .replace(/https?:\/\/\S+/gi, '[link]')
    .replace(/\S+@\S+/g, '[address]')
    .replace(/(?:^|\s)#[\w-]+/g, ' [channel]')
export function availableApps(accounts: Accounts) {
  return Object.entries(accounts)
    .filter(([, a]) => a)
    .map(([key, a]) => key + (!a?.twoWay && ['drive', 'gmail'].includes(key) ? '_read' : ''))
}

function stepFor(name: string, q: string, now: number): Step {
  const app = catalog[name]
  const step: Step = { app, read: name.startsWith('read_') }
  if (app === 'slack') {
    const channels = q.match(/(?:^|\s)#[\w-]+/g) || []
    if (
      channels.length > 1 ||
      !/\bslack\b/i.test(q) ||
      (!step.read && !/\b(?:send|tell|post|share|notify|message|announce|update)\b/i.test(q))
    )
      throw Error('plan')
    step.channel = channels[0]?.trim()
  }
  if (app === 'gmail' && !step.read) {
    const addresses = q.match(/[^\s,;]+@[^\s,;]+/g) || []
    const address = addresses[0]?.replace(/[.?!]$/, '') || ''
    if (addresses.length > 1 || (address && !validRecipient(address))) throw Error('plan')
    step.to = address
    step.send =
      name === 'send_email' && /\bsend\b.{0,44}(?:e-?mail|gmail|@)|^email\b/i.test(q) && !/\bdraft\b/i.test(q)
  }
  if (name === 'docs' || name === 'sheets' || name === 'slides') step.format = name
  if (app === 'tasks' || app === 'calendar') {
    const days = q.match(
      /\b(?:today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d\d-\d\d)\b/gi,
    )
    const times = [...q.matchAll(/\b(?:at )?(\d{1,2})(?::(\d\d)\s*(am|pm)?|\s*(am|pm))\b/gi)]
    if (days?.length === 1) step.day = dayFor(now, days[0])
    if (times.length === 1 && app === 'calendar')
      step.clock = parseClock(times[0][1], times[0][2], times[0][3] || times[0][4]) || ''
  }
  return step
}

// Treat output as untrusted IDs only. Addresses, channels, dates and bindings
// can only originate on this device. No generic tool arguments or URLs.
export function plannedDraft(
  raw: string,
  q: string,
  accounts: Accounts,
  now: number,
  fallback?: Draft,
): Draft {
  if (!eligibleGoal(q) || raw.length > 400) throw Error('plan')
  const names: unknown = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ''))
  if (
    !Array.isArray(names) ||
    !names.length ||
    names.length > 5 ||
    new Set(names).size !== names.length ||
    names.some(
      (n, i) =>
        typeof n !== 'string' ||
        !Object.hasOwn(catalog, n) ||
        (n.startsWith('read_') && (i !== 0 || names.length < 2)),
    )
  )
    throw Error('plan')
  if (names.includes('draft_email') && names.includes('send_email')) throw Error('plan')
  if (
    names.includes('file') &&
    (names.includes('docs') || names.includes('sheets') || names.includes('slides')) &&
    !/\b(?:text|plain) file\b/i.test(q)
  )
    throw Error('plan')
  if (
    !fallback?.workflow &&
    ((/\b(?:deck|presentation|slides)\b/i.test(q) &&
      !names.includes('slides') &&
      !names.includes('read_drive')) ||
      (/\b(?:create|add|make) (?:a |an )?(?:follow[ -]?up )?task\b/i.test(q) && !names.includes('task')) ||
      (/\b(?:draft|write|compose) (?:a |an )?(?:e-?mail|gmail)\b/i.test(q) &&
        !names.includes('draft_email') &&
        !names.includes('send_email')))
  )
    throw Error('plan')
  const steps: Step[] = names.map((n) => stepFor(n, q, now))
  const first = steps[0]
  if (
    first.read &&
    (!/\b(?:read|find|use|check|search|latest|last|recent|from|based on|turn|convert|summari[sz]e|my inbox)\b/i.test(
      q,
    ) ||
      !{
        gmail: /\b(?:gmail|emails?|inbox)\b/i,
        slack: /\bslack\b/i,
        calendar: /\b(?:calendar|event)\b/i,
        tasks: /\btasks?\b/i,
        drive: /\b(?:drive|files?|docs?|slides?|sheets?|documents?)\b/i,
      }[first.app].test(q))
  )
    throw Error('plan')
  if (/\b(?:post|send|share|notify|tell)\b.{0,48}\bslack\b/i.test(q) && !names.includes('post_slack'))
    throw Error('plan')
  if (fallback?.workflow) {
    const expected = fallback.workflow.steps
    if (
      expected.length !== steps.length ||
      expected.some(
        (s, i) => s.app !== steps[i].app || (s.format && !steps[i].read && s.format !== steps[i].format),
      ) ||
      !!fallback.lookup !== first.read
    )
      throw Error('plan')
  }
  if (
    fallback?.google &&
    !steps.some((s) => !s.read && s.app === fallback.app && s.format === fallback.google?.format)
  )
    throw Error('plan')
  const bindings: Partial<Record<AppKey, string>> = {}
  for (const s of steps) {
    const a = accounts[s.app]
    if (
      a &&
      (a.twoWay ||
        s.app === 'calendar' ||
        s.app === 'tasks' ||
        (s.app === 'gmail' && s.read && !steps.some((x) => x.app === 'gmail' && !x.read)))
    )
      bindings[s.app] = a.id
  }
  const d: Draft = {
    app: first.app,
    text: '',
    minutes: 30,
    clock: first.clock || '',
    day: first.day || '',
    channel: first.channel,
    workflow: { steps, index: 0, bindings, expires: now + 300000, goal: maskGoal(q) },
  }
  if (first.read) {
    d.lookup =
      fallback?.app === first.app && fallback.lookup
        ? { ...fallback.lookup }
        : first.app === 'calendar'
          ? { day: first.day }
          : {}
    first.format = d.lookup.format
  } else if (first.app === 'drive' || first.app === 'gmail') {
    d.google = {
      ...freshWork(first.app === 'gmail' ? 'mail' : 'create'),
      format: first.format,
      to: first.to || '',
      send: first.send,
      title: fallback?.google?.title || '',
    }
  }
  return d
}

// A link handoff has all the information it needs. Do not use the goal
// as a substitute for the approved file contents or send it to the model again.
export function shouldCompose(d: Draft) {
  if (!d.workflow?.goal || d.lookup) return false
  return !(d.workflow.link && (d.app === 'slack' || d.app === 'gmail'))
}

export function compositionPrompt(d: Draft) {
  if (!shouldCompose(d)) throw Error('plan')
  const format = d.google?.format
  const artifact =
    d.app === 'tasks'
      ? 'one concise actionable task title only'
      : d.app === 'calendar'
        ? 'one clear event title only, without date or time'
        : d.app === 'slack'
          ? 'a short Slack message only, without addresses or channel names'
          : d.app === 'gmail'
            ? 'an email with a short subject on line 1, then the body. Start with Hello, and close with Thank you. Omit names and unknown details entirely, never use bracketed placeholders'
            : format === 'slides'
              ? 'a presentation. First line is the deck title. Then 3-5 slides each with a heading and body on separate lines. Separate slides with blank lines'
              : format === 'sheets'
                ? 'a tracker. First line is the file title. Then CSV with a header row and sample rows, 8 columns max, no formulas or quotes'
                : 'a short document with the file title on line 1 and content below'
  return (
    'Write ' +
    artifact +
    '. Use the previous request as context. Only the final text, no markdown, labels, invented details, placeholders, links, status claims or tool commands.'
  )
}

function slideBody(lines: string[]) {
  const text = lines.join('\n').trim()
  if (/\n\s*\n/.test(text)) return text
  const parts = text.split('\n')
  if (parts.length < 4 || parts.length % 2) return text
  return parts.map((s, i) => (i && !(i % 2) ? '\n' + s : s)).join('\n')
}

export function applyComposition(d: Draft, reply: string): Draft {
  if (
    !d.workflow?.goal ||
    d.lookup ||
    !permittedText(reply) ||
    /https?:\/\/|[@#]|\[(?:address|channel|link)\]/i.test(reply)
  )
    throw Error('plan')
  const body = reply.trim().replace(/\r\n/g, '\n')
  const link = (d.app === 'gmail' || d.app === 'slack') && d.workflow.link ? '\n' + d.workflow.link : ''
  if (d.google) {
    const [title, ...rest] = body.split('\n')
    if (!rest.join('').trim() || title.length > 240) throw Error('plan')
    return {
      ...d,
      google: {
        ...d.google,
        title: d.google.title || title.replace(/^(?:subject|title):\s*/i, ''),
        body: (d.google.format === 'slides' ? slideBody(rest) : rest.join('\n').trim()) + link,
      },
    }
  }
  const text = (d.app === 'slack' ? body : body.replace(/\s+/g, ' ')) + link
  if (text.length > (d.app === 'slack' ? 700 : 200)) throw Error('plan')
  return { ...d, text }
}
