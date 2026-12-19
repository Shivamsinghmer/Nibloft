import { decodeAutomation } from './services/routineSpec.ts'
import { currentLanguage, lastLanguageSlot, retiredLanguage } from './data/languageSlots.ts'
import { urgent } from '../supabase/functions/_shared/guardrails.ts'
import type { Action } from './services/actions'
export type Preferences = {
  legacyBookLang?: number
  homeRooms?: number[]
  dash?: boolean
  dashRoom?: number
  lumi?: boolean
  lumiRoom?: number
  setup?: boolean
  deviceFirst?: boolean
  routine?: import('./services/day').Routine
  lang: number
  who: number
  level: number
  year: number
  paused: boolean
  studio?: boolean
  sound: boolean
  ready: boolean
}
// Stable room slots correspond to the sky loft, tree library and moon room.
// Each companion starts in its original room, including on older installations.
export function homeRooms(value: unknown): number[] {
  return [0, 1, 2].map((fallback) => {
    const room = Array.isArray(value) ? value[fallback] : undefined
    return Number.isInteger(room) && room >= 0 && room <= 5 ? room : fallback
  })
}
export const initial: Preferences = {
  lang: 1,
  who: 1,
  level: -1,
  year: 0,
  paused: false,
  sound: true,
  ready: false,
}
export type Task = {
  id: string
  plannerScope?: string
  name: string
  done: boolean
  alarm?: string
  clock?: 'alarm' | 'timer' | 'local' | 'pending'
  due?: number
  result?: string
  run?: string
  daily?: boolean
}
export type Message = {
  photo?: string
  text: string
  mine: boolean
  scene?: number
  remote?: boolean
  keepsake?: string
  recalled?: boolean
  memoryAt?: number
  motion?: number
  action?: Action
}
// Only completed turns from this opt-in session belong in provider context.
// Local safety replies, unsent drafts, tasks and saved notes are excluded.
export function recentChat(messages: Message[]) {
  const history: string[] = []
  for (let i = 0; i + 1 < messages.length; i += 2) {
    const user = messages[i],
      assistant = messages[i + 1]
    if (user.mine && user.remote && !assistant.mine && assistant.remote)
      history.push(user.text, assistant.text)
  }
  return history.slice(-10)
}
export function reaction(intent: string, quiet: boolean) {
  if (intent === 'danger' || quiet) return 2
  if (intent === 'happy') return 4
  if (['tired', 'lonely', 'sad', 'worry', 'angry'].includes(intent)) return 3
  return 1
}
// The rig shares the original reaction numbers with the small 2D avatars.
// Additional states distinguish looking up to think and winding down to rest.
export function conversationMotion(intent: string, quiet: boolean, text: string) {
  if (intent === 'danger' || intent === 'listen' || quiet) return 2
  const words = text.toLowerCase().replace(/’/g, "'")
  if (
    ['sad', 'angry', 'worry', 'lonely'].includes(intent) ||
    /😔|😢|😭|😟|💔|😡|😰|😞|😥|परेशान|उदास|चिंता|\b(?:not (?:okay|ok|doing well)|didn't (?:win|pass)|failed|anxiety|rough day|missed my|let down|heartbroken|messed up|rejected|tension|dukhi|pareshan)\b/u.test(
      words,
    )
  )
    return 3
  if (intent === 'tired' || /😴|🥱|थक|\b(?:sleepy|exhausted|burnt out|burned out|thak)\b/u.test(words))
    return 6
  if (
    intent === 'happy' ||
    intent === 'thank' ||
    /🎉|🥳|😄|🤩|👏|जीत|\b(?:aced|awesome|celebrating|got the job|made the team|got an a|so proud|jeet|khush)\b/u.test(
      words,
    )
  )
    return 4
  if (/[?？؟]|🤔/u.test(words) || intent === 'bored') return 5
  return reaction(intent, false)
}
export const names = ['Zippy', 'Folio', 'Inky']
export const moods = [
  'Happy',
  'Okay',
  'Sad',
  'Worried',
  'Angry',
  'Proud',
  'Tired',
  'Shy',
  'Relieved',
  'Mixed',
]
export const colours = [
  '#FFDA6B',
  '#91E5CF',
  '#A0CEFF',
  '#C9B2FF',
  '#FF9979',
  '#FFBE76',
  '#BDCBFF',
  '#FDB5CF',
  '#9BE6CC',
  '#FFD0AA',
]
export const voices = ['Playful and energetic', 'Curious storyteller', 'Gentle listener']
export function voiceIndex(who: number, lang: number, scene: number) {
  return (who * lastLanguageSlot + lang - 1) * 3 + scene
}
export function dueTime(now: number, minutes: number) {
  if (minutes > 0) return now + minutes * 60000
  const date = new Date(now)
  date.setDate(date.getDate() + 1)
  date.setHours(9, 0, 0, 0)
  return +date
}
export function schoolClass(level: number, index: number) {
  return [0, 1, 6, 9, 11][level] + index
}
export function acceptPiece(who: number, picked: number[], order: number[], hit: number) {
  if (hit < 0 || hit >= 3 || picked.includes(hit) || picked.length === 3) return picked
  if (who === 1 && order[hit] !== picked.length + 1) return picked
  return [...picked, hit]
}
const en: Record<string, string[]> = {
  danger: ['hurt myself', 'kill myself', 'suicide', 'self harm', 'want to die', 'end my life'],
  happy: [
    'excited',
    'happy',
    'great',
    'amazing',
    'proud',
    'good news',
    'won',
    'good day',
    'passed',
    'celebrate',
    'nailed it',
    'got accepted',
  ],
  tired: ['tired', 'long day', 'drained', 'exhausted'],
  sad: [
    'sad',
    'unhappy',
    'upset',
    'bad day',
    'crying',
    'left out',
    'overwhelmed',
    'failed',
    'terrible',
    'disappointed',
    'miss them',
  ],
  lonely: ['alone', 'lonely'],
  angry: ['angry', 'mad', 'frustrated'],
  worry: ['worried', 'scared', 'stress', 'stressed', 'anxious', 'nervous'],
  hi: ['hi', 'hey', 'hello'],
  listen: ['just listen', 'vent'],
  bored: ['play', 'bored'],
  thank: ['thanks', 'thank you'],
}
export function intentOf(input: string, dictionary: Record<string, string[]> = {}) {
  const normalize = (s: string) =>
    s
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s.,!?…'’“”¡¿।。！،؟:;()"-]+/g, ' ')
      .trim()
  if (urgent(input)) return 'danger'
  const text = normalize(input)
  if (!text) return ''
  for (const key of [
    'danger',
    'listen',
    'lonely',
    'angry',
    'worry',
    'tired',
    'sad',
    'happy',
    'bored',
    'hi',
    'thank',
  ]) {
    for (const phrase of [...(dictionary[key] || []), ...(en[key] || [])]) {
      const test = normalize(phrase)
      if (!test) continue
      const found =
        (' ' + text + ' ').includes(' ' + test + ' ') ||
        (/[\u3040-\u9fff\u0e00-\u0e7f\uac00-\ud7af]/.test(test) && text.includes(test))
      if (found) {
        if (key === 'happy' && /\b(not|no|isn t|wasn t)\b/.test(text)) return 'sad'
        return key
      }
    }
  }
  return ''
}
export function responseFor(intent: string, who: number, count: number, listen: boolean) {
  if (intent === 'danger')
    return 'Please tell a trusted adult or someone nearby right now. If you are in immediate danger, contact local emergency services.'
  if (intent === 'listen' || listen)
    return [
      'I’m listening. A few words at a time is fine.',
      'Tell me more when you’re ready.',
      'I’m listening.',
    ][(count + who) % 3]
  if (intent === 'bored') return 'Play with me'
  if (intent === 'thank') return 'Tell me more when you’re ready.'
  const replies = [
    ['What happened next?', 'Let’s think it through together.', 'What would help?'],
    ['What would help?', 'Tell me more.', 'What happened next?'],
    ['Tell me more when you’re ready.', 'I’m listening.', 'You don’t have to figure it all out at once.'],
  ]
  return replies[who][count % 3]
}

export const games = ['bolt', 'page', 'star']

// Read only the fields the app persists. A malformed profile should never replace
// a saved profile with defaults on the next render.
export function decodeProfile(raw: string | null) {
  if (raw === null) return { prefs: initial, tasks: [] as Task[] }
  const { prefs, tasks } = JSON.parse(raw)
  const yearsByStage = [3, 5, 3, 2, 2, 1, 1, 1]
  if (
    !prefs ||
    !Number.isInteger(prefs.lang) ||
    prefs.lang < 1 ||
    prefs.lang > lastLanguageSlot ||
    ![0, 1, 2].includes(prefs.who) ||
    !Number.isInteger(prefs.level) ||
    prefs.level < (prefs.ready ? 0 : -1) ||
    prefs.level >= yearsByStage.length ||
    !Number.isInteger(prefs.year) ||
    prefs.year < 0 ||
    prefs.year >= (yearsByStage[prefs.level] ?? 1) ||
    ![prefs.ready, prefs.paused, prefs.sound].every((v) => typeof v === 'boolean')
  ) {
    throw new Error('Invalid profile')
  }
  const { lang, who, level, year, sound, paused, ready } = prefs
  const preferences: Preferences = { lang: currentLanguage(lang), who, level, year, sound, paused, ready }
  const bookLang = retiredLanguage(lang) ? lang : prefs.legacyBookLang
  if (ready && level >= 5 && retiredLanguage(bookLang)) preferences.legacyBookLang = bookLang
  if (ready && level >= 5 && prefs.studio === true) preferences.studio = true
  if (ready && who === 0 && prefs.dash === true) preferences.dash = true
  if (ready && Number.isInteger(prefs.dashRoom) && prefs.dashRoom >= 0 && prefs.dashRoom <= 5)
    preferences.dashRoom = prefs.dashRoom
  if (ready && who === 2 && prefs.lumi === true) preferences.lumi = true
  if (ready && Number.isInteger(prefs.lumiRoom) && prefs.lumiRoom >= 0 && prefs.lumiRoom <= 5)
    preferences.lumiRoom = prefs.lumiRoom
  if (ready && Array.isArray(prefs.homeRooms)) preferences.homeRooms = homeRooms(prefs.homeRooms)
  if (ready && prefs.setup === true) preferences.setup = true
  if (ready && prefs.deviceFirst === true) preferences.deviceFirst = true
  const r = prefs.routine
  if (Number.isInteger(r?.minute) && r.minute >= 240 && r.minute < 720 && typeof r.afternoon === 'boolean')
    preferences.routine = { minute: r.minute, afternoon: r.afternoon }
  if (preferences.routine && ready && level >= 5 && r.sources) {
    const sources = Object.fromEntries(
      ['calendar', 'tasks', 'slack', 'gmail', 'drive']
        .filter((k) => typeof r.sources[k] === 'string' && /^[a-f0-9]{64}$/.test(r.sources[k]))
        .map((k) => [k, r.sources[k]]),
    )
    if (Object.keys(sources).length) {
      preferences.routine.sources = sources
      const automation = decodeAutomation(r.automation, sources)
      if (automation) preferences.routine.automation = automation
    }
  }
  const savedTasks: Task[] = []
  if (Array.isArray(tasks))
    for (const task of tasks) {
      if (
        !task ||
        typeof task.id !== 'string' ||
        typeof task.name !== 'string' ||
        typeof task.done !== 'boolean'
      )
        continue
      const { id, name, done, alarm, due } = task
      const saved: Task = { id, name, done }
      if (typeof task.plannerScope === 'string' && /^[a-f0-9]{64}$/.test(task.plannerScope))
        saved.plannerScope = task.plannerScope
      if (typeof alarm === 'string' && Number.isFinite(due)) Object.assign(saved, { alarm, due })
      if (typeof task.run === 'string' && /^run-\d+$/.test(task.run)) saved.run = task.run
      if (saved.run && typeof task.result === 'string' && task.result.length <= 3000)
        saved.result = task.result
      if (
        saved.alarm &&
        (task.clock === 'timer' ||
          task.clock === 'alarm' ||
          task.clock === 'local' ||
          task.clock === 'pending')
      )
        saved.clock = task.clock === 'pending' ? 'local' : task.clock
      if (task.daily === true && saved.alarm) saved.daily = true
      savedTasks.push(saved)
    }
  return { prefs: preferences, tasks: savedTasks }
}
