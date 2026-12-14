'use strict'
const languages = require('../src/data/languages.json')
const model = 'sarvam-105b-conversations'
const base = 'https://api.sarvam.ai'
const auth = (key) => ({ 'api-subscription-key': key })

async function chat(key, request, messages, signal) {
  const result = await request(base + '/v2/chat/completions', {
    method: 'POST',
    headers: { ...auth(key), 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, max_tokens: 280 }),
    signal,
  })
  if (!result.ok) return null
  const content = (await result.json()).choices?.[0]?.message?.content
  return typeof content === 'string' ? content.trim().slice(0, 3000) : null
}

// Only short, user-submitted M4A clips are accepted. Audio stays in memory.
async function transcribe(req, url, key, request, signal, end) {
  const language = url.searchParams.get('language')
  const regional = languages.some(
    ([code, , , , , provider]) => code === language && code !== 'auto' && provider !== 'world',
  )
  if (!['5', '6', '7'].includes(url.searchParams.get('level')) || !regional) return end(400, {})
  if (!key) return end(503, {})
  if (req.headers['content-type'] !== 'audio/mp4') return end(415, {})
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
  if (clip.length < 12 || clip.toString('ascii', 4, 8) !== 'ftyp') return end(400, {})
  const form = new FormData()
  form.set('file', new Blob([clip], { type: 'audio/mp4' }), 'voice.m4a')
  form.set('model', 'saaras:v4')
  form.set('language_code', language === 'hinglish' ? 'hi-IN' : language === 'od-IN' ? 'or-IN' : language)
  form.set('mode', language === 'hinglish' ? 'codemix' : 'transcribe')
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
    return end(200, { transcript: transcript.trim() })
  } catch {
    return end(502, {})
  }
}
module.exports = { chat, model, transcribe }
