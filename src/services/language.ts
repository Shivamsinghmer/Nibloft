import { languages } from '../data/catalog'
import connected from '../data/connected-copy.json'
import googleCopy from '../data/google-copy.json'
import alertCopy from '../data/alert-copy.json'
import agentCopy from '../data/agent-copy.json'
import signalCopy from '../data/signal-copy.json'
import flowCopy from '../data/workflow-copy.json'
import writes from '../data/write-copy.json'
import reset from '../data/reset-copy.json'
import studentCopy from '../data/student-copy.json'
import recovery from '../data/recovery-copy.json'
import labels from '../data/labels.json'
import phrases from '../data/phrases.json'
import play from '../data/play-copy.json'
import { providerFor } from './api'
import { names } from '../model'

const intros = [
  'Zip zip! I’m Zippy! Bet I can make you grin in three, two, one!',
  'Oh! Folio here. Tiny mystery! Where did I leave my thinking hat?',
  'Psst. It’s Inky. I saved you a little patch of sky.',
]
const copy = labels as Record<string, Record<string, string>>

export function getLanguage(lang: number, who: number) {
  const language = languages[lang]
  const [code, , , , samples] = language
  const languageKey = code.split('-')[0],
    rtl = ['ar', 'he', 'fa', 'ur'].includes(languageKey)
  const appLabels = (connected as Record<string, string[]>)[languageKey]
  const t = (key: string) =>
    studentCopy[lang - 1]?.[studentCopy[0].indexOf(key)] ||
    reset[lang - 1]?.[reset[0].indexOf(key)] ||
    recovery[lang - 1]?.[recovery[0].indexOf(key)] ||
    copy[languageKey]?.[key] ||
    appLabels?.[connected.en.indexOf(key)] ||
    googleCopy[lang - 1]?.[googleCopy[0].indexOf(key)] ||
    writes[lang - 1]?.[writes[0].indexOf(key)] ||
    alertCopy[lang - 1]?.[alertCopy[0].indexOf(key)] ||
    agentCopy[lang - 1]?.[agentCopy[0].indexOf(key)] ||
    signalCopy[lang - 1]?.[signalCopy[0].indexOf(key)] ||
    (key === flowCopy[0] && flowCopy[lang - 1]) ||
    key
  const match = (phrases as Record<string, Record<string, string[]>>)[languageKey]
  const words = (play as Record<string, Record<string, string>>)[languageKey] || play.en
  const greeting = match?.hello[who] || intros[who],
    locale = code,
    name = names[who]
  const example = (side: number, reply = false) => (samples ?? [])[4 * side + (reply ? 1 + who : 0)]
  const provider = providerFor(language[5] === 'world')
  return {
    t,
    rtl,
    match,
    words,
    greeting,
    locale,
    name,
    example,
    language,
    provider,
    regional: language[5] !== 'world',
    canPlan: provider === 'Sarvam',
  }
}
export type Language = ReturnType<typeof getLanguage>
