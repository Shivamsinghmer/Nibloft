import { useLayoutEffect, useRef } from 'react'
import type { QuestionKind, CallQuestion } from '../services/callQuestions'
import { useSession } from './useSession'

// A field owns the question only while it is visible in a live call.
// The callback can fill a field or open a preview, never grant approval.
export function useCallQuestion(
  kind: QuestionKind | undefined,
  accept: CallQuestion['accept'],
  scope?: unknown,
) {
  const { inCall, panel, setQuestion, restricted } = useSession()
  const latest = useRef(accept)
  useLayoutEffect(() => {
    latest.current = accept
  })
  useLayoutEffect(() => {
    if (!kind || !inCall || !panel || restricted) return
    const question: CallQuestion = { kind, accept: (s) => latest.current(s) }
    setQuestion(question)
    return () => setQuestion((current) => (current?.accept === question.accept ? undefined : current))
  }, [kind, inCall, panel, restricted, setQuestion, scope])
}
