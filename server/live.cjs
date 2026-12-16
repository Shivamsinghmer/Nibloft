'use strict'
const { WebSocketServer, WebSocket } = require('ws')
const { timingSafeEqual } = require('node:crypto')
const { containsSecret } = require('../supabase/functions/_shared/guardrails.ts')
const languages = require('../src/data/languages.json')
const { listenURL } = require('./voice.cjs')

// Only the paired Android client may use the hosted transcription relay.
// No query-string credentials, caller-controlled destinations, history or tool access.
function attachLive(app, expected, key, dial = (url, opts) => new WebSocket(url, opts)) {
  const server = new WebSocketServer({ noServer: true, maxPayload: 16000, perMessageDeflate: false })
  const opens = []
  app.on('upgrade', (req, socket, head) => {
    const deny = () => socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    const auth = Buffer.from(req.headers.authorization || '')
    const lang = /^\/live\?level=[567]&lang=([a-zA-Z-]+)$/.exec(req.url)?.[1]
    if (
      !key ||
      req.method !== 'GET' ||
      !lang ||
      lang === 'auto' ||
      !languages.some((row) => row[0] === lang && row[5] !== 'world') ||
      req.headers['sec-fetch-site'] === 'cross-site' ||
      auth.length !== expected.length ||
      !timingSafeEqual(auth, expected)
    )
      return deny()
    const now = Date.now()
    while (opens.length && opens[0] <= now - 60000) opens.shift()
    if (opens.length >= 12 || server.clients.size >= 3) return deny()
    opens.push(now)
    server.handleUpgrade(req, socket, head, (client) => {
      let upstream,
        closed = false,
        ready = false,
        current = 0,
        last = 0,
        turnBytes = 0,
        total = 0,
        count = 0
      const finals = []
      function tell(payload) {
        if (client.readyState === 1) client.send(JSON.stringify(payload))
      }
      const timeout = setTimeout(close, 185000)
      function close() {
        if (closed) return
        closed = true
        clearTimeout(timeout)
        upstream?.close()
        client.close()
      }
      client.on('error', close)
      client.on('close', close)
      try {
        upstream = dial(listenURL(lang, 'fast'), {
          headers: { 'api-subscription-key': key },
          handshakeTimeout: 6000,
          maxPayload: 256 * 1024,
          perMessageDeflate: false,
        })
      } catch {
        return close()
      }
      upstream.on('error', close)
      upstream.on('close', close)
      upstream.on('message', (data) => {
        if (closed) return
        try {
          const msg = JSON.parse(data.toString())
          if (msg.event === 'session.begin' && !ready) {
            ready = true
            tell({ event: 'ready' })
          } else if (msg.event === 'error') close()
          else if (msg.event === 'transcript.final') {
            const id = finals.shift()
            if (!id) return close()
            const text = typeof msg.text === 'string' ? msg.text.trim() : ''
            if (text.length > 700 || containsSecret(text)) return tell({ event: 'blocked', id })
            tell({ event: 'final', id, text })
          }
        } catch {
          close()
        }
      })
      client.on('message', (data, binary) => {
        if (closed || !ready || upstream.readyState !== 1 || upstream.bufferedAmount > 128000) return close()
        try {
          if (binary) {
            total += data.length
            turnBytes += data.length
            if (!current || !data.length || data.length % 2 || turnBytes > 32000 * 45 || total > 32000 * 183)
              return close()
            upstream.send(JSON.stringify({ event: 'audio_input', audio: data.toString('base64') }))
          } else if (data.toString() === 'end' && current && turnBytes) {
            finals.push(current)
            current = 0
            upstream.send(JSON.stringify({ event: 'speech_end' }))
          } else {
            const id = Number(/^start ([1-9]\d{0,5})$/.exec(data.toString())?.[1])
            if (!id || current || id <= last || finals.length >= 2 || ++count > 80) return close()
            last = current = id
            turnBytes = 0
            upstream.send(JSON.stringify({ event: 'speech_start' }))
          }
        } catch {
          close()
        }
      })
    })
  })
}
module.exports = { attachLive }
