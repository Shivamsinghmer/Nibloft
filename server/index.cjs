// Local prototype server. Run with Node 22+ and optionally SARVAM_API_KEY or OPENAI_API_KEY.
const sarvam = require('./sarvam.cjs')
const { agentConfig, createSession } = require('./agents.cjs')
const http = require('node:http')
const { world, globalChat, globalSpeak } = require('./international.cjs')
const { buildMessages, replyLanguage } = require('./messages.cjs')
const { attachVoice, speak } = require('./voice.cjs')
function server(
  key = process.env.SARVAM_API_KEY,
  request = fetch,
  dial,
  international = '',
  speechToTextKey = '',
  agents = [],
) {
  key = key?.trim()
  // Existing single-key installations can continue to use one Sarvam subscription.
  const transcriptionKey = speechToTextKey?.trim() || key
  international = international?.trim()
  const app = http.createServer(async (req, res) => {
    const host = '127.0.0.1:' + req.socket.localPort
    const end = (code, obj) => {
      res.writeHead(code, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(obj))
    }
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Frame-Options', 'DENY')
    if (req.headers.host !== host) return end(403, {})
    if (req.method === 'GET' && req.url === '/health')
      return end(200, {
        service: 'nibloft',
        regional: Boolean(key),
        agents: agents.map(Boolean),
        international: Boolean(international),
        model: key ? sarvam.model : null,
      })
    const url = new URL('http://' + host)
    const path = req.url.split('?')[0]
    if (req.method !== 'POST' || !['/chat', '/speak', '/transcribe', '/agent-session'].includes(path))
      return end(404, {})
    if (req.headers.origin !== 'http://' + host) return end(403, {})
    const controller = new AbortController()
    res.on('close', () => controller.abort())
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30000)])
    try {
      if (path === '/transcribe') {
        url.search = req.url.slice(path.length)
        return await sarvam.transcribe(req, url, transcriptionKey, request, signal, end)
      }
      if (!key && !international) return end(404, {})
      if (req.url !== path || req.headers['content-type']?.split(';')[0] !== 'application/json')
        return end(403, {})
      let raw = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > 28000) return end(413, {})
      }
      const input = JSON.parse(raw)
      if (path === '/agent-session') return await createSession(agents, input, request, signal, end)
      const globalRoute = world(input.language) || !key
      if (input.provider !== undefined && input.provider !== (globalRoute ? 'OpenAI' : 'Sarvam'))
        return end(503, {})
      if (globalRoute && !international) return end(503, {})
      if (req.url === '/speak')
        return globalRoute
          ? globalSpeak(input, international, res, end, signal, dial)
          : await speak(input, key, request, res, end, signal)
      const { level, who, text, history, mode = 'auto', language = 'auto' } = input
      if (!replyLanguage(language)) return end(400, {})
      if (
        !['auto', 'listen', 'think', 'play'].includes(mode) ||
        ![5, 6, 7].includes(level) ||
        ![0, 1, 2].includes(who) ||
        typeof text !== 'string' ||
        !text.trim() ||
        text.length > 700 ||
        !Array.isArray(history) ||
        history.length > 10 ||
        history.length % 2 ||
        history.some((t) => typeof t !== 'string' || t.length > 3000)
      )
        return end(400, {})
      const messages = buildMessages({ who, level, mode, language, history, text }, globalRoute)
      try {
        if (globalRoute) {
          const answer = await globalChat(international, request, messages, signal)
          return answer ? end(200, { reply: answer.slice(0, 3000) }) : end(502, {})
        }
        const reply = await sarvam.chat(key, request, messages, signal)
        return reply ? end(200, { reply }) : end(502, {})
      } catch {
        return end(502, {})
      }
    } catch {
      return end(400, {})
    }
  })

  attachVoice(app, transcriptionKey, dial, international)
  return app
}
module.exports = server
function fromEnvironment(env = process.env, request = fetch, dial) {
  return server(
    env.SARVAM_API_KEY || '',
    request,
    dial,
    env.OPENAI_API_KEY,
    env.SARVAM_STT_API_KEY,
    agentConfig(env),
  )
}
module.exports.fromEnvironment = fromEnvironment
if (require.main === module) {
  const port = Number(process.env.PORT || 8295)
  fromEnvironment().listen(port, '127.0.0.1', () =>
    console.log('Nibloft local API listening on http://127.0.0.1:' + port),
  )
}
