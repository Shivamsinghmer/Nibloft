import type { Task } from '../model'

// Only the on-device router can propose settings changes or name a local task.
// Remote model actions continue through the narrower parseAction allowlist.
export const tools = {
  tools: ['Explore', 'plus'],
  connected: ['Connected apps', 'cloud'],
  alerts: ['Important messages', 'bell'],
  brief: ['Plan my day', 'sunrise'],
  day: ['My tasks', 'list'],
  compose: ['Set a reminder', 'bell'],
  routine: ['Notifications', 'alarm'],
  moods: ['Pick a mood', 'smile'],
  memory: ['My memory book', 'bookmark'],
  study: ['Study', 'cap'],
  play: ['Play a game', 'game'],
  buddy: ['Change companion', 'spark'],
  language: ['Change language', 'language'],
  stage: ['Change stage', 'papers'],
  live: ['Live replies', 'cloud'],
  settings: ['Settings', 'gear'],
  clear: ['Clear conversation', 'newChat'],
  audio: ['Sound on', 'hear'],
  motion: ['Animations', 'play'],
  remember: ['My memory book', 'bookmark'],
  auto: ['My memory book', 'bookmark'],
  disableRoutine: ['Notifications', 'alarm'],
  complete: ['Done', 'check'],
  remove: ['Delete', 'delete'],
  reschedule: ['Remind me', 'clock'],
} as const
export type ToolKey = keyof typeof tools
// Only progress labels, counts and service IDs. Never include the goal or provider data.
export type ActivityStep = {
  receipt?: ReturnType<typeof import('./actionReply').receiptFor>
  at: number
  ended?: number
  label: string
  source?: import('./connected').AppKey | 'docs' | 'sheets' | 'slides'
  count?: number
  state: 'working' | 'done' | 'review' | 'issue'
}
export type Tool = {
  setupOnly?: true
  cancelledStep?: 'slackPost' | 'mail' | 'calendar' | 'read' | 'other'
  continuation?: true
  services?: NonNullable<ActivityStep['source']>[]
  selectedResult?: true
  activity?: ActivityStep[]
  type: 'tool'
  key: ToolKey
  schedule?: import('./routineSpec').ScheduleRequest
  alertRequest?: import('./importantMessages').AlertRequest
  minute?: number
  afternoon?: boolean
  enabled?: boolean
  goal?: string
  external?: import('./connected').Draft
  taskId?: string
  savedAt?: number
  expectedName?: string
  expectedDue?: number
  expectedAlarm?: string
  newDue?: number
  clearAlert?: boolean
  note?: string
  status?: 'saved' | 'dismissed' | 'unknown'
}
export const groups: ToolKey[][] = [
  ['brief', 'day', 'compose', 'routine'],
  ['moods', 'memory', 'study', 'play'],
  ['connected', 'buddy', 'language', 'stage', 'live', 'settings', 'clear'],
]
export function permitted(key: ToolKey, level: number) {
  if (key === 'connected' || key === 'alerts') return [5, 6, 7].includes(level)
  return (
    level >= 5 || !['remember', 'auto', 'memory', 'live', 'compose', 'complete', 'reschedule'].includes(key)
  )
}

const clean = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()
export function chatTool(
  text: string,
  level: number,
  tasks: Task[],
  t: (s: string) => string,
  briefing: string,
): Tool | undefined {
  const q = clean(text)
    .replace(/^(?:(?:please|can you|could you|would you) )+/, '')
    .replace(/[?.!।]+$/, '')
  const tool = (key: ToolKey, options: Partial<Omit<Tool, 'type' | 'key'>> = {}): Tool | undefined =>
    permitted(key, level) ? { type: 'tool', key, ...options } : undefined

  const at =
    /^(?:(?:set|move|schedule|change|turn on|enable) )?(?:my |a )?(?:daily |morning )?briefings? (?:at|to|for|every day at) (\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/.exec(
      q,
    )
  if (at) {
    const h = Number(at[1]),
      m = Number(at[2] || 0)
    if (h < 4 || h >= 12 || m >= 60 || at[3] === 'pm') return tool('routine')
    return tool('routine', { minute: h * 60 + m })
  }
  if (/^(?:mute|unmute)$/.test(q)) return tool('audio', { enabled: q === 'unmute' })
  if (/^(?:stop|disable|turn off) (?:live replies|live chat)$/.test(q))
    return tool('live', { enabled: false })
  const toggle =
    /^(enable|turn on|unmute|disable|turn off|mute|stop|pause|resume) (?:my |the )?(sound|voice|animations?|memory|morning briefings?|daily briefings?|briefings?|afternoon check[- ]?ins?)$/.exec(
      q,
    )
  if (toggle) {
    const enabled = ['enable', 'turn on', 'unmute', 'resume'].includes(toggle[1])
    const feature = toggle[2]
    if (feature.includes('briefing')) return tool(enabled ? 'routine' : 'disableRoutine')
    if (feature.includes('afternoon')) return tool('routine', { afternoon: enabled })
    return tool(feature === 'memory' ? 'auto' : feature.startsWith('animation') ? 'motion' : 'audio', {
      enabled,
    })
  }
  const done = /^(?:mark (?:task )?(.+?) (?:as )?(?:complete|done)|complete (?:task )?(.+))$/.exec(q)
  const edit = /^(delete|remove|reschedule) (?:my |the )?(task|reminder)[: ]+(.+)$/.exec(q)
  if (done || edit) {
    if (level < 5) return tool('day')
    const target = done?.[1] || done?.[2] || edit![3]
    const found = tasks.filter((item) => clean(item.name) === target)
    if (found.length !== 1 || found[0].done) return tool('day')
    const key = done
      ? 'complete'
      : edit?.[1] === 'reschedule'
        ? 'reschedule'
        : edit?.[2] === 'reminder'
          ? 'reschedule'
          : 'remove'
    return tool(key, { taskId: found[0].id })
  }

  if (
    q === clean(briefing) ||
    /^(?:(?:show|give|read|tell) (?:me )?)?(?:my |a )?(?:morning |daily )?briefing$|^(?:help me )?(?:plan|organize|schedule) (?:my day|today)$|^आज (?:का प्लान|की योजना)(?: बनाओ)?$|^सुबह की ब्रीफिंग दिखाओ$/u.test(
      q,
    )
  )
    return tool('brief')
  const aliases: [ToolKey, RegExp][] = [
    [
      'day',
      /^(?:(?:show|open|list) (?:me )?)?(?:my )?(?:tasks|day|reminders|planner|to-do list|schedule|agenda|आज के काम|मेरे काम दिखाओ)$/u,
    ],
    ['compose', /^(?:set|add|create) (?:a )?reminder$|^remind me$|^रिमाइंडर लगाओ$/u],
    [
      'routine',
      /^(?:open |change |set )?(?:my )?(?:morning briefings|briefing settings|notifications|daily briefing time)$/,
    ],
    ['study', /^(?:let's study|help me study|start studying|पढ़ाई करो)$/u],
    ['play', /^(?:play|start) (?:a )?game$|^खेल खेलो$/u],
    ['moods', /^(?:mood check[- ]?in|check in|change my mood)$/],
    ['memory', /^(?:show|open|manage) (?:me )?(?:my )?(?:memories|memory|memory book|notes)$/],
    ['language', /^(?:switch|change|choose) (?:my |the )?language$|^भाषा बदलो$/u],
    ['buddy', /^(?:switch|change|choose) (?:my |the )?(?:companion|mascot|buddy)$|^साथी बदलो$/u],
    ['stage', /^(?:switch|change|choose) (?:(?:my|your|the) )?(?:stage|grade|class)$/],
    ['settings', /^(?:open )?(?:voice |sound |app )?settings$/],
    ['live', /^(?:enable|start|connect|turn on) (?:live replies|live chat|voice chat|voice)$/],
    ['clear', /^(?:clear|delete|reset) (?:the |this |my )?(?:chat|conversation)$/],
  ]
  const alias = aliases.find(([, pattern]) => pattern.test(q))
  if (alias) return alias[0] === 'live' ? tool('live', { enabled: true }) : tool(alias[0])
  for (const key of groups.flat()) {
    const label = clean(t(tools[key][0])).replace(/[?.!।]+$/, '')
    if (q === label || q === 'open ' + label) return tool(key)
  }
  if (q === clean(t('Add a task')) || q === clean(t('Add task'))) return tool('day')
}
