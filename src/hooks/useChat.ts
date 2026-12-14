import { useEffect, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { intentOf, moods, responseFor, reaction, recentChat, type Message, type Preferences } from '../model'
import { ask } from '../services/api'

import { type Language } from '../services/language'
import type { useSpeech } from './useSpeech'
export function useChat(
  prefs: Preferences,
  { match, t, example, language, greeting, provider }: Language,
  { speak, stop, speakReply }: ReturnType<typeof useSpeech>,
  showChat: () => void,
  chatVisible: boolean,
) {
  const { who, level } = prefs
  const audible = useRef(false)
  audible.current = chatVisible && prefs.sound
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, write] = useState('')
  const [listening, listen] = useState(false)
  const [live, connect] = useState(false)
  const [waiting, wait] = useState(false)
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])
  function clearChat() {
    job.current?.abort()
    job.current = null
    wait(false)
    stop()
    setMessages([])
    write('')
    listen(false)
  }
  async function send(value: string, forced?: number, mode = false) {
    const text = value.trim()
    if (!text || waiting || job.current) return
    stop()
    const fromDraft = value === draft
    if (fromDraft) write('')
    showChat()
    const intent = intentOf(text, match)
    const mine: Message = { text, mine: true }
    const quiet = mode || intent === 'listen' || listening
    if (quiet) listen(true)
    let answer: Message
    if (live && level >= 5 && intent !== 'danger') {
      mine.remote = true
      const controller = new AbortController()
      job.current = controller
      const timer = setTimeout(() => controller.abort(), 35000)
      setMessages([...messages, mine])
      wait(true)
      try {
        const reply = await ask(
          { who, level, language: language[0] },
          text,
          recentChat(messages),
          quiet,
          provider,
          controller.signal,
        )
        if (job.current !== controller) return
        answer = { mine: false, text: reply, remote: true }
      } catch {
        if (job.current !== controller) return
        setMessages(messages)
        if (fromDraft) write((current) => current || text)
        Alert.alert(t('Couldn’t connect. Try again.'))
        return
      } finally {
        clearTimeout(timer)
        if (job.current === controller) {
          job.current = null
          wait(false)
        }
      }
    } else {
      const side =
        forced ??
        (text === example(0) || intent === 'happy'
          ? 0
          : text === example(1) || ['sad', 'worry', 'tired', 'lonely', 'angry'].includes(intent)
            ? 1
            : intent === 'hi'
              ? 2
              : -1)
      answer =
        side >= 0 && !quiet && intent !== 'danger'
          ? { mine: false, text: side === 2 ? greeting : example(side, true), scene: side }
          : { mine: false, text: t(responseFor(intent, who, messages.length / 2, quiet)) }
    }
    answer.motion = reaction(intent, quiet)
    setMessages([...messages, mine, answer])
    if (answer.remote && audible.current) void speakReply(answer.text)
    if (prefs.sound && answer.scene !== undefined) speak(who, answer.scene)
  }
  const choose = (i: number) => {
    if (!waiting) void send(t(moods[i]), [0, 5].includes(i) ? 0 : [2, 3, 4, 6].includes(i) ? 1 : -1)
  }
  return { messages, draft, write, listening, listen, live, connect, waiting, clearChat, send, choose }
}
