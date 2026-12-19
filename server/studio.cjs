'use strict'
const { Readable } = require('node:stream')
const { pipeline } = require('node:stream/promises')
const { privateNote, unsafeReply } = require('../supabase/functions/_shared/guardrails.ts')
const { spokenText } = require('../src/services/spokenText.ts')
const { cartoonVoice, performanceText } = require('./cartoon.cjs')
const languages = new Set(require('../src/data/languages.json').map((row) => row[0]))
const cast = ['zippy', 'folio', 'inky']

function studioVoices(env, request) {
  const key = env.FISH_API_KEY?.trim()
  const ids = new Map(
    [...cast, 'lumi', 'dash'].map((name) => [name, env['FISH_VOICE_' + name.toUpperCase()]?.trim()]),
  )
  if (!key || env.FISH_VOICES_ENABLED !== '1') return
  // Only process validated final speech. Never forward the original prompt,
  // memory, tool output, microphone samples or account attributes.
  return async function open(input, signal, live, paid = false) {
    const { who, level, language, companion, text } = input
    if (
      input.studio !== true ||
      ![5, 6, 7].includes(level) ||
      ![0, 1, 2].includes(who) ||
      !languages.has(language) ||
      language === 'sw-KE' ||
      typeof text !== 'string' ||
      !text.trim() ||
      text.length > 3000 ||
      privateNote(text) ||
      unsafeReply(text) ||
      signal.aborted
    )
      return
    if (
      companion !== undefined &&
      !(paid && ((who === 0 && companion === 'dash') || (who === 2 && companion === 'lumi')))
    )
      return
    const name = companion ?? cast[who]
    const reference_id = ids.get(name)
    if (!reference_id || !/^[a-f0-9]{32}$/i.test(reference_id)) return
    const line = performanceText(name, spokenText(text))
    if (!line) return
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), live ? 2200 : 8000)
    let reader
    try {
      const response = await request('https://api.fish.audio/v1/tts', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.any([signal, controller.signal]),
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', model: 's3-pro' },
        body: JSON.stringify({
          reference_id,
          text: line,
          format: 'pcm',
          sample_rate: 24000,
          latency: live ? 'low' : 'normal',
          normalize: true,
        }),
      })
      if (
        !response.ok ||
        !response.body ||
        !/^(audio\/(pcm|l16|raw)|application\/octet-stream)\b/i.test(
          response.headers.get('content-type') || '',
        )
      )
        throw Error('speech')
      reader = response.body.getReader()
      const first = await reader.read()
      if (first.done || !first.value?.length || Buffer.from(first.value.subarray(0, 4)).toString() === 'RIFF')
        throw Error('audio')
      clearTimeout(timeout)
      // Commit only after audio arrives. Never replay a partially spoken sentence.
      return (async function* () {
        const shape = cartoonVoice(name)
        const limit = live ? 1152000 : 7990000
        let bytes = 0,
          written = 0
        try {
          for (let chunk = first; !chunk.done; chunk = await reader.read()) {
            signal.throwIfAborted()
            if ((bytes += chunk.value.length) > limit) throw Error('speech length')
            // Bound synchronous work even for a response delivered all at once.
            for (let i = 0; i < chunk.value.length; i += 12000) {
              signal.throwIfAborted()
              const block = shape(chunk.value.subarray(i, i + 12000))
              if ((written += block.length) > limit) throw Error('speech length')
              if (block.length) yield block
            }
          }
          if (bytes < 4800 || bytes % 2) throw Error('truncated')
          signal.throwIfAborted()
          const tail = shape(Buffer.alloc(0), true)
          if (written + tail.length > limit) throw Error('speech length')
          if (tail.length) yield tail
        } finally {
          await reader.cancel().catch(() => {})
        }
      })()
    } catch {
      controller.abort()
      await reader?.cancel().catch(() => {})
      signal.throwIfAborted()
      return undefined
    } finally {
      clearTimeout(timeout)
    }
  }
}

async function sendStudio(body, res, signal, reply) {
  res.writeHead(200, {
    'Content-Type': reply ? 'application/x-nibloft-call' : 'audio/pcm',
    'X-Audio-Rate': '24000',
    'X-Nibloft-Voice': 'studio',
    'Cache-Control': 'no-store',
    'X-Accel-Buffering': 'no',
  })
  try {
    if (reply) res.write(JSON.stringify({ reply, studio: true }) + '\n')
    await pipeline(Readable.from(body), res, { signal })
  } catch {
    res.destroy()
  }
}
module.exports = { studioVoices, sendStudio }
