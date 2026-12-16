import type { Task } from '../model'
import type { AppKey, Draft } from './connected'
import type { Tool } from './chatTools'
import type { Entry } from './lookups'
import type { Routine } from './day'
import { atMinute } from './day.ts'
import { sources, dateKey, freeSlot, scheduled, type Digest, type Report } from './digest.ts'
import { workflowProposal } from './workflows.ts'
import { service, type RouteKey, type Automation } from './routineSpec.ts'

const matchApp: Record<AppKey, RegExp> = {
  gmail: /\b(gmail|e-?mails?|inbox)\b/i,
  slack: /\bslack\b/i,
  calendar: /\b(calendar|meetings?|events?)\b/i,
  tasks: /\btasks?\b/i,
  drive: /\b(drive|docs?|sheets?|slides?|files?|presentations?)\b/i,
}
const times = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
]
export function routineProposal(input: string, now: number): Tool | undefined {
  if (
    !/\b(every morning|each morning|every day|each day)\b|^(?:(?:schedule|set up|automate)\s+)?daily\b|\bdaily(?: at [^,]+)?[.!?]?$/i.test(
      input,
    )
  )
    return
  if (/^(?:draft|create|make)\b.*\b(?:saying|with text|with content|with rows|with slides)\b/i.test(input))
    return
  if (
    !/^(?:every|each|daily|at|schedule|automate|set up|check|read|look|find|plan|turn|convert|create|make|prepare|draft|show|start)\b/i.test(
      input,
    )
  )
    return
  const time = input.match(
    /\bat\s+(\d{1,2}|four|five|six|seven|eight|nine|ten|eleven)(?::(\d{2})|\s+(thirty|fifteen|forty five))?\s*([ap]\.?m\.?)?\b/i,
  )
  const h = time ? Number(time[1]) || times.indexOf(time[1].toLowerCase()) : 0
  const m = time
    ? Number(
        time[2] ||
          ({ thirty: 30, fifteen: 15, 'forty five': 45 } as Record<string, number>)[time[3]?.toLowerCase()] ||
          0,
      )
    : 0
  const minute =
    h >= 4 && h < 12 && m < 60 && !time?.[4]?.toLowerCase().startsWith('p') ? h * 60 + m : undefined
  const q = input
    .replace(/^(?:set up|automate|schedule)\s+/i, '')
    .replace(/\b(every morning|each morning|daily|every day|each day)\b/i, ' ')
    .replace(time?.[0] || '\0', ' ')
    .replace(/^\s*[:,;-]?\s*/, '')
    .trim()
  const apps = sources.filter((k) => matchApp[k].test(q))
  const planning =
    /\b(?:plan|organize|organise|schedule|prepare)\s+(?:my |the |our |a )?(?:day|agenda|daily plan)|\bday plan\b/i.test(
      q,
    )
  if (!apps.length && !planning) return
  const automation: Automation = {}
  if (planning) automation.plan = true
  const flow = workflowProposal(q, now, true)
  if (flow?.lookup && flow.workflow) {
    const steps = flow.workflow.steps
    automation.route = steps.map((s) => s.format || s.app)
    const channels = [...new Set(steps.map((s) => s.channel).filter(Boolean))]
    if (channels.length > 1) return { type: 'tool', key: 'routine' }
    if (channels[0]) automation.channel = channels[0]
    // Access to a destination is never implied by recurring source consent.
    apps.splice(0, apps.length, flow.app)
  }
  return { type: 'tool', key: 'routine', minute, schedule: { apps, automation } }
}

export type Block = { app: AppKey; due?: number }
export const planRun = (day: string) => 'run-' + day.replace(/-/g, '')
export type Prepared = {
  occurrence?: string
  outcome?: 'saved' | 'unknown'
  day: string
  at: number
  blocks: Block[]
  waiting?: AppKey
}
export type DailyReport = Report & { prepared?: Prepared }
export const fresh = (data: Digest | undefined, id: string | undefined, now: number) =>
  !!data &&
  !!id &&
  data.accountId === id &&
  !data.failed &&
  data.day === dateKey(now) &&
  now >= data.at &&
  now - data.at < 3600000

// Blocks refer to app categories. Content stays in the individual protected summaries.
export function prepareDay(r: Routine, report: Report, tasks: Task[], now: number): Prepared | undefined {
  const window = scheduled(r, now)
  if (!r.automation || window === undefined || !r.sources) return
  const available = (app: AppKey) =>
    fresh(report[app], r.sources?.[app], now) &&
    report[app]?.app === app &&
    report[app]!.at >= atMinute(now, window)
  const prepared: Prepared = { day: dateKey(now), at: now, blocks: [] }
  const route = r.automation.route
  if (route) {
    const first = service(route[0])
    if (available(first) && report[first]?.rows.length) {
      prepared.waiting = first
      prepared.occurrence = prepared.day + '-' + window
    }
  }
  if (!r.automation.plan || tasks.some((t) => t.run === planRun(prepared.day))) return prepared
  const occupied = tasks
    .filter((t) => !t.done && t.due)
    .map((task) => {
      const when = new Date(task.due!)
      return task.daily ? atMinute(now, when.getHours() * 60 + when.getMinutes()) : +when
    })
  const calendar = available('calendar') ? report.calendar : undefined
  const start = Math.max(now, atMinute(now, window + 15))
  for (const app of ['tasks', 'gmail', 'slack', 'drive'] as const) {
    if (!available(app) || !report[app]?.rows.length) continue
    const clock = freeSlot(calendar, start, occupied)
    const due = clock ? Date.parse(prepared.day + 'T' + clock) : undefined
    if (due) occupied.push(due)
    prepared.blocks.push({ app, due })
  }
  return prepared
}

export function stepFor(key: RouteKey, channel?: string) {
  const app = service(key)
  return {
    app,
    ...(key !== app ? { format: key as import('./workspace').Format } : {}),
    ...(app === 'slack' && channel ? { channel } : {}),
  }
}

// A tap starts a short-lived interactive session with the same source account.
// All content reads, file creation and outbound operations still require foreground review.
export function scheduledDraft(r: Routine, report: DailyReport, now: number): Draft | undefined {
  const route = r.automation?.route,
    first = report.prepared?.waiting
  if (
    !route ||
    !first ||
    first !== service(route[0]) ||
    report.prepared?.day !== dateKey(now) ||
    report.prepared.outcome ||
    report.prepared.occurrence !== dateKey(now) + '-' + scheduled(r, now)
  )
    return
  const id = r.sources?.[first],
    digest = report[first]
  if (!id || !digest || digest.app !== first || !fresh(digest, id, now)) return
  const steps = route.map((k) => stepFor(k, r.automation?.channel))
  const expires = Math.min(now + 300000, digest.at + 3600000, atMinute(now, 1440))
  const selections: Entry[] = digest.rows.flatMap((row) => {
    if (!row.ref || (steps[0].format && steps[0].format !== row.ref.format)) return []
    return [
      {
        ...row.ref,
        text: row.text,
        day: row.day,
        clock: row.clock,
        editable: false,
        expires,
        app: first,
        accountId: id,
      },
    ]
  })
  return {
    app: first,
    text: '',
    clock: '',
    day: '',
    minutes: 30,
    channel: steps[0].channel,
    lookup: {
      format: steps[0].format,
      query: first === 'gmail' ? 'in:inbox is:unread' : undefined,
      day: first === 'calendar' ? dateKey(now) : undefined,
    },
    workflow: { steps, occurrence: report.prepared.occurrence, index: 0, bindings: { [first]: id }, expires },
    selections,
  }
}
