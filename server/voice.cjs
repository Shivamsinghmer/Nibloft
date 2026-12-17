'use strict'
const { WebSocket, WebSocketServer } = require('ws')
const { pipeline } = require('node:stream/promises')
const { Readable } = require('node:stream')
const { spokenText } = require('../src/services/spokenText.ts')

// All provider addresses, model IDs, voices and audio formats are server-owned.
const { globalListen, world } = require('./international.cjs')
const languages = require('../src/data/languages.json')
const supported = (code) => languages.some((row) => row[0] === code)
const voices = [
  { speaker: 'simran_enhi_companion', pace: 1.06, pitch: 0.14 },
  { speaker: 'shubh_enhi_companion', pace: 0.97, pitch: -0.09 },
  { speaker: 'ishita_enhi_companion', pace: 1, pitch: 0.07 },
]
// Bulbul personas are language-specific where available. Keep pace and pitch per character.
const regional = {
  'bn-IN': ['bimal_bn_suspense', 'arnab_bn_conversation', 'roopa_bn_conversational'],
  'gu-IN': ['pooja_gu_customer', 'bhavik_gu_conversation', 'pooja_gu_conversational'],
  'kn-IN': ['chaitra_kn_conversation', 'chetan_kn_conversation', 'suchitra_kn_narration'],
  'mr-IN': ['rupali_mr_stories', 'mukul_mr_stories', 'ishita_mr_conversational'],
  'pa-IN': ['anand_pa_conversation', 'jaspal_pa_banking', 'harpreet_pa_narration'],
  'ta-IN': ['aravind_ta_ads', 'gokul_ta_narration', 'vijay_ta_narration'],
  'te-IN': ['pooja_te_conversation', 'tarun_te_narration', 'kavitha_te_narration'],
}
const validLevel = (n) => [5, 6, 7].includes(n)
function listenURL(language, stream = 'balanced') {
  const url = new URL('wss://api.sarvam.ai/speech-to-text-realtime/ws')
  url.search = new URLSearchParams({
    model: 'saaras:v4',
    language_code: language === 'od-IN' ? 'or-IN' : language === 'hinglish' ? 'hi-IN' : language,
    encoding: 'linear16',
    sample_rate: '16000',
    mode: language === 'hinglish' ? 'codemix' : 'transcribe',
    endpointing: 'manual',
    stream_type: stream,
  })
  return url.href
}
function attachVoice(app, key, dial = (url, options) => new WebSocket(url, options), international = '') {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false })
  let active = 0
  app.on('upgrade', (req, socket, head) => {
    const host = '127.0.0.1:' + socket.localPort
    const deny = () => socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    if (
      (!key && !international) ||
      req.headers.host !== host ||
      req.headers.origin !== 'http://' + host ||
      active >= 3
    )
      return deny()
    const language = /^\/listen\?level=[567]&lang=([a-zA-Z-]+)$/.exec(req.url)?.[1]
    const globalRoute = world(language) || !key
    if (!supported(language) || (globalRoute && !international)) return deny()
    wss.handleUpgrade(req, socket, head, (client) => {
      active++
      if (globalRoute) return globalListen(client, international, dial, () => active--)
      let upstream,
        ready = false,
        done = false,
        ended = false,
        total = 0
      function tell(event, text = '', language) {
        if (client.readyState === 1) client.send(JSON.stringify({ event, text, language }))
      }
      function finish(error) {
        if (done) return
        done = true
        active--
        clearTimeout(timer)
        if (error) tell('error', error)
        if (upstream?.readyState === 1) upstream.send(JSON.stringify({ event: 'end' }))
        upstream?.close()
        client.close()
      }
      const timer = setTimeout(() => finish('timeout'), 60000)
      client.on('error', () => finish())
      client.on('close', () => finish())
      try {
        upstream = dial(listenURL(language), {
          headers: { 'api-subscription-key': key },
          handshakeTimeout: 9000,
          maxPayload: 256 * 1024,
          perMessageDeflate: false,
        })
      } catch {
        return finish('unavailable')
      }
      upstream.on('error', () => finish('unavailable'))
      upstream.on('close', () => finish('disconnected'))
      upstream.on('message', (bytes) => {
        if (done) return
        let msg
        try {
          msg = JSON.parse(bytes.toString())
        } catch {
          return finish('format')
        }
        if (msg.event === 'session.begin' && !ready) {
          ready = true
          upstream.send(JSON.stringify({ event: 'speech_start' }))
          tell('ready')
        }
        if (msg.event === 'error') return finish('unavailable')
        if (['transcript.partial', 'transcript.final'].includes(msg.event)) {
          const text = typeof msg.text === 'string' ? msg.text.trim() : ''
          if (text.length > 700) return finish('too-long')
          if (msg.event === 'transcript.partial') {
            if (text) tell('partial', text)
          } else {
            const detected = msg.language === 'or-IN' ? 'od-IN' : msg.language
            tell('final', text, supported(detected) && !world(detected) ? detected : undefined)
            finish()
          }
        }
      })
      client.on('message', (bytes, binary) => {
        if (done || !ready || ended || upstream.readyState !== 1) return finish('format')
        if (!binary) {
          if (bytes.toString() !== 'finish') return finish('format')
          ended = true
          upstream.send(JSON.stringify({ event: 'speech_end' }))
          return
        }
        total += bytes.length
        if (!bytes.length || bytes.length % 2 || total > 32000 * 46 || upstream.bufferedAmount > 128000)
          return finish('limit')
        upstream.send(JSON.stringify({ event: 'audio_input', audio: bytes.toString('base64') }))
      })
    })
  })
}
function speechConfig({ who, text, language }, stream) {
  return {
    language_code: language === 'hinglish' ? 'hi-IN' : language,
    ...voices[who],
    speaker: regional[language]?.[who] || voices[who].speaker,
    output_audio_codec: 'linear16',
    speech_sample_rate: 24000,
    enable_preprocessing: !stream || /[0-9@%₹$]|\b[A-Z]{2,}\b/.test(text),
  }
}
async function speechBody(input, key, request, signal, stream) {
  const payload = { model: 'bulbul:v4-flash', text: spokenText(input.text), ...speechConfig(input, stream) }
  const upstream = await request('https://api.sarvam.ai/text-to-speech/stream', {
    method: 'POST',
    headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  })
  if (
    !upstream.ok ||
    !upstream.body ||
    !/^audio\/(pcm|l16)|^application\/octet-stream/i.test(upstream.headers.get('content-type') || '')
  )
    throw Error('speech unavailable')
  return upstream.body
}

async function speak({ level, who, text, language }, key, request, res, end, signal, stream = false) {
  if (
    !validLevel(level) ||
    ![0, 1, 2].includes(who) ||
    !supported(language) ||
    language === 'auto' ||
    typeof text !== 'string' ||
    !text.trim() ||
    text.length > 3000
  )
    return end(400, {})
  try {
    const body = await speechBody({ who, text, language }, key, request, signal, stream)
    res.writeHead(200, {
      'Content-Type': stream ? 'application/x-nibloft-call' : 'audio/pcm',
      'X-Audio-Rate': '24000',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    })
    // Frame the validated reply in the body so it never appears in HTTP logs.
    if (stream) res.write(JSON.stringify({ reply: text }) + '\n')
    await pipeline(Readable.fromWeb(body), res, { signal })
  } catch {
    if (!res.headersSent && !res.destroyed) return end(502, {})
    res.destroy()
  }
}
module.exports = { attachVoice, speak, listenURL, speechBody, speechConfig }
