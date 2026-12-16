import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import type { Action } from '../services/actions'
import type { startCall } from '../services/call'
import { actionReply } from '../services/actionReply'
import { cleanAnswer, cancelAnswer, questionText, type CallQuestion } from '../services/callQuestions'
import { currentDialog, subscribeDialogs } from '../services/dialogs'
import { useSession } from './useSession'

export function useCallFeedback(last: Action | undefined, connected: boolean) {
  const { t, lang, inCall, question, panel, typing, restricted, answering, setAsking, setAnswering } =
    useSession()
  const dialog = useSyncExternalStore(subscribeDialogs, currentDialog)
  const transport = useRef<ReturnType<typeof startCall> | null>(null)
  const handle = useRef<((text: string) => void) | null>(null)
  const latest = useRef({ inCall, question, panel, typing, restricted, answering })
  const [retry, repeat] = useState<{ question: CallQuestion; attempt: number }>()
  const attempt = retry?.question === question ? retry?.attempt || 0 : 0
  const announced = useRef<Action | undefined>(undefined)
  const result = actionReply(last, t, lang)
  useLayoutEffect(() => {
    latest.current = { inCall, question, panel, typing, restricted, answering }
  })
  function canAnswer() {
    const c = latest.current
    return !!(
      handle.current &&
      c.inCall &&
      c.panel &&
      c.question &&
      c.answering === c.question &&
      !c.restricted &&
      !c.typing &&
      !currentDialog() &&
      AppState.currentState === 'active'
    )
  }
  useEffect(() => {
    if (
      !connected ||
      !inCall ||
      restricted ||
      !last ||
      !result ||
      panel ||
      dialog ||
      announced.current === last
    )
      return
    const abort = new AbortController()
    // Wait for the review sheet to leave and the call transport to unpause.
    const timer = setTimeout(() => {
      if (abort.signal.aborted || !transport.current || currentDialog() || AppState.currentState !== 'active')
        return
      announced.current = last
      void transport.current.speak(result, abort.signal)
    }, 220)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [connected, inCall, restricted, last, result, panel, dialog])
  useEffect(() => {
    if (
      !connected ||
      !question ||
      question.manualPause ||
      !inCall ||
      restricted ||
      !panel ||
      dialog ||
      typing ||
      attempt > 2
    )
      return
    const abort = new AbortController()
    let expire: ReturnType<typeof setTimeout> | undefined
    function close() {
      handle.current = null
      clearTimeout(expire)
      setAnswering(undefined)
      setAsking(undefined)
    }
    const timer = setTimeout(async () => {
      if (!transport.current || currentDialog() || AppState.currentState !== 'active') return
      setAsking(question)
      const played = await transport.current.speak(
        questionText(question.kind, lang, attempt > 0),
        abort.signal,
        true,
      )
      if (abort.signal.aborted) return
      setAsking(undefined)
      if (
        !played ||
        currentDialog() ||
        latest.current.question !== question ||
        AppState.currentState !== 'active'
      )
        return
      handle.current = (raw) => {
        close()
        if (cancelAnswer(raw)) return
        const text = cleanAnswer(raw)
        if (!text || !question.accept(text)) repeat({ question, attempt: attempt + 1 })
      }
      setAnswering(question)
      expire = setTimeout(close, 20000)
    }, 300)
    return () => {
      clearTimeout(timer)
      abort.abort()
      close()
    }
  }, [connected, question, inCall, restricted, panel, dialog, typing, lang, attempt, setAsking, setAnswering])
  return {
    transport,
    canAnswer,
    answer: (text: string) => {
      if (canAnswer()) handle.current?.(text)
    },
    result,
  }
}
