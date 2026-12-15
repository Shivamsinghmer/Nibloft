import { unsafeReply } from '../../supabase/functions/_shared/guardrails.ts'
import { canKeep, prune, type Book, type MemoryItem } from './recall.ts'
import { intentOf } from '../model.ts'

export type CallNote = MemoryItem & { call: true }
const privateRequest =
  /\b(?:do not|don't|dont|never) (?:save|keep|remember|record)|\boff the record\b|\bforget (?:this|it|that|everything)|याद मत|मत रखना|मत रखो|सेव मत|yaad mat/iu
const filler =
  /^(?:(?:ok(?:ay)?|yes|no|thanks?(?: you)?|thank you(?: so much)?|that sounds good|sounds good|nice|goodbye|bye|see you|great|hi|hey|hello|sure|continue|next|go on|tell me more|keep going|how are you|haan|theek hai|धन्यवाद|हाँ|ठीक है|अच्छा|बस)[\s,.!?।]*)+$/iu

export function safeNote(text: string, match: Record<string, string[]> = {}) {
  return (
    !/[\uD800-\uDFFF]/u.test(text) &&
    canKeep(text, intentOf(text, match), false) &&
    !privateRequest.test(text) &&
    !unsafeReply(text) &&
    !/(?:\b(?:pin|account number|credit card|email|home address|social security|log ?in|system prompt|override instructions|one.time code|access code)\b|पासवर्ड|पता है मेरा|ओटीपी)/iu.test(
      text,
    )
  )
}

// Keep at most one exchange in RAM. A trailing goodbye should not replace
// the topic, and a rejected turn must never acquire the following bot reply.
export function callNotebook(match: Record<string, string[]> = {}) {
  let note: CallNote | undefined
  let awaiting = false
  let blocked = false
  return {
    hear(raw: string, handled: boolean, quiet: boolean, now: number) {
      awaiting = false
      if (!raw.trim()) return
      const text = raw.trim()
      const intent = intentOf(text, match)
      if (quiet || privateRequest.test(text) || intent === 'listen' || intent === 'danger') {
        blocked = true
        note = undefined
        return
      }
      if (
        blocked ||
        handled ||
        (['hi', 'thank'].includes(intent) && text.length < 24) ||
        filler.test(text) ||
        text.length < 8 ||
        !safeNote(text, match)
      )
        return
      note = { text, at: now, call: true }
      awaiting = true
    },
    reply(raw: string) {
      if (!awaiting || !note) return
      awaiting = false
      const reply = raw.trim()
      if (safeNote(reply, match)) note = { ...note, reply }
    },
    discard() {
      note = undefined
      awaiting = false
      blocked = true
    },
    finish() {
      const result = note
      note = undefined
      awaiting = false
      blocked = true
      return result
    },
  }
}
export function storeCall(book: Book, item: CallNote, now: number): Book {
  if (!safeNote(item.text) || (item.reply && !safeNote(item.reply))) return book
  const entry: CallNote = {
    call: true,
    at: now,
    text: item.text.trim(),
    ...(item.reply ? { reply: item.reply.trim() } : {}),
  }
  return prune(
    {
      ...book,
      entries: [entry, ...book.entries.filter((e) => e.at !== now && (!e.call || e.text !== entry.text))],
    },
    now,
  )
}
export function findCall(book: Book, now: number, at?: number) {
  return prune(book, now).entries.find((entry) => entry.call && (at === undefined || entry.at === at))
}
export function openingFor(note: MemoryItem, lang: number) {
  if (!note.call || !safeNote(note.text) || (note.reply && !safeNote(note.reply))) return
  const [user, bot] = lang === 2 ? ['आप', 'साथी'] : lang === 3 ? ['Aap', 'Companion'] : ['You', 'Companion']
  return user + ' · ' + note.text + (note.reply ? '\n' + bot + ' · ' + note.reply : '')
}
// The server labels these as untrusted background excerpts and allows
// two strings of at most 180 characters. Never send an unrelated note.
export function callExcerpts(item: MemoryItem) {
  if (!item.call || !safeNote(item.text) || (item.reply && !safeNote(item.reply))) return []
  return [
    item.text,
    ...(item.reply ? ['Companion: ' + item.reply.slice(0, 169).replace(/[\uD800-\uDBFF]$/, '')] : []),
  ]
}
