import { useEffect, useRef, useState } from 'react'
import { Alert } from 'react-native'
import {
  intentOf,
  moods,
  responseFor,
  conversationMotion,
  recentChat,
  type Message,
  type Preferences,
} from '../model'
import { agentReply } from '../services/api'
import {
  activityNames,
  localAction,
  localTime,
  parseAction,
  type Action,
  type Plan,
} from '../services/actions'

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
  const [planning, planMode] = useState(false)
  const cancelled = useRef<AbortController | null>(null)
  function stopRun() {
    cancelled.current = job.current
    job.current?.abort()
  }
  function closePlan(id: string, status: Plan['status']) {
    setMessages((old) =>
      old.map((m) =>
        m.action?.type === 'plan' && m.action.id === id ? { ...m, action: { ...m.action, status } } : m,
      ),
    )
  }
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])
  function clearChat() {
    planMode(false)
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
    const quiet = mode || intent === 'listen' || listening
    const mood =
      forced === 0 || text === example(0) ? 'happy' : forced === 1 || text === example(1) ? 'sad' : ''
    const expression = conversationMotion(intent || mood, quiet, text)
    const mine: Message = { text, mine: true, motion: expression }
    if (quiet) {
      listen(true)
      planMode(false)
    }
    let answer: Message
    const wantsPlan = planning && fromDraft && !quiet && level >= 5
    const actionLabel = (action: Action) =>
      t(action.type === 'plan' ? 'My little plan' : activityNames[action.type])
    let local = level >= 5 && !quiet && intent !== 'danger' ? localAction(text, Date.now()) : undefined
    if (wantsPlan && (!live || provider !== 'Sarvam') && !local && intent !== 'danger') {
      const titles = text
        .split(/[;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      if (titles.length && titles.length <= 6 && titles.every((s) => s.length <= 110)) {
        local = { type: 'plan', id: 'run-' + Date.now(), steps: titles.map((title) => ({ title })) }
      } else {
        write(text)
        Alert.alert(
          t('My little plan'),
          language[0] === 'en-IN'
            ? 'Separate up to six tasks with a semicolon. Each task can have up to 110 characters.'
            : t('Add a task') + ' · 1–6 × 110',
        )
        return
      }
    }
    if (local) {
      answer = { mine: false, text: actionLabel(local), action: local }
    } else if (live && level >= 5 && intent !== 'danger') {
      mine.remote = true
      const controller = new AbortController()
      job.current = controller
      const timer = setTimeout(() => controller.abort(), 35000)
      setMessages([...messages, mine])
      wait(true)
      try {
        const result = await agentReply(
          { who, level, language: language[0] },
          text,
          recentChat(messages),
          quiet,
          provider,
          controller.signal,
          localTime(new Date()),
          wantsPlan,
        )
        if (job.current !== controller) return
        if (controller.signal.aborted) throw Error('cancelled')
        const action = quiet ? undefined : parseAction(result.action, Date.now())
        const reply = typeof result.reply === 'string' ? result.reply.trim() : ''
        if (!reply && !action) throw Error('reply')
        answer = { mine: false, text: reply || (action ? actionLabel(action) : ''), remote: true, action }
      } catch {
        if (job.current !== controller) return
        setMessages((current) => current.filter((m) => m !== mine))
        if (fromDraft) write((current) => current || text)
        if (cancelled.current !== controller) Alert.alert(t('Couldn’t connect. Try again.'))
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
    if (fromDraft) planMode(false)
    answer.motion = answer.action ? 5 : expression
    setMessages((current) => [...current.filter((m) => m !== mine), mine, answer])
    if (answer.remote && audible.current) void speakReply(answer.text, answer.motion)
    if (prefs.sound && answer.scene !== undefined) speak(who, answer.scene, expression)
  }
  const choose = (i: number) => {
    if (!waiting) void send(t(moods[i]), [0, 5].includes(i) ? 0 : [2, 3, 4, 6].includes(i) ? 1 : -1)
  }
  return {
    planning,
    planMode,
    stopRun,
    closePlan,
    messages,
    draft,
    write,
    listening,
    listen,
    live,
    connect,
    waiting,
    clearChat,
    send,
    choose,
  }
}
