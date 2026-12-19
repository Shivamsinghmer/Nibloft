'use strict'
const languages = require('../src/data/languages.json')
const { containsSecret } = require('../supabase/functions/_shared/guardrails.ts')
const { tools, proposal } = require('./tools.cjs')
const model = 'sarvam-105b-conversations'
const base = 'https://api.sarvam.ai'
const auth = (key) => ({ 'api-subscription-key': key })

// For single factual questions request a single answer. Resolve on a full
// sentence only, never a partial word or an abbreviation. Continue draining
// the short response so the next turn can reuse the connection.
function spokenSentence(body, signal) {
  return new Promise((resolve, reject) => {
    async function receive() {
      let pending = '',
        answer = '',
        total = 0,
        ended = false
      for await (const part of body.pipeThrough(new TextDecoderStream())) {
        if (signal.aborted || (total += part.length) > 131072) throw Error('voice stream')
        pending += part
        const lines = pending.split('\n')
        pending = lines.pop()
        for (const row of lines) {
          if (!row.startsWith('data:')) continue
          const data = row.slice(5).trim()
          if (data === '[DONE]') {
            ended = true
            continue
          }
          const choice = JSON.parse(data).choices?.[0]
          if (choice?.finish_reason === 'stop') ended = true
          const token = choice?.delta?.content
          if (typeof token !== 'string' || !token) continue
          answer += token
          if (answer.length > 3000) throw Error('voice length')
          const sentence = answer.trimStart().match(/^([^.!?।\n]{15,}[.!।])(?=\s)/u)?.[1]
          if (
            sentence &&
            sentence.split(/\s+/).length >= 5 &&
            !/\b(?:\w{1,3}|prof|approx)\.$/iu.test(sentence)
          )
            resolve(sentence)
        }
      }
      if (!ended || !answer.trim()) throw Error('incomplete voice reply')
      resolve(answer.trim())
    }
    receive().catch(reject)
  })
}

async function chat(key, request, messages, signal, localTime, plan = false, spoken = false) {
  const enabled = typeof localTime === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(localTime)
  const choosingPlan =
    enabled &&
    (plan ||
      /^(?:please |can you |help me )?(?:make (?:me )?(?:a |an )?(?:\d+[- ]step )?(?:plan|checklist)|plan (?:my|a|the)|break .+ (?:down|into)|add .+ (?:to my day|to my tasks))/i.test(
        messages.at(-1).content.trim(),
      ))
  if (enabled)
    messages[0].content +=
      ' The device local time is ' +
      localTime +
      '. Use tools for explicit requests to plan, add tasks, show the agenda, open an activity or set reminders. Include times only when requested. Ask a question for a missing or ambiguous reminder time. Never claim an action is done. Offer no tools during emotional support or casual chat. Keep titles in the selected language.'
  // A restatement such as "explain it simply" is still one question.
  // Keep compound, sensitive and narrative requests on the full reply path.
  const question = messages
    .at(-1)
    .content.trim()
    .replace(
      /[?.!,]?\s+(?:please )?(?:explain (?:it )?simply|in simple (?:terms|words)|in brief|briefly)[.!?]*$/i,
      '',
    )
  const single =
    spoken &&
    !enabled &&
    /^(?:what|why|when|where|who|which|explain|tell me about|how (?:does|do|many|much|far|long))\b/i.test(
      question,
    ) &&
    !/\b(?:and|or|my|me|i|we|should|steps|list|story|advice|health|medicine|dose)\b|\?.+\w/i.test(
      question.replace(/^tell me about\s+/i, ''),
    )
  const result = await request(base + '/v2/chat/completions', {
    method: 'POST',
    headers: { ...auth(key), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages:
        single && messages[0].role === 'system'
          ? messages.map((m, i) =>
              i === 0
                ? {
                    ...m,
                    content:
                      m.content + ' Answer the whole question in one short sentence. Use everyday words.',
                  }
                : m,
            )
          : messages,
      max_tokens: enabled ? 640 : spoken ? 96 : 280,
      ...(single ? { stream: true } : {}),
      ...(enabled
        ? {
            tools,
            tool_choice: choosingPlan ? { type: 'function', function: { name: 'propose_plan' } } : 'auto',
          }
        : {}),
    }),
    signal,
  })
  if (enabled && [400, 422].includes(result.status)) return chat(key, request, messages, signal)
  if (!result.ok) return null
  if (single && result.headers.get('content-type')?.includes('text/event-stream')) {
    return spokenSentence(result.body, signal)
  }
  const message = (await result.json()).choices?.[0]?.message
  if (enabled && message?.tool_calls?.length) {
    const action = proposal(message)
    if (
      action?.action.type === 'plan' &&
      !/(remind|alert|notif|alarm|schedule|every day|daily|याद|रोज़)/i.test(messages.at(-1).content)
    ) {
      for (const step of action.action.steps) step.when = 'none'
    }
    return action
  }
  const content = message?.content
  return typeof content === 'string' ? content.trim().slice(0, 3000) : null
}

// Live turns use the fixed 16 kHz mono PCM layout written by toWave.
function validTurn(clip) {
  return (
    clip.length >= 3244 &&
    clip.length % 2 === 0 &&
    clip.toString('latin1', 0, 4) === 'RIFF' &&
    clip.readUInt32LE(4) === clip.length - 8 &&
    clip.toString('latin1', 8, 16) === 'WAVEfmt ' &&
    clip.readUInt32LE(16) === 16 &&
    clip.readUInt16LE(20) === 1 &&
    clip.readUInt16LE(22) === 1 &&
    clip.readUInt32LE(24) === 16000 &&
    clip.readUInt32LE(28) === 32000 &&
    clip.readUInt16LE(32) === 2 &&
    clip.readUInt16LE(34) === 16 &&
    clip.toString('latin1', 36, 40) === 'data' &&
    clip.readUInt32LE(40) === clip.length - 44
  )
}
// Android voice notes are AAC in an MP4 movie. Read the movie header, never a client duration field.
function clipSeconds(clip, wave) {
  if (wave) return Math.ceil((clip.length - 44) / 32000)
  const pos = clip.indexOf('mvhd', 12)
  if (pos < 0 || pos + 36 > clip.length || clip[pos + 4] > 1) return 0
  const wide = clip[pos + 4] === 1
  const offset = pos + (wide ? 24 : 16)
  const scale = clip.readUInt32BE(offset)
  const duration = wide ? Number(clip.readBigUInt64BE(offset + 4)) : clip.readUInt32BE(offset + 4)
  return scale ? Math.ceil(duration / scale) : 0
}
async function transcribe(req, url, key, request, signal, end, meter) {
  const language = url.searchParams.get('language')
  const regional = languages.some(
    ([code, , , , , provider]) => code === language && code !== 'auto' && provider !== 'world',
  )
  if (!['5', '6', '7'].includes(url.searchParams.get('level')) || !regional) return end(400, {})
  if (!key) return end(503, {})
  const wave = req.headers['content-type'] === 'audio/wav'
  if (!wave && req.headers['content-type'] !== 'audio/mp4') return end(415, {})
  const maxSize = 1500000
  if (Number(req.headers['content-length']) > maxSize) return end(413, {})
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxSize) return end(413, {})
    chunks.push(chunk)
  }
  const clip = Buffer.concat(chunks)
  if (wave ? !validTurn(clip) : clip.length < 12 || clip.toString('ascii', 4, 8) !== 'ftyp')
    return end(400, {})
  if (meter) {
    const seconds = clipSeconds(clip, wave)
    if (seconds < 1 || seconds > 46) return end(400, {})
    if (!(await meter(seconds))) return
  }
  const form = new FormData()
  form.set(
    'file',
    new Blob([clip], { type: wave ? 'audio/wav' : 'audio/mp4' }),
    wave ? 'turn.wav' : 'voice.m4a',
  )
  form.set('model', 'saaras:v4')
  form.set('language_code', language)
  form.set('mode', 'transcribe')
  try {
    const result = await request(base + '/speech-to-text', {
      method: 'POST',
      headers: auth(key),
      body: form,
      signal,
    })
    if (!result.ok) return end(502, {})
    const { transcript } = await result.json()
    if (typeof transcript !== 'string' || !transcript.trim() || transcript.trim().length > 700)
      return end(422, {})
    if (containsSecret(transcript)) return end(422, {})
    return end(200, { transcript: transcript.trim() })
  } catch {
    return end(502, {})
  }
}
module.exports = { chat, model, transcribe }
