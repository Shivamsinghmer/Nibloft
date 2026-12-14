// Local prototype server. Run with Node 22+ and optionally SARVAM_API_KEY or OPENAI_API_KEY.
const http = require('node:http')
const { world, globalChat, globalSpeak } = require('./international.cjs')
const { buildMessages, replyLanguage } = require('./messages.cjs')
const { attachVoice, speak } = require('./voice.cjs')
function server(key = process.env.SARVAM_API_KEY, request = fetch, dial, international = '') {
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
      return end(200, { regional: Boolean(key), international: Boolean(international) })
    if ((!key && !international) || !['/chat', '/speak'].includes(req.url) || req.method !== 'POST')
      return end(404, {})
    if (req.headers.origin !== 'http://' + host || req.headers['content-type'] !== 'application/json')
      return end(403, {})
    try {
      let raw = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > 28000) return end(413, {})
      }
      const input = JSON.parse(raw)
      const controller = new AbortController()
      res.on('close', () => controller.abort())
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30000)])
      const globalRoute = world(input.language) || !key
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
        const upstream = await request('https://api.sarvam.ai/v2/chat/completions', {
          method: 'POST',
          headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'sarvam-105b-conversations', messages, max_tokens: 280 }),
          signal,
        })
        if (!upstream.ok) return end(502, {})
        const reply = (await upstream.json()).choices[0].message.content.trim()
        return reply ? end(200, { reply: reply.slice(0, 3000) }) : end(502, {})
      } catch {
        return end(502, {})
      }
    } catch {
      return end(400, {})
    }
  })

  attachVoice(app, key, dial, international)
  return app
}
module.exports = server
if (require.main === module) {
  const port = Number(process.env.PORT || 8295)
  server(process.env.SARVAM_API_KEY, fetch, undefined, process.env.OPENAI_API_KEY).listen(
    port,
    '127.0.0.1',
    () => console.log('Nibloft local API listening on http://127.0.0.1:' + port),
  )
}
