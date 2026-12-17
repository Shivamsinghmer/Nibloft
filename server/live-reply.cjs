'use strict'
const { buildMessages } = require('./messages.cjs')
const { chat } = require('./sarvam.cjs')
const { speechBody } = require('./voice.cjs')
const {
  containsSecret,
  unsafeReply,
  unsafeInstruction,
  underageDisclosure,
  urgent,
} = require('../supabase/functions/_shared/guardrails.ts')

const callStyle =
  ' Live call. Treat fragments after a pause as one thought. Answer directly in one natural sentence of up to ten words. For feelings, acknowledge the specific experience. For stories, tell one tiny tale with an ending. Skip preambles, follow-up questions and claims of performing actions.'

// Only ordinary conversation can take the shortcut. Never invoke tools here,
// even when an apparent question turns out to be a request for an action.
function conversational({ who, history }, text) {
  if (
    ![0, 1, 2].includes(who) ||
    !Array.isArray(history) ||
    history.length > 10 ||
    history.length % 2 ||
    !text ||
    text.length > 700 ||
    [text, ...history].some(
      (s) =>
        typeof s !== 'string' ||
        s.length > 3000 ||
        containsSecret(s) ||
        unsafeInstruction(s) ||
        underageDisclosure(s) ||
        urgent(s),
    )
  )
    return false
  if (
    /\b(remind|remember|timer|alarm|schedule|send|email|slack|calendar|gmail|tasks?|drive|docs|slides|sheets|open|delete|stop|pause|cancel|share|create|plan|set|undo)\b|रिमाइंडर|भेजो|याद दिला|रुको/iu.test(
      text,
    )
  )
    return false
  return /^(?:why|how|what|when|who|where|which|explain|tell|give|can|is|does|do|are|could|would|i|my|we|it|that|and|then|but|yes|no|kya|kyun|kaise|mujhe|ek)\b|^[\u0900-\u097f]/iu.test(
    text,
  )
}

function liveReplies(key, request, reserve) {
  return (context, text, signal, emit) => {
    if (!context || !conversational(context, text)) return
    const release = reserve()
    if (!release) return
    return async (confirmed) => {
      try {
        const { level, who, language, history } = context
        const messages = buildMessages(
          { level, who, language, history, text, mode: 'auto', spoken: true },
          false,
        )
        messages[0].content += callStyle
        const started = performance.now()
        const reply = await chat(key, request, messages, signal, undefined, false, true)
        const generated = performance.now()
        if (confirmed && !(await confirmed)) return
        if (signal.aborted || typeof reply !== 'string' || !reply.trim() || unsafeReply(reply))
          throw Error('reply')
        const line = reply.trim().replace(/([.!।])\s+[^.!?।]+\?$/u, '$1')
        const body = await speechBody({ who, text: line, language }, key, request, signal, true)
        let bytes = 0
        for await (const chunk of body) {
          if (signal.aborted || (bytes += chunk.length) > 1152000) throw Error('audio')
          for (let i = 0; i < chunk.length; i += 12000) {
            emit({
              event: 'audio',
              data: Buffer.from(chunk.subarray(i, i + 12000)).toString('base64'),
              ...(bytes === chunk.length && !i
                ? {
                    reply: line,
                    generationMs: Math.round(generated - started),
                    speechMs: Math.round(performance.now() - generated),
                  }
                : {}),
            })
          }
        }
        if (bytes < 4800 || bytes % 2) throw Error('incomplete')
        emit({ event: 'done' })
      } catch {
        if (!signal.aborted && (!confirmed || (await confirmed))) emit({ event: 'unavailable' })
      } finally {
        release()
      }
    }
  }
}
module.exports = { liveReplies, callStyle }
