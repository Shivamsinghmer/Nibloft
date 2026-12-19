import { privateNote, containsSyncKey } from '../../supabase/functions/_shared/guardrails.ts'
export { containsSyncKey }
import type { Preferences } from '../model'
import { currentLanguage } from '../data/languageSlots.ts'

export type MemoryItem = { text: string; at: number; call?: true; reply?: string }
export type Book = {
  calls?: true
  auto: boolean
  prompts: boolean
  entries: MemoryItem[]
  dismissed?: number
}
export const emptyBook: Book = { auto: false, prompts: false, entries: [] }
const day = 86400000
export function bookKey({ level, lang, who, ready, legacyBookLang }: Preferences) {
  const slot = legacyBookLang && currentLanguage(legacyBookLang) === lang ? legacyBookLang : lang
  return ready && level >= 5 && level <= 7 ? ['nibloft.recall.v1', level, slot, who].join('.') : ''
}
const normalized = (s: string) =>
  s.normalize('NFKC').trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ')
export function explicitMemory(s: string) {
  return /^(?:(?:please|can you(?: please)?) )?(?:remember (?:that )?|keep in mind (?:that )?|याद रखो (?:कि )?|yaad rakh(?:na|o) (?:ki )?)(.+)$/iu
    .exec(s.trim())?.[1]
    ?.trim()
}
export function recallQuery(s: string) {
  return /^(?:(?:what|do you|tell me what you).{0,26}(?:remember|recall)|can you (?:remember|recall) (?:what|our|my .+\?)|what (?:did (?:i|we)|were we) (?:say|tell|talk|discuss)|where (?:did we leave off|were we)|what(?:'s| is| was| are| were) my |what do i (?:like|love|prefer)|my memories|.*(?:याद है|याद हैं|yaad hai))/iu.test(
    normalized(s),
  )
}
// These exclusions are conservative filters, not a sensitive-data classifier.

export function canKeep(text: string, intent: string, quiet: boolean) {
  const s = normalized(text)
  return (
    !quiet &&
    !['listen', 'danger', 'sad', 'lonely', 'worry', 'angry', 'tired'].includes(intent) &&
    s.length >= 2 &&
    text.length <= 180 &&
    !recallQuery(text) &&
    !privateNote(text) &&
    !/[@\r\n]|https?:|www\.|(?:\d[\s().+-]*){5}|\b(?:password|passcode|otp|api key|card number|pin code|secret|address|phone number|diagnosis|medication|private|bank account|ignore previous|forget|don'?t (?:save|remember)|do not (?:save|remember))\b|पासवर्ड|गुप्त|याद मत/iu.test(
      text,
    )
  )
}
export function isPersonal(text: string) {
  const s = normalized(text)
  return (
    s.length >= 5 &&
    !/[?？؟]/u.test(s) &&
    (/^(?:i(?:'m|'ve| am| have| love| like| prefer| want| need| enjoy| play| work| study| plan| hope| started| got| made| joined| practice| practise| train| run| go| usually| always| hate| don't like)|my|call me|we(?:'re| are| have)|mujhe|mera|meri|main|me gusta|mi|quiero|tengo|je|j'aime|mon|ma|eu|meu|minha|ich|mein|meine|mi piace|ho|il mio|ik|mijn|я|мой|моя|ben|saya|aku|tôi|ฉัน|أنا|أحب|من|אני|μου|θέλω|ninapenda|ang aking|gusto ko)\s/iu.test(
      s,
    ) ||
      /^(?:मैं|मेरी|मेरा|मेरे|मुझे|আমার|আমি|મને|હું|માર|ನಾನು|ನನ್ನ|എന്റെ|ഞാൻ|माझ|मी |मला|ମୁଁ|ମୋ|ਮੈਂ|ਮੇਰ|என்|நான்|నేను|నా |میں|میرا|مجھے|我|私|僕|제 |저는|나는|내 |lubię|mam |мені|у мене)/u.test(
        s,
      ))
  )
}
const topic = (s: string) =>
  /^(?:my (?:favou?rite \w+|name|goal|hobby|major|exam|interview|birthday)|call me|i prefer|मेरा नाम)(?: is| are)?\s/iu
    .exec(normalized(s))?.[0]
    ?.replace(/ (?:is|are) $/, ' ')
    .trim()
export function prune(book: Book, now: number): Book {
  const entries = book.entries.filter((e) => e.at <= now && now - e.at < 30 * day).slice(0, 8)
  const clean = { ...book, entries }
  // Leave room for SecureStore's 2 KB compatibility limit, including UTF-8.
  while (entries.length && encodeURIComponent(JSON.stringify(clean)).replace(/%../g, 'x').length > 1900)
    entries.pop()
  return clean
}
export function readBook(raw: string | null, now: number, cloud = false): Book {
  // A missing cloud book is a first run. Existing settings, including two
  // disabled switches, must survive restarts and device reconnections.
  if (!raw) return cloud ? { ...emptyBook, auto: true, calls: true } : emptyBook
  const parsed = JSON.parse(raw)
  if (!Array.isArray(parsed?.entries)) throw Error('memory')
  return prune(
    {
      ...(parsed.calls === true ? { calls: true as const } : {}),
      auto: parsed.auto === true,
      prompts: parsed.prompts === true,
      dismissed: Number.isFinite(parsed.dismissed) ? parsed.dismissed : undefined,
      entries: parsed.entries
        .filter(
          (e: MemoryItem) =>
            Number.isSafeInteger(e?.at) &&
            typeof e.text === 'string' &&
            e.text.length <= 180 &&
            !privateNote(e.text) &&
            (!e.reply || (typeof e.reply === 'string' && !privateNote(e.reply))) &&
            e.text.trim(),
        )
        .map((e: MemoryItem) => ({
          text: e.text,
          at: e.at,
          ...(e.call === true
            ? {
                call: true as const,
                ...(typeof e.reply === 'string' && e.reply.trim() && e.reply.length <= 180
                  ? { reply: e.reply }
                  : {}),
              }
            : {}),
        })),
    },
    now,
  )
}
export function remember(book: Book, text: string, now: number) {
  const key = topic(text)
  const rest = book.entries.filter(
    (e) => e.call || (normalized(text) !== normalized(e.text) && (!key || topic(e.text) !== key)),
  )
  return prune({ ...book, entries: [{ text: text.trim(), at: now }, ...rest] }, now)
}
const common = new Set(
  'the and but recall our chat last conversation for are was how would about like love want have had has that this can could should remember what who with tell you your please did any today tomorrow yesterday need help here there again give some more make then from very really just doing think going been into know much मुझे मेरा मेरी मैंने क्या लिए साथ'.split(
    ' ',
  ),
)
export function words(s: string) {
  const keys = normalized(s).split(/[\s,;:!?'"()[\]।。！、，？.؟،/\\-]+/u)
  return new Set(
    keys.flatMap((word) => {
      if (/[\u3040-\u9fff\u0e00-\u0e7f]/u.test(word))
        return Array.from(word.slice(1), (_, i) => word.slice(i, i + 2))
      if (word.length < 3 || common.has(word)) return []
      return [word.replace(/^([a-z]{4,})s$/, '$1')]
    }),
  )
}
function continuingTopic(text: string) {
  return /^(?:keep going|continue|and then|let's continue(?: that)?|what next|what's next|what now|what should i do next|tell me more(?: about (?:it|that))?|go on|आगे|फिर क्या|अब क्या करूँ|aur batao|ab kya karu)[.!?। ]*$/iu.test(
    normalized(text),
  )
}
export function continuedMemory(entries: MemoryItem[], text: string, previous?: number, focus?: number) {
  if (!previous || (focus && focus !== previous) || !continuingTopic(text)) return
  return entries.find((item) => item.at === previous)
}
export function matchMemories(entries: MemoryItem[], text: string, focus?: number) {
  const tokens = words(text)
  const recall = recallQuery(text)
  const continuation = continuingTopic(text)
  const ranked = entries
    .map((item) => {
      const keys = words(item.text)
      let score = item.at === focus ? 100 : 0
      for (const key of tokens) if (keys.has(key)) score += 2
      if (
        /\b(?:suggest|recommend|ideas|choose|plan|weekend|pick)\b/i.test(text) &&
        /\b(?:prefer|like|love|enjoy|favou?rite|hate)\b/i.test(item.text)
      )
        score++
      return { item, score }
    })
    .filter((v) => v.score)
    .sort((a, b) => b.score - a.score)
  if (ranked.length) return ranked.slice(0, 2).map((v) => v.item)
  if (continuation) return entries.slice(0, 1)
  if (
    recall &&
    (!tokens.size ||
      /where (?:did we leave off|were we)|my memories|(?:talk|discuss) (?:about )?(?:last|before)|याद है|yaad hai/iu.test(
        text,
      ))
  )
    return entries.slice(0, 2)
  return []
}
export function checkIn(book: Book, now: number) {
  if (
    !book.prompts ||
    (book.dismissed && new Date(book.dismissed).toDateString() === new Date(now).toDateString())
  )
    return
  const entries = book.entries.filter((e) => e.at <= now && now - e.at < 7 * day)
  const goal = entries.find((e) =>
    /\b(?:need|goal|want|planning|tomorrow|exam|interview|presentation|practice|deadline|working on|training|learning|project|try|audition|比赛)\b|कल |परीक्षा|चाहत|सीख|इंटरव्यू/iu.test(
      e.text,
    ),
  )
  return goal ?? entries.find((e) => !/^(?:my name is|call me|मेरा नाम) /iu.test(e.text))
}
export function nextStep(
  entry: MemoryItem,
  who: number,
  lang: number,
  t: (key: string) => string,
  now = Date.now(),
) {
  const text = entry.text
  const fallback = t(['What’s next?', 'Tell me more.', 'Want to talk about it?'][who])
  if (lang !== 1 && lang !== 2) return fallback
  if (
    new Date(entry.at).toDateString() !== new Date(now).toDateString() &&
    /\b(?:today|tomorrow|tonight)\b|आज |कल /iu.test(text)
  )
    return fallback
  const hi = lang === 2
  if (/\b(?:interview|audition)\b|इंटरव्यू/iu.test(text))
    return hi
      ? 'अभ्यास करें। 30 सेकंड में बताएं कि आप क्या करना चाहते हैं और क्यों।'
      : 'Try this opener aloud. “Here’s one thing I’ve made that I’m proud of.” What would you say in the next 30 seconds?'
  if (/\b(?:presentation|viva|speech)\b|प्रस्तुति/iu.test(text))
    return hi
      ? 'एक वाक्य पूरा करें। “आज की सबसे ज़रूरी बात है…”'
      : 'Try finishing this first line out loud. “The one thing I want you to take away today is…”'
  if (/\b(?:exam|test|revision|quiz)\b|परीक्षा/iu.test(text))
    return hi
      ? 'बिना नोट्स देखे बताएं। मुख्य विचार क्या है? उसका एक उदाहरण क्या है?'
      : 'Close your notes. What’s the main idea in your own words? What’s one example of it?'
  if (/\b(?:learning|learn|practice|practise|training|started|habit)\b|सीख|अभ्यास/iu.test(text))
    return hi
      ? 'आज बस पाँच मिनट के लिए एक छोटी चीज़ का दो बार अभ्यास करें।'
      : 'Pick one tiny part. Try it twice in five minutes and notice what got easier.'
  return fallback
}
export function followPrompt(
  entry: MemoryItem,
  who: number,
  lang: number,
  t: (key: string) => string,
  now = Date.now(),
  upcoming = false,
) {
  const { at, text } = entry
  const nextDay = new Date(at).toDateString() !== new Date(now).toDateString()
  const hindi = lang === 2
  if (lang !== 1 && !hindi) return t(['What’s next?', 'What happened next?', 'Want to talk about it?'][who])
  if (!upcoming && nextDay && /\b(?:today|tomorrow|tonight)\b|आज |कल /iu.test(text)) {
    if (hindi) return 'पिछली बार की बात पर कुछ नया हुआ?'
    return [
      'Quick check-in! How did it go?',
      'What happened next? I’m curious.',
      'How are you feeling about it now?',
    ][who]
  }
  if (/\b(?:interview|presentation|viva|audition|speech)\b|इंटरव्यू|प्रस्तुति/iu.test(text))
    return hindi
      ? 'पहली लाइन का अभ्यास करें?'
      : [
          'Want a 30-second practice round?',
          'Shall we draft your opening line?',
          'Want to rehearse one line together?',
        ][who]
  if (/\b(?:exam|test|revision|quiz)\b|परीक्षा/iu.test(text))
    return hindi
      ? 'दो सवालों से अभ्यास शुरू करें?'
      : [
          'Two quick practice questions?',
          'Which topic could use a second look?',
          'Want to start with one easy question?',
        ][who]
  if (/\b(?:learning|learn|practice|practise|training|started|habit)\b|सीख|अभ्यास/iu.test(text))
    return hindi
      ? 'आज पाँच मिनट अभ्यास करें?'
      : [
          'Got five minutes for a mini challenge?',
          'What would you like to try next?',
          'Want a gentle five-minute practice?',
        ][who]
  return hindi
    ? ['एक छोटा कदम उठाएँ?', 'फिर क्या हुआ?', 'इस पर और बात करें?'][who]
    : ['Ready for a tiny next step?', 'How’s this chapter going?', 'Want to pick this up again?'][who]
}
