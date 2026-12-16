import {
  containsSecret,
  unsafeInstruction,
  underageDisclosure,
  urgent,
} from '../../supabase/functions/_shared/guardrails.ts'
import type { Task } from '../model'
import { localAction, type Action } from './actions.ts'
import { connectedProposal } from './connected.ts'
import { chatTool } from './chatTools.ts'
import { canKeep, explicitMemory, recallQuery } from './recall.ts'

type CallContext = {
  level: number
  tasks: Task[]
  t: (key: string) => string
  briefing: string
  memoryReady: boolean
  intent: string
  listening: boolean
}

// Only the caller's final words may propose a tool. Some turns arrive twice
// after an interruption, or with changed punctuation and a new timestamp.
export function callerTurns() {
  let last = ''
  let seenAt = 0
  let lastStamp = -Infinity
  return (
    event: {
      type?: string
      role?: string
      content?: unknown
      timestamp?: unknown
      is_final?: boolean
      final?: boolean
      partial?: boolean
    },
    now: number,
  ) => {
    if (
      event.type !== 'server.event.transcription' ||
      event.role !== 'user' ||
      event.is_final === false ||
      event.final === false ||
      event.partial === true ||
      typeof event.content !== 'string' ||
      event.content.length > 700
    )
      return
    const text = event.content.trim()
    const key = text
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
      .trim()
    if (!key) return
    if (typeof event.timestamp === 'number') {
      if (event.timestamp <= lastStamp) return
      lastStamp = event.timestamp
    }
    if (key === last && now - seenAt < 8000) return
    last = key
    seenAt = now
    return text
  }
}

const units: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
}
function spokenRequest(raw: string) {
  const normalized = raw
    .normalize('NFKC')
    .trim()
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406))
    .replace(/[’]/g, "'")
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n\t]+/g, ' ')
    .replace(/^(?:(?:hello|hey|hi|okay|ok)[,.]?\s+)?(?:zippy|folio|inky|ज़िप्पी|फोलियो|इंकी)[,.!]?\s+/iu, '')
    .replace(/^(?:(?:please|can you|could you|would you|will you|kindly)[,]?\s+)+/i, '')
  // Punctuation in a dictated message is part of the draft.
  if (
    /^(?:draft|compose|write|send|prepare|create|save|email)\b.*@.*\b(?:saying|that says|body)\b/i.test(
      normalized,
    )
  )
    return normalized
  return normalized.replace(/(?:,? please)?[.!?।,]*$/i, '').trim()
}
export function times(text: string) {
  return text
    .replace(/\b([ap])\.?\s*m\.?(?=\s|$)/gi, '$1m')
    .replace(
      /\b(in|for|at|after|to) (an?|[a-z]+)(?:[ -]((?!(?:minutes?|hours?|am|pm)\b)[a-z]+))?(?= (?:minutes?|hours?|am|pm)\b|$)/gi,
      (whole, pre: string, a: string, b?: string) => {
        const first = /^an?$/i.test(a) ? 1 : units[a.toLowerCase()]
        if (!first) return whole
        if (!b) return pre + ' ' + first
        const second = units[b.toLowerCase()]
        if (!second) return whole
        if (first >= 20 && first % 10 === 0 && second < 10) return pre + ' ' + (first + second)
        if (first <= 12 && second < 60) return pre + ' ' + first + ':' + String(second).padStart(2, '0')
        return whole
      },
    )
    .replace(/\bafter (\d+ (?:minutes?|hours?))\b/i, 'in $1')
}
// Only use this with localAction or a validated answer, never a generated plan.
export function directReminder(plan: Extract<Action, { type: 'plan' }>, now: number) {
  const step = plan.steps[0]
  return (
    !plan.status &&
    plan.steps.length === 1 &&
    !!step.due &&
    step.due > now &&
    !step.daily &&
    !/\b(?:or|daily|every|instead|unless|weekly|weekdays?|tomorrow|today|tonight|and then|next|yesterday|at \d|in \d+ (?:minutes?|hours?))\b|रोज़?|हर दिन|या फिर/i.test(
      step.title.replace(/^remind me in \d+ (?:minutes?|hours?)$/i, ''),
    )
  )
}
export type CallProposal = Action | { type: 'draftPlan'; text: string }
export function voiceProposal(raw: string, ctx: CallContext, now: number): CallProposal | undefined {
  if (
    ![5, 6, 7].includes(ctx.level) ||
    ctx.listening ||
    ['danger', 'listen'].includes(ctx.intent) ||
    raw.length > 700 ||
    containsSecret(raw) ||
    unsafeInstruction(raw) ||
    underageDisclosure(raw) ||
    urgent(raw)
  )
    return
  const spoken = spokenRequest(raw)
  const workspace = /\b(?:docs?|sheets?|slides?|presentations?|spreadsheets?)\b/i.test(spoken)
  const input = workspace ? spoken : spoken.replace(/\s+/g, ' ')
  if (
    !input ||
    /^(?:yes|no|ok(?:ay)?|confirm|approve|allow|cancel|go ahead|do it|हाँ|हां|नहीं|ठीक है)$/iu.test(input)
  )
    return
  if (
    /^(?:forget (?:it|this|that|everything|my .+)|delete (?:all |my )?memories|मेरी यादें हटाओ)$/iu.test(
      input,
    ) ||
    (recallQuery(input) && /^what do you remember|^my memories$|^do you remember/i.test(input))
  )
    return { type: 'memory' }
  if (/^(?:open|show) (?:the |my )?(?:tools|actions|action menu)$/i.test(input))
    return { type: 'tool', key: 'tools' }
  const external = connectedProposal(
    /\b(?:slack|gmail|emails?|inbox|drive|files?|documents?|docs?|sheets?|slides?|presentations?|spreadsheets?)\b/i.test(
      input,
    )
      ? input
      : times(input),
    ctx.level,
    now,
  )
  if (external) return external
  const note = explicitMemory(input)
  if (note) {
    if (ctx.memoryReady && canKeep(input, ctx.intent, false) && canKeep(note, ctx.intent, false))
      return { type: 'tool', key: 'remember', note }
    return
  }
  const q = /^(?:remind me|set|schedule|move|change|turn on|enable|morning briefing|daily briefing)/i.test(
    input,
  )
    ? times(input)
    : input
  const request = q
    .replace(/^set (?:a )?reminder (?:to|for) (.+?) (in|at) /i, 'remind me to $1 $2 ')
    .replace(
      /^set (?:a )?reminder (?:in|for) (\d+ (?:minutes?|hours?))(?: to (.+))?$/i,
      (_, when: string, what?: string) => 'remind me in ' + when + (what ? ' to ' + what : ''),
    )
    .replace(
      /^remind me (?:(tomorrow|daily|every day) )?at (\d{1,2}(?::\d\d)?\s*(?:am|pm)?) to (.+)$/i,
      (_, day: string | undefined, at: string, title: string) =>
        'remind me to ' + title + (day ? ' ' + day : '') + ' at ' + at,
    )
    .replace(/^show me my (?:task list|to do list)$/i, 'show my tasks')
    .replace(/^mark (.+) as completed$/i, 'mark $1 done')
    .replace(/^(?:switch|change) (?:my )?(?:mascot|companion) to .+$/i, 'change companion')
    .replace(/^(?:switch|change) (?:my )?language to .+$/i, 'change language')
    .replace(/^add (?:a )?task(?: called| named)?[,:]?\s+/i, 'add task ')
    .replace(/^मुझे\s+/u, '')
    .replace(/^(?:mera|aaj ka) (?:day )?plan (?:karo|banao)$/i, 'plan my day')
    .replace(
      /^(\d+) (minute|minutes|ghante) baad (.+?) (?:ki )?yaad dila(?:na|o)$/i,
      (_, n: string, u: string, title: string) =>
        'remind me to ' + title + ' in ' + n + (/ghante/i.test(u) ? ' hours' : ' minutes'),
    )
  const incomplete = /^(?:remind me to|set (?:a )?reminder (?:to|for)) (.{1,110})$/i.exec(request)
  if (
    incomplete &&
    !/\b(?:at|in|after|on|tomorrow|today|next|every|daily|morning|tonight|evening|noon|midnight|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\d/i.test(
      incomplete[1],
    )
  )
    return { type: 'tool', key: 'compose', note: incomplete[1] }
  const local = localAction(request, now) ?? chatTool(request, ctx.level, ctx.tasks, ctx.t, ctx.briefing)
  if (
    local?.type === 'plan' &&
    directReminder(local, now) &&
    (/\bin \d+ (?:minutes?|hours?|mins?|hrs?)\b|\bat (?:\d{1,2}(?::\d\d)?\s*(?:am|pm)|(?:1[3-9]|2[0-3]|00):\d\d)\b/i.test(
      request,
    ) ||
      /^\d+ (मिनट|घंटे?) बाद /u.test(request))
  )
    return { ...local, voiceReminder: true }
  if (local) return local
  // Limit planning to explicit requests. Never forward unrelated turns, call
  // history, memories or device data to the chat endpoint.
  if (
    /^(?:remind me (?:to |at |in |tomorrow |every day )|(?:create|make|build|draft|give me) (?:me )?(?:a |an |my )?(?:daily |study |revision |workout )?(?:plan|checklist|schedule) (?:for |to )|(?:help me )?plan (?:my |a |for )|(?:add|create) (?:some |these )?tasks |set (?:a )?reminder (?:for|to) |(?:मेरे लिए )?.+ की योजना बनाओ$)/iu.test(
      input,
    )
  )
    return { type: 'draftPlan', text: input }
}
