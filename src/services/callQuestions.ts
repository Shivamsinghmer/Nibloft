import { times } from './callActions.ts'
import { localAction } from './actions.ts'
import { validRecipient } from './googleWrites.ts'
import { dayFor, parseClock, validDay } from './lookups.ts'
import { permittedText } from './digest.ts'

const prompts = {
  choice: [
    'Which one should I use? Say the number shown next to it.',
    'कौन सा चुनूँ? उसके पास लिखा नंबर बताइए।',
    'Kaunsa use karun? Uska number batao.',
  ],
  goal: [
    'What would you like me to do? Tell me the missing detail.',
    'आप क्या करवाना चाहते हैं? थोड़ी और जानकारी दीजिए।',
    'Kya karna hai? Thodi aur detail batao.',
  ],
  recipient: [
    'Who should receive it? Say one email address.',
    'किसे भेजूँ? एक ईमेल पता बताइए।',
    'Kise bhejun? Ek email address batao.',
  ],
  title: ['What should I call it?', 'इसका नाम क्या रखूँ?', 'Iska naam kya rakhun?'],
  body: ['What should the message say?', 'संदेश में क्या लिखूँ?', 'Message mein kya likhun?'],
  day: [
    'Which day? You can say today or tomorrow.',
    'कौन सा दिन? आज या कल भी कह सकते हैं।',
    'Kaunsa din? Aaj ya kal bhi bol sakte ho.',
  ],
  time: [
    'What time? Please include A M or P M.',
    'कितने बजे? सुबह या शाम भी बताइए।',
    'Kitne baje? A M ya P M bhi batao.',
  ],
  reminder: [
    'What would you like me to remind you about?',
    'किस बात की याद दिलाऊँ?',
    'Kis baat ki yaad dilaun?',
  ],
  when: [
    'When should I remind you? For example, in ten minutes, or at six P M.',
    'कब याद दिलाऊँ? जैसे दस मिनट बाद या शाम छह बजे।',
    'Kab yaad dilaun? Jaise ten minutes baad, ya six P M.',
  ],
  search: ['What should I look for instead?', 'और क्या खोजूँ?', 'Aur kya search karun?'],
}
export type QuestionKind = keyof typeof prompts
export type CallQuestion = { manualPause?: boolean; kind: QuestionKind; accept: (text: string) => boolean }
export function questionText(kind: QuestionKind, lang: number, retry = false) {
  const i = lang === 2 ? 1 : lang === 3 ? 2 : 0
  return (
    (retry ? ['I didn’t catch that. ', 'समझ नहीं आया। ', 'Samajh nahi aaya. '][i] : '') + prompts[kind][i]
  )
}
export function cleanAnswer(text: string) {
  const s = text
    .normalize('NFKC')
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406))
    .trim()
    .replace(/[.!?।,]+$/u, '')
    .trim()
  if (
    !s ||
    s.length > 700 ||
    !permittedText(s) ||
    /^(?:yes|no|ok(?:ay)?|approve|allow|confirm|go ahead|do it|send it|cancel|stop|हाँ|हां|नहीं|ठीक है)$/iu.test(
      s,
    )
  )
    return ''
  return s
}
export const cancelAnswer = (text: string) =>
  /^(?:cancel|stop|never mind|nevermind|skip|रुक जाओ|रद्द करो|छोड़ो|bas|chhodo)[.?!।]*$/iu.test(text.trim())
const digits: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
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
  एक: 1,
  दो: 2,
  तीन: 3,
  चार: 4,
  पाँच: 5,
  पांच: 5,
  छह: 6,
  सात: 7,
  आठ: 8,
  नौ: 9,
  दस: 10,
  ग्यारह: 11,
  बारह: 12,
  पहला: 1,
  दूसरा: 2,
  तीसरा: 3,
  चौथा: 4,
  पाँचवाँ: 5,
  ek: 1,
  do: 2,
  teen: 3,
  chaar: 4,
  paanch: 5,
}
function numberWord(x: string) {
  return Object.hasOwn(digits, x) ? digits[x] : /^\d{1,2}$/.test(x) ? Number(x) : NaN
}
export function choiceIndex(text: string, size: number) {
  const key = cleanAnswer(text)
    .toLowerCase()
    .replace(/^(?:use |choose |pick |select )?(?:the )?(?:option |number |नंबर )?/, '')
    .replace(/ (?:one|please|वाला|वाली)$/, '')
  const n = numberWord(key)
  return n > 0 && n <= size ? n - 1 : -1
}
export function spokenAddress(text: string) {
  const address = cleanAnswer(text)
    .replace(/\s+at(?: the rate)?\s+/gi, '@')
    .replace(/\s+dot\s+/gi, '.')
    .replace(/\s*([@.])\s*/g, '$1')
  return validRecipient(address) ? address : ''
}
export function spokenDay(text: string, now: number) {
  const day = cleanAnswer(text)
    .toLowerCase()
    .replace(/^(aaj|आज)$/, 'today')
    .replace(/^(kal|कल)$/, 'tomorrow')
  if (
    !/^(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{4}-\d{2}-\d{2})$/.test(day)
  )
    return ''
  const date = dayFor(now, day)
  return validDay(date) ? date : ''
}
export function spokenTime(text: string) {
  const key = cleanAnswer(text)
    .toLowerCase()
    .replace(/^at /, '')
    .replace(/\b([ap])\.?\s*m\.?$/, '$1m')
  const indian = /^(सुबह|शाम|रात|subah|shaam|raat) (.+?)(?: बजे| baje)?$/u.exec(key)
  const match = /^([\p{L}\p{M}\d]+?)(?::(\d\d))?\s*(am|pm)?$/u.exec(key)
  const h = numberWord(indian?.[2] || match?.[1] || '')
  const p = indian ? (/^(?:सुबह|subah)$/.test(indian[1]) ? 'am' : 'pm') : match?.[3] || ''
  if (!Number.isFinite(h) || (!p && h <= 12 && !match?.[2])) return ''
  return parseClock(String(h), match?.[2] || '', p)
}
export function reminderAnswer(title: string, text: string, now: number) {
  if (!title.trim() || title.length > 110 || !permittedText(title)) return
  const value = cleanAnswer(text).toLowerCase()
  const relative = /^(\S+) (मिनट|घंटे?|minutes?|hours?) (?:बाद|baad)$/u.exec(value)
  const delay = relative
    ? 'in ' + numberWord(relative[1]) + (/^(?:h|घ)/.test(relative[2]) ? ' hours' : ' minutes')
    : times('in ' + value.replace(/^(in|after) /, ''))
  const tomorrow = /^(?:tomorrow|कल|kal) /.test(value)
  const time = spokenTime(value.replace(/^(?:tomorrow|कल|kal) /, ''))
  const when = /^in [1-9]\d{0,3} (?:minutes?|mins?|hours?|hrs?)$/.test(delay)
    ? delay
    : time
      ? (tomorrow ? 'tomorrow ' : '') + 'at ' + time
      : ''
  if (!when) return
  const result = localAction('remind me to ' + title + ' ' + when, now)
  if (result?.type === 'plan' && result.steps[0].title === title.trim() && result.steps[0].due) return result
}
