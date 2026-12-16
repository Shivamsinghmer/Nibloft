import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Alert } from '../services/dialogs'
import { AppState } from 'react-native'
import { draftStep, type Provider } from '../services/api'
import type { Task, Preferences } from '../model'

type Work = { run: string; task: string }
export function useAgentWork(
  prefs: Preferences,
  live: boolean,
  provider: Provider,
  language: string,
  t: (key: string) => string,
  tasks: Task[],
  setTasks: Dispatch<SetStateAction<Task[]>>,
) {
  const { who, level } = prefs
  const [work, status] = useState<Work | null>(null)
  const job = useRef<AbortController | null>(null)
  const current = useRef(tasks)
  current.current = tasks
  const enabled = live && provider === 'Sarvam' && level >= 5
  const context = useRef(0)
  function cancelWork() {
    job.current?.abort()
    job.current = null
    status(null)
  }
  useEffect(() => {
    cancelWork()
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') cancelWork()
    })
    return () => {
      context.current++
      job.current?.abort()
      sub.remove()
    }
  }, [who, level, language, enabled])
  async function startWork(run: string, allowed: Task[], epoch: number) {
    if (!enabled || epoch !== context.current || job.current || AppState.currentState !== 'active') return
    const controller = new AbortController()
    job.current = controller
    const history: string[] = []
    try {
      for (const item of allowed) {
        if (controller.signal.aborted) return
        if (!current.current.some((v) => v === item && !v.done && !v.result)) continue
        status({ run, task: item.id })
        const timeout = setTimeout(() => controller.abort(), 34000)
        let result: string
        try {
          result = await draftStep({ who, level, language }, item.name, history, controller.signal)
        } finally {
          clearTimeout(timeout)
        }
        if (job.current !== controller || controller.signal.aborted) return
        setTasks((prev) => prev.map((v) => (v === item ? { ...v, result } : v)))
        history.push(item.name, result)
      }
    } catch {
      if (job.current === controller) Alert.alert(t('Couldn’t connect. Try again.'))
    } finally {
      if (job.current === controller) {
        job.current = null
        status(null)
      }
    }
  }
  function reviewWork(run: string) {
    if (!enabled || job.current) return
    const allowed = tasks.filter((v) => v.run === run && !v.result && !v.done)
    if (!allowed.length) return
    const epoch = context.current
    const notice =
      language === 'en-IN'
        ? 'Send these task titles to the AI service for a draft or checklist for each one? Results stay in My day. You decide when the real tasks are done.'
        : language === 'hi-IN'
          ? 'हर काम का मसौदा या सूची बनाने के लिए ये शीर्षक AI सेवा को भेजें? नतीजे मेरे दिन में रहेंगे।'
          : t(
              'Live chat is for adults. Your messages and recent conversation will be sent to the AI provider. Do not include personal details.',
            )
    Alert.alert(
      t('My tasks') + ' · ' + allowed.length,
      notice + '\n\n' + allowed.map((v, i) => i + 1 + '. ' + v.name).join('\n'),
      [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Start'), onPress: () => void startWork(run, allowed, epoch) },
      ],
    )
  }
  return { work, reviewWork, cancelWork, canWork: enabled }
}
