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

async function* speechChunks(synthesis, input, key, request, signal) {
  const stream = synthesis?.stream(input, signal)
  if (stream) {
    let started = false
    try {
      for await (const chunk of stream) {
        started = true
        yield chunk
      }
      return
    } catch (error) {
      // Do not repeat audio or resume a response the caller interrupted.
      if (signal.aborted || started) throw error
    }
  }
  if (!signal.aborted) yield* await speechBody(input, key, request, signal, true)
}

function liveReplies(key, request, reserve, studio) {
  return (context, text, signal, emit) => {
    if (!context || !conversational(context, text)) return
    const release = reserve()
    if (!release) return
    return async (confirmed) => {
      try {
        const { level, who, language, history } = context
        const messages = buildMessages(
          { level, who, language, history, text, companion: context.companion, mode: 'auto', spoken: true },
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
        const audio =
          context.studio &&
          studio &&
          (await studio(
            { who, level, language, text: line, studio: true, companion: context.companion },
            signal,
            true,
            context.paid,
          ))
        const body =
          audio || speechChunks(context.synthesis, { who, text: line, language }, key, request, signal)
        let bytes = 0
        for await (const chunk of body) {
          if (signal.aborted || (bytes += chunk.length) > 1152000) throw Error('audio')
          // Let the phone fill both initial 40 ms buffers from one small
          // message, even when the rest of the frame needs another round trip.
          for (let i = 0; i < chunk.length; ) {
            const size = bytes === chunk.length && !i && chunk.length > 7680 ? 3840 : 12000
            emit({
              event: 'audio',
              data: Buffer.from(chunk.subarray(i, i + size)).toString('base64'),
              ...(bytes === chunk.length && !i
                ? {
                    reply: line,
                    ...(audio ? { studio: true } : {}),
                    generationMs: Math.round(generated - started),
                    speechMs: Math.round(performance.now() - generated),
                  }
                : {}),
            })
            i += size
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
